---
Title: The toolkit API in examples
Ticket: IRWB-143
Status: active
Topics:
    - compiler
    - ir
    - framework
    - stdlib
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: toolkit/src/index.js
      Note: the whole tk surface on one page
    - Path: toolkit/src/ir.js
      Note: IRs, values, the five mutations, the builder proxy, the analysis cache, traces
    - Path: toolkit/src/rules.js
      Note: patterns, rule sets, the greedy driver
    - Path: toolkit/src/pass.js
      Note: passes, analyses, seq / fixpoint / when / choose
    - Path: toolkit/src/lower.js
      Note: lowering between IRs
    - Path: toolkit/src/std/graph.js
      Note: depthFirst, dominators, loops, scc (ported from src/stdlib/graph)
    - Path: toolkit/test/examples.test.mjs
      Note: every running example of this document, as a test
    - Path: toolkit/test/more.test.mjs
      Note: pass-author errors and 300 random programs through O2 and lowering
ExternalSources: []
Summary: "A small JavaScript toolkit for writing compilers: IRs defined with a fluent builder, values mutated directly with provenance recorded on the side, rewrite rules and passes as composable values, a standard library of graph and dataflow algorithms, lowering between IRs, and stage graphs. Fourteen examples, simple to complex; thirteen run as tests."
LastUpdated: 2026-12-04T23:30:00-05:00
WhatFor: "Deciding the shape of the compiler API that replaces the workbench's step protocol, and reading what the prototype already does."
WhenToUse: "Before writing a pass, an IR or a lowering with the toolkit; when reviewing the prototype."
---

# The toolkit API in examples

## 1. Summary

The toolkit is a small JavaScript library for writing compilers. A compiler written with it is ordinary data and
ordinary lambdas:

- an **IR** is a set of ops, each declared with its arguments, its attributes and, optionally, an `eval` lambda;
- a **pass** is a name and a lambda that changes values directly;
- **rewrite rules** are values that can be filtered and combined;
- **analyses** are functions whose results are cached and refuse to be read once the code has changed;
- a **lowering** is a table of lambdas from one IR to another;
- a **stage graph** connects the stages of a compiler and recomputes only what changed.

Every change records who made it, so any value, and any line of the final assembly, can be traced back through each
IR to the source position it came from. Checks such as SSA verification are passes like any other. They run where the
compiler author puts them, not as a protocol around every step.

Fourteen examples, ordered from simple to complex, specify the design (section 4). Thirteen of them run: each is a
test in `toolkit/test/examples.test.mjs`, and every output shown here is asserted by those tests (example 14's two
listings are printed by `scripts/02-doc-outputs.mjs`). Example 12, equality saturation, is planned and not built.

The prototype is plain ES-module JavaScript with no dependencies. Its 20 tests pass under node 24, and under QuickJS
with the ESP32-P4's 56 KB stack (`scripts/01-quickjs-check.mjs`).

## 2. Why a new API

The compiler workbench (`src/framework/`, 14,096 lines; `src/stdlib/`, 2,486 lines) grew around a protocol. Steps
declare relations, discharge obligations and emit certificates, and the framework checks each of them. Every pass
becomes a negotiation with the framework, and most of the code a compiler author reads is about checking rather than
compiling. In the user's words, the workbench "got a bit too detailed and non composable and worried about testing and
checks vs building elegant compilers".

The toolkit keeps what proved useful and drops the protocol.

- **Kept:**
  - the standard-library algorithms, all generic over a graph view `{ nodes, entry, succ }`: Cooper-Harvey-Kennedy
    dominators, natural loops with the preheader rule, Tarjan SCCs, a worklist dataflow solver;
  - the idea that each op's meaning is executable;
  - provenance from the output back to the source.
- **Dropped:** relations, obligations, certificates and the step protocol. Evidence of correctness becomes ordinary
  code:
  - the interpreter runs any stage of any IR;
  - `verifySSA` is a pass;
  - a test can compare stages on random programs (`toolkit/test/more.test.mjs` does this for 300 programs).

The prototype does far less than the workbench (no frontend, no register allocation, no equality saturation), so the
line counts are not a like-for-like comparison. Its source is about 2,200 lines.

## 3. The grammar on one page

