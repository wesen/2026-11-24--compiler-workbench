// The design doc's examples (IRWB-143 design-doc/01), simple to complex, as tests. Each test is the example's code;
// the assertions are the outputs the doc shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tk } from '../src/index.js';

// ------------------------------------------------------------------ shared definitions (examples 4 on)
function mini() {
  return tk
    .ir('mini')
    .use(tk.frag.cfg, tk.frag.ssa)
    .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
    .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
    .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) })
    .op('shl', { args: 2, eval: ([a, b]) => a << b })
    .op('lt', { args: 2, eval: ([a, b]) => +(a < b) })
    .op('load', { args: 1, effect: 'read' })
    .op('store', { args: 2, effect: 'write' });
}

function sum(mod) {
  return mod.fn('sum', ['n'], (b, n) => {
    const entry = b.current,
      head = b.block('head'),
      body = b.block('body'),
      exit = b.block('exit');
    const zero = b.const(0);
    b.br(head).at(head);
    const i = b.phi().named('i'),
      s = b.phi().named('s');
    b.cbr(b.lt(i, n), body, exit).at(body);
    const i1 = b.add(i, b.const(1)).named('i1'),
      s1 = b.add(s, i).named('s1');
    b.br(head).at(exit).ret(s);
    i.incoming(entry, zero).incoming(body, i1);
    s.incoming(entry, zero).incoming(body, s1);
  });
}

const isPow2 = c => c > 0 && (c & (c - 1)) === 0;
const peepholeRules = Mini =>
  tk
    .rules('peephole', Mini)
    .rule('add-zero')
    .match('add(x, const 0)')
    .to(({ x }) => x)
    .rule('mul-one')
    .match('mul(x, const 1)')
    .to(({ x }) => x)
    .rule('mul-pow2')
    .match('mul(x, const c)')
    .when(({ c }) => isPow2(c))
    .to(({ x, c }, b) => b.shl(x, b.const(Math.log2(c))))
    .rule('const-right')
    .match('add(const c, x)')
    .when(({ x }) => !x.is('const'))
    .to(({ c, x }, b) => b.add(x, b.const(c)));

const licm = tk
  .pass('licm')
  .about('move loop-invariant pure values to the preheader')
  .needs({ loops: tk.std.loops })
  .run((f, { loops }) => {
    for (const loop of loops.innermostFirst())
      if (loop.preheader)
        for (const v of loop.values())
          if (v.pure && v.args.every(a => !loop.contains(a))) v.moveTo(loop.preheader);
  });

// ------------------------------------------------------------------ 1-3: an expression IR
test('1. define an IR and build with it', () => {
  const Arith = tk
    .ir('arith')
    .op('const', { attrs: { value: 'i32' } })
    .op('add', { args: 2 })
    .op('mul', { args: 2 });

  const b = Arith.builder();
  const e = b.add(b.const(2), b.mul(b.const(3), b.const(4)));
  assert.equal(String(e), 'add(const 2, mul(const 3, const 4))');
});

test('2. one lambda, used at run time and at compile time', () => {
  const Arith = tk
    .ir('arith')
    .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
    .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
    .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) });
  const b = Arith.builder();
  const e = b.add(b.const(2), b.mul(b.const(3), b.const(4)));

  assert.equal(Arith.eval(e), 14); // the eval lambdas as an interpreter
  assert.equal(String(e.apply(tk.std.fold)), 'const 14'); // the same lambdas, folding at compile time
});

test('3. misuse gets a precise message', () => {
  const Arith = tk
    .ir('arith')
    .op('const', { attrs: { value: 'i32' } })
    .op('add', { args: 2 })
    .op('mul', { args: 2 });
  const b = Arith.builder(),
    other = Arith.builder();
  const x = b.const(1),
    y = other.const(2);

  // with checks on (TK_CHECKS=1), a misspelled member throws where it is read; off, it is plain JavaScript
  if (tk.checks())
    assert.throws(() => b.ad(x, x), {
      message: "arith has no op 'ad': did you mean 'add'? (ops: const, add, mul)",
    });
  else assert.throws(() => b.ad(x, x), TypeError);
  assert.throws(() => b.add(x), { message: 'add takes 2 args, got 1' });
  assert.throws(() => b.const('7'), { message: "const.value is i32, got the string '7'" });
  assert.throws(() => b.add(x, y), { message: '%0 (const) belongs to another builder' });
  if (tk.checks())
    assert.throws(() => x.vlaue, { message: "arith value %0 (const) has no 'vlaue': did you mean 'value'?" });
  else assert.equal(x.vlaue, undefined);
  assert.throws(
    () => tk.ir('bad').op('k', { attrs: { v: 'int32' } }),
    /attr 'v' has unknown type 'int32': did you mean 'i32'\?/,
  );
});

