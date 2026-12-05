# The toolkit guide

This is the manual of the toolkit in `toolkit/`. It is organised by task: each section explains one part of the
toolkit and shows it in examples that run against the current code, and the last section lists every public function
and option. For a short introduction, read [the README](../README.md) first. For the reasons behind the design, read
the design doc, `ttmp/2026/12/04/IRWB-143--*/design-doc/01-the-toolkit-api-in-examples.md` in the repository.

## Contents

1. [Setting up](#1-setting-up)
2. [Defining an IR and its ops](#2-defining-an-ir-and-its-ops)
3. [Fragments](#3-fragments)
4. [Building functions](#4-building-functions)
5. [Values and the mutations](#5-values-and-the-mutations)
6. [Passes](#6-passes)
7. [Rewrite rules](#7-rewrite-rules)
8. [Combining passes](#8-combining-passes)
9. [Analyses and the revision cache](#9-analyses-and-the-revision-cache)
10. [Lowering to a machine IR](#10-lowering-to-a-machine-ir)
11. [The standard library](#11-the-standard-library)
12. [Modules, snapshots, diffs and side tables](#12-modules-snapshots-diffs-and-side-tables)
13. [Provenance and traces](#13-provenance-and-traces)
14. [The stage graph](#14-the-stage-graph)
15. [The checks mode](#15-the-checks-mode)
16. [Running under QuickJS](#16-running-under-quickjs)
17. [Reference](#17-reference)

## 1. Setting up

The toolkit is plain ES modules with no dependencies and no build step. It runs under node 22 or later, and under
QuickJS (section 16). A script in `toolkit/` imports it like this; from elsewhere, import `toolkit/src/index.js` by its
path:

```js
import { tk } from './src/index.js';
```

`tk` is the whole API. The module also exports `TkError`, the class of the toolkit's own errors.

Each section of this guide is one program: its examples run in order and build on each other. Every section also
starts from the definitions marked `// used in the rest of this guide`, which are given once, where they are
explained. The first of them is the running example: `Mini`, a small IR with control flow and phis, and `sum`, which
builds a loop that adds the numbers below `n`.

```js
// used in the rest of this guide
const Mini = tk.ir('mini')
  .use(tk.frag.cfg, tk.frag.ssa)
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) })
  .op('shl', { args: 2, eval: ([a, b]) => a << b })
  .op('lt', { args: 2, eval: ([a, b]) => +(a < b) })
  .op('load', { args: 1, effect: 'read', eval: ([p], _, ctx) => ctx.mem[p] ?? 0 })
  .op('store', { args: 2, effect: 'write', result: false, eval: ([p, x], _, ctx) => void (ctx.mem[p] = x) });

/** sum(n) = 0 + 1 + … + (n - 1), as a loop */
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
```

```js
const mod = Mini.module();
sum(mod);
mod.run('sum', [10]); // 45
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

## 2. Defining an IR and its ops

`tk.ir(name)` makes an IR, and `.op(name, spec)` adds an op to it. An op name is an identifier (letters, digits, `_`
and `.`), and an IR defines each name once; `.extend(name, fields)` adds to an op that exists (section 3). The spec's
fields:

| Field | Meaning |
|---|---|
| `args` | the number of arguments, or `'*'` for any number; default 0 |
| `attrs` | `{ name: type }`: the op's attributes and their types; a trailing `?` on the type makes one optional |
| `eval(args, attrs, ctx)` | the op's meaning: its result from its arguments' values, its attributes, and a context the caller passes |
| `effect` | any truthy value (`'read'`, `'write'`, `'call'`): the op has a side effect, so `dce` keeps it and `fold` leaves it |
| `terminator` | `true`: the op ends a block |
| `control(args, targets, ctx, value)` | for a terminator: where execution goes (a block, an edge index, or `{ ret: value }`) |
| `result` | whether a value of the op defines a result: `false`, or a function of the attributes, for one that defines none (a store); such values take no id. Default: `true`, except for terminators |
| `constant` | `true`: this is the IR's constant op, which `fold` builds; an op named `const` with no arguments and one attribute is found without it |
| `format(value)` | the text after `%id =` when a value of a function prints |
| `asm` | an assembly template, or an array of them, for `tk.std.asm` (section 10) |

Any other field stays on the op's spec for your own use: `v.spec.cost` reads a `cost` field.

Each attribute also becomes a getter on the op's values (`v.value`), so an attribute may not be named like a value
member: `name`, `args`, `uses`, `block`, `loc`, `kind` and the others listed in section 5 are refused.

The attribute types:

| Type | Values |
|---|---|
| `i32` | integers from -2<sup>31</sup> to 2<sup>32</sup> - 1 (signed or unsigned 32-bit) |
| `i12`, `i8` | signed integers that fit in 12 or 8 bits |
| `u16`, `u8`, `u5` | unsigned integers that fit in 16, 8 or 5 bits |
| `int` | any integer |
| `num` | any number |
| `str` | a string |
| `bool` | a boolean |
| `any` | anything |

An IR without blocks builds free expressions. `IR.builder()` gives a builder whose methods are the IR's ops, and a
builder call takes the argument values first, then the attributes, either in declaration order or as one object.
`IR.eval(v, ctx)` evaluates an expression with the ops' `eval` lambdas.

```js
const Arith = tk.ir('arith')
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) })
  .op('clamp', {
    args: 1,
    attrs: { lo: 'i32', hi: 'i32?' },
    eval: ([x], { lo, hi }) => Math.max(lo, hi === undefined ? x : Math.min(x, hi)),
  });
Arith.opNames; // ['const', 'add', 'mul', 'clamp']

const b = Arith.builder();
const e = b.add(b.const(2), b.mul(b.const(3), b.const(4)));
String(e); // 'add(const 2, mul(const 3, const 4))'
Arith.eval(e); // 14
String(b.clamp(e, 0, 10)); // 'clamp(add(const 2, mul(const 3, const 4)), 0, 10)'
Arith.eval(b.clamp(e, { lo: 0, hi: 10 })); // 10
Arith.eval(b.clamp(e, { lo: 20 })); // 20
```

The context is whatever the caller passes; an op reads inputs or writes effects through it:

```js
const Calc = tk.ir('calc')
  .op('num', { attrs: { value: 'num' }, eval: (_, { value }) => value })
  .op('input', { attrs: { key: 'str' }, eval: (_, { key }, ctx) => ctx[key] })
  .op('add', { args: 2, eval: ([a, b]) => a + b });
const c = Calc.builder();
Calc.eval(c.add(c.input('x'), c.num(0.5)), { x: 2 }); // 2.5
```

`v.apply(pass)` runs a pass on the expression `v` is the root of, and returns the root afterwards, which may be a new
value:

```js
const f = Arith.builder();
const root = f.add(f.const(2), f.mul(f.const(3), f.const(4)));
const folded = root.apply(tk.seq(tk.std.fold, tk.std.dce));
String(folded); // 'const 14'
root.erased; // true: fold replaced it
```

A builder's values form one graph, and a pass sees all of it. Build each expression you will optimize with its own
builder: `dce` keeps the root it is applied to, but erases every other unused value of the graph.

```js
const g = Arith.builder();
const p = g.add(g.const(1), g.const(2));
const q = g.mul(g.const(3), g.const(4));
p.apply(tk.std.dce);
q.erased; // true: q was an unused value of p's graph
```

Mistakes are reported where they are made. Misuse of the API is a `TypeError`; a request the IR's state does not
allow is a `TkError`:

```js
b.add(e); // TypeError: add takes 2 args, got 1
b.const('7'); // TypeError: const.value is i32, got the string '7'
b.const({ vlaue: 7 }); // TypeError: const has no attr 'vlaue': did you mean 'value'? (attrs: value)
b.clamp(e); // TypeError: clamp needs attr 'lo' (i32)
Arith.builder().add(e, e); // TkError: %4 (add) belongs to another builder
Arith.op('add', { args: 2 }); // TypeError: arith already has op 'add': use .extend('add', { … })
tk.ir('t').op('k', { attrs: { uses: 'int' } }); // TypeError: op k: attr 'uses' would hide the value member 'uses'
tk.ir('t').op('k', { attrs: { v: 'int32' } }); // TypeError: op k: attr 'v' has unknown type 'int32': did you mean 'i32'? (types: i32, i12, i8, u8, u5, u16, int, num, str, bool, any)
```

## 3. Fragments

A fragment adds to an IR: ops (`define`), members of its values (`op`), and methods of its builders (`builder`). The
toolkit's own control flow comes from fragments, and `IR.use(...fragments)` applies them.

### Control flow and SSA: `tk.frag.cfg` and `tk.frag.ssa`

`tk.frag.cfg` gives an IR blocks and three terminators. On a builder they are `b.br(block)`, `b.cbr(cond, then,
else)` and `b.ret(value)`; each returns the builder, so `b.br(head).at(head)` reads in order. Their `control` lambdas
drive `module.run`: `br` goes to its block, `cbr` to the first block when the condition is truthy and to the second
otherwise, and `ret` returns.

`tk.frag.ssa` adds `phi`. `b.phi()` makes a phi after the phis of the current block, and `phi.incoming(block, value)`
adds the value that arrives from a predecessor block; it returns the phi, so the inputs chain. `sum` in section 1 uses
both fragments.

### Block parameters: `tk.frag.edges`

`tk.frag.edges` gives blocks parameters instead of phis, as MLIR, Cranelift and the book's Host IR have them.
`b.params(block, n)` makes `n` parameters of a block (`arg` values), and every terminator passes arguments along each
of its edges. An edge is written `block.to(...args)`. The terminators:

| Builder call | Meaning |
|---|---|
| `b.jump(edge)` | go to the edge's block |
| `b.br(cond, then, otherwise, hint?)` | the first edge when `cond` is truthy, else the second; `hint` is an attribute of any value |
| `b.switch(x, [[k, edge], …], dflt)` | the edge of the first case whose `k` equals `x`, else `dflt` |
| `b.ret(...values)` | return the first value (or nothing) |
| `b.trap()` | stop: running it throws `TkError: trap` |

Edge arguments are ordinary uses of the terminator, after its own operands. Use lists, `replaceWith` and the
interpreter therefore need nothing special for them. On a terminator, `t.own` lists its own operands, `t.edges` its
edges as `{ block, args }`, and `t.setEdge(k, edge)` redirects edge `k` (section 5).

```js
// used in the rest of this guide
const H = tk.ir('h')
  .use(tk.frag.edges)
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('lt', { args: 2, eval: ([a, b]) => +(a < b) })
  .op('call', { args: '*', attrs: { f: 'str', void: 'bool?' }, effect: 'call', result: a => !a.void, eval: () => 0 });

/** sum(n) with block parameters instead of phis */
function hsum(mod) {
  return mod.fn('sum', ['n'], (b, n) => {
    const head = b.block('head'), body = b.block('body'), exit = b.block('exit');
    const [i, s] = b.params(head, 2), [r] = b.params(exit, 1);
    const zero = b.const(0);
    b.jump(head.to(zero, zero)).at(head);
    b.br(b.lt(i, n), body.to(), exit.to(s)).at(body);
    b.jump(head.to(b.add(i, b.const(1)), b.add(s, i))).at(exit);
    b.ret(r);
  });
}
```

```js
const hm = H.module();
hsum(hm).print();
hm.run('sum', [10]); // 45
const t = hm.fn('sum').block('head').terminator;
t.own.map(v => v.ref); // ['%5']
t.edges.map(e => `${e.block.name}(${e.args.map(a => a.ref).join(', ')})`); // ['body()', 'exit(%2)']
```

```text
fn sum(%n) {
  entry:
    %4 = const 0
    jump head(%4, %4)
  head:
    %1 = arg
    %2 = arg
    %5 = lt %1, %n
    br %5, body(), exit(%2)
  body:
    %6 = const 1
    %7 = add %1, %6
    %8 = add %2, %1
    jump head(%7, %8)
  exit:
    %3 = arg
    ret %3
}
```

`switch` takes its cases as pairs, and the `call` op above has a result only when its `void` attribute is not set:

```js
hm.fn('pick', ['x'], (b, x) => {
  const a = b.block('a'), c = b.block('c'), d = b.block('d');
  b.switch(x, [[0, a.to()], [1, c.to(x)]], d.to()).at(a);
  b.call(x, { f: 'log', void: true });
  b.ret(b.const(7)).at(c);
  const [y] = b.params(c, 1);
  b.ret(y).at(d);
  b.trap();
}).print();
[hm.run('pick', [0]), hm.run('pick', [1])]; // [7, 1]
hm.run('pick', [5]); // TkError: trap
```

```text
fn pick(%x) {
  entry:
    switch %x [0 -> a(), 1 -> c(%x)], d()
  a:
    call %x, f="log", void=true
    %1 = const 7
    ret %1
  c:
    %2 = arg
    ret %2
  d:
    trap
}
```

### Machine IRs: `tk.frag.machine`

`tk.frag.machine` is for IRs whose ops are machine instructions. A value's `reg` is the register it is in: what
`tk.regs` (a `WeakMap` a register allocator fills) says for it, else its virtual name. The fragment also puts
assembly templates for `br`, `cbr` and `ret` in the IR's `machine.asm` table, which `tk.std.asm` uses for ops without
an `asm` of their own (section 10).

```js
const M = tk.ir('m')
  .use(tk.frag.cfg, tk.frag.machine)
  .op('li', { attrs: { imm: 'i32' }, asm: 'li {d}, {imm}', eval: (_, { imm }) => imm })
  .op('add', { args: 2, asm: 'add {d}, {0}, {1}', eval: ([a, b]) => (a + b) | 0 });
const mm = M.module();
const inc = mm.fn('inc', ['x'], (b, x) => b.ret(b.add(x, b.li(1))));
tk.std.asm(mm).print();
tk.regs.set(inc.params[0], 'a0').set(inc.values('add')[0], 'a0').set(inc.values('li')[0], 't0');
tk.std.asm(mm).print();
```

```text
inc:
.entry:
  li %1, 1
  add %2, %x, %1
  mv a0, %2
  ret
inc:
.entry:
  li t0, 1
  add a0, a0, t0
  mv a0, a0
  ret
```

### Your own fragments

`tk.fragment(name)` makes a fragment. `.op({ … })` adds members (methods, getters) to values, with `this` the value;
`.builder({ … })` adds methods to builders, with `this` the builder; `.define(ir => …)` runs once on each IR that uses
the fragment, which is how `cfg` adds its ops. `IR.use(fragment)` applies a fragment to every op of the IR, and
`IR.extend(names, x)` applies a fragment, or plain spec fields, to some ops only. Values that exist already see the
new members.

```js
const commutative = tk.fragment('commutative').op({
  canonicalize() {
    if (this.arg(0).is('const') && !this.arg(1).is('const')) this.swapArgs();
  },
});
const cost = tk.fragment('cost').op({
  get cost() {
    return this.spec.cost ?? 1;
  },
});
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

const mod = Mini.module();
mod.fn('sum', ['n'], (b, n) => b.ret(b.forRange(n, [b.const(0)], (b, i, [s]) => [b.add(s, i)])[0]));
mod.run('sum', [10]); // 45

const canon = tk.pass('canon').each(v => 'canonicalize' in v && v.canonicalize());
const tf = mod.fn('t', ['a'], (b, a) => b.ret(b.mul(b.const(5), a))).apply(canon);
const m = tf.values('mul')[0];
String(m); // '%2 = mul %a, %1'
m.cost; // 3
m.history(); // ['created by build', 'canon: args swapped']
```

A builder's methods come in three layers. The builder's own (`at`, `block`, `loc`, …) are at the bottom and cannot be
hidden: an op with one of their names gets no builder method. Each op's method is above them, and the fragments'
builder methods are on top, so a fragment's method replaces an op's method of the same name (this is how
`tk.frag.edges` gives `br` its edges).

## 4. Building functions

A module holds functions. `mod.fn(name, params, body, opts)` defines one: `params` names its parameters (`null` for an
unnamed one), and `body(b, ...params)` builds it with a builder placed in the entry block. `mod.fn(name)` finds a
function again. The options are for importers: `entry` names the entry block, and `ids` gives the parameters' ids.

The builder adds each value at the end of its current block. `b.current` is that block and `b.entry` the entry block;
`b.block(name)` makes a new block without moving there, and `b.at(block)` moves to the end of a block. `b.before(v)`
inserts before a value instead. Otherwise a phi goes after the block's phis and a block parameter after its
parameters, wherever the builder is in the block. `mod.run(name, args, ctx)` runs a function, and passes `ctx` to
every `eval` and `control` lambda.

```js
const mod = Mini.module();
const poke = mod.fn('poke', ['p', 'x'], (b, p, x) => {
  b.store(p, b.add(x, b.const(1)));
  b.ret(b.load(p));
});
poke.print();
const ctx = { mem: [] };
mod.run('poke', [4, 41], ctx); // 42
ctx.mem[4]; // 42
```

```text
fn poke(%p, %x) {
  entry:
    %2 = const 1
    %3 = add %x, %2
    store %p, %3
    %4 = load %p
    ret %4
}
```

The `store` has no `%id =`: its op says `result: false`. A value that defines a result takes the next id, in creation
order from 0, parameters first; `v.named(name)` gives it a name, which prints instead of the id.

A block ends at its terminator, and building past one is an error. Blocks are named `b1`, `b2`, … by default, and a
name already taken gets a `'`:

```js
mod.fn('bad', [], b => {
  b.ret(b.const(1));
  b.const(2); // TkError: block entry already ends with ret: b.at(another block) first
});
const order = mod.fn('order', ['x'], (b, x) => {
  const y = b.mul(x, b.const(2));
  b.before(y).const(1).named('one');
  b.at(b.current).ret(y);
});
order.entry.values().map(String); // ['%1 = const 2', '%one = const 1', '%2 = mul %x, %1', 'ret %2']
order.addBlock().name; // 'b1'
order.addBlock('entry').name; // "entry'"
```

An importer that reads another IR keeps its numbering: `b.id(n)` gives the next value the id `n`. Explicit ids do not
move the counter, `f.nextId`, so an importer that numbers some values should number all of them, or set `f.nextId`
past the largest id it read.

```js
const imp = mod.fn(
  'imported',
  [null],
  (b, p) => {
    const k = b.id(10).const(5);
    b.ret(b.id(11).add(p, k));
  },
  { entry: 'start', ids: [7] },
);
imp.print();
imp.nextId; // 0
```

```text
fn imported(%7) {
  start:
    %10 = const 5
    %11 = add %7, %10
    ret %11
}
```

`b.loc(where, text)` sets the source position of the values built next, and `b.loc(null)` forgets it. A position shows
at the end of a value's trace (section 13).

```js
const located = mod.fn('located', ['x'], (b, x) => {
  b.loc('f.js:1', 'let y = x + 1');
  const y = b.add(x, b.const(1));
  b.loc(null);
  b.ret(y);
});
located.values('add')[0].loc.where; // 'f.js:1'
located.entry.terminator.loc; // null
```

An op with a `format` prints itself:

```js
const Fmt = tk.ir('fmt')
  .use(tk.frag.cfg)
  .op('ld', { args: 1, attrs: { off: 'int' }, format: v => `ld ${v.off}(${v.arg(0).ref})` });
Fmt.module().fn('f', ['p'], (b, p) => b.ret(b.ld(p, 4))).print();
```

```text
fn f(%p) {
  entry:
    %1 = ld 4(%p)
    ret %1
}
```

`f.meta` and `mod.meta` hold whatever a frontend wants to keep about a function or a module (a return count, flags,
globals). They are plain data, and `mod.clone()` copies them.

## 5. Values and the mutations

A value is an instance of an op. What it has:

| Member | What it is |
|---|---|
| `kind`, `op`, `spec`, `ir` | the op's name, the op, its spec, its IR |
| `args`, `arg(i)` | the argument values; `arg(i)` throws for an index out of range |
| `attrs`, and one getter per attribute | the attributes: `v.attrs.value`, or `v.value` |
| `uses` | the values that use this one (a value used twice by one user is listed twice) |
| `block`, `fn` | where it is |
| `id`, `name`, `ref` | its number (`null` without a result), its name, and how it prints as an argument (`%name`, `%id`, or the op name without a result) |
| `hasResult` | whether it defines a result |
| `pure` | no effect, not a terminator, not a phi or block parameter: removable when unused, movable |
| `erased` | whether it has been erased |
| `is(kind, attrs?)` | its op is `kind` (and its attributes match); an unknown `kind` throws |
| `targets`, `incomingBlocks`, `edgeArgc`, `loc` | a terminator's blocks, a phi's predecessor blocks, the argument count of each edge (`tk.frag.edges`), the source position |

```js
const mod = Mini.module();
const f = sum(mod);
const i1 = f.values().find(v => v.name === 'i1');
[i1.kind, i1.ref, i1.id, i1.block.name]; // ['add', '%i1', 6, 'body']
i1.args.map(a => a.ref); // ['%i', '%5']
i1.arg(1).value; // 1
i1.uses.map(u => u.ref); // ['%i']
i1.arg(1).is('const', { value: 1 }); // true
i1.pure; // true
f.entry.terminator.hasResult; // false
i1.is('mull'); // TypeError: is('mull'): mini has no op 'mull': did you mean 'mul'?
```

A pass changes values in place, through a few mutations. Each one records the actor that made it (the pass running,
section 13) and increments the function's `revision` (section 9). Each one but `phi.incoming` also refuses to change a
read-only snapshot (section 12); `incoming` does not check that yet.

| Mutation | What it does |
|---|---|
| a builder call | creates a value |
| `v.replaceWith(x)` | every use of `v` reads `x` instead, then `v` is erased; `x` is a value, or a function `b => value` whose builder is placed before `v`; returns the replacement |
| `v.replaceUses(x)` | every use of `v` reads `x` instead; `v` stays, unused, for a later `dce` |
| `v.erase()` | removes a value nothing uses; it throws while uses remain |
| `fn.eraseAll(values)` | removes a set of values together: every use of each must be another of them; returns the count |
| `v.moveTo(block)` | moves a value to the end of a block of the same function, before its terminator |
| `v.setArg(i, x)` | argument `i` becomes `x` |
| `v.swapArgs()` | swaps the two arguments of a two-argument value |
| `phi.incoming(block, x)` | adds a phi input (`tk.frag.ssa`) |
| `t.setEdge(k, block.to(...args))` | points edge `k` of a terminator at another block, with new arguments (`tk.frag.edges`) |

`replaceWith` also moves a value's name to an unnamed replacement (a name belongs to what is computed), moves the
entries of side tables made with `{ follows: 'replace' }` (section 12), and keeps an expression's root up to date.
`v.named(name)` is not a mutation: it changes no revision.

`replaceWith` with a builder function, as a pass uses it:

```js
const scale = mod.fn('scale', ['x'], (b, x) => b.ret(b.add(b.mul(x, b.const(2)), b.const(0))));
const double = tk.pass('double').each(v => {
  if (v.is('mul') && v.arg(1).is('const', { value: 2 })) v.replaceWith(b => b.add(v.arg(0), v.arg(0)));
});
scale.apply(double).print();
const add = scale.values('add')[0];
add.history(); // ['created by double']
add.origin()[0].history(); // ['created by build', 'double: replaced by %5']
add.erase(); // TkError: cannot erase %5 (add): 1 use remains (%4 (add) in entry): replaceWith(…) first
```

```text
fn scale(%x) {
  entry:
    %1 = const 2
    %5 = add %x, %x
    %3 = const 0
    %4 = add %5, %3
    ret %4
}
```

`replaceUses` leaves the old value in place, which suits a pass that should not disturb the values it walks; `dce`
removes it later:

```js
const g = mod.fn('g', ['x', 'y'], (b, x, y) => b.ret(b.add(b.mul(x, y), b.mul(x, y))));
const [m1, m2] = g.values('mul');
m2.replaceUses(m1);
g.values('mul').length; // 2
m2.history(); // ['created by build', 'user: uses moved to %2']
g.apply(tk.std.dce).print();
```

```text
fn g(%x, %y) {
  entry:
    %2 = mul %x, %y
    %4 = add %2, %2
    ret %4
}
```

`dce` erases one unused value at a time, so it cannot erase values that only use each other, such as a loop's dead
accumulator: a phi and the add that feeds it back. `eraseAll` erases such a set at once:

```js
const h = sum(Mini.module());
const [i, s] = h.block('head').phis;
h.block('exit').terminator.setArg(0, i); // return i instead of s
h.apply(tk.std.dce);
h.values('phi').length; // 2: s and s1 use each other, so neither is unused
const s1 = h.values().find(v => v.name === 's1');
h.eraseAll([i]); // TkError: eraseAll: %i (phi) is used by %4 (lt), which is not erased with it
h.eraseAll([s, s1]); // 2
h.values('phi').length; // 1
h.module.run('sum', [10]); // 10
```

`setArg`, `swapArgs` and `setEdge`:

```js
const k = mod.fn('k', ['a'], (b, a) => b.ret(b.add(b.const(1), a)));
const plus = k.values('add')[0];
plus.swapArgs();
String(plus); // '%2 = add %a, %1'
plus.setArg(1, k.params[0]);
String(plus); // '%2 = add %a, %a'
plus.history(); // ['created by build', 'user: args swapped', 'user: arg 1 set to %a']

const hm = H.module();
const hf = hsum(hm);
const jump = hf.entry.terminator;
String(jump); // 'jump head(%4, %4)'
jump.setEdge(0, hf.block('exit').to(hf.params[0]));
String(jump); // 'jump exit(%n)'
hm.run('sum', [10]); // 10
jump.history(); // ['created by build', 'user: edge 0 set to exit']
```

## 6. Passes

A pass is a name and one body. The body's kind decides how it runs:

| Body | Runs |
|---|---|
| `.each((value, analyses) => …)` | on every value of each function, in order |
| `.run((fn, analyses) => …)` | once per function |
| `.module(module => …)` | once per module, for work across functions; applied to anything else, it throws |
| `.rules(...ruleSets)` | the rules, driven greedily until none fires (section 7) |

`.needs({ name: analysis })` names the analyses the body receives as its last argument; each is computed when the body
first reads it (section 9). `.about(text)` describes the pass. A pass has one body: `.each`, `.run` and `.module`
throw if it has one already (`.rules` replaces it).

`.each` walks the values the function has when the walk starts and skips the ones erased meanwhile, so a value it
creates is not visited in the same walk. Run the pass again, or under `tk.fixpoint` (section 8), to reach those.

A pass applies to a module (`mod.apply(pass)`, each function in turn), to one function (`f.apply(pass)`), or to an
expression (`v.apply(pass)`). The first two return their target; `v.apply` returns the expression's root afterwards.
While a pass runs, every change records its name.

The loop-invariant code motion used in the rest of this guide:

```js
// used in the rest of this guide
const licm = tk.pass('licm')
  .about('move loop-invariant pure values to the preheader')
  .needs({ loops: tk.std.loops })
  .run((f, { loops }) => {
    for (const loop of loops.innermostFirst())
      if (loop.preheader)
        for (const v of loop.values())
          if (v.pure && v.args.every(a => !loop.contains(a))) v.moveTo(loop.preheader);
  });
```

```js
const mod = Mini.module();
const f = sum(mod);
f.apply(licm);
f.block('entry').values().map(String); // ['%1 = const 0', '%5 = const 1', 'br head']
mod.run('sum', [10]); // 45
f.values('const')[1].history(); // ['created by build', 'licm: moved to entry']
```

An `.each` pass, and a `.module` pass:

```js
const addZero = tk.pass('add-zero').each(v => {
  if (v.is('add') && v.arg(1).is('const', { value: 0 })) v.replaceWith(v.arg(0));
});
const g = mod.fn('g', ['a'], (b, a) => b.ret(b.add(a, b.const(0))));
g.apply(addZero).apply(tk.std.dce).print();

const dropScratch = tk.pass('drop-scratch').module(m => {
  for (const fn of m.fns) if (fn.name.startsWith('_')) m.remove(fn.name);
});
mod.fn('_tmp', [], b => b.ret(b.const(0)));
mod.apply(dropScratch).fns.map(fn => fn.name); // ['sum', 'g']
g.apply(dropScratch); // TypeError: pass drop-scratch works on a module, not on a Fn
tk.pass('empty').applyTo(mod); // TkError: pass empty has no body: give it .each(…), .run(…), .module(…) or .rules(…)
```

```text
fn g(%a) {
  entry:
    ret %a
}
```

## 7. Rewrite rules

A rule set holds rewrite rules over one IR: `tk.rules(name, IR)`, then for each rule `.rule(name)`,
`.match(pattern)`, optionally `.when(condition)`, and `.to(replacement)`. Rule names are unique within a set.

The pattern language:

- `op(p, …)` matches a value of that op whose arguments match the sub-patterns; the count must be the op's;
- a bare op name matches any value of that op, whatever its arguments;
- a bare other name binds any value; the same name twice must be the same value, and `_` matches anything;
- `op k`, for an op with exactly one attribute, matches a value whose attribute equals the number `k` (decimal or
  `0x` hex, possibly negative), and `op c` binds the attribute to the name `c`.

The pattern is parsed against the IR when the rule is defined, so a misspelled op fails there. The condition and the
replacement receive the bindings, an object whose properties are the pattern's names; reading another name throws,
in both check modes. `.to((bindings, b) => value)` returns the replacement: a bound value, or a value built with `b`,
a builder placed before the matched value. Returning nothing, `null` or the matched value itself means no change.

The peephole rules used in the rest of this guide:

```js
// used in the rest of this guide
const isPow2 = c => c > 0 && (c & (c - 1)) === 0;
const peep = tk.rules('peephole', Mini)
  .rule('add-zero').match('add(x, const 0)').to(({ x }) => x)
  .rule('mul-one').match('mul(x, const 1)').to(({ x }) => x)
  .rule('mul-pow2').match('mul(x, const c)').when(({ c }) => isPow2(c))
    .to(({ x, c }, b) => b.shl(x, b.const(Math.log2(c))))
  .rule('const-right').match('add(const c, x)').when(({ x }) => !x.is('const'))
    .to(({ c, x }, b) => b.add(x, b.const(c)));
const peephole = tk.pass('peephole').rules(peep);
```

A rule set is a value: `names` lists its rules, `without(...names)` and `with(...sets)` make new sets.

```js
peep.names; // ['add-zero', 'mul-one', 'mul-pow2', 'const-right']
peep.without('mul-pow2').names; // ['add-zero', 'mul-one', 'const-right']

const mod = Mini.module();
const g = mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
g.apply(peephole).apply(tk.std.dce).print();
```

```text
fn g(%a) {
  entry:
    %5 = const 3
    %6 = shl %a, %5
    ret %6
}
```

A repeated name, a hex literal and `_`:

```js
const more = tk.rules('more', Mini)
  .rule('double').match('add(x, x)').to(({ x }, b) => b.shl(x, b.const(1)))
  .rule('times-16').match('mul(x, const 0x10)').to(({ x }, b) => b.shl(x, b.const(4)))
  .rule('times-0').match('mul(_, const 0)').to((_, b) => b.const(0));
peep.with(more).names; // ['add-zero', 'mul-one', 'mul-pow2', 'const-right', 'double', 'times-16', 'times-0']
const h = mod.fn('h', ['a', 'c'], (b, a, c) => b.ret(b.add(b.add(a, a), b.mul(c, b.const(0)))));
h.apply(tk.pass('more').rules(more, peep)).apply(tk.std.dce).print();
```

```text
fn h(%a, %c) {
  entry:
    %6 = const 1
    %7 = shl %a, %6
    ret %7
}
```

The driver, `tk.pass(name).rules(...sets)`, works in rounds. In a round it visits every value in order and fires the
first rule, in the order of the sets and of their rules, that matches it and whose condition holds; the replacement
then replaces the value. It stops after a round in which no rule fired. Rules that never settle, such as
commutativity, would run forever; the driver stops after 10,000 firings in one function:

```js
const algebra = tk.rules('algebra', Mini).rule('add-comm').match('add(x, y)').to(({ x, y }, b) => b.add(y, x));
sum(Mini.module()).apply(tk.pass('greedy').rules(algebra)); // TkError: greedy: the rules fired 10000 times in sum (the last was add-comm): they may not terminate
```

Mistakes in rules:

```js
tk.rules('oops', Mini).rule('r').match('add(x, cnst 0)'); // TkError: pattern 'add(x, cnst 0)': mini has no op 'cnst': did you mean 'const'?
tk.rules('oops', Mini).rule('r').match('add(x)'); // TkError: pattern 'add(x)': add takes 2 args, the pattern gives 1
tk.rules('oops', Mini).rule('r').match('x'); // TkError: rule r: the pattern 'x' must start with an op
const bad = tk.rules('bad', Mini).rule('r').match('add(x, const 0)').to(({ y }) => y);
const z = mod.fn('z', ['a'], (b, a) => b.ret(b.add(a, b.const(0))));
z.apply(tk.pass('p').rules(bad)); // TkError: rule r: no binding 'y' (the pattern binds: x)
```

## 8. Combining passes

Anything with an `applyTo(target)` method is a pass to the toolkit: passes, the standard passes, and what the
combinators return. The combinators:

| Combinator | Applies |
|---|---|
| `tk.seq(...passes)` | the passes in order |
| `tk.fixpoint(pass, { max })` | the pass again until the target's revision stops changing; after `max` rounds (default 100), it throws |
| `tk.when(fn => bool, pass)` | the pass to the functions the predicate accepts |
| `tk.choose(alternatives, cost)` | each alternative to its own clone of a module, then keeps the clone with the lowest `cost(module)` |

A combined pass has a `name` that says what it is made of. A check is a pass like any other, placed where you want it:

```js
const O1 = tk.seq(tk.std.fold, peephole, tk.std.dce);
const O2 = tk.seq(tk.fixpoint(O1), licm, O1);
const Os = tk.seq(tk.when(f => f.size < 40, O2), tk.std.verifySSA);
O2.name; // 'seq(fixpoint(seq(fold, peephole, dce)), licm, seq(fold, peephole, dce))'

const mod = Mini.module();
sum(mod);
mod.fn('k', [], b => b.ret(b.mul(b.add(b.const(2), b.const(3)), b.const(4))));
mod.apply(Os);
mod.fn('k').print();

const flip = tk.pass('flip').each(v => v.is('add') && v.swapArgs());
mod.apply(tk.fixpoint(flip, { max: 5 })); // TkError: fixpoint(flip) still changes the module after 5 rounds
```

```text
fn k() {
  entry:
    %6 = const 20
    ret %6
}
```

`tk.choose` works on a module. Each alternative runs on a clone; the module adopts the functions of the cheapest
clone (the first, on a tie), and `mod.choices` records each choice. Here the cost counts a value inside a loop as 10:

```js
const weighted = m =>
  m.fns.reduce((n, f) => {
    const loops = f.get(tk.std.loops);
    return n + f.values().reduce((c, v) => c + 10 ** loops.depthOf(v.block), 0);
  }, 0);
const m2 = Mini.module();
sum(m2);
m2.apply(tk.choose([O1, O2], weighted));
m2.choices[0].costs.map(c => c.cost); // [83, 74]
m2.choices[0].picked === O2.name; // true
m2.fn('sum').block('entry').values().map(String); // ['%1 = const 0', '%5 = const 1', 'br head']
m2.snapshot().apply(tk.choose([O1, O2], weighted)); // TkError: snapshot r21 is read-only: .clone() gives an editable copy
```

A combinator of your own is an object with a `name` and an `applyTo(target)` that returns the target:

```js
const sized = p => ({
  name: `sized(${p.name})`,
  applyTo(target) {
    const before = target.size;
    p.applyTo(target);
    console.log(`${p.name}: ${before} -> ${target.size} values`);
    return target;
  },
});
const m3 = Mini.module();
m3.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
m3.apply(tk.seq(sized(peephole), sized(tk.std.dce)));
```

```text
peephole: 5 -> 5 values
dce: 5 -> 3 values
```

## 9. Analyses and the revision cache

An analysis is a named function of a function: `tk.analysis(name, fn => result, { on })`. A plain function works too;
its JavaScript name names it. `f.get(analysis)` computes the result on the first call and returns the cached result
until the function changes.

Changes are counted, not declared. Every mutation increments `f.revision`. Adding a block, and any mutation of a
terminator, also increments `f.cfgRevision`. An analysis made with `{ on: 'cfg' }` (a plain function: with a property
`on = 'cfg'`) depends only on the control flow, so it is recomputed only when `cfgRevision` moves; others are
recomputed when `revision` moves. `tk.std.dominators` and `tk.std.loops` are `on: 'cfg'`. No pass has to say which
analyses it preserves.

Liveness is not in the library; the dataflow solver is (section 11), and liveness is configured from it:

```js
const liveness = tk.analysis('liveness', fn =>
  tk.std.dataflow(fn, {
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
  }),
);
const mod = Mini.module();
const f = sum(mod);
const live = f.get(liveness);
f.get(liveness) === live; // true: cached for this revision
[...live.in(f.block('body'))].map(v => v.ref).sort(); // ['%1', '%i', '%n', '%s']

[f.revision, f.cfgRevision]; // [20, 8]
const loops = f.get(tk.std.loops);
f.apply(licm);
[f.revision, f.cfgRevision]; // [21, 8]
f.get(tk.std.loops) === loops; // true: licm did not change the control flow
f.get(liveness) === live; // false: recomputed for revision 21
```

The results of the library's analyses are plain objects; destructure what you need:

```js
const { dominates, idomOf } = f.get(tk.std.dominators);
dominates(f.entry, f.block('exit')); // true
idomOf(f.block('exit')).name; // 'head'
const blockCount = fn => fn.blocks.length;
blockCount.on = 'cfg';
f.get(blockCount); // 4
```

A result read after its function changed answers from stale data, unless checks are on: then reading it, or calling
one of its methods, throws and says to call `get` again (section 15). In a pass, ask for analyses with `.needs` and
read them from the body's last argument, as `licm` does; each is computed on its first read.

## 10. Lowering to a machine IR

A machine IR is an IR like any other, with `tk.frag.machine` and an `asm` template on each op. Its ops have `eval`
lambdas too, so the lowered program runs.

`tk.lower(from, to, name)` makes a lowering: a table with one case per source op, `.op(kind, (v, b, args, blocks) =>
value)`. A case gets the source value, a builder of the target IR placed in the matching block, the source arguments
already lowered, and a `Map` from source blocks to target blocks. It returns the target value that stands for `v`, or
nothing for an op without a result. Blocks (with their names), parameters, phis (when the target IR has phis and the
lowering has no `phi` case) and the `cfg` terminators `br`, `cbr` and `ret` (when the target has them and the lowering
has no case) carry over by themselves. Blocks are lowered in reverse postorder; a value used before it is lowered, in
that order, is an error.

`lowering.run(module)` returns a new module of the target IR. Every value a case builds records the source value as
its origin, and the value a case returns takes the source value's name; the actor of every change is the lowering's
name. A lowering is not a pass:
`mod.apply(lowering)` throws.

The instruction selection used in the rest of this guide:

```js
// used in the rest of this guide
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
```

```js
const mod = Mini.module();
sum(mod);
const rv = select.run(mod).apply(tk.std.dce);
rv.run('sum', [10]); // 45
tk.std.asm(rv).print();
String(rv.fn('sum').values('addi')[0].origin()[0]); // '%i1 = add %i, %5'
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

The `li` that stood for `const 1` is gone: `addi` took the constant as an immediate, and `dce` erased the unused
`li`. An op without a case is an error that says how many values need one:

```js
mod.fn('m', ['a'], (b, a) => b.ret(b.mul(a, a)));
select.run(mod); // TkError: select has no case for mini op 'mul' (1 value in m): add .op('mul', …)
mod.apply(select); // TypeError: select makes a new rv32 module: call .run(module), not apply
```

`tk.std.asm(module)` prints a machine IR's assembly. An op's template is its `asm`, else the IR's `machine.asm` entry
for its kind; an array makes several lines. In a template, `{d}` is the value's register, `{0}`, `{1}`, … its
arguments' registers, `{t0}`, `{t1}`, … its target blocks (as `.name`), and `{name}` an attribute. A phi prints as a
comment. The result's `lines` are `{ text, value }`; `find(regex)` returns the first matching line's number (from 1,
or 0 when none matches), and `line(n)` returns that line with a `trace()` back to the source (section 13).

## 11. The standard library

### Passes: `fold`, `dce`, `verifySSA`

`tk.std.fold` evaluates, with its `eval` lambda, each pure value whose arguments are all constants, and replaces it
with a constant. The constant op is the IR's op named `const`, or the one declared `constant: true`; it must take no
arguments and have one attribute. A result the constant's attribute type does not accept is left alone.

```js
const K = tk.ir('k')
  .op('num', { attrs: { n: 'int' }, constant: true, eval: (_, { n }) => n })
  .op('neg', { args: 1, eval: ([x]) => -x })
  .op('half', { args: 1, eval: ([x]) => x / 2 });
const kb = K.builder();
String(kb.neg(kb.neg(kb.num(5))).apply(tk.std.fold)); // 'num 5'
const hb = K.builder();
String(hb.half(hb.num(7)).apply(tk.std.fold)); // 'half(num 7)'
```

`3.5` is not an `int`, so `half(num 7)` stays.

`tk.std.dce` erases pure values and phis that nothing uses, until none is left. An expression's root counts as used.
Values that only use each other stay; `fn.eraseAll` removes them (section 5).

`tk.std.verifySSA` throws unless the function is well-formed SSA: every block ends with a terminator and has no other;
phis come first and have one input per predecessor; use lists agree with arguments; no value uses an erased one; and
every definition dominates its uses. It lists every problem it finds:

```js
const mod = Mini.module();
const f = sum(mod);
f.apply(tk.std.verifySSA); // a well-formed function passes
f.values().find(v => v.name === 'i1').moveTo(f.entry);
try {
  f.apply(tk.std.verifySSA);
} catch (e) {
  console.log(e.message);
}
```

```text
verify-ssa: sum: 2 problems
  %i1 (add) in entry uses %i, which does not dominate it
  %i1 (add) in entry uses %5, which does not dominate it
```

### Graph algorithms

The graph algorithms take a function (its blocks), or any graph described as a view: `tk.view.graph({ nodes, succ,
entry })`, where `succ(node)` returns a node's successors and `entry` defaults to the first node. A function's own
view is `f.graph`.

- `tk.std.depthFirst(view)`: `{ postorder, rpo, retreating }`, the orders of a depth-first walk from the entry and
  the edges `{ from, to }` that go back to a node on the walk's stack.
- `tk.std.dominators(view, { root })`: `{ idom, rpo, dominates(a, b), children(n), idomOf(n) }`, by the
  Cooper-Harvey-Kennedy algorithm. `idom` is a `Map`; the entry is its own immediate dominator there, and `idomOf`
  returns `null` for it.
- `tk.std.loops(view)`: natural loops, one per header: `{ all, innermostFirst(), of(block), depthOf(block) }`. A loop
  has `header`, `latches`, `body`, `exits`, `preheader` (the single outside predecessor, if it has only one successor;
  else `null`), `depth`, `contains(blockOrValue)`, and, for a function, `values()`.
- `tk.std.scc(view)`: the strongly connected components (Tarjan), each after every component it reaches: callees
  before callers.

```js
const calls = tk.view.graph({
  nodes: ['main', 'a', 'b', 'c'],
  succ: n => ({ main: ['a'], a: ['b'], b: ['a', 'c'], c: [] })[n],
});
tk.std.scc(calls); // [['c'], ['a', 'b'], ['main']]
tk.std.dominators(calls).dominates('a', 'c'); // true
tk.std.depthFirst(calls).rpo; // ['main', 'a', 'b', 'c']
tk.std.depthFirst(calls).retreating.map(e => `${e.from} -> ${e.to}`); // ['b -> a']

const [loop] = f.get(tk.std.loops).all;
[loop.header.name, loop.preheader.name, loop.depth]; // ['head', 'entry', 1]
loop.body.map(b => b.name); // ['head', 'body']
loop.exits.map(b => b.name); // ['exit']
```

### Dataflow

`tk.std.dataflow(view, problem)` solves a monotone dataflow problem with a worklist, and returns `{ in(node),
out(node), iterations }`. The problem gives:

| Field | Meaning |
|---|---|
| `dir` | `'forward'` (default) or `'backward'` |
| `bottom()`, `join(a, b)`, `equal(a, b)` | the lattice; spread one of `tk.lattice`'s |
| `transfer(node, x)` | a node's effect: from its in-value to its out-value (forward), or out to in (backward) |
| `boundary` | the value at the entry (forward) or at nodes without successors (backward); default `bottom()` |
| `widen(old, new, node)` | applied at loop heads, for lattices with infinite chains |
| `max` | visits before it gives up and throws; default 100,000 |

`tk.lattice.sets` is the lattice of sets under union. `tk.lattice.constants` maps names to constants: a name known to
have two different values maps to `tk.lattice.TOP`.

```js
const facts = { entry: [['x', 1]], left: [['y', 2]], right: [['y', 3]], join: [] };
const diamond = tk.view.graph({
  nodes: Object.keys(facts),
  succ: n => ({ entry: ['left', 'right'], left: ['join'], right: ['join'], join: [] })[n],
});
const cp = tk.std.dataflow(diamond, {
  ...tk.lattice.constants,
  transfer: (n, known) => new Map([...known, ...facts[n]]),
});
cp.in('join').get('x'); // 1
cp.in('join').get('y') === tk.lattice.TOP; // true: 2 on one path, 3 on the other

const reach = tk.std.dataflow(calls, { ...tk.lattice.sets, transfer: (n, seen) => new Set([...seen, n]) });
[...reach.out('c')]; // ['main', 'a', 'b', 'c']
```

### Assembly: `asm`

`tk.std.asm` is described in section 10.

## 12. Modules, snapshots, diffs and side tables

A module holds functions by name: `mod.fn(name)`, `mod.fns`, `mod.remove(name)`, and `mod.size`, the number of values
in all of them. It also keeps a log of every change, `mod.log`, whose entries are `{ fn, by, what, value }`, and a
`revision` that every change increments.

`mod.clone()` makes an editable copy. Each value of the copy has the value it copies as its origin, and traces treat
the two as one (section 13); side tables and `meta` are copied too. `mod.snapshot()` makes a read-only copy, labelled
`r` and the module's revision, and `mod.diff(snapshot)` reports what happened since, by function and by actor:

```js
const mod = Mini.module();
sum(mod);
mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
const before = mod.snapshot();
mod.apply(tk.seq(peephole, licm, tk.std.dce));
mod.diff(before).print();
before.label; // 'r27'
before.fn('g').values()[0].erase(); // TkError: snapshot r27 is read-only: .clone() gives an editable copy
mod.log[mod.log.length - 1].what; // 'erase'
```

```text
sum  11 -> 11 values
  licm: move 1
g  5 -> 3 values
  peephole: mul-pow2: create 2, replace 1
  peephole: add-zero: replace 1
  dce: erase 2
```

`diff` returns `{ events, toString(), print() }`; `events` are the log entries since the snapshot. Only a snapshot of
the module itself can be compared against.

A side table attaches data to values without changing the IR: `tk.attr(name)` makes one, with `set(v, x)` (which
returns the table), `get(v)`, `has(v)` and `delete(v)`. With `{ follows: 'replace' }`, an entry follows its value to
the value that replaces it through `replaceWith`, unless the replacement has an entry of its own. Clones copy every
side table's entries to the copied values.

```js
const home = tk.attr('home', { follows: 'replace' });
const note = tk.attr('note');
const g = mod.fn('g');
const shl = g.values('shl')[0];
home.set(shl, 'stack+8');
note.set(shl, 'from x * 8');
const w = shl.replaceWith(b => b.mul(shl.arg(0), b.const(8)));
home.get(w); // 'stack+8'
note.has(w); // false: note does not follow
home.get(mod.clone().fn('g').values('mul')[0]); // 'stack+8': a clone copies the entries
```

`mod.meta` and `f.meta` are for a frontend's own data; a clone deep-copies them:

```js
mod.meta.target = 'rv32';
const copy = mod.clone();
copy.meta.target; // 'rv32'
copy.fn('g').values('mul')[0].origin()[0] === mod.fn('g').values('mul')[0]; // true
```

## 13. Provenance and traces

Nobody writes provenance: every mutation records the actor running at the time.

| Actor | When |
|---|---|
| `build` | inside the body of `mod.fn(name, params, body)` |
| a pass's name | while the pass runs |
| `pass: rule` | while a rule of a rule set fires, as `peephole: const-right` |
| a lowering's name | while the lowering runs |
| `choose` | when `tk.choose` adopts the cheapest clone |
| `user` | anywhere else |

Three records follow from that:

- `v.history()`: what happened to the value, oldest first: `created by build`, `peephole: mul-pow2: replaced by %6`,
  `licm: moved to entry`, `user: arg 1 set to %a`, and so on.
- `v.origin()`: the values it was made from. A replacement built in `replaceWith` or by a rule has the replaced value;
  a lowered value has its source value; a cloned value has the value it copies. A value built by a frontend has none,
  but may have a source position, `v.loc`, from `b.loc(where, text)`.
- `v.trace()`: the chain of origins, newest first, one row per value: its IR, how it prints, and who made it. A value
  and its clones are one row, and building or being replaced is not shown, as the row above already says it. The chain
  ends with the source position. It returns `{ rows, toString(), print() }`.

The frontend used in the rest of this guide builds `sum` with source positions, as a parser would:

```js
// used in the rest of this guide
const O2 = tk.seq(tk.fixpoint(tk.seq(tk.std.fold, peephole, tk.std.dce)), licm);

/** a frontend: builder calls with source positions; a parser's tree would be walked the same way */
const frontend = step => {
  const mod = Mini.module();
  mod.fn('sum', ['n'], (b, n) => {
    const entry = b.current, head = b.block('head'), body = b.block('body'), exit = b.block('exit');
    const zero = b.loc('sum.js:2', 'let s = 0, i = 0').const(0);
    b.br(head).at(head);
    const i = b.phi().named('i'), s = b.phi().named('s');
    b.loc('sum.js:3', 'i < n').cbr(b.lt(i, n), body, exit).at(body);
    const s1 = b.loc('sum.js:4', 's = s + i').add(s, i).named('s1');
    const i1 = b.loc('sum.js:5', `i = i + ${step}`).add(b.const(step), i).named('i1');
    b.br(head).at(exit).loc('sum.js:7', 'return s').ret(s);
    i.incoming(entry, zero).incoming(body, i1);
    s.incoming(entry, zero).incoming(body, s1);
  });
  return mod;
};
```

```js
const mini = frontend(1);
const opt = mini.clone().apply(O2);
const rv = select.run(opt).apply(tk.std.dce);
const i1 = rv.fn('sum').values().find(v => v.name === 'i1');
i1.trace().print();
i1.history(); // ['created by select']
opt.fn('sum').values().find(v => v.name === 'i1').history(); // ['created by peephole: const-right']
```

```text
rv32    %i1 = addi %i, 1   select
mini    %i1 = add %i, %8   peephole: const-right
mini    %i1 = add %6, %i
source  i = i + 1          sum.js:5
```

Read from the bottom up: line 5 of the source became `add %6, %i`, with the constant on the left as written; the rule
`const-right` rebuilt it as `add %i, %8`, and `licm` moved the new constant to the entry block; instruction selection
turned it into `addi`, with the constant as an immediate. The name `i1` followed the value through each replacement.

A line of assembly traces the same way:

```js
const asm = tk.std.asm(rv);
asm.line(asm.find(/addi/)).trace().print();
```

```text
asm      13  addi %i1, %i, 1
rv32    %i1 = addi %i, 1       select
mini    %i1 = add %i, %8       peephole: const-right
mini    %i1 = add %6, %i
source  i = i + 1              sum.js:5
```

## 14. The stage graph

A stage graph names each stage of a compiler and the stages it depends on: `tk.graph(name)`, then
`.node(name, deps, f)`, where `f` receives the values of `deps` in order (`.node(name, f)` for a stage without
dependencies). `get(name)` computes whatever is missing and caches it. A stage is computed again only when a stage it
depends on has a new value: `set(name, value)` gives a stage a value of its own, and `invalidate(name)` forgets a
stage's value, including a set one, so it is computed again when read. `runs(name)` counts how often a stage has been
computed, and `names` lists the stages.

```js
const build = tk.graph('mini -> rv32')
  .node('step', () => 1)
  .node('mini', ['step'], step => frontend(step))
  .node('opt', ['mini'], m => m.clone().apply(O2))
  .node('rv', ['opt'], m => select.run(m).apply(tk.std.dce))
  .node('asm', ['rv'], m => tk.std.asm(m));

build.get('opt').run('sum', [10]); // 45
build.get('rv').run('sum', [10]); // 45
build.get('asm').find(/addi/); // 13
build.get('asm') === build.get('asm'); // true: cached
build.runs('opt'); // 1
build.set('step', 2);
build.get('rv').run('sum', [10]); // 20
build.runs('opt'); // 2
build.runs('asm'); // 1: not read since
build.invalidate('step');
build.get('rv').run('sum', [10]); // 45
build.names; // ['step', 'mini', 'opt', 'rv', 'asm']
```

A dependency must exist when a stage names it, and a name read must exist:

```js
build.get('rv2'); // TypeError: stage graph mini -> rv32 has no node 'rv2': did you mean 'rv'?
tk.graph('g').node('a', ['b'], b => b); // TypeError: stage graph g has no node 'b' (a dependency of a)
tk.graph('c').node('a', () => 1).node('b', ['a'], a => a).node('a', ['b'], b => b).get('a'); // TkError: stage graph c: a cycle a -> b -> a
```

## 15. The checks mode

The toolkit can check its own use. With checks on:

- its objects are proxies that turn a misspelled or missing member into an error naming what exists and the closest
  match, instead of `undefined` three calls later;
- an analysis result throws once its function has changed, whether a member is read or a method taken out of it
  earlier is called;
- a pass that reads an analysis it did not ask for in `.needs` gets an error.

Checks never change what a pass computes, only how early a mistake throws. They are off by default, because a proxy
runs on every property read: measured on the toolkit's own benchmark, they make passes that read many properties 3
to 9 times slower under node and 2 to 4 times slower under QuickJS
(`ttmp/2026/12/04/IRWB-143--*/scripts/02-checks-cost.bench.mjs`).

Some validation runs in both modes, because it runs once per creation or definition rather than on every read: the
arguments and attributes of each new value, op and attribute definitions, rule patterns and their bindings, and
lowering cases.

Turn checks on to write or debug passes, and in tests, in one of three ways:

- `TK_CHECKS=1` in the environment (any value but `0`, `false` or empty turns them on);
- `globalThis.TK_CHECKS = true` before the toolkit loads, where there is no environment (QuickJS);
- `tk.checks(true)` in the program, before the objects to be checked are made.

An object keeps the mode it was made in: `tk.checks(true)` covers the IRs, modules, values, builders and passes made
after it. `tk`, `tk.std` and `tk.frag` are made when the toolkit loads, so only the first two ways cover them.
`tk.checks()` says whether checks are on.

```js
tk.checks(true);
const C = tk.ir('c')
  .use(tk.frag.cfg)
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 });
const mod = C.module();
const f = mod.fn('f', ['x'], (b, x) => {
  b.ad(x, x); // TypeError: c has no op 'ad': did you mean 'add'? (ops: br, cbr, ret, const, add)
  b.ret(b.add(x, b.const(1)));
});
f.values('add')[0].agrs; // TypeError: c value %2 (add) has no 'agrs': did you mean 'args'?
f.blcoks; // TypeError: function f has no 'blcoks': did you mean 'blocks'?

mod.apply(tk.pass('p').run((fn, { loops }) => loops)); // TkError: pass p did not ask for 'loops': add it to .needs({ … }) (it needs: nothing)

const { dominates } = f.get(tk.std.dominators);
f.addBlock('extra');
dominates(f.entry, f.entry); // TkError: dominators of f is from revision 2, and f is now at revision 3: call f.get(dominators) again
tk.checks(false);
```

Without checks, `b.ad(x, x)` is JavaScript's own `TypeError` (`b.ad is not a function`), `.agrs` and `.blcoks` are
`undefined`, an analysis not asked for is `undefined`, and a stale result answers from old data.

Tests should pass in both modes: `npm test` runs the suite twice, with checks off and with `TK_CHECKS=1`. A test that
asserts a check's error branches on `tk.checks()`:

```js
const tb = tk.ir('t').op('add', { args: 2 }).builder();
let message;
try {
  tb.ad();
} catch (e) {
  message = e.message;
}
const expected = tk.checks() ? "t has no op 'ad': did you mean 'add'? (ops: add)" : 'tb.ad is not a function';
console.log(message === expected);
```

```text
true
```

## 16. Running under QuickJS

The toolkit also runs under QuickJS, the JavaScript engine of the ESP32-P4 board that gb-riscv32 compiles for. It
uses nothing beyond what that QuickJS has: in particular, the toolkit and its tests do not use `structuredClone` or
`Array.prototype.at`, which it lacks, and nor should code meant to run there.

`ttmp/2026/12/04/IRWB-143--*/scripts/01-quickjs-check.mjs` runs the test files under QuickJS. Run it from the
repository root:

```sh
QJS_STACK=57344 QJS=/home/manuel/code/wesen/2026-12-04--gb-riscv32/.claude/worktrees/agent-a82d0f832c2bb2eb4/build/qjs/qjs-run \
  node ttmp/2026/12/04/IRWB-143--*/scripts/01-quickjs-check.mjs [test files…]
```

- `QJS` is the host QuickJS runner built by gb-riscv32 (`build/qjs/qjs-run`, from GBRV-004's
  `scripts/10-qjs-runner.c`); the path above is the development machine's.
- `QJS_STACK` is the runner's limit on the JavaScript stack, in bytes (default 1 MiB); 57344 is the P4's 56 KB.
- Without arguments the script runs `toolkit/test/*.test.mjs`; with arguments, the files named.
- The runner evaluates plain scripts only, so the script bundles each file with the toolkit's modules: every module
  becomes a function scope that returns its exports. It understands one-line `import { … } from '…'` and
  `import x from '…'`, and `export const|let|function|class` and `export { … }`. `node:test` and
  `node:assert/strict` are replaced by small shims (`test`; `equal`, `deepEqual`, `ok`, `match`, `throws`); any other
  package import is an error.
- Each file runs twice, with checks off and with `globalThis.TK_CHECKS = true` at the top of the bundle. Each run
  prints a line per test and a summary `passed N, failed M`; the script exits 1 unless every run ends with
  `failed 0`.
- The bundles are written to `$OUT`, or to a new temporary directory, and their paths are printed.

## 17. Reference

Every public function, member and option, by object. "Throws" names the errors raised in both check modes.

### `tk`

| Member | Signature | Returns |
|---|---|---|
| `tk.ir` | `(name)` | a new IR, with the built-in op `param` |
| `tk.fragment` | `(name)` | a new fragment |
| `tk.frag` | `{ cfg, ssa, edges, machine }` | the built-in fragments |
| `tk.rules` | `(name, IR)` | a new rule set over the IR's ops; throws unless the second argument is an IR |
| `tk.pass` | `(name)` | a new pass, without a body |
| `tk.analysis` | `(name, compute, { on: 'all' \| 'cfg' })` | an analysis; `on` defaults to `'all'`; throws unless `compute` is a function |
| `tk.seq` | `(...passes)` | a pass that applies them in order |
| `tk.fixpoint` | `(pass, { max: 100 })` | a pass that repeats `pass` until the target's revision stops changing |
| `tk.when` | `(fn => bool, pass)` | a pass that applies `pass` to the functions the predicate accepts |
| `tk.choose` | `(alternatives, module => cost)` | a pass, for modules only, that keeps the cheapest alternative |
| `tk.lower` | `(from, to, name)` | a new lowering between two IRs; `name` defaults to `'<from>-><to>'` |
| `tk.attr` | `(name, { follows: 'replace' })` | a new side table; `follows` is `'replace'` or absent |
| `tk.graph` | `(name)` | a new stage graph |
| `tk.view.graph` | `({ nodes, succ, entry })` | a graph view for `tk.std`; `entry` defaults to `nodes[0]` |
| `tk.std` | | `fold`, `dce`, `verifySSA`, `depthFirst`, `dominators`, `loops`, `scc`, `dataflow`, `asm` |
| `tk.lattice` | | `sets`, `constants`, `TOP` |
| `tk.regs` | `WeakMap` | value to physical register name, read by `v.reg` and `tk.std.asm` |
| `tk.checks` | `(on?)` | whether checks are on; with an argument, sets the mode for objects made from then on |
| `tk.TkError` | class | the toolkit's error class (also exported as `TkError`) |

### IR (`tk.ir(name)`)

| Member | What it does |
|---|---|
| `op(name, spec)` | adds an op (spec fields in section 2); returns the IR. Throws for a name that is not an identifier, a name defined already, an `args` that is not a count or `'*'`, an unknown attribute type, an attribute that would hide a value member, an `eval` that is not a function |
| `use(...fragments)` | applies fragments (each once); returns the IR |
| `extend(names, fragmentOrFields)` | applies a fragment, or plain spec fields, to the named ops (a name or an array); returns the IR |
| `builder()` | a builder of free expressions |
| `module()` | a new, empty module |
| `eval(value, ctx = {})` | evaluates an expression with the ops' `eval` lambdas |
| `opNames` | the op names, without `param` |
| `opNamed(name)` | the op; throws for an unknown name, with a "did you mean" |
| `name`, `ops`, `fragments` | the name, a `Map` of the ops, the fragments used |
| `hasBlocks`, `machine`, `constOp` | set by `cfg` or `edges`; set by `machine` (`{ asm: { kind: template } }`); the op `fold` builds |

An op (`v.op`, `IR.ops.get(name)`) has `name`, `ir`, `spec`, `args` (the count or `'*'`), `attrs`, `attrNames`,
`terminator`, and `hasResult(attrs)`.

### Builder (`IR.builder()`, the `b` of `mod.fn`, of `replaceWith` and of `.to`)

| Member | What it does |
|---|---|
| one method per op | `b.kind(...argValues, ...attrs)` or `b.kind(...argValues, { attr: value })`: creates a value. Throws for a wrong argument count, an unknown, missing or ill-typed attribute, an argument from another IR, function or builder, or an erased argument |
| `current`, `entry` | the block being built; the function's entry block |
| `block(name?)` | a new block (default name `b<n>`; a taken name gets `'`); the builder does not move |
| `at(block)` | continue at the end of a block of the same function; returns the builder |
| `before(value)` | insert before a value; returns the builder |
| `id(n)` | the next value with a result takes the id `n`; returns the builder |
| `loc(where, text = '')`, `loc(null)` | the source position of the values built next, or none; returns the builder |
| `fn`, `ir` | the function (an expression graph for `IR.builder()`), the IR |
| `br(block)`, `cbr(cond, then, else)`, `ret(value)` | `tk.frag.cfg`'s terminators; return the builder |
| `phi()` | `tk.frag.ssa`: a phi at the start of the current block |
| `params(block, n, { ids })` | `tk.frag.edges`: `n` new parameters of a block |
| `jump(edge)`, `br(cond, then, else, hint?)`, `switch(x, [[k, edge], …], dflt)`, `ret(...values)`, `trap()` | `tk.frag.edges`'s terminators, with edges `block.to(...args)`; return the builder |

### Module (`IR.module()`)

| Member | What it does |
|---|---|
| `fn(name)` | the function; throws for an unknown name, with a "did you mean" |
| `fn(name, params, body, { entry, ids })` | defines a function (section 4); throws if the IR has no blocks or the name is taken |
| `fns`, `size` | the functions, in definition order; the number of values in all of them |
| `apply(pass)` | applies a pass; returns the module |
| `run(name, args = [], ctx = {})` | runs a function with the ops' `eval` and `control` lambdas and returns its result; `ctx.fuel` (default 10,000,000) bounds the values evaluated |
| `clone()` | an editable copy (section 12) |
| `snapshot()` | a read-only copy, labelled `r<revision>` |
| `diff(snapshot)` | `{ events, toString(), print() }`: the changes since a snapshot of this module |
| `remove(name)` | removes a function; returns the module |
| `adopt(other)` | takes another module's functions (what `tk.choose` does) |
| `ir`, `revision`, `log`, `choices`, `meta` | the IR; a counter every change increments; the change log `{ fn, by, what, value }`; `tk.choose`'s records `{ picked, costs: [{ name, cost }] }`; free data |
| `readOnly`, `label` | whether it is a snapshot; its label |
| `toString()`, `print()` | the text of every function; print it and return the module |

A snapshot's mutations, including `remove` and `adopt`, throw `TkError: snapshot <label> is read-only: .clone() gives
an editable copy`.

### Function (`mod.fn(...)`)

| Member | What it does |
|---|---|
| `blocks`, `entry`, `params` | the blocks in order, the entry block, the parameters (`param` values) |
| `block(name)` | the block; throws for an unknown name, with a "did you mean" |
| `values(kind?)` | the values in block order (an expression graph's in creation order), or those of one op; throws for an unknown op |
| `size` | the number of values |
| `addBlock(name?)` | a new block |
| `eraseAll(values)` | erases a set of values whose uses are all inside the set; returns the count |
| `get(analysis)` | the analysis' result for this revision (section 9) |
| `apply(pass)` | applies a pass; returns the function |
| `graph` | the block graph as a view `{ nodes, entry, succ }` |
| `revision`, `cfgRevision` | change counters (section 9) |
| `nextId` | the id the next value with a result takes |
| `module`, `name`, `ir`, `expr`, `root`, `meta` | the module (`null` for an expression graph); its name; its IR; whether it is an expression graph; an expression graph's root; free data |
| `toString()`, `print()` | its text; print it and return the function |

### Block (`b.block(name)`, `f.block(name)`)

| Member | What it does |
|---|---|
| `values()` | its values, in order |
| `terminator` | its last value if that is a terminator, else `null` |
| `succs`, `preds` | the blocks its terminator goes to; the blocks whose terminators go to it |
| `phis`, `params` | its phis; its parameters (`tk.frag.edges`) |
| `to(...args)` | an edge to this block, passing `args` to its parameters (`tk.frag.edges`) |
| `fn`, `name` | its function, its name |

### Value

Reading: `kind`, `op`, `spec`, `ir`, `args`, `arg(i)`, `attrs` and one getter per attribute, `uses`, `block`, `fn`,
`id`, `name`, `ref`, `hasResult`, `pure`, `erased`, `is(kind, attrs?)`, `targets`, `incomingBlocks`, `edgeArgc`,
`loc` (section 5).

| Member | What it does |
|---|---|
| `named(name)` | names the value; returns it |
| `replaceWith(valueOrBuilderFn)` | section 5; returns the replacement. Throws if the value is erased, the replacement is not a value or belongs to another function |
| `replaceUses(value)` | section 5; returns this value. Throws if the argument is not a value of the same function |
| `erase()` | section 5; throws while uses remain; does nothing to an erased value |
| `moveTo(block)` | section 5; returns the value. Throws for a block of another function |
| `setArg(i, value)`, `swapArgs()` | section 5; return the value. `swapArgs` throws unless the value has two arguments |
| `apply(pass)` | for a value of an expression graph: applies the pass with this value as the root; returns the root afterwards. Throws for a value in a function |
| `history()`, `origin()`, `trace()` | section 13 |
| `toString()`, `print()` | as an expression tree, or as an instruction; print it and return the value |
| `incoming(block, value)` | `tk.frag.ssa`, on a phi: adds an input; returns the phi |
| `own`, `edges`, `setEdge(k, edge)` | `tk.frag.edges`, on a terminator: its own operands; its edges `{ block, args }`; redirects edge `k` and returns the terminator |
| `reg` | `tk.frag.machine`: its register, from `tk.regs`, else its `ref` |

### Fragment (`tk.fragment(name)`)

| Member | What it does |
|---|---|
| `op(members)` | members of every value the fragment is applied to (`this` is the value); getters are kept |
| `builder(members)` | members of the builders of the IRs that use it (`this` is the builder) |
| `define(ir => …)` | setup run once on each IR that uses it |
| `name` | its name |

### Rule set (`tk.rules(name, IR)`)

| Member | What it does |
|---|---|
| `rule(name)` | starts a rule; throws if the set has one of that name |
| `match(pattern)` | the current rule's pattern (section 7); throws for a pattern that does not parse or does not fit the IR |
| `when(bindings => bool)` | the current rule's condition |
| `to((bindings, b) => value)` | the current rule's replacement |
| `names` | the rule names, in order |
| `without(...names)` | a new set without those rules; throws for an unknown name |
| `with(...sets)` | a new set with the other sets' rules after its own |
| `name`, `ir`, `list` | its name, its IR, its rules `{ name, text, pattern, vars, when, to }` |

### Pass (`tk.pass(name)`)

| Member | What it does |
|---|---|
| `each(f)`, `run(f)`, `module(f)`, `rules(...sets)` | the body (section 6); the first three throw if the pass has one already |
| `needs({ name: analysis })` | the analyses the body receives |
| `about(text)` | a description, kept in `text` |
| `applyTo(target)` | applies the pass to a module, a function or an expression graph; returns the target. Throws if the pass has no body |
| `name`, `text`, `kind` | its name, description and body kind (`'each'`, `'run'`, `'module'`, `'rules'`) |

A combinator's result has `name` and `applyTo(target)`.

### Analysis (`tk.analysis(name, compute, { on })`)

`analysisName`, `compute(fn)`, `on` (`'all'` or `'cfg'`). A plain function of a function is an analysis too, named by
its JavaScript name and with an optional `on` property.

### Lowering (`tk.lower(from, to, name)`)

| Member | What it does |
|---|---|
| `op(kind, (v, b, args, blocks) => value)` | the case for a source op (section 10); throws for an op the source IR does not have |
| `run(module)` | a new module of the target IR; throws for a module of another IR, for a source op without a case, and for a value used before it is lowered |
| `from`, `to`, `name`, `cases` | the IRs, its name, a `Map` of its cases |

### Side table (`tk.attr(name, { follows })`)

`set(value, x)` (returns the table), `get(value)`, `has(value)`, `delete(value)`, `name`. Entries are held weakly.

### Stage graph (`tk.graph(name)`)

| Member | What it does |
|---|---|
| `node(name, deps, f)`, `node(name, f)` | defines a stage; throws for a dependency that does not exist |
| `get(name)` | the stage's value, computed if missing or out of date; throws for an unknown name and for a cycle |
| `set(name, value)` | gives a stage a value of its own; the stages after it are recomputed when read |
| `invalidate(name)` | forgets a stage's value (and a set one) |
| `runs(name)` | how often a stage was computed |
| `names` | the stage names |

### The standard library (`tk.std`, `tk.lattice`)

| Member | Signature | Returns |
|---|---|---|
| `fold`, `dce`, `verifySSA` | passes | section 11 |
| `depthFirst` | `(view)` | `{ postorder, rpo, retreating: [{ from, to }] }` |
| `dominators` | `(view, { root })` | `{ idom, rpo, dominates(a, b), children(n), idomOf(n) }`; `on = 'cfg'` |
| `loops` | `(view)` | `{ all, innermostFirst(), of(block), depthOf(block) }`; each loop `{ header, latches, body, exits, preheader, depth, contains(x), values() }`; `on = 'cfg'` |
| `scc` | `(view)` | an array of components, each an array of nodes, callees first |
| `dataflow` | `(view, { dir, bottom, join, equal, transfer, boundary, widen, max })` | `{ in(node), out(node), iterations }` |
| `asm` | `(machineModule)` | `{ lines: [{ text, value }], line(n), find(regex), toString(), print() }`; throws for a module whose IR is not a machine IR, and for an op without a template |
| `tk.lattice.sets` | `{ bottom, join, equal }` | sets under union |
| `tk.lattice.constants` | `{ bottom, join, equal }` | `Map`s from names to values; a conflict joins to `TOP` |
| `tk.lattice.TOP` | symbol | "not a constant" |

A view is a function or `{ nodes, succ, entry }`.

### Errors

The toolkit throws a `TypeError` when the API is used wrongly (a wrong argument count or type, an unknown name) and a
`TkError` when a request is not possible in the IR's current state (erasing a used value, changing a snapshot, a stale
analysis, a rule set that does not terminate). With checks on, an unknown member of a toolkit object is a `TypeError`.