| Component | Made with | Its lambdas | When they run |
|---|---|---|---|
| IR | `tk.ir(name).op(name, spec)…` | `eval(args, attrs, ctx)`; `control(args, targets)` for terminators | run time (`IR.eval`, `module.run`) and compile time (`tk.std.fold`) |
| Fragment | `tk.fragment(name).op({…}).builder({…}).define(ir => …)` | value members, builder members, IR setup | setup when an IR uses it; members whenever called |
| Value | a builder call: `b.add(x, y)` | none | none |
| Rule set | `tk.rules(name, IR).rule(n).match(p).when(f).to(f)` | condition, replacement | when a driver fires the rule |
| Pass | `tk.pass(name).each(f)`, `.run(f)` or `.rules(set)` | the pass body | when the pass is applied |
| Analysis | `tk.analysis(name, f, { on })`, or a plain function | the computation | on the first read per revision |
| Combinator | `tk.seq`, `tk.fixpoint`, `tk.when`, `tk.choose` | predicates, costs | when applied |
| Lowering | `tk.lower(A, B).op(kind, f)` | one per source op | `.run(module)` |
| Side table | `tk.attr(name, { follows })` | none | none |
| Stage graph | `tk.graph(name).node(name, deps, f)` | one per stage | on `get`, when an input changed |

Only five kinds of change exist:

- create (a builder call);
- `replaceWith`;
- `erase`;
- `moveTo`;
- `setArg` / `swapArgs`.

Each records the current actor: the pass, the rule inside a pass, the lowering, or `build`. That record is the
provenance; a pass writes nothing extra to get it.

A builder's methods are its IR's op names. With **checks** on, every object the toolkit hands out is a proxy: a
misspelled or missing member raises an error that names what exists and the closest match. The same mode also guards
analysis results against use after a change.

Checks are off by default, because a proxy runs on every property read. Measured on gb-riscv32's compiler, the proxies
took about three quarters of a ported gvn's time. They make no difference to what a pass computes.

Turn checks on to write or debug passes, and in tests, in any of three ways:
- `TK_CHECKS=1` in the environment;
- `globalThis.TK_CHECKS = true` before the toolkit loads (both of these also cover `tk`, `tk.std` and `tk.frag`);
- `tk.checks(true)` before the objects are made.

An object keeps the mode it was made in. Validation that runs once per creation or definition does not depend on the
mode: a value's args and attributes, op and attribute definitions, rule patterns, lowering cases.

## 4. The examples

The examples build on each other. `Mini` and `sum` (example 4), `peep` (example 6) and `peephole`, `dce` and `licm`
(example 7) are defined once and reused. Unless it says otherwise, each example starts from a fresh module with `sum`
in it:

```js
const mod = Mini.module();
sum(mod);
```

### Example 1: define an IR and build with it

An IR is a set of ops, and a builder's methods are those ops. An IR without blocks builds a free expression graph.

```js
import { tk } from './toolkit/src/index.js';

const Arith = tk.ir('arith')
  .op('const', { attrs: { value: 'i32' } })
  .op('add', { args: 2 })
  .op('mul', { args: 2 });

const b = Arith.builder();
const e = b.add(b.const(2), b.mul(b.const(3), b.const(4)));
e.print();
```

```text
add(const 2, mul(const 3, const 4))
```

### Example 2: one lambda, used at run time and at compile time

An op's `eval` lambda gives it a meaning. The same lambda interprets the expression and, through the standard `fold`
pass, folds constants at compile time. Nothing about folding is written for this IR.

```js
const Arith = tk.ir('arith')
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) });

const b = Arith.builder();
const e = b.add(b.const(2), b.mul(b.const(3), b.const(4)));
Arith.eval(e);                  // 14: the eval lambdas as an interpreter
e.apply(tk.std.fold).print();   // the same lambdas, folding at compile time
```

```text
const 14
```

`fold` needs two facts about an IR, both from the op declarations:

- which op is its constant: an op named `const`, or one declared `constant: true`, with no arguments and one
  attribute;
- which ops are pure: no `effect`, and not a terminator.

### Example 3: misuse gets a precise message

Each call below throws the message shown. The two misspelled members (`b.ad`, `x.vlaue`) give these messages with
checks on. With checks off, `b.ad(x, x)` is a plain `TypeError` (not a function), and `x.vlaue` is `undefined`.