// ------------------------------------------------------------------ 4-5: functions, mutation, provenance
test('4. a function IR assembled from fragments', () => {
  const Mini = mini();
  const mod = Mini.module();
  sum(mod);
  assert.equal(mod.run('sum', [10]), 45); // the same eval lambdas, now with control flow
  assert.equal(
    String(mod.fn('sum')),
    [
      'fn sum(%n) {',
      '  entry:',
      '    %1 = const 0',
      '    br head',
      '  head:',
      '    %i = phi [entry: %1, body: %i1]',
      '    %s = phi [entry: %1, body: %s1]',
      '    %4 = lt %i, %n',
      '    cbr %4, body, exit',
      '  body:',
      '    %5 = const 1',
      '    %i1 = add %i, %5',
      '    %s1 = add %s, %i',
      '    br head',
      '  exit:',
      '    ret %s',
      '}',
    ].join('\n'),
  );
});

test('5. direct mutation, with provenance recorded automatically', () => {
  const Mini = mini();
  const mod = Mini.module();
  const f = mod.fn('scale', ['x'], (b, x) => b.ret(b.add(b.mul(x, b.const(2)), b.const(0))));

  const double = tk.pass('double').each(v => {
    if (v.is('mul') && v.arg(1).is('const', { value: 2 })) v.replaceWith(b => b.add(v.arg(0), v.arg(0)));
  });
  f.apply(double);
  const add = f.values('add')[0];
  assert.equal(String(add), '%5 = add %x, %x');
  assert.deepEqual(add.history(), ['created by double']);
  assert.equal(add.origin()[0].kind, 'mul'); // the value it replaced
  assert.deepEqual(add.origin()[0].history(), ['created by build', 'double: replaced by %5']);

  assert.throws(() => f.values('add')[1].args[0].erase(), {
    message: 'cannot erase %5 (add): 1 use remains (%4 (add) in entry): replaceWith(…) first',
  });
});

// ------------------------------------------------------------------ 6-9: rules, passes, the standard library, composition
test('6. rewrite rules are values', () => {
  const Mini = mini();
  const peep = peepholeRules(Mini);
  assert.deepEqual(peep.names, ['add-zero', 'mul-one', 'mul-pow2', 'const-right']);
  assert.deepEqual(peep.without('mul-pow2').names, ['add-zero', 'mul-one', 'const-right']);

  assert.throws(() => tk.rules('oops', Mini).rule('r').match('add(x, cnst 0)'), {
    message: "pattern 'add(x, cnst 0)': mini has no op 'cnst': did you mean 'const'?",
  });
  const bad = tk
    .rules('oops', Mini)
    .rule('r')
    .match('add(x, const 0)')
    .to(({ y }) => y);
  const mod = Mini.module();
  mod.fn('f', ['a'], (b, a) => b.ret(b.add(a, b.const(0))));
  assert.throws(() => mod.apply(tk.pass('p').rules(bad)), {
    message: "rule r: no binding 'y' (the pattern binds: x)",
  });
});

test('7. passes: from rules, from a walk, from a function with analyses', () => {
  const Mini = mini();
  const peephole = tk.pass('peephole').rules(peepholeRules(Mini));
  const dce = tk.pass('dce').each(v => v.pure && !v.uses.length && v.erase());

  const mod = Mini.module();
  const f = mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));
  f.apply(peephole).apply(dce);
  assert.equal(
    String(f),
    ['fn g(%a) {', '  entry:', '    %5 = const 3', '    %6 = shl %a, %5', '    ret %6', '}'].join('\n'),
  );

  sum(mod);
  mod.fn('sum').apply(licm);
  assert.deepEqual(mod.fn('sum').block('entry').values().map(String), [
    '%1 = const 0',
    '%5 = const 1',
    'br head',
  ]);
  assert.equal(mod.run('sum', [10]), 45);
});

test('8. standard-library algorithms are generic and configured with lambdas', () => {
  const Mini = mini();
  const mod = Mini.module();
  const f = sum(mod);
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
  const live = f.get(liveness);
  assert.equal(f.get(liveness), live); // cached for this revision
  assert.deepEqual([...live.in(f.block('body'))].map(v => v.ref).sort(), ['%1', '%i', '%n', '%s']);

  // the same algorithms on any graph you can describe
  const calls = tk.view.graph({
    nodes: ['main', 'a', 'b', 'c'],
    succ: n => ({ main: ['a'], a: ['b'], b: ['a', 'c'], c: [] })[n],
  });
  assert.deepEqual(tk.std.scc(calls), [['c'], ['a', 'b'], ['main']]); // callees first
  assert.equal(tk.std.dominators(calls).dominates('a', 'c'), true);

  const loops = f.get(tk.std.loops);
  f.apply(licm);
  if (tk.checks())
    assert.throws(() => live.in(f.block('body')), {
      message:
        'liveness of sum is from revision 20, and sum is now at revision 21: call sum.get(liveness) again',
    });
  assert.equal(f.get(tk.std.loops), loops); // loops depend on the control flow only: still cached
});

