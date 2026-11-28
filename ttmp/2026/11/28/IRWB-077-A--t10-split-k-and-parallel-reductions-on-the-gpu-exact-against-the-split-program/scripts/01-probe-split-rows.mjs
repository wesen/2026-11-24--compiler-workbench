// IRWB-077-A probe 01: what today's lowering prints for a row sum split by width W (built by hand, as
// tests/tensor/split-width.test.mjs does), and whether it is already a two-phase reduction (term pass + fold).
//   node 01-probe-split-rows.mjs [W]
import { readFileSync } from 'node:fs';
import { compileTix, cudaSource } from '../../../../../../dist/tensor/index.js';
import { add, variable } from '../../../../../../dist/stdlib/affine/forms.js';
import { createIRArtifact } from '../../../../../../dist/framework/ir/index.js';
import { adapter } from '../../../../../../dist/tensor/ir.js';
const W = +(process.argv[2] ?? 32);
const text = readFileSync(new URL('../../../../../../corpus/tensor/softmax/main.tix', import.meta.url), 'utf8');
const p = compileTix(text);
const m = structuredClone(p.origin.value);
const s = m.functions[0].statements.find(t => t.name === 's');
const [{ id, extent }] = s.expr.axes;
const block = id + '/block', lane = id + '/lane';
const at = add(variable(lane), variable(block), W);
s.expr = {
  kind: 'reduce', op: 'sum',
  axes: [{ id: block, extent: { kind: 'blocks', dim: extent.dim, rounding: 'ceil', width: W } }],
  body: { kind: 'reduce', op: 'sum', axes: [{ id: lane, extent: { kind: 'tail', dim: extent.dim, block, width: W } }],
    body: { ...s.expr.body, indices: [s.expr.body.indices[0], at] } },
};
const q = { origin: p.origin, current: createIRArtifact(adapter, 'tix', m) };
const src = cudaSource(q, 'softmax');
const k = src.slice(src.indexOf('// k0'), src.indexOf('static void run_case'));
console.log(k);
