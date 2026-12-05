// 02-doc-outputs.mjs — print the outputs design-doc/01 shows that the tests do not assert in full: example 14's
// optimized mini function and its whole assembly listing. Run from the repo root: node <this file>.
// The definitions are example 14's (toolkit/test/examples.test.mjs), copied so this script stands alone.
import { tk } from '../../../../../../toolkit/src/index.js';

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
  .op('slli', {
    args: 1,
    attrs: { imm: 'u5' },
    asm: 'slli {d}, {0}, {imm}',
    eval: ([a], { imm }) => a << imm,
  })
  .op('slt', { args: 2, asm: 'slt {d}, {0}, {1}', eval: ([a, b]) => +(a < b) });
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
const O2 = tk.seq(tk.fixpoint(tk.seq(tk.std.fold, peephole, tk.std.dce)), licm);
const small = v => v.is('const') && v.value >= -2048 && v.value < 2048;
const select = tk
  .lower(Mini, RV, 'select')
  .op('const', (v, b) => b.li({ imm: v.value }))
  .op('add', (v, b, [x, y]) => (small(v.arg(1)) ? b.addi(x, { imm: v.arg(1).value }) : b.add(x, y)))
  .op('shl', (v, b, [x]) => b.slli(x, { imm: v.arg(1).value }))
  .op('lt', (v, b, [x, y]) => b.slt(x, y));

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

console.log('--- opt');
build.get('opt').print();
console.log('--- asm');
build.get('asm').lines.forEach((l, i) => console.log(`${String(i + 1).padStart(3)}  ${l.text}`));
console.log('--- trace of the slt line');
const asm = build.get('asm');
asm.line(asm.find(/slt/)).trace().print();
