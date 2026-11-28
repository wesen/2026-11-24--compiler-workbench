// IRWB-077-A script 05: GPU time by T6's protocol (IRWB-033-D scripts/03-bench.mjs): `calls` benchmark calls per
// side, the sides alternating (A B C A B C ...), median. Every timed call holds the GPU lock (`--timed`, through
// `benchmark: true`). Each side's unit is checked once (tensor.cuda-meaning) before its timed calls, which then run
// with the check marked done (`pending`), so a timed call is one compile-cached run.
// Sides:
//   today        the origin, today's lowering (runTixCuda)
//   split-today  the split program, today's lowering (a split contraction falls back to scalar code)
//   split        the split program, the split strategy (split-lowering.ts)
//   split-vN     the split strategy with contraction variant N forced (--variants)
//   node 05-bench.mjs [--calls 5] [--variants] [--no-split-today] case[:sums[:maxes]] ...
// where sums and maxes are a width for every one-axis reduction, or per statement: `out=256,z=32`.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix, lowerTixCuda, runCudaUnit } from '../../../../../../dist/tensor/index.js';
import { checkCudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';
import { splitKPass, splitMaxPass } from '../../../../../../dist/tensor/split-k.js';
import { lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';
const corpus = name => readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
const cases = {
  softmax: [corpus('softmax'), { x: [4096, 1024] }],
  layernorm: [corpus('layernorm'), { x: [4096, 1024], gamma: [1024], beta: [1024], eps: [1] }],
  attention: [corpus('attention'), { q: [1024, 64], k: [1024, 64], v: [1024, 64] }],
  mlp: [corpus('mlp'), { x: [1024, 256], w: [256, 1024], bias: [1024], v: [1024, 256], outBias: [256] }],
  'attention-score': [
    'fn score(q: f32[Q,D], k: f32[K,D]): f32[Q,K] { s[i,j] = (sum(d) q[i,d] * k[j,d]) / sqrt(D); return s; }',
    { q: [1024, 64], k: [1024, 64] },
  ],
  'attention-out': [
    'fn out(w: f32[Q,K], v: f32[K,V]): f32[Q,V] { o[i,c] = sum(j) w[i,j] * v[j,c]; return o; }',
    { w: [1024, 1024], v: [1024, 64] },
  ],
  'mlp-y': [
    'fn y(g: f32[N,H], v: f32[H,O], outBias: f32[O]): f32[N,O] { y[i,j] = (sum(k) g[i,k] * v[k,j]) + outBias[j]; return y; }',
    { g: [1024, 1024], v: [1024, 256], outBias: [256] },
  ],
  'row-sum': ['fn r(x: f32[N,C]): f32[N] { s[i] = sum(j) x[i,j]; return s; }', { x: [4096, 1024] }],
  'row-max': ['fn r(x: f32[N,C]): f32[N] { s[i] = max(j) x[i,j]; return s; }', { x: [4096, 1024] }],
  'dot-4096': ['fn d(a: f32[M,K], b: f32[K,N]): f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }', { a: [1, 4096], b: [4096, 1] }],
  'gemv-4096x1024': ['fn d(a: f32[M,K], b: f32[K,N]): f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }', { a: [4096, 1024], b: [1024, 1] }],
};
const args = process.argv.slice(2);
const calls = args.includes('--calls') ? +args[args.indexOf('--calls') + 1] : 5;
const variants = args.includes('--variants');
const splitToday = !args.includes('--no-split-today');
const names = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--calls');
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const digest = d => createHash('sha256').update(new Uint8Array(d.buffer)).digest('hex').slice(0, 12);
for (const spec of names) {
  const [name, w = '256', mw] = spec.split(':');
  const [text, shapes] = cases[name];
  const program = compileTix(text);
  const fn = program.current.value.functions[0];
  const random = seededRandom(20);
  const inputs = Object.fromEntries(
    fn.params.map(p => {
      const shape = shapes[p.name];
      const n = shape.reduce((a, b) => a * b, 1);
      const data = p.name === 'eps' ? Float32Array.of(1e-5) : Float32Array.from({ length: n }, () => 0.2 * random() - 0.1);
      return [p.name, { shape, data }];
    }),
  );
  const gate = { origin: program.origin, toleranceRule: 'running' };
  const plan = spec => (spec.includes('=') ? spec.split(',').map(e => e.split('=')).map(([s, n]) => ({ width: +n, statements: [s] })) : [{ width: +spec }]);
  let current = program.current;
  for (const [pass, spec] of [[splitKPass, w], [splitMaxPass, mw]])
    for (const params of spec ? plan(spec) : [])
      current = applyTransformationSync(pass, current, { params, inputs: gate }).artifact;
  const split = { origin: program.origin, current };
  const units = {
    today: [program, lowerTixCuda(program, fn.name).artifact],
    ...(splitToday && { 'split-today': [split, lowerTixCuda(split, fn.name).artifact] }),
    split: [split, lowerSplitCuda(split, fn.name)],
  };
  const checks = {};
  for (const [side, [p, unit]] of Object.entries(units)) {
    const v = await checkCudaLowering(p.current, fn.name, unit);
    checks[side] = v.accepted ? 'exact' : 'rejected: ' + v.reason;
  }
  const variantCount = units.split[1].value.kernels.find(k => k.variants)?.variants ?? 0;
  const sides = [...Object.keys(units), ...(variants ? Array.from({ length: variantCount }, (_, v) => 'split-v' + v) : [])];
  const times = Object.fromEntries(sides.map(s => [s, []])),
    digests = Object.fromEntries(sides.map(s => [s, new Set()]));
  const pending = { reason: 'checked once before the timed calls' };
  for (let c = 0; c < calls; c++)
    for (const side of sides) {
      const result = side.startsWith('split-v')
        ? (await runCudaBatch(units.split[1].value.source, current.value.functions[0], [inputs], {
            benchmark: true,
            variant: +side.slice(7),
            kernels: units.split[1].value.kernels,
          }))[0]
        : await runCudaUnit(units[side][0], fn.name, units[side][1], inputs, { benchmark: true, pending });
      times[side].push(result.gpuMs);
      digests[side].add(digest(result.data));
    }
  const out = { name, sums: w, ...(mw && { maxes: mw }), shapes, checks };
  for (const s of sides)
    out[s] = { median: +median(times[s]).toFixed(4), calls: times[s].map(t => +t.toFixed(4)), digests: [...digests[s]] };
  console.log(JSON.stringify(out));
}
