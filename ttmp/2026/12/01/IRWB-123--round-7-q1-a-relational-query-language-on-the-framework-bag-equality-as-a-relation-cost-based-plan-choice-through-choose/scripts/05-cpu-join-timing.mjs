#!/usr/bin/env node
// IRWB-123 probe 05: what measured CPU cost looks like for a query interpreter in JavaScript. Two physical join
// operators (nested loop, hash) on generated tables of several sizes, timed interleaved; the spread of repeated
// timings, the ratio between operators, the size at which they cross, and how a textbook cost formula ranks them.
// Pure JavaScript, no framework import, no GPU.
//   node ttmp/2026/12/01/IRWB-123--*/scripts/05-cpu-join-timing.mjs > .../scripts/05-cpu-join-timing.out.txt
let s = 12345;
const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
const table = (n, keys) => Array.from({ length: n }, (_, i) => ({ k: Math.floor(rnd() * keys), v: i }));

const nlj = (L, R) => {
  const out = [];
  for (const l of L) for (const r of R) if (l.k === r.k) out.push({ l: l.v, r: r.v });
  return out;
};
const hash = (L, R) => {
  const t = new Map();
  for (const r of R) (t.get(r.k) ?? t.set(r.k, []).get(r.k)).push(r);
  const out = [];
  for (const l of L) for (const r of t.get(l.k) ?? []) out.push({ l: l.v, r: r.v });
  return out;
};
const time = (f, L, R) => {
  const t = process.hrtime.bigint();
  const out = f(L, R);
  return [Number(process.hrtime.bigint() - t) / 1e6, out.length];
};
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const q = (xs, p) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * p)];

console.log('# Probe 05: measured CPU cost of two join operators in a JavaScript interpreter\n');
console.log('Each size: 3 warm-up runs, then 31 interleaved runs of each operator; times in ms.');
console.log('cost model: nested loop |L|*|R| comparisons; hash |L|+|R| (build + probe) plus output rows.\n');
console.log('|L| x |R| (keys) | out rows | nested loop median [q10, q90] | hash median [q10, q90] | nlj/hash | spread q90/q10 (nlj, hash) | model nlj/hash');
for (const [n, m, keys] of [
  [4, 4, 4], [16, 16, 8], [64, 64, 16], [256, 256, 64], [1000, 1000, 100], [3000, 3000, 300], [1000, 10, 10], [10, 1000, 10],
]) {
  const Lt = table(n, keys), Rt = table(m, keys);
  for (let i = 0; i < 3; i++) (nlj(Lt, Rt), hash(Lt, Rt));
  const a = [], b = [];
  let rows = 0;
  for (let i = 0; i < 31; i++) {
    const [x, r1] = time(nlj, Lt, Rt);
    const [y, r2] = time(hash, Lt, Rt);
    if (r1 !== r2) throw Error('operators disagree');
    rows = r1;
    a.push(x);
    b.push(y);
  }
  const ma = median(a), mb = median(b);
  const model = (n * m) / (n + m + rows);
  console.log(
    `${`${n} x ${m} (${keys})`.padEnd(17)}| ${String(rows).padStart(8)} | ${ma.toFixed(4)} [${q(a, 0.1).toFixed(4)}, ${q(a, 0.9).toFixed(4)}] | ${mb.toFixed(4)} [${q(b, 0.1).toFixed(4)}, ${q(b, 0.9).toFixed(4)}] | ${(ma / mb).toFixed(2)} | ${(q(a, 0.9) / q(a, 0.1)).toFixed(2)}, ${(q(b, 0.9) / q(b, 0.1)).toFixed(2)} | ${model.toFixed(2)}`,
  );
}

// run-to-run: the same comparison measured five times (the median ratio each time) at a size near the crossover
console.log('\nRun-to-run at 16 x 16 (8 keys): the nlj/hash median ratio of five independent 31-run measurements');
const Lt = table(16, 8), Rt = table(16, 8);
const ratios = [];
for (let k = 0; k < 5; k++) {
  const a = [], b = [];
  for (let i = 0; i < 31; i++) {
    a.push(time(nlj, Lt, Rt)[0]);
    b.push(time(hash, Lt, Rt)[0]);
  }
  ratios.push((median(a) / median(b)).toFixed(2));
}
console.log(`  ${ratios.join(', ')}`);