```js
b.ad(x, x)        // arith has no op 'ad': did you mean 'add'? (ops: const, add, mul)
b.add(x)          // add takes 2 args, got 1
b.const('7')      // const.value is i32, got the string '7'
b.add(x, y)       // %0 (const) belongs to another builder        (y came from another builder)
x.vlaue           // arith value %0 (const) has no 'vlaue': did you mean 'value'?
tk.ir('bad').op('k', { attrs: { v: 'int32' } })
  // op k: attr 'v' has unknown type 'int32': did you mean 'i32'? (types: i32, i12, i8, u8, u5, u16, int, num,
  // str, bool, any)
```

"Did you mean" counts a swap of two neighbouring letters as one edit. It only suggests a name that keeps part of the
word, so a pattern variable `y` is not reported as a typo of `x`.

### Example 4: a function IR assembled from fragments

Blocks, terminators and phis are not built in; they come from two fragments:

- `tk.frag.cfg`: blocks, and the terminators `br`, `cbr` and `ret`, each with a `control` lambda;
- `tk.frag.ssa`: `phi`, and `phi.incoming(block, value)`.

A third fragment, `tk.frag.edges`, gives blocks parameters instead of phis, as MLIR, Cranelift and the book's Host IR
have them. Its terminators are `jump`, `br`, `switch`, `ret` and `trap`, and each edge passes arguments to its target:
`b.br(c, body.to(), exit.to(s))`. The edge arguments are ordinary uses of the terminator. Use lists, `replaceWith` and
the interpreter therefore need nothing special for them, and `t.setEdge(k, block.to(...))` redirects an edge.

A value takes an id only if its op has a result. Terminators, and ops declared `result: false` (or with a function of
the attributes, such as `result: a => !a.void`), print without `%n =`. `b.id(n)` gives the next value a chosen id, for
importers that keep another IR's numbering.

The `Mini` IR and the `sum` function below are used by the later examples.

```js
const Mini = tk.ir('mini')
  .use(tk.frag.cfg, tk.frag.ssa)
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) })
  .op('shl', { args: 2, eval: ([a, b]) => a << b })
  .op('lt', { args: 2, eval: ([a, b]) => +(a < b) })
  .op('load', { args: 1, effect: 'read' })
  .op('store', { args: 2, effect: 'write' });

function sum(mod) {
  return mod.fn('sum', ['n'], (b, n) => {
    const entry = b.current, head = b.block('head'), body = b.block('body'), exit = b.block('exit');
    const zero = b.const(0);
    b.br(head).at(head);
    const i = b.phi().named('i'), s = b.phi().named('s');
    b.cbr(b.lt(i, n), body, exit).at(body);
    const i1 = b.add(i, b.const(1)).named('i1'), s1 = b.add(s, i).named('s1');
    b.br(head).at(exit).ret(s);
    i.incoming(entry, zero).incoming(body, i1);
    s.incoming(entry, zero).incoming(body, s1);
  });
}

const mod = Mini.module();
sum(mod);
mod.run('sum', [10]);   // 45: the same eval lambdas, now with control flow
mod.fn('sum').print();
```

```text
fn sum(%n) {
  entry:
    %1 = const 0
    br head
  head:
    %i = phi [entry: %1, body: %i1]
    %s = phi [entry: %1, body: %s1]
    %4 = lt %i, %n
    cbr %4, body, exit
  body:
    %5 = const 1
    %i1 = add %i, %5
    %s1 = add %s, %i
    br head
  exit:
    ret %s
}
```

### Example 5: direct mutation, with provenance recorded automatically

A pass changes values directly. `replaceWith` takes either a value, or a lambda that receives a builder placed where
the old value was. Every use moves to the new value. Nobody writes provenance, yet every value knows how it came to
be.

```js
const f = mod.fn('scale', ['x'], (b, x) => b.ret(b.add(b.mul(x, b.const(2)), b.const(0))));

const double = tk.pass('double').each(v => {
  if (v.is('mul') && v.arg(1).is('const', { value: 2 })) v.replaceWith(b => b.add(v.arg(0), v.arg(0)));
});
f.apply(double);

const add = f.values('add')[0];
add.print();                 // %5 = add %x, %x
add.history();               // ['created by double']
add.origin()[0].history();   // ['created by build', 'double: replaced by %5']   (the mul it replaced)
add.erase();                 // cannot erase %5 (add): 1 use remains (%4 (add) in entry): replaceWith(…) first
```

