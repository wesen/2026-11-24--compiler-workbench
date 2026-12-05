// Beyond the design doc's examples: the errors a pass author meets, and random programs that must compute the same
// before and after optimizing and lowering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tk } from '../src/index.js';

const Mini = tk
  .ir('mini')
  .use(tk.frag.cfg, tk.frag.ssa)
  .op('const', { attrs: { value: 'i32' }, eval: (_, { value }) => value })
  .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
  .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) })
  .op('shl', { args: 2, eval: ([a, b]) => a << b })
  .op('lt', { args: 2, eval: ([a, b]) => +(a < b) });

const RV = tk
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
  .op('mul', { args: 2, asm: 'mul {d}, {0}, {1}', eval: ([a, b]) => Math.imul(a, b) })
  .op('sll', { args: 2, asm: 'sll {d}, {0}, {1}', eval: ([a, b]) => a << b })
  .op('slli', {
    args: 1,
    attrs: { imm: 'u5' },
    asm: 'slli {d}, {0}, {imm}',
    eval: ([a], { imm }) => a << imm,
  })
  .op('slt', { args: 2, asm: 'slt {d}, {0}, {1}', eval: ([a, b]) => +(a < b) });

const constIn = (v, lo, hi) => v.is('const') && v.value >= lo && v.value < hi;
const select = tk
  .lower(Mini, RV, 'select')
  .op('const', (v, b) => b.li(v.value))
  .op('add', (v, b, [x, y]) => (constIn(v.arg(1), -2048, 2048) ? b.addi(x, v.arg(1).value) : b.add(x, y)))
  .op('mul', (v, b, [x, y]) => b.mul(x, y))
  .op('shl', (v, b, [x, y]) => (constIn(v.arg(1), 0, 32) ? b.slli(x, v.arg(1).value) : b.sll(x, y)))
  .op('lt', (v, b, [x, y]) => b.slt(x, y));

const isPow2 = c => c > 0 && (c & (c - 1)) === 0;
const peephole = tk.pass('peephole').rules(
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
    .to(({ c, x }, b) => b.add(x, b.const(c))),
);
const licm = tk
  .pass('licm')
  .needs({ loops: tk.std.loops })
  .run((f, { loops }) => {
    for (const loop of loops.innermostFirst())
      if (loop.preheader)
        for (const v of loop.values())
          if (v.pure && v.args.every(a => !loop.contains(a))) v.moveTo(loop.preheader);
  });
const O1 = tk.seq(tk.std.fold, peephole, tk.std.dce);
const O2 = tk.seq(tk.fixpoint(O1), licm, O1, tk.std.verifySSA);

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

test('verifySSA names what is wrong', () => {
  const mod = Mini.module();
  const f = sum(mod);
  f.apply(tk.std.verifySSA); // well formed
  f.values()
    .find(v => v.name === 'i1')
    .moveTo(f.entry);
  assert.throws(() => f.apply(tk.std.verifySSA), {
    message:
      'verify-ssa: sum: 2 problems\n' +
      '  %i1 (add) in entry uses %i, which does not dominate it\n' +
      '  %i1 (add) in entry uses %7, which does not dominate it',
  });
});

test('a pass reads only the analyses it asked for', () => {
  const mod = Mini.module();
  sum(mod);
  const p = tk.pass('p').run((f, { loops }) => loops);
  assert.throws(() => mod.apply(p), {
    message: "pass p did not ask for 'loops': add it to .needs({ … }) (it needs: nothing)",
  });
  const q = tk
    .pass('q')
    .needs({ loops: tk.std.loops })
    .run((f, { lops }) => lops);
  assert.throws(() => mod.apply(q), {
    message:
      "pass q did not ask for 'lops': did you mean 'loops'?: add it to .needs({ … }) (it needs: loops)",
  });
});

test('fixpoint stops a pass that never settles', () => {
  const mod = Mini.module();
  sum(mod);
  const flip = tk.pass('flip').each(v => v.is('add') && v.swapArgs());
  assert.throws(() => mod.apply(tk.fixpoint(flip, { max: 5 })), {
    message: 'fixpoint(flip) still changes the module after 5 rounds',
  });
});

test('the greedy driver stops rules that never settle', () => {
  const mod = Mini.module();
  sum(mod);
  const algebra = tk
    .rules('algebra', Mini)
    .rule('add-comm')
    .match('add(x, y)')
    .to(({ x, y }, b) => b.add(y, x));
  assert.throws(() => mod.apply(tk.pass('greedy').rules(algebra)), {
    message: 'greedy: the rules fired 10000 times in sum (the last was add-comm): they may not terminate',
  });
});

test('a lowering refuses to be applied in place', () => {
  const mod = Mini.module();
  sum(mod);
  assert.throws(() => mod.apply(select), {
    message: 'select makes a new rv32 module: call .run(module), not apply',
  });
});

// ------------------------------------------------------------------ random programs
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** f(a, b): s = 0; for i < 6: s = s + E(i, a, b), E a random expression over i, a, b and constants */
function randomProgram(mod, seed) {
  const r = rng(seed);
  const pick = xs => xs[Math.floor(r() * xs.length)];
  return mod.fn('f', ['a', 'b'], (b, pa, pb) => {
    const entry = b.current,
      head = b.block('head'),
      body = b.block('body'),
      exit = b.block('exit');
    const zero = b.const(0),
      six = b.const(6);
    b.br(head).at(head);
    const i = b.phi(),
      s = b.phi();
    b.cbr(b.lt(i, six), body, exit).at(body);
    const pool = [i, pa, pb];
    for (let k = 0, n = 2 + Math.floor(r() * 8); k < n; k++) {
      const operand = () =>
        r() < 0.3 ? b.const(pick([0, 1, 2, 3, 4, 8, -1, 31, 33, 2047, 4096, 1 << 20])) : pick(pool);
      const x = operand(),
        y = operand();
      pool.push(b[pick(['add', 'mul', 'shl', 'lt'])](x, y));
    }
    const s1 = b.add(s, pool[pool.length - 1]);
    const i1 = b.add(i, b.const(1));
    b.br(head).at(exit).ret(s);
    i.incoming(entry, zero).incoming(body, i1);
    s.incoming(entry, zero).incoming(body, s1);
  });
}

test('random programs compute the same after O2 and after lowering', () => {
  const inputs = [
    [0, 0],
    [1, 2],
    [-7, 5],
    [123456, -3],
    [0x7fffffff, 2],
  ];
  let shrunk = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const mod = Mini.module();
    randomProgram(mod, seed);
    const want = inputs.map(x => mod.run('f', x));
    const opt = mod.clone().apply(O2);
    shrunk += mod.size - opt.size;
    const rv = select.run(opt).apply(tk.seq(tk.std.dce, tk.std.verifySSA));
    for (const [k, x] of inputs.entries()) {
      assert.equal(opt.run('f', x), want[k], `seed ${seed}, O2, f(${x})\n${mod}\n${opt}`);
      assert.equal(rv.run('f', x), want[k], `seed ${seed}, rv32, f(${x})\n${opt}\n${rv}`);
    }
    tk.std.asm(rv); // every rv32 value has a template
  }
  assert.ok(shrunk > 300, `O2 removed ${shrunk} values over 300 programs`);
});
