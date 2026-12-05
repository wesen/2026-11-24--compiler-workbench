// 02-checks-cost.bench.mjs — what the toolkit's checks cost, under node and under QuickJS (the P4's engine).
//
//   node 02-checks-cost.bench.mjs;  TK_CHECKS=1 node 02-checks-cost.bench.mjs
//   QJS=… node 01-quickjs-check.mjs 02-checks-cost.bench.mjs        (runs it with checks off, then on)
//
// Builds 20 functions of 500 arithmetic values each (about a third are repeats), then times a common-subexpression pass
// (keys made of kind, attrs and operand ids: the reads gvn does) and a dce, on three clones. Prints the times and a
// result that must be the same in both modes.
import { test } from 'node:test';
import { tk } from '../../../../../../toolkit/src/index.js';

test('the cost of the checks', () => {
  const H = tk
    .ir('bench')
    .use(tk.frag.edges)
    .op('const', { attrs: { k: 'int' }, eval: (_, { k }) => k })
    .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 })
    .op('mul', { args: 2, eval: ([a, b]) => Math.imul(a, b) });
  let t = Date.now();
  const mod = H.module();
  for (let f = 0; f < 20; f++)
    mod.fn(`f${f}`, ['x'], (b, x) => {
      const vals = [x];
      for (let i = 0; i < 500; i++) {
        const a = vals[(i * 7) % vals.length];
        const c = vals[(i * 13) % vals.length];
        vals.push(i % 3 ? b.add(a, c) : b.mul(a, b.const(i % 5)));
      }
      b.ret(vals[vals.length - 1]);
    });
  const build = Date.now() - t;
  const cse = tk.pass('cse').run(fn => {
    const seen = new Map();
    for (const v of fn.values()) {
      if (!v.pure) continue;
      const key = `${v.kind}|${v.attrs.k ?? ''}|${v.args.map(a => a.id).join(',')}`;
      const old = seen.get(key);
      if (old) v.replaceUses(old);
      else seen.set(key, v);
    }
  });
  const dce = tk.pass('dce').run(fn => {
    for (let dead; (dead = fn.values().filter(v => v.pure && !v.uses.length)).length; ) fn.eraseAll(dead);
  });
  let tc = 0;
  let td = 0;
  let size = 0;
  for (let r = 0; r < 3; r++) {
    const m = mod.clone();
    t = Date.now();
    m.apply(cse);
    tc += Date.now() - t;
    t = Date.now();
    m.apply(dce);
    td += Date.now() - t;
    size = m.size;
  }
  const result = mod.run('f3', [3]);
  console.log(
    `checks ${tk.checks() ? 'on ' : 'off'}: build ${build} ms, cse ${tc} ms, dce ${td} ms (3 clones); ` +
      `${mod.size} values, ${size} after cse+dce; f3(3) = ${result}`,
  );
});