### Example 6: rewrite rules are values

A rule has three parts:

- a pattern over the IR's ops, checked against the IR when the rule is defined;
- an optional condition;
- a replacement, built with a builder.

A rule set is a value: it can be filtered (`without`) and combined (`with`), and any driver can run it.

```js
const isPow2 = c => c > 0 && (c & (c - 1)) === 0;
const peep = tk.rules('peephole', Mini)
  .rule('add-zero').match('add(x, const 0)').to(({ x }) => x)
  .rule('mul-one').match('mul(x, const 1)').to(({ x }) => x)
  .rule('mul-pow2').match('mul(x, const c)').when(({ c }) => isPow2(c))
    .to(({ x, c }, b) => b.shl(x, b.const(Math.log2(c))))
  .rule('const-right').match('add(const c, x)').when(({ x }) => !x.is('const'))
    .to(({ c, x }, b) => b.add(x, b.const(c)));

peep.names;                       // ['add-zero', 'mul-one', 'mul-pow2', 'const-right']
peep.without('mul-pow2').names;   // ['add-zero', 'mul-one', 'const-right']
```

The pattern syntax:

- `op(p, …)` matches an op and its arguments;
- a bare name binds any value; the same name twice must be the same value, and `_` matches anything;
- `const 0` matches an op whose single attribute is 0, and `const c` binds that attribute to `c`.

Mistakes are reported where they are made:

```js
tk.rules('oops', Mini).rule('r').match('add(x, cnst 0)')
  // pattern 'add(x, cnst 0)': mini has no op 'cnst': did you mean 'const'?
tk.rules('oops', Mini).rule('r').match('add(x, const 0)').to(({ y }) => y)   // when it fires:
  // rule r: no binding 'y' (the pattern binds: x)
```

### Example 7: passes, from rules, from a walk, from a function with analyses

A pass has one body, of one of three kinds:

- `.rules(set)`: the rules, driven greedily until none fires;
- `.each(f)`: `f` on every value, in order;
- `.run(f)`: `f` once per function.

`.needs({ … })` names the analyses the body receives. Reading one it did not ask for is an error.

```js
const peephole = tk.pass('peephole').rules(peep);
const dce = tk.pass('dce').each(v => v.pure && !v.uses.length && v.erase());

const licm = tk.pass('licm')
  .about('move loop-invariant pure values to the preheader')
  .needs({ loops: tk.std.loops })
  .run((f, { loops }) => {
    for (const loop of loops.innermostFirst())
      if (loop.preheader)
        for (const v of loop.values())
          if (v.pure && v.args.every(a => !loop.contains(a))) v.moveTo(loop.preheader);
  });

const g = mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
g.apply(peephole).apply(dce).print();
```

```text
fn g(%a) {
  entry:
    %5 = const 3
    %6 = shl %a, %5
    ret %6
}
```

`licm` on `sum` moves the loop's `const 1` to the entry block, which is the loop's preheader. The entry block becomes
`%1 = const 0`, `%5 = const 1`, `br head`, and `sum(10)` is still 45.

### Example 8: standard-library algorithms are generic and configured with lambdas

The library has no liveness analysis; it has the dataflow solver, which liveness is configured from. An analysis is a
named function of a function, cached per revision.

```js
const liveness = tk.analysis('liveness', fn => tk.std.dataflow(fn, {
  dir: 'backward',
  ...tk.lattice.sets,
  transfer: (block, live) => {
    const out = new Set(live);
    for (const v of block.values().reverse()) {
      out.delete(v);
      v.args.forEach(a => out.add(a));
    }
    return out;
  },
}));

const f = mod.fn('sum');
const live = f.get(liveness);   // computed once: f.get(liveness) again returns the same object
live.in(f.block('body'));       // %1, %i, %n, %s
```

The graph algorithms take any graph, not only a function's blocks:

```js
const calls = tk.view.graph({
  nodes: ['main', 'a', 'b', 'c'],
  succ: n => ({ main: ['a'], a: ['b'], b: ['a', 'c'], c: [] })[n],
});
tk.std.scc(calls);                              // [['c'], ['a', 'b'], ['main']]: callees first
tk.std.dominators(calls).dominates('a', 'c');   // true
```

An analysis result is guarded: once the function changes, reading it throws instead of answering from stale data.
`loops` and `dominators` declare `on: 'cfg'`, so they survive passes that only move or rewrite values.

```js
const loops = f.get(tk.std.loops);
f.apply(licm);
live.in(f.block('body'));
  // liveness of sum is from revision 20, and sum is now at revision 21: call sum.get(liveness) again
f.get(tk.std.loops) === loops;   // true: licm did not change the control flow
```

### Example 9: composition

Anything with `applyTo` composes: passes, rule-driven passes, combinators, the standard passes. A check is a pass,
placed where the author wants it.

```js
const O1 = tk.seq(tk.std.fold, peephole, tk.std.dce);
const O2 = tk.seq(tk.fixpoint(O1), licm, O1);
const Os = tk.seq(tk.when(f => f.size < 40, O2), tk.std.verifySSA);

mod.fn('k', [], b => b.ret(b.mul(b.add(b.const(2), b.const(3)), b.const(4))));
mod.apply(Os);
mod.fn('k').print();
```

```text
fn k() {
  entry:
    %6 = const 20
    ret %6
}
```

`tk.choose` runs each alternative on a clone of the module and keeps the cheapest. Here the cost counts a value inside
a loop as 10:

```js
const weighted = m => m.fns.reduce((n, f) => {
  const loops = f.get(tk.std.loops);
  return n + f.values().reduce((c, v) => c + 10 ** loops.depthOf(v.block), 0);
}, 0);

mod.apply(tk.choose([O1, O2], weighted));   // a fresh module with sum
mod.choices[0].costs;   // O1: 83, O2: 74. O2 is kept: its const 1 is now in the entry block.
```

### Example 10: lowering to another IR

A machine IR is an IR like any other, with two additions:

- `tk.frag.machine`: registers, and assembly templates for the cfg ops;
- an `asm` template on each op.

Its ops have `eval` lambdas too, so the lowered program runs.

```js
const RV = tk.ir('rv32')
  .use(tk.frag.cfg, tk.frag.ssa, tk.frag.machine)
  .op('li', { attrs: { imm: 'i32' }, asm: 'li {d}, {imm}', eval: (_, { imm }) => imm })
  .op('addi', { args: 1, attrs: { imm: 'i12' }, asm: 'addi {d}, {0}, {imm}', eval: ([a], { imm }) => (a + imm) | 0 })
  .op('add', { args: 2, asm: 'add {d}, {0}, {1}', eval: ([a, b]) => (a + b) | 0 })
  .op('slli', { args: 1, attrs: { imm: 'u5' }, asm: 'slli {d}, {0}, {imm}', eval: ([a], { imm }) => a << imm })
  .op('slt', { args: 2, asm: 'slt {d}, {0}, {1}', eval: ([a, b]) => +(a < b) });

const small = v => v.is('const') && v.value >= -2048 && v.value < 2048;
const select = tk.lower(Mini, RV, 'select')
  .op('const', (v, b) => b.li({ imm: v.value }))
  .op('add', (v, b, [x, y]) => (small(v.arg(1)) ? b.addi(x, { imm: v.arg(1).value }) : b.add(x, y)))
  .op('shl', (v, b, [x]) => b.slli(x, { imm: v.arg(1).value }))
  .op('lt', (v, b, [x, y]) => b.slt(x, y));

const rv = select.run(mod).apply(tk.std.dce);
rv.run('sum', [10]);     // 45
tk.std.asm(rv).print();
```

```text
sum:
.entry:
  li %1, 0
  j .head
.head:
  # %i = phi entry: %1, body: %i1
  # %s = phi entry: %1, body: %s1
  slt %4, %i, %n
  bnez %4, .body
  j .exit
.body:
  addi %i1, %i, 1
  add %s1, %s, %i
  j .head
.exit:
  mv a0, %s
  ret
```

Each lowering case receives the source value, a builder of the target IR placed in the matching block, and the
source arguments already lowered. Blocks, phis and the cfg terminators carry over without cases.

