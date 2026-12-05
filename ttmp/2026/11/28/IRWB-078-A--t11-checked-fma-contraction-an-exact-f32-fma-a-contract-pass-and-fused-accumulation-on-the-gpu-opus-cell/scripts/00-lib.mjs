// IRWB-078-A: shared helpers for the scripts: the corpus and T6's benchmark cases, contraction, seeded inputs.
import { readFileSync } from 'node:fs';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';

export const corpus = name =>
  readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
/** T6's benchmark cases (IRWB-033-D scripts/03-bench.mjs), the ones this lane times. */
export const benchCases = {
  'matmul-512': [corpus('matmul'), { a: [512, 512], b: [512, 512] }],
  'matmul-2048': [corpus('matmul'), { a: [2048, 2048], b: [2048, 2048] }],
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
  conv2d: [corpus('conv2d'), { x: [8, 16, 64, 64], kernel: [32, 16, 3, 3] }],
  layernorm: [corpus('layernorm'), { x: [4096, 1024], gamma: [1024], beta: [1024], eps: [1] }],
  attention: [corpus('attention'), { q: [1024, 64], k: [1024, 64], v: [1024, 64] }],
  mlp: [corpus('mlp'), { x: [1024, 256], w: [256, 1024], bias: [1024], v: [1024, 256], outBias: [256] }],
};
/** The program and its contracted form (the pass applied under the running rule, against the origin). */
export function programs(text) {
  const p = compileTix(text);
  const current = applyTransformationSync(contractPass, p.current, {
    inputs: { origin: p.origin, toleranceRule: 'running' },
  }).artifact;
  return { exact: p, contracted: { origin: p.origin, current } };
}
/** T6's inputs: 0.2 * random - 0.1 from seed 20, eps = 1e-5. */
export function inputsFor(fn, shapes, seed = 20) {
  const random = seededRandom(seed);
  return Object.fromEntries(
    fn.params.map(p => {
      const shape = shapes[p.name];
      const n = shape.reduce((a, b) => a * b, 1);
      const data =
        p.name === 'eps' ? Float32Array.of(1e-5) : Float32Array.from({ length: n }, () => 0.2 * random() - 0.1);
      return [p.name, { shape, data }];
    }),
  );
}
/** 2 M N K for a contraction case, from its operand shapes (undefined for the non-GEMM programs). */
export function flops(name, s) {
  if (name.startsWith('matmul')) return 2 * s.a[0] * s.a[1] * s.b[1];
  if (name === 'attention-score') return 2 * s.q[0] * s.k[0] * s.q[1];
  if (name === 'attention-out') return 2 * s.w[0] * s.w[1] * s.v[1];
  if (name === 'mlp-h') return 2 * s.x[0] * s.x[1] * s.w[1];
  if (name === 'mlp-y') return 2 * s.g[0] * s.g[1] * s.v[1];
  if (name === 'conv2d') return 2 * s.x[0] * s.kernel[0] * (s.x[2] - 2) * (s.x[3] - 2) * s.kernel[1] * 9;
  return undefined;
}
