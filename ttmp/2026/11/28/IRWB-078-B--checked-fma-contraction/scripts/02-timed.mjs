import { readFileSync } from 'node:fs';
import { compileTix, cudaSource } from '../../../../../../dist/tensor/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';
const corpus = name =>
  readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
const cases = {
  conv2d: [corpus('conv2d'), { x: [8, 16, 64, 64], kernel: [32, 16, 3, 3] }],
  'matmul-512': [corpus('matmul'), { a: [512, 512], b: [512, 512] }],
  'matmul-4096': [corpus('matmul'), { a: [4096, 4096], b: [4096, 4096] }],
  'attention-score': [
    'fn score(q: f32[Q,D], k: f32[K,D]): f32[Q,K] { s[i,j] = (sum(d) q[i,d] * k[j,d]) / sqrt(D); return s; }',
    { q: [1024, 64], k: [1024, 64] },
  ],
  'attention-out': [
    'fn out(w: f32[Q,K], v: f32[K,V]): f32[Q,V] { o[i,c] = sum(j) w[i,j] * v[j,c]; return o; }',
    { w: [1024, 1024], v: [1024, 64] },
  ],
  'mlp-h': [
    'fn h(x: f32[N,D], w: f32[D,H], bias: f32[H]): f32[N,H] { h[i,j] = (sum(d) x[i,d] * w[d,j]) + bias[j]; return h; }',
    { x: [1024, 256], w: [256, 1024], bias: [1024] },
  ],
  'mlp-y': [
    'fn y(g: f32[N,H], v: f32[H,O], outBias: f32[O]): f32[N,O] { y[i,j] = (sum(k) g[i,k] * v[k,j]) + outBias[j]; return y; }',
    { g: [1024, 1024], v: [1024, 256], outBias: [256] },
  ],
};
for (const [name, ops] of Object.entries({
  conv2d: 2 * 8 * 32 * 62 ** 2 * 16 * 3 ** 2,
  'matmul-512': 2 * 512 ** 3,
  'attention-score': 2 * 1024 ** 2 * 64,
  'attention-out': 2 * 1024 ** 2 * 64,
  'mlp-h': 2 * 1024 ** 2 * 256,
  'mlp-y': 2 * 1024 ** 2 * 256,
  'matmul-4096': 2 * 4096 ** 3,
})) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
  const [source, shapes] = cases[name],
    p = compileTix(source);
  const fused = {
    ...p,
    current: applyTransformationSync(contractPass, p.current, { inputs: { origin: p.origin } }).artifact,
  };
  const fn = p.current.value.functions[0],
    random = seededRandom(20);
  const inputs = Object.fromEntries(
    Object.entries(shapes).map(([key, shape]) => [
      key,
      {
        shape,
        data: Float32Array.from({ length: shape.reduce((a, b) => a * b) }, () => 0.2 * random() - 0.1),
      },
    ]),
  );
  const sides = [p, fused].map(q => cudaSource(q, fn.name)),
    times = [[], []];
  for (let i = 0; i < 5; i++)
    for (const [side, unit] of sides.entries()) {
      const [result] = await runCudaBatch(unit, fn, [inputs], { benchmark: true }); // --timed
      times[side].push(result.gpuMs);
    }
  console.log(
    JSON.stringify({ name, times, tflops: times.map(ts => ops / (ts.toSorted((a, b) => a - b)[2] * 1e9)) }),
  );
}