Whatever a case builds records the source value as its origin; `addi`'s origin is `%i1 = add %i, %5`. An op without
a case is an error that says how many values need it:

```js
mod.fn('m', ['a'], (b, a) => b.ret(b.mul(a, a)));
select.run(mod);   // select has no case for mini op 'mul' (1 value in m): add .op('mul', …)
```

### Example 11: fragments extend ops, values and builders

A fragment adds members to values or to builders, or ops to an IR. `extend` applies a fragment to some ops only, or
adds spec fields to them.

```js
const commutative = tk.fragment('commutative').op({
  canonicalize() {
    if (this.arg(0).is('const') && !this.arg(1).is('const')) this.swapArgs();
  },
});
const cost = tk.fragment('cost').op({ get cost() { return this.spec.cost ?? 1; } });
Mini.extend(['add', 'mul'], commutative).extend('mul', { cost: 3 }).use(cost);

const forRange = tk.fragment('for-range').builder({
  forRange(n, init, body) {
    const from = this.current, head = this.block(), loop = this.block(), exit = this.block();
    const zero = this.const(0);
    this.br(head).at(head);
    const i = this.phi(), acc = init.map(() => this.phi());
    this.cbr(this.lt(i, n), loop, exit).at(loop);
    const next = body(this, i, acc);
    const i1 = this.add(i, this.const(1));
    this.br(head).at(exit);
    i.incoming(from, zero).incoming(loop, i1);
    acc.forEach((p, k) => p.incoming(from, init[k]).incoming(loop, next[k]));
    return acc;
  },
});
Mini.use(forRange);

const mod = Mini.module();   // an empty module
mod.fn('sum', ['n'], (b, n) => b.ret(b.forRange(n, [b.const(0)], (b, i, [s]) => [b.add(s, i)])[0]));
mod.run('sum', [10]);   // 45

const canon = tk.pass('canon').each(v => 'canonicalize' in v && v.canonicalize());
const t = mod.fn('t', ['a'], (b, a) => b.ret(b.mul(b.const(5), a))).apply(canon);
const m = t.values('mul')[0];
m.print();       // %2 = mul %a, %1
m.cost;          // 3
m.history();     // ['created by build', 'canon: args swapped']
```

### Example 12: equality saturation (planned, not in the prototype)

A rule set does not know how it is driven. The same `peep` set could therefore be run by a saturating driver, which
keeps every equivalent form in an e-graph and extracts the cheapest. The intended shape:

```js
const algebra = tk.rules('algebra', Mini)
  .rule('add-comm').match('add(x, y)').to(({ x, y }, b) => b.add(y, x))
  .rule('mul-comm').match('mul(x, y)').to(({ x, y }, b) => b.mul(y, x));

mod.apply(tk.pass('eqsat').run(fn => tk.std.saturate(fn, [peep, algebra], { limit: 10_000, cost: v => v.cost })));
```

The greedy driver cannot take `algebra`, because commutativity never stops firing. It stops itself with:

```text
greedy: the rules fired 10000 times in sum (the last was add-comm): they may not terminate
```

That is the case for building `saturate` next.

### Example 13: data: snapshots, diffs and side tables

A snapshot is a read-only clone, and `diff` reports, per function, what each actor has done since. Side tables attach
data to values without changing the IR. With `follows: 'replace'`, an entry moves to the value that replaces its
value.

```js
mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
const before = mod.snapshot();
mod.apply(tk.seq(peephole, licm, tk.std.dce));
mod.diff(before).print();
```

```text
sum  11 -> 11 values
  licm: move 1
g  5 -> 3 values
  peephole: mul-pow2: create 2, replace 1
  peephole: add-zero: replace 1
  dce: erase 2
```

```js
before.fn('g').values()[0].erase();
  // snapshot r27 is read-only: .clone() gives an editable copy

const home = tk.attr('home', { follows: 'replace' });
const shl = mod.fn('g').values('shl')[0];
home.set(shl, 'stack+8');
const w = shl.replaceWith(b => b.mul(shl.arg(0), b.const(8)));
home.get(w);     // 'stack+8'
```

### Example 14: a whole compiler as a graph of stages, with provenance end to end

