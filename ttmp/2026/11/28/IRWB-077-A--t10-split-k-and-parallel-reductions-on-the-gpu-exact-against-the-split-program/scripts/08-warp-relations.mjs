// IRWB-077-A script 08: one-statement kernels whose split reductions run on warp lanes (schedule.ts warpPass), checked
// exactly on the GPU against the split program, at widths that give one round of chunks or several (> 32 chunks).
//   node 08-warp-relations.mjs [widths, default 1,2,3,32]
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { splitKPass, splitMaxPass } from '../../../../../../dist/tensor/split-k.js';
import { checkSplitLowering } from '../../../../../../dist/tensor/split-lowering.js';
import { scheduleSplitFunction } from '../../../../../../dist/tensor/strategy.js';
const programs = {
  'row-sum': 'fn r(x: f32[N,C]): f32[N] { s[i] = sum(j) x[i,j]; return s; }',
  'row-max': 'fn r(x: f32[N,C]): f32[N] { s[i] = max(j) x[i,j]; return s; }',
  'normalize': 'fn r(x: f32[N,C]): f32[N,C] { y[i,j] = x[i,j] / (sum(k) x[i,k] * x[i,k] + 1); return y; }',
  'two-sums': 'fn r(x: f32[N,C], z: f32[N,D]): f32[N] { s[i] = (sum(j) x[i,j]) - max(d) z[i,d]; return s; }',
};
for (const width of (process.argv[2] ?? '1,2,3,32').split(',').map(Number))
  for (const [name, text] of Object.entries(programs)) {
    const p = compileTix(text);
    const inputs = { origin: p.origin, toleranceRule: 'running' };
    let current = applyTransformationSync(splitKPass, p.current, { params: { width }, inputs }).artifact;
    current = applyTransformationSync(splitMaxPass, current, { params: { width }, inputs }).artifact;
    const q = { origin: p.origin, current };
    const fn = current.value.functions[0];
    const warps = scheduleSplitFunction(fn, true).schedule.value.kernels.filter(k => k.warp).map(k => k.name);
    const v = await checkSplitLowering(q, fn.name);
    console.log(JSON.stringify({ width, name, warps, lowering: v.accepted ? 'exact' : 'rejected: ' + v.reason.slice(0, 300) }));
  }
