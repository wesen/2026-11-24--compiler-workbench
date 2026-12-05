// IRWB-078-A script 02: the hardware as a second oracle for fmaF32. The program y[i] = x[i] * w[i] + z[i],
// contracted to fma(x, w, z), is lowered to CUDA (`__fmaf_rn`) and run on the GB10 on every adversarial case of
// tests/stdlib/fma-oracle.mjs; the GPU's words are compared with fmaF32 and with the BigInt oracle (NaN as a class).
//   node scripts/02-gpu-fma-oracle.mjs        (untimed: a correctness run)
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { fmaF32 } from '../../../../../../dist/stdlib/num/fma.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { adversarialCases, fmaOracle } from '../../../../../../tests/stdlib/fma-oracle.mjs';

const p = compileTix('fn f(x: f32[N], w: f32[N], z: f32[N]): f32[N] { y[i] = x[i] * w[i] + z[i]; return y; }');
const current = applyTransformationSync(contractPass, p.current, { inputs: { origin: p.origin } }).artifact;
const program = { origin: p.origin, current };
const fn = current.value.functions[0];
console.log('contracted', JSON.stringify(fn.statements[0].expr).slice(0, 80));
const source = lowerTixCuda(program, 'f').artifact.value.source;
console.log('__fmaf_rn sites', source.match(/__fmaf_rn/g)?.length ?? 0);
const families = adversarialCases();
const all = Object.entries(families).flatMap(([fam, cs]) => cs.map(c => [fam, ...c]));
const n = all.length;
const inputs = {
  x: { shape: [n], data: Float32Array.from(all, c => c[1]) },
  w: { shape: [n], data: Float32Array.from(all, c => c[2]) },
  z: { shape: [n], data: Float32Array.from(all, c => c[3]) },
};
const [result] = await runCudaBatch(source, fn, [inputs]);
const same = (a, b) => Object.is(a, b) || (a !== a && b !== b);
const byFamily = {};
all.forEach(([fam, x, w, z], i) => {
  const r = (byFamily[fam] ??= { cases: 0, gpuVsFmaF32: 0, gpuVsOracle: 0, gpuVsNaive: 0 });
  const g = result.data[i];
  r.cases++;
  if (!same(g, fmaF32(x, w, z))) r.gpuVsFmaF32++;
  if (!same(g, fmaOracle(x, w, z))) r.gpuVsOracle++;
  if (!same(g, Math.fround(x * w + z))) r.gpuVsNaive++;
});
console.log(JSON.stringify({ cases: n, byFamily }, null, 1));
