// IRWB-077-A script 06: script 03 on T6's contraction feature fixture (batched, transposed, epilogue, shifted,
// after, chain: batch dims, operand layouts, members after the contraction), split at each width. Correctness only.
//   node 06-features-relations.mjs [widths, default 2,3]
import { readFileSync } from 'node:fs';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';
import { checkSplitLowering, lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';
const text = readFileSync(new URL('../../../../../../tests/tensor/fixtures/schedule-features.tix', import.meta.url), 'utf8');
for (const width of (process.argv[2] ?? '2,3').split(',').map(Number)) {
  const p = compileTix(text);
  const current = applyTransformationSync(splitKPass, p.current, {
    params: { width },
    inputs: { origin: p.origin, toleranceRule: 'running' },
  }).artifact;
  const q = { origin: p.origin, current };
  for (const f of current.value.functions) {
    const unit = lowerSplitCuda(q, f.name).value;
    const split = unit.source.includes('_fold(');
    const v = await checkSplitLowering(q, f.name);
    console.log(JSON.stringify({ width, fn: f.name, splitK: split, kernels: unit.kernels.map(k => k.mapping), lowering: v.accepted ? 'exact' : 'rejected: ' + v.reason.slice(0, 300) }));
  }
}
