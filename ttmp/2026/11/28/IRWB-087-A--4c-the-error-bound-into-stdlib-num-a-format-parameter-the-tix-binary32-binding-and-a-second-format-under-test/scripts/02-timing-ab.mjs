// IRWB-087-A decision 4C-3: does the Tix binding (one delegation level into stdlib/num) cost anything on the
// per-element path? The machine is shared and loaded (load average ~15 on 8 cores at the time), so before/after
// wall timings of tests/tensor/tolerance.test.mjs are not comparable (before: ~2.2 s at load ~1; after: ~10.6 s
// at load 15 — other agents, not the change). This probe instead runs the OLD bodies (copied verbatim from
// src/tensor/error-bound.ts at 8bf72fc, before the move) and the NEW binding (dist/tensor/error-bound.js) in
// one process, interleaved batches, and reports ns per call per arm.
import { opBound as newOpBound, sumBound as newSumBound, fmaBound as newFmaBound, fusedSumBound as newFused, constantBound as newConstant } from '../../../../../../dist/tensor/error-bound.js';

// ---- the old bodies, verbatim from 8bf72fc ----
const U = 2 ** -24 * (1 + 2 ** -26);
const ETA = 2 ** -150;
const FLT_MAX = (2 - 2 ** -23) * 2 ** 127;
function claim(y, e) {
  return Math.abs(y) + e <= FLT_MAX ? e : Infinity;
}
function rounded(y, p) {
  return claim(y, p + U * (Math.abs(y) + p) + ETA);
}
const oldConstant = c => claim(c, Math.abs(Math.fround(c) - c));
function oldOpBound(op, a, ea, b, eb, y) {
  switch (op) {
    case '+':
    case '-':
      return claim(y, ea + eb + U * (Math.abs(y) + ea + eb));
    case '*':
      return rounded(y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb);
    case '/':
      return eb < Math.abs(b) ? rounded(y, (ea + Math.abs(y) * eb) / (Math.abs(b) - eb)) : Infinity;
    case 'neg':
      return ea;
    case 'max':
    case 'min':
      return claim(y, Math.max(ea, eb));
    case 'exp':
      return rounded(y, y * Math.expm1(ea));
    case 'log':
      return ea < a ? rounded(y, -Math.log1p(-ea / a)) : Infinity;
    case 'sqrt':
      return ea <= a ? rounded(y, Math.sqrt(a) - Math.sqrt(a - ea)) : Infinity;
    case 'tanh': {
      const t = Math.tanh(Math.max(0, Math.abs(a) - ea));
      return rounded(y, ea < Infinity ? ea * (1 - t * t) : Infinity);
    }
  }
}
function oldSumBound(n, magnitudes, errors) {
  if (n <= 1) return errors < Infinity ? errors : Infinity;
  const k = (n - 1) * U,
    gamma = k / (1 - k);
  return k < 1 && (1 + gamma) * magnitudes <= FLT_MAX ? errors + gamma * magnitudes : Infinity;
}
function oldFmaBound(a, ea, b, eb, c, ec, y) {
  return rounded(y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb + ec);
}
function oldFusedSumBound(n, magnitudes, errors) {
  if (n === 0) return 0;
  const k = n * U,
    gamma = k / (1 - k),
    eta = n * ETA * (1 + gamma);
  return k < 1 && (1 + gamma) * magnitudes + eta <= FLT_MAX ? errors + gamma * magnitudes + eta : Infinity;
}
// ---- end of the old bodies ----

// a deterministic mulberry32, so both arms see the same operands
let s = 0x9e3779b9;
const rand = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// one workload draw = the operands of one call of each of the five functions (like one element's worth of a
// reduce body: a product op, the constant that loaded it, the accumulation bookkeeping, an fma step)
const draw = () => {
  const a = (rand() * 2 - 1) * 10,
    b = (rand() * 2 - 1) * 10,
    c = (rand() * 2 - 1) * 10;
  return {
    op: ['+', '-', '*', '/', 'neg', 'max', 'min', 'exp', 'log', 'sqrt', 'tanh'][Math.floor(rand() * 11)],
    a,
    ea: rand() * 1e-3,
    b,
    eb: rand() * 1e-3,
    c,
    ec: rand() * 1e-3,
    y: (rand() * 2 - 1) * 100,
    n: 1 + Math.floor(rand() * 64),
    magnitudes: rand() * 1e6,
    errors: rand() * 1e3,
    k: rand() * 1000,
  };
};

const run = (arm, w, sink) => {
  let r = 0;
  r += arm.constantBound(w.k);
  r += arm.opBound(w.op, w.a, w.ea, w.b, w.eb, w.y);
  r += arm.fmaBound(w.a, w.ea, w.b, w.eb, w.c, w.ec, w.y);
  r += arm.sumBound(w.n, w.magnitudes, w.errors);
  r += arm.fusedSumBound(w.n, w.magnitudes, w.errors);
  sink.push(r);
  return r;
};

const OLD = { constantBound: oldConstant, opBound: oldOpBound, fmaBound: oldFmaBound, sumBound: oldSumBound, fusedSumBound: oldFusedSumBound };
const NEW = { constantBound: newConstant, opBound: newOpBound, fmaBound: newFmaBound, sumBound: newSumBound, fusedSumBound: newFused };

// warmup both arms and JIT, then interleaved batches: 12 batches x 200k workload draws per arm
const oldSink = [],
  newSink = [];
for (let i = 0; i < 20000; i++) {
  const w = draw();
  run(OLD, w, oldSink);
  run(NEW, w, newSink);
}
oldSink.length = 0;
newSink.length = 0;
const BATCHES = 12,
  DRAWS = 200000;
const times = { old: [], new: [] };
for (let batch = 0; batch < BATCHES; batch++) {
  // one workload array per batch: both arms run the same draws, so the sinks must agree bit for bit
  const work = Array.from({ length: DRAWS }, draw);
  const arms = batch % 2 === 0 ? [['old', OLD, oldSink], ['new', NEW, newSink]] : [['new', NEW, newSink], ['old', OLD, oldSink]];
  for (const [name, arm, sink] of arms) {
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < DRAWS; i++) run(arm, work[i], sink);
    times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
}
const ns = ts => (ts.reduce((x, y) => x + y, 0) / ts.length) * 1e6 / (DRAWS * 5);   // ms per batch -> ns per call
const med = ts => [...ts].sort((x, y) => x - y)[Math.floor(ts.length / 2)];
console.log(JSON.stringify({
  batches: BATCHES,
  drawsPerBatchPerArm: DRAWS,
  old: { meanMsPerBatch: times.old.reduce((x, y) => x + y, 0) / BATCHES, medianMsPerBatch: med(times.old), nsPerCall: ns(times.old) },
  new: { meanMsPerBatch: times.new.reduce((x, y) => x + y, 0) / BATCHES, medianMsPerBatch: med(times.new), nsPerCall: ns(times.new) },
  oldBatchesMs: times.old.map(t => Math.round(t * 10) / 10),
  newBatchesMs: times.new.map(t => Math.round(t * 10) / 10),
  // the two arms must agree bit for bit on every draw (the sinks collect sums; compare those)
  agree: oldSink.length === newSink.length && oldSink.every((v, i) => Object.is(v, newSink[i])),
}));
