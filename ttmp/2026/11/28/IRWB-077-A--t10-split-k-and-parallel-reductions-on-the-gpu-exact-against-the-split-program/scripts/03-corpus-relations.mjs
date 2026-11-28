// IRWB-077-A script 03: both relations on every corpus program. For each program and width: split-k (every
// one-axis sum) and split-max (every one-axis max) at that width, each checked against the origin by its meaning gate
// (split-k: tolerance under the running bound; split-max: exact); then the split strategy's CUDA unit checked
// exactly on the GPU (tensor.cuda-meaning, every variant forced). Correctness runs only (no --timed).
//   node 03-corpus-relations.mjs [widths, default 2,3,32,256] [programs, default all]
import { readFileSync, readdirSync } from 'node:fs';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { splitKPass, splitMaxPass, hasSplit } from '../../../../../../dist/tensor/split-k.js';
import { checkSplitLowering, lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';
const root = new URL('../../../../../../corpus/tensor/', import.meta.url);
const widths = (process.argv[2] ?? '2,3,32,256').split(',').map(Number);
const names = process.argv[3]?.split(',') ?? readdirSync(root);
for (const name of names)
  for (const width of widths) {
    const p = compileTix(readFileSync(new URL(`${name}/main.tix`, root), 'utf8'));
    const inputs = { origin: p.origin, toleranceRule: 'running' };
    const row = { name, width };
    let current = p.current;
    for (const [label, pass] of [['splitK', splitKPass], ['splitMax', splitMaxPass]])
      try {
        const r = applyTransformationSync(pass, current, { params: { width }, inputs });
        current = r.artifact;
        row[label] = r.changed === false ? 'unchanged' : 'accepted';
      } catch (e) {
        row[label] = 'rejected: ' + String(e.message).slice(0, 160);
      }
    const q = { origin: p.origin, current };
    for (const f of current.value.functions) {
      row.split = hasSplit(f);
      row.kernels = lowerSplitCuda(q, f.name).value.kernels.map(k => `${k.name}:${k.mapping}${k.variants ? '/' + k.variants : ''}`);
      // one GPU check at a time: sshd on the GPU machine drops connections past ten pending (cuda-remote.mjs)
      const v = await checkSplitLowering(q, f.name);
      console.log(JSON.stringify({ ...row, fn: f.name, lowering: v.accepted ? 'exact' : 'rejected: ' + v.reason.slice(0, 300) }));
    }
  }
