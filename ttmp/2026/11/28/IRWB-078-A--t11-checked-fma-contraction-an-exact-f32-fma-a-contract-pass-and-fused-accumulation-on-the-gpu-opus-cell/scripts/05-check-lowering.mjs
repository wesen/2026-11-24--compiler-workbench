// IRWB-078-A script 05: the second relation of the chain on the corpus. For each program, contracted (and split
// then contracted), the CUDA lowering is checked on the GPU by tensor.lower-cuda (tensor.cuda-meaning: words equal
// the contracted program's f32 meaning on its cases), in both lowerings (fused kernels and one kernel per statement).
//   node scripts/05-check-lowering.mjs > results/05-lowering.jsonl      (untimed: correctness runs)
import { checkLowering } from '../../../../../../dist/tensor/index.js';
import { splitPass, contractPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { corpus } from './00-lib.mjs';

for (const name of ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'])
  for (const form of ['contracted', 'split+contracted']) {
    const p = compileTix(corpus(name));
    const inputs = { origin: p.origin, toleranceRule: 'running' };
    let current = p.current;
    if (form !== 'contracted') current = applyTransformationSync(splitPass, current, { inputs }).artifact;
    current = applyTransformationSync(contractPass, current, { inputs }).artifact;
    const program = { origin: p.origin, current };
    const fn = current.value.functions[0].name;
    for (const fuse of [true, false]) {
      const v = await checkLowering(program, fn, { fuse });
      console.log(JSON.stringify({ name, form, fuse, accepted: v.accepted, relation: v.relation, reason: v.reason }));
    }
  }