test('9. composition', () => {
  const Mini = mini();
  const peephole = tk.pass('peephole').rules(peepholeRules(Mini));
  const O1 = tk.seq(tk.std.fold, peephole, tk.std.dce);
  const O2 = tk.seq(tk.fixpoint(O1), licm, O1);
  const Os = tk.seq(
    tk.when(f => f.size < 40, O2),
    tk.std.verifySSA,
  ); // a check is just a pass, used where you want it

  const mod = Mini.module();
  sum(mod);
  mod.fn('k', [], b => b.ret(b.mul(b.add(b.const(2), b.const(3)), b.const(4))));
  mod.apply(Os);
  assert.equal(
    String(mod.fn('k')),
    ['fn k() {', '  entry:', '    %6 = const 20', '    ret %6', '}'].join('\n'),
  );

  // a value inside a loop costs 10 for each loop around it
  const weighted = m =>
    m.fns.reduce((n, f) => {
      const loops = f.get(tk.std.loops);
      return n + f.values().reduce((c, v) => c + 10 ** loops.depthOf(v.block), 0);
    }, 0);
  const m2 = Mini.module();
  sum(m2);
  m2.apply(tk.choose([O1, O2], weighted)); // each alternative runs on a clone; the cheapest is kept
  assert.deepEqual(
    m2.choices[0].costs.map(c => c.cost),
    [83, 74],
  );
  assert.deepEqual(m2.fn('sum').block('entry').values().map(String), [
    '%1 = const 0',
    '%5 = const 1',
    'br head',
  ]);
  assert.equal(m2.run('sum', [10]), 45);
});

// ------------------------------------------------------------------ 10-11: lowering, fragments
function rv32() {
  return tk
    .ir('rv32')
    .use(tk.frag.cfg, tk.frag.ssa, tk.frag.machine)
    .op('li', { attrs: { imm: 'i32' }, asm: 'li {d}, {imm}', eval: (_, { imm }) => imm })
    .op('addi', {
      args: 1,
      attrs: { imm: 'i12' },
      asm: 'addi {d}, {0}, {imm}',
      eval: ([a], { imm }) => (a + imm) | 0,
    })
    .op('add', { args: 2, asm: 'add {d}, {0}, {1}', eval: ([a, b]) => (a + b) | 0 })
    .op('slli', {
      args: 1,
      attrs: { imm: 'u5' },
      asm: 'slli {d}, {0}, {imm}',
      eval: ([a], { imm }) => a << imm,
    })
    .op('slt', { args: 2, asm: 'slt {d}, {0}, {1}', eval: ([a, b]) => +(a < b) });
}

function selector(Mini, RV) {
  const small = v => v.is('const') && v.value >= -2048 && v.value < 2048;
  return tk
    .lower(Mini, RV, 'select')
    .op('const', (v, b) => b.li({ imm: v.value }))
    .op('add', (v, b, [x, y]) => (small(v.arg(1)) ? b.addi(x, { imm: v.arg(1).value }) : b.add(x, y)))
    .op('shl', (v, b, [x]) => b.slli(x, { imm: v.arg(1).value }))
    .op('lt', (v, b, [x, y]) => b.slt(x, y));
}

test('10. lowering to another IR', () => {
  const Mini = mini(),
    RV = rv32();
  const select = selector(Mini, RV);
  const mod = Mini.module();
  sum(mod);
  const rv = select.run(mod).apply(tk.std.dce);
  assert.equal(rv.run('sum', [10]), 45); // the target IR's eval lambdas: any stage runs
  assert.equal(
    String(tk.std.asm(rv)),
    [
      'sum:',
      '.entry:',
      '  li %1, 0',
      '  j .head',
      '.head:',
      '  # %i = phi entry: %1, body: %i1',
      '  # %s = phi entry: %1, body: %s1',
      '  slt %4, %i, %n',
      '  bnez %4, .body',
      '  j .exit',
      '.body:',
      '  addi %i1, %i, 1',
      '  add %s1, %s, %i',
      '  j .head',
      '.exit:',
      '  mv a0, %s',
      '  ret',
    ].join('\n'),
  );
  const addi = rv.fn('sum').values('addi')[0];
  assert.equal(String(addi.origin()[0]), '%i1 = add %i, %5'); // each instruction's origin is its mini value

  mod.fn('m', ['a'], (b, a) => b.ret(b.mul(a, a)));
  assert.throws(() => select.run(mod), {
    message: "select has no case for mini op 'mul' (1 value in m): add .op('mul', …)",
  });
});