A stage graph names each stage of a compiler and its inputs. `get` computes whatever is missing; `set` replaces an
input, and only the stages after it recompute.

Here the frontend is a function of one parameter, the loop's step, and records source positions with
`b.loc(where, text)`. A parser's tree would be walked the same way.

```js
const O2 = tk.seq(tk.fixpoint(tk.seq(tk.std.fold, peephole, tk.std.dce)), licm);

const frontend = step => {
  const mod = Mini.module();
  mod.fn('sum', ['n'], (b, n) => {
    const entry = b.current, head = b.block('head'), body = b.block('body'), exit = b.block('exit');
    const zero = b.loc('sum.js:2', 'let s = 0, i = 0').const(0);
    b.br(head).at(head);
    const i = b.phi().named('i'), s = b.phi().named('s');
    b.loc('sum.js:3', `i < n`).cbr(b.lt(i, n), body, exit).at(body);
    const s1 = b.loc('sum.js:4', 's = s + i').add(s, i).named('s1');
    const i1 = b.loc('sum.js:5', `i = i + ${step}`).add(b.const(step), i).named('i1');
    b.br(head).at(exit).loc('sum.js:7', 'return s').ret(s);
    i.incoming(entry, zero).incoming(body, i1);
    s.incoming(entry, zero).incoming(body, s1);
  });
  return mod;
};

const build = tk.graph('mini -> rv32')
  .node('step', () => 1)
  .node('mini', ['step'], step => frontend(step))
  .node('opt', ['mini'], m => m.clone().apply(O2))
  .node('rv', ['opt'], m => select.run(m).apply(tk.std.dce))
  .node('asm', ['rv'], m => tk.std.asm(m));

build.get('opt').run('sum', [10]);   // 45: any stage runs
build.get('rv').run('sum', [10]);    // 45
```

The optimized `mini` function (left) and the assembly (right), as printed by `scripts/02-doc-outputs.mjs`:

```text
fn sum(%n) {                                 1  sum:
  entry:                                     2  .entry:
    %1 = const 0                             3    li %1, 0
    %8 = const 1                             4    j .head
    br head                                  5  .head:
  head:                                      6    # %i = phi entry: %1, body: %i1
    %i = phi [entry: %1, body: %i1]          7    # %s = phi entry: %1, body: %s1
    %s = phi [entry: %1, body: %s1]          8    slt %5, %i, %n
    %4 = lt %i, %n                           9    bnez %5, .body
    cbr %4, body, exit                      10    j .exit
  body:                                     11  .body:
    %s1 = add %s, %i                        12    add %s1, %s, %i
    %i1 = add %i, %8                        13    addi %i1, %i, 1
    br head                                 14    j .head
  exit:                                     15  .exit:
    ret %s                                  16    mv a0, %s
}                                           17    ret
```

Any line of the assembly traces back through every IR to the source:

```js
const asm = build.get('asm');
asm.line(asm.find(/addi/)).trace().print();
```

```text
asm      13  addi %i1, %i, 1
rv32    %i1 = addi %i, 1       select
mini    %i1 = add %i, %8       peephole: const-right
mini    %i1 = add %6, %i
source  i = i + 1              sum.js:5
```

Read from the bottom up:

1. Line 5 of the source became `add %6, %i`, with the constant on the left, as written.
2. The peephole rule `const-right` rebuilt it as `add %i, %8`, and `licm` moved the new constant to the entry block.
3. Instruction selection turned it into `addi`, with the constant as an immediate.

The name `i1` follows the value through each replacement.

The stage graph caches: a second `build.get('asm')` computes nothing. A new input recomputes only what depends on it:

```js
build.set('step', 2);
build.get('rv').run('sum', [10]);   // 20: 0 + 2 + 4 + 6 + 8
build.runs('opt');                  // 2
```

## 5. Design decisions

- **One lambda, two uses.** An op's `eval` is its meaning. The interpreter uses it to run a program, `fold` uses it
  to fold constants, and a lowered program runs on its own IR's lambdas. A compiler therefore gets an executable
  reference at every stage without writing an interpreter, and differential tests come for free (`more.test.mjs`).
