// IRWB-078-A script 07: the error of contraction at T6's sizes, on the GPU's outputs (untimed correctness runs; the
// units were checked exact against their programs by scripts 03 and 05). For each GEMM case, 2,048 sampled output
// elements get an f64 reference (the dot product in binary64, then the epilogue); per side: the componentwise error
// |y^ - y| / sum_k |a_k b_k| (the quantity gamma(K) bounds), max and median, and the share of elements where the
// contracted and uncontracted outputs differ.
//   node scripts/07-gpu-error.mjs > results/07-gpu-error.jsonl
import { runTixCuda } from '../../../../../../dist/tensor/index.js';
import { U } from '../../../../../../dist/tensor/error-bound.js';
import { benchCases, inputsFor, programs } from './00-lib.mjs';
import { rng } from '../../../../../../tests/stdlib/fma-oracle.mjs';

// per case: output shape [rows, cols], K, and the f64 element: [sum, scale] at (i, j)
const layouts = {
  'matmul-512': i => ({ a, b }) => gemm(a, b, i, 'kn'),
  'matmul-2048': i => ({ a, b }) => gemm(a, b, i, 'kn'),
  'matmul-4096': i => ({ a, b }) => gemm(a, b, i, 'kn'),
  'attention-out': i => ({ w, v }) => gemm(w, v, i, 'kn'),
  'attention-score': i => ({ q, k }) => gemm(q, k, i, 'nk', 1 / Math.sqrt(q.shape[1])),
  'mlp-h': i => ({ x, w, bias }) => gemm(x, w, i, 'kn', 1, bias),
  'mlp-y': i => ({ g, v, outBias }) => gemm(g, v, i, 'kn', 1, outBias),
};
function gemm(a, b, index, layout, scale = 1, bias) {
  const [M, K] = a.shape,
    N = layout === 'kn' ? b.shape[1] : b.shape[0];
  const i = Math.floor(index / N),
    j = index % N;
  let s = 0,
    m = 0;
  for (let k = 0; k < K; k++) {
    const t = a.data[i * K + k] * (layout === 'kn' ? b.data[k * N + j] : b.data[j * K + k]);
    s += t;
    m += Math.abs(t);
  }
  // the epilogue rounds in f32 on both sides; the reference applies it in f64
  return { y: s * scale + (bias ? bias.data[j] : 0), mag: m * scale + (bias ? Math.abs(bias.data[j]) : 0), K, M, N };
}
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const g = x => +x.toPrecision(3);
for (const [name, at] of Object.entries(layouts)) {
  const [text, shapes] = benchCases[name];
  const sides = programs(text);
  const fn = sides.exact.current.value.functions[0];
  const inputs = inputsFor(fn, shapes);
  const outs = {};
  for (const [side, program] of Object.entries(sides))
    outs[side] = (await runTixCuda(program, fn.name, inputs, { pending: { reason: 'error measurement; checked in scripts 03 and 05' } })).data;
  const total = outs.exact.length,
    random = rng(7);
  const sample = Array.from({ length: 2048 }, () => Math.floor(random() * total));
  const row = { name, elements: total };
  let K;
  for (const side of Object.keys(sides)) {
    const errs = sample.map(e => {
      const r = at(e)(inputs);
      K = r.K;
      return Math.abs(outs[side][e] - r.y) / r.mag;
    });
    row[side] = { maxScaled: g(Math.max(...errs)), medianScaled: g(median(errs)) };
  }
  row.K = K;
  row.gammaK = g((K * U) / (1 - K * U));
  row.differ = +(Array.from(outs.exact).filter((v, i) => !Object.is(v, outs.contracted[i])).length / total).toFixed(3);
  console.log(JSON.stringify(row));
}
