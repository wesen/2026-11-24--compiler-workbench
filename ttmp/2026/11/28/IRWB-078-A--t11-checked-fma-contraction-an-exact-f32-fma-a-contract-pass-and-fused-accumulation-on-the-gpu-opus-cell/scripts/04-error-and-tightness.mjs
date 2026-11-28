// IRWB-078-A script 04: the error of contraction on the corpus, in the evaluator (the GPU computes the same words:
// the lowering is exact against each program). Per program and input stream, at moderate shapes:
//   - f32 (uncontracted) and contracted f32 against f64: max |error|, and normwise max|error| / max|f64|;
//   - contracted against uncontracted f32: share of elements that differ, max distance in binary32 ulps;
//   - the bound's tightness: |error| / bound, max and median over elements with a finite bound, for the origin's
//     running bound (uncontracted and contracted results) and the contracted program's own bound (FMA rules).
//   node scripts/04-error-and-tightness.mjs > results/04-error.jsonl
import { evaluate, evaluateBounded } from '../../../../../../dist/tensor/evaluate.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';
import { corpus, programs } from './00-lib.mjs';

const shapes = {
  matmul: { a: [64, 1024], b: [1024, 64] },
  attention: { q: [64, 32], k: [256, 32], v: [256, 32] },
  mlp: { x: [32, 256], w: [256, 128], bias: [128], v: [128, 32], outBias: [32] },
  layernorm: { x: [64, 512], gamma: [512], beta: [512], eps: [1] },
  conv2d: { x: [2, 8, 16, 16], kernel: [8, 8, 3, 3] },
  softmax: { x: [64, 512] },
};
const streams = {
  signed: r => 0.2 * r() - 0.1, // T6's benchmark inputs
  positive: r => 0.25 + 0.75 * r(),
};
const f32 = new Float32Array(1),
  i32 = new Int32Array(f32.buffer);
const ordered = x => {
  f32[0] = x;
  return i32[0] < 0 ? -0x80000000 - i32[0] : i32[0];
};
const ulps = (a, b) => Math.abs(ordered(a) - ordered(b));
const median = xs => (xs.length ? [...xs].sort((a, b) => a - b)[xs.length >> 1] : null);
const g = x => +x.toPrecision(3);
for (const [name, s] of Object.entries(shapes)) {
  const { exact, contracted } = programs(corpus(name));
  const origin = exact.current.value.functions[0],
    fused = contracted.current.value.functions[0];
  for (const [stream, draw] of Object.entries(streams)) {
    const random = seededRandom(20);
    const inputs = Object.fromEntries(
      origin.params.map(p => {
        const n = s[p.name].reduce((a, b) => a * b, 1);
        const data = p.name === 'eps' ? Float32Array.of(1e-5) : Float32Array.from({ length: n }, () => draw(random));
        return [p.name, { shape: s[p.name], data }];
      }),
    );
    const ref = evaluateBounded(origin, inputs),
      own = evaluateBounded(fused, inputs);
    const a = evaluate(origin, inputs, 'f32').data,
      b = evaluate(fused, inputs, 'f32').data;
    const scale = Math.max(...ref.data.map(Math.abs));
    const err = y => Array.from(y, (v, i) => Math.abs(v - ref.data[i]));
    const ea = err(a),
      eb = err(b);
    const ratio = (e, bound) => e.map((x, i) => (bound[i] < Infinity && bound[i] > 0 ? x / bound[i] : null)).filter(x => x !== null);
    const row = {
      name,
      stream,
      elements: a.length,
      f32: { maxErr: g(Math.max(...ea)), normwise: g(Math.max(...ea) / scale) },
      contracted: { maxErr: g(Math.max(...eb)), normwise: g(Math.max(...eb) / scale) },
      vsF32: {
        differ: +(Array.from(a).filter((v, i) => !Object.is(v, b[i])).length / a.length).toFixed(3),
        maxUlps: Math.max(...Array.from(a, (v, i) => ulps(v, b[i]))),
      },
      tightness: {},
    };
    for (const [label, e, bound] of [
      ['f32/originBound', ea, ref.bound],
      ['contracted/originBound', eb, ref.bound],
      ['contracted/ownBound', eb, own.bound],
    ]) {
      const r = ratio(e, bound);
      row.tightness[label] = { max: g(Math.max(...r)), median: g(median(r)), finite: r.length };
    }
    const boundRatio = ratio(own.bound, ref.bound);
    row.ownOverOriginBound = { max: g(Math.max(...boundRatio)), median: g(median(boundRatio)) };
    console.log(JSON.stringify(row));
  }
}
