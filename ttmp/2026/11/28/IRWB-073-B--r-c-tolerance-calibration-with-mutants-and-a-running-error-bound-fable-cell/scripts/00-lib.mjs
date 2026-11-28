// IRWB-073-B: shared by the probes: the corpus, case pools, and one case's verdict data for a candidate function.
// Run from the worktree root after `npm run build`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const dist = p => import(path.join(ROOT, 'dist', p));
export const T = await dist('tensor/index.js');
export const C = await dist('tensor/contract.js');
export const E = await dist('tensor/evaluate.js');
export const P = await dist('tensor/passes.js');
export const IR = await dist('tensor/ir.js');
export const M = await dist('tensor/model.js');
export const { seededRandom } = await dist('framework/contracts/index.js');
export const { createIRArtifact } = await dist('framework/ir/index.js');
export const { applyTransformationSync, applyNativePassSync } = await dist('framework/passes/index.js');
export const MUT = await import(path.join(ROOT, 'tests/tensor/mutants.mjs'));

export const PROGRAMS = fs.readdirSync(path.join(ROOT, 'corpus/tensor')).sort();
export function program(name) {
  return T.compileTix(fs.readFileSync(path.join(ROOT, 'corpus/tensor', name, 'main.tix'), 'utf8'));
}
export const artifact = fn => createIRArtifact(IR.adapter, 'tix', { functions: [fn] });

const half = [1, 0, 0, 0, 2 ** -24, 2 ** -24, 2 ** -24];
/** The gate's three streams, and four it was not tuned on (scale and cancellation). */
export const STREAMS = {
  signed: r => 2 * r() - 1,
  positive: r => 0.25 + 0.75 * r(),
  'half-ulp': (_r, i) => half[i % half.length],
  tiny: r => (2 * r() - 1) * 2 ** -20,
  huge: r => (2 * r() - 1) * 2 ** 20,
  offset: r => 1024 + (2 * r() - 1),
  alternating: (r, i) => (i % 2 ? -1 : 1) * (1024 + r()),
};
export const TODAY_STREAMS = ['signed', 'positive', 'half-ulp'];
export const SCALE_STREAMS = ['tiny', 'huge', 'offset', 'alternating'];

/**
 * A pool of cases for `fn` (the origin): `shapes` draws of every shape symbol from 1..maxSize, each under every
 * stream. A case is `{ shapeValues, stream, inputs, ref }`, `ref` the f64 value with its running bound. Draws the
 * sampler would refuse (a negative dimension, more than 4096 elements, more than 1e6 steps) are skipped, as are
 * all-empty results.
 */
export function pool(fn, { shapes, streams, seed, maxSize = 8 }) {
  const random = seededRandom(seed);
  const symbols = [...new Set(fn.params.flatMap(p => p.shape.map(M.plain).filter(Boolean)))].sort();
  const out = [];
  for (let d = 0; d < shapes; d++) {
    const shapeValues = symbols.map(() => 1 + Math.floor(random() * maxSize));
    const dims = new Map(symbols.map((s, i) => [s, shapeValues[i]]));
    const shapesOf = fn.params.map(p => p.shape.map(a => M.value(a, dims)));
    if (shapesOf.some(s => s.some(x => x < 0) || E.size(s) > 4096)) continue;
    for (const stream of streams) {
      const inputs = Object.create(null);
      fn.params.forEach((p, j) => {
        const shape = shapesOf[j];
        inputs[p.name] = {
          shape,
          data: Float32Array.from({ length: E.size(shape) }, (_, i) => STREAMS[stream](random, i)),
        };
      });
      try {
        const ref = E.evaluateBounded(fn, inputs, true);
        if (ref.data.length) out.push({ shapeValues, stream, inputs, ref });
      } catch (error) {
        if (!(error instanceof E.OutsideSample)) throw error;
      }
    }
  }
  return out;
}
/** Today's cases of the gate for `fn`, with the running bound attached (the same inputs under either rule). */
export function todayCases(fn) {
  return C.cases(fn, fn, 'tolerance', seededRandom(C.seed), false, 'running').map(s => ({
    shapeValues: s.shapeValues,
    stream: s.stream,
    inputs: s.inputs,
    ref: s.reference,
  }));
}
export const finiteRef = c => c.ref.data.every(Number.isFinite);

/**
 * One case against a candidate function, in f32:
 *   fixed, running: does the rule reject the candidate on this case (the gate's own verdict functions);
 *   rFixed, rRunning: the largest |a - b| / bound over the elements the rule compares (the rule rejects at bound
 *   scale c iff the ratio exceeds c); Infinity for a non-finite candidate or a shape change.
 * `fixed` is undefined when the reference is not finite (the fixed rule does not sample such a case).
 */
export function judge(c, fn) {
  const { ref } = c;
  let got;
  try {
    got = E.evaluate(fn, c.inputs, 'f32');
  } catch {
    got = undefined;
  }
  const sampled = finiteRef(c);
  if (!got || JSON.stringify(got.shape) !== JSON.stringify(ref.shape))
    return { fixed: sampled ? true : undefined, running: true, rFixed: Infinity, rRunning: Infinity };
  let fixed = false,
    running = false,
    rFixed = 0,
    rRunning = 0;
  for (let i = 0; i < ref.data.length; i++) {
    const a = ref.data[i],
      e = ref.bound[i],
      b = got.data[i];
    if (sampled) {
      if (C.fixedVerdict(a, b) === 'differ') fixed = true;
      rFixed = Math.max(rFixed, Number.isFinite(b) ? Math.abs(a - b) / (2e-6 + 2e-5 * Math.abs(a)) : Infinity);
    }
    const v = C.runningVerdict(a, e, b);
    if (v === 'differ') running = true;
    if (Number.isFinite(a) && e < Infinity) {
      const d = Number.isFinite(b) ? Math.abs(a - b) : Infinity;
      rRunning = Math.max(rRunning, d === 0 ? 0 : d / e);
    }
  }
  return { fixed: sampled ? fixed : undefined, running, rFixed, rRunning };
}
/** The largest |m64 - a| / e over a case's conclusive elements: the candidate's real effect in units of the bound. */
export function effect(c, fn) {
  let got;
  try {
    got = E.evaluate(fn, c.inputs, 'f64');
  } catch {
    return Infinity;
  }
  if (JSON.stringify(got.shape) !== JSON.stringify(c.ref.shape)) return Infinity;
  let r = 0;
  for (let i = 0; i < c.ref.data.length; i++) {
    const a = c.ref.data[i],
      e = c.ref.bound[i];
    if (!Number.isFinite(a) || !(e < Infinity)) continue;
    const d = Math.abs(got.data[i] - a);
    r = Math.max(r, d === 0 ? 0 : d === d ? d / e : Infinity);
  }
  return r;
}
/** The expected miss of a random n-case subset of a pool of `size` cases, `kills` of which reject the mutant. */
export function missAt(size, kills, n) {
  if (n > size) return NaN;
  let p = 1;
  for (let i = 0; i < n; i++) p *= (size - kills - i) / (size - i);
  return Math.max(p, 0);
}
export const fmt = (x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : String(x));
