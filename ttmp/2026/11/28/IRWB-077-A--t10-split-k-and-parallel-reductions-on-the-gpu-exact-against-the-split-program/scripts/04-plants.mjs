// IRWB-077-A script 04: plants in the split unit, each must be rejected by tensor.cuda-meaning (exact):
//   reversed-fold  phase 2 adds the partials in reverse chunk order (a reassociation the program does not state);
//   leaf-start     both phases start from their first term instead of +0 (gives -0 where the program gives +0);
//   swapped-chunks phase 2 adds chunk 2 before chunk 1 (the order an unordered combine, e.g. atomics, may take).
// Two plants that look wrong are equivalent and must be accepted: phase 2 alone starting from its first partial
// (a partial starts at +0, so it is never -0, and 0 + p = p), and swapping chunks 0 and 1 ((0 + p0) + p1 = p1 + p0).
//   node 04-plants.mjs [width, default 3]
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { checkCudaLowering, cudaArtifact } from '../../../../../../dist/tensor/cuda-contract.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';
import { lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';
const width = +(process.argv[2] ?? 3);
const p = compileTix('fn matmul(a: f32[M,K], b: f32[K,N]): f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }');
const current = applyTransformationSync(splitKPass, p.current, {
  params: { width },
  inputs: { origin: p.origin, toleranceRule: 'running' },
}).artifact;
const q = { origin: p.origin, current };
const unit = lowerSplitCuda(q, 'matmul').value;
const fold = '    for (U s = 0; s < chunks; ++s)\n      acc = __fadd_rn(acc, partial[((fb * chunks + s) * extent_m + fm) * extent_n + fn]);';
if (!unit.source.includes(fold)) throw Error('fold loop not found');
const plants = {
  'reversed-fold': unit.source.replace(fold, fold.replace('for (U s = 0; s < chunks; ++s)', 'for (U s = chunks; s-- > 0;)')),
  'equivalent-fold-start': unit.source.replace(
    fold,
    '    acc = chunks ? partial[(fb * chunks * extent_m + fm) * extent_n + fn] : 0.0f;\n    for (U s = 1; s < chunks; ++s)\n      acc = __fadd_rn(acc, partial[((fb * chunks + s) * extent_m + fm) * extent_n + fn]);',
  ),
  'equivalent-swap-01': unit.source.replace(
    fold,
    fold.replace('(fb * chunks + s)', '(fb * chunks + (s < 2 && chunks >= 2 ? 1 - s : s))'),
  ),
  'swapped-chunks': unit.source.replace(
    fold,
    fold.replace('(fb * chunks + s)', '(fb * chunks + ((s == 1 || s == 2) && chunks >= 3 ? 3 - s : s))'),
  ),
  'leaf-start': unit.source
    .replace(
      fold,
      '    acc = chunks ? partial[(fb * chunks * extent_m + fm) * extent_n + fn] : 0.0f;\n    for (U s = 1; s < chunks; ++s)\n      acc = __fadd_rn(acc, partial[((fb * chunks + s) * extent_m + fm) * extent_n + fn]);',
    )
    .replaceAll(
      '  for (int j = 0; j < TN; ++j) acc[i][j] = 0.0f;',
      '  for (int j = 0; j < TN; ++j) acc[i][j] = -0.0f;',
    ),
};
console.log(JSON.stringify({ name: 'unplanted', ...(await checkCudaLowering(current, 'matmul', cudaArtifact('matmul', unit.source, unit.kernels))) }));
for (const [name, source] of Object.entries(plants)) {
  if (source === unit.source) throw Error('plant did not apply: ' + name);
  const v = await checkCudaLowering(current, 'matmul', cudaArtifact('matmul', source, unit.kernels));
  console.log(JSON.stringify({ name, accepted: v.accepted, reason: v.reason?.slice(0, 200) }));
}