- **Mutation, with provenance on the side.** Passes change values in place, the way compiler code is naturally
  written. Each of the five kinds of change records the current actor (`withBy`, a stack), so passes do no
  provenance bookkeeping. A clone's values point at the values they copy, and traces treat them as one entity.
- **Names belong to what is computed.** When a value is replaced, an unnamed replacement takes its name, so `i1` stays
  `i1` through rewriting and lowering.
- **Checks are passes.** `verifySSA` is a pass like `dce`. The toolkit does not run it between steps; the author
  places it where wanted (example 9). Analysis results guard themselves instead: reading a stale one throws.
- **Analyses depend on a revision, not on declared invalidation.** Every change bumps a function's `revision`; changes
  to blocks and terminators also bump its `cfgRevision`. An analysis says which of the two it depends on. No list of
  preserved analyses has to be maintained.
- **Rule sets are values, and drivers are separate.** The greedy driver exists. An equality-saturation driver can take
  the same sets (example 12).
- **Proxies for diagnostics, when asked for.** With checks on (§3), every object the toolkit returns rejects unknown
  members with a message that lists what exists. They are off by default for speed. The other errors are raised where
  the mistake is made, in both modes:
  - a bad pattern, when the rule is defined;
  - a bad attribute, when the value is built;
  - a missing lowering case, when lowering reaches it.
- **Fragments instead of a class hierarchy.** Control flow, SSA and machine features are fragments an IR opts into;
  users add their own the same way (example 11).
- **Plain ES modules, no dependencies.** The toolkit must also run on the ESP32-P4 under QuickJS, and it does, with
  the P4's 56 KB stack.

## 6. Status and what comes next

Built and tested: everything in examples 1–11, 13 and 14.

- IRs, the builder, values and the five kinds of change.
- Fragments: `cfg`, `ssa`, `edges` (block parameters), `machine`.
- Rule sets and the greedy driver.
- Passes, and analyses with the staleness guard.
- The combinators `seq`, `fixpoint`, `when` and `choose`.
- Lowering, side tables, snapshots and diffs, the stage graph, traces.
- The standard library: `depthFirst`, `dominators`, `loops`, `scc`, `dataflow`, `lattice.sets` and
  `lattice.constants`, `fold`, `dce`, `verifySSA`, `asm`.

Next, in the order that would let a real compiler be written:

1. SSA construction from variables (Braun et al.), so a frontend can assign variables instead of placing phis.
2. An ESTree frontend: JavaScript source to `mini`, with `b.loc` set from the parser's positions.
3. Out-of-SSA, and a linear-scan register allocator writing `tk.regs`, so `asm` prints physical registers.
4. `sccp`, `gvn` and `inline` in the standard library.
5. `tk.std.saturate` (example 12).
6. A worklist rule driver, instead of rounds over the whole function.

## 7. Open questions

- **Where the toolkit lives in the end:** in the workbench repo next to `src/`, or in a repo of its own. It imports
  nothing from `src/`, so either is a move, not a rewrite.
- **TypeScript declarations** (`.d.ts`) for editor completion. A builder's methods depend on its IR, so the types
  would be generic over a record of op names.
- **A first real user:** should the gb-riscv32 compiler (GBRV-004/006) be it? Its regions are already an IR, and the
  toolkit runs on the P4.

## 8. References

- `toolkit/docs/guide.md`: the user guide, by task, with a reference of every public function and option.
- `toolkit/src/index.js`: the `tk` surface.
- `toolkit/src/ir.js`: values, the five kinds of change, the builder, the analysis cache, traces.
- `toolkit/test/examples.test.mjs`: examples 1–11, 13 and 14.
- `toolkit/test/more.test.mjs`: pass-author errors, and 300 random programs through O2 and lowering.
- `scripts/01-quickjs-check.mjs`: the tests under QuickJS.
- `scripts/02-doc-outputs.mjs`: example 14's two listings.
- Workbench sources ported: `src/stdlib/graph/dominators.ts`, `src/stdlib/graph/loops.ts`,
  `src/stdlib/flow/solve.ts`.
- Cooper, Harvey and Kennedy, "A Simple, Fast Dominance Algorithm" (2001).
- Braun et al., "Simple and Efficient Construction of Static Single Assignment Form" (CC 2013).
- Willsey et al., "egg: Fast and Extensible Equality Saturation" (POPL 2021).
