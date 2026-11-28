import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { lowerParallelSums, splitTix } from '../../../../../../dist/tensor/cuda-split.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';

const corpus = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const source = name => readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
const cases = {
  'attention-score': [
    'fn score(q: f32[Q,D], k: f32[K,D]): f32[Q,K] { s[i,j] = (sum(d) q[i,d] * k[j,d]) / sqrt(D); return s; }',
    { q: [1024, 64], k: [1024, 64] },
  ],
  'attention-out': [
    'fn out(w: f32[Q,K], v: f32[K,V]): f32[Q,V] { o[i,c] = sum(j) w[i,j] * v[j,c]; return o; }',
    { w: [1024, 1024], v: [1024, 64] },
  ],
  'row-sum': [
    'fn rows(x: f32[N,D]): f32[N] { y[i] = sum(j) x[i,j]; return y; }',
    { x: [4096, 1024] },
  ],
  softmax: [source('softmax'), { x: [4096, 1024] }],
  layernorm: [source('layernorm'), { x: [4096, 1024], gamma: [1024], beta: [1024], eps: [1] }],
};

const [action, ...args] = process.argv.slice(2);
if (action !== 'check' && action !== '--timed') throw Error('Use check or --timed');
const widths = args[0].split(',').map(Number);
const names = args.slice(1);
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const digest = data => createHash('sha256').update(new Uint8Array(data.buffer)).digest('hex').slice(0, 16);
for (const name of names.includes('corpus') ? corpus : names) {
  const [text, shapes] = action === '--timed' ? cases[name] : [cases[name]?.[0] ?? source(name)];
  const origin = compileTix(text);
  const fn = origin.current.value.functions[0];
  const candidates = widths.map(width => ({ width, ...splitTix(origin, width) }));
  const units = candidates.map(c => lowerParallelSums(c.program, fn.name));
  if (action === 'check') {
    for (const [i, { width, split }] of candidates.entries()) {
      const exact = await units[i].check();
      const kernels = units[i].scheduled.schedule.value.kernels.map(k => [k.group.statements[0], k.split ? 'split-k' : k.kind]);
      console.log(JSON.stringify({ name, width, tolerance: split.changed ? 'accepted' : 'identity', exact, kernels }));
      if (!exact.accepted) process.exitCode = 1;
    }
    continue;
  }
  const random = seededRandom(20);
  const inputs = Object.fromEntries(fn.params.map(p => {
    const shape = shapes[p.name];
    const data = p.name === 'eps' ? Float32Array.of(1e-5) :
      Float32Array.from({ length: shape.reduce((a, b) => a * b, 1) }, () => 0.2 * random() - 0.1);
    return [p.name, { shape, data }];
  }));
  const today = lowerTixCuda(origin, fn.name).artifact.value;
  const sides = [today, ...units.map(u => u.unit.value)];
  const times = sides.map(() => []);
  const hashes = sides.map(() => new Set());
  for (let call = 0; call < 5; call++) {
    for (const [i, { source, kernels }] of sides.entries()) {
      const [result] = await runCudaBatch(source, fn, [inputs], { benchmark: true, kernels });
      times[i].push(result.gpuMs);
      hashes[i].add(digest(result.data));
    }
  }
  console.log(JSON.stringify({ name, shapes, medians: times.map(median), times, widths, hashes: hashes.map(h => [...h]) }));
  if (hashes.some(h => h.size !== 1)) throw Error('GPU output changed across repeated timing calls');
}