test('11. fragments extend ops, values and builders', () => {
  const Mini = mini();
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
      const from = this.current,
        head = this.block(),
        loop = this.block(),
        exit = this.block();
      const zero = this.const(0);
      this.br(head).at(head);
      const i = this.phi(),
        acc = init.map(() => this.phi());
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
  assert.equal(mod.run('sum', [10]), 45);

  const canon = tk.pass('canon').each(v => 'canonicalize' in v && v.canonicalize());
  const f = mod.fn('t', ['a'], (b, a) => b.ret(b.mul(b.const(5), a)));
  f.apply(canon);
  const m = f.values('mul')[0];
  assert.equal(String(m), '%2 = mul %a, %1');
  assert.equal(m.cost, 3);
  assert.deepEqual(m.history(), ['created by build', 'canon: args swapped']);
});

// ------------------------------------------------------------------ 13-14: data, a whole compiler
test('13. data: snapshots, diffs and side tables', () => {
  const Mini = mini();
  const peephole = tk.pass('peephole').rules(peepholeRules(Mini));
  const mod = Mini.module();
  sum(mod);
  mod.fn('g', ['a'], (b, a) => b.ret(b.add(b.mul(a, b.const(8)), b.const(0))));

  const before = mod.snapshot();
  mod.apply(tk.seq(peephole, licm, tk.std.dce));
  assert.equal(
    String(mod.diff(before)),
    [
      'sum  11 -> 11 values',
      '  licm: move 1',
      'g  5 -> 3 values',
      '  peephole: mul-pow2: create 2, replace 1',
      '  peephole: add-zero: replace 1',
      '  dce: erase 2',
    ].join('\n'),
  );
  assert.throws(() => before.fn('g').values()[0].erase(), {
    message: 'snapshot r27 is read-only: .clone() gives an editable copy',
  });

  const home = tk.attr('home', { follows: 'replace' });
  const f = mod.fn('g');
  const shl = f.values('shl')[0];
  home.set(shl, 'stack+8');
  const w = shl.replaceWith(b => b.mul(shl.arg(0), b.const(8)));
  assert.equal(home.get(w), 'stack+8');
});

test('14. a whole compiler as a graph of stages, with provenance end to end', () => {
  const Mini = mini(),
    RV = rv32();
  const peephole = tk.pass('peephole').rules(peepholeRules(Mini));
  const O2 = tk.seq(tk.fixpoint(tk.seq(tk.std.fold, peephole, tk.std.dce)), licm);
  const select = selector(Mini, RV);

  // a frontend: here builder calls with source positions; a parser's tree would be walked the same way
  const frontend = step => {
    const mod = Mini.module();
    mod.fn('sum', ['n'], (b, n) => {
      const entry = b.current,
        head = b.block('head'),
        body = b.block('body'),
        exit = b.block('exit');
      const zero = b.loc('sum.js:2', 'let s = 0, i = 0').const(0);
      b.br(head).at(head);
      const i = b.phi().named('i'),
        s = b.phi().named('s');
      b.loc('sum.js:3', `i < n`).cbr(b.lt(i, n), body, exit).at(body);
      const s1 = b.loc('sum.js:4', 's = s + i').add(s, i).named('s1');
      const i1 = b.loc('sum.js:5', `i = i + ${step}`).add(b.const(step), i).named('i1');
      b.br(head).at(exit).loc('sum.js:7', 'return s').ret(s);
      i.incoming(entry, zero).incoming(body, i1);
      s.incoming(entry, zero).incoming(body, s1);
    });
    return mod;
  };

  const build = tk
    .graph('mini -> rv32')
    .node('step', () => 1)
    .node('mini', ['step'], step => frontend(step))
    .node('opt', ['mini'], m => m.clone().apply(O2))
    .node('rv', ['opt'], m => select.run(m).apply(tk.std.dce))
    .node('asm', ['rv'], m => tk.std.asm(m));

  const asm = build.get('asm');
  assert.equal(build.get('opt').run('sum', [10]), 45); // any stage runs
  assert.equal(build.get('rv').run('sum', [10]), 45);
  const n = asm.find(/addi/);
  assert.equal(
    String(asm.line(n).trace()),
    [
      'asm      13  addi %i1, %i, 1',
      'rv32    %i1 = addi %i, 1       select',
      'mini    %i1 = add %i, %8       peephole: const-right',
      'mini    %i1 = add %6, %i',
      'source  i = i + 1              sum.js:5',
    ].join('\n'),
  );

  build.get('asm');
  assert.equal(build.runs('opt'), 1); // cached
  build.set('step', 2); // a new input: the stages after it recompute
  assert.equal(build.get('rv').run('sum', [10]), 20);
  assert.equal(build.runs('opt'), 2);
});
