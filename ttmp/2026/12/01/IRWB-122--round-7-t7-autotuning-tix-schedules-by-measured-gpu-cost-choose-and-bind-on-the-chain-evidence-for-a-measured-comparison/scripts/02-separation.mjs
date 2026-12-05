// IRWB-122 probe 02 (CPU only): from probe 01's timings, how many repetitions separate two variants that differ by
// 2, 5, 10 or 20 percent, and how often a rule says "faster" when nothing differs.
//
// For each program of 01-noise-and-cost.out.txt:
//   - spread: median, MAD, robust CV (1.4826 MAD / median), min, max, of the samples between processes and within one;
//   - power by resampling: draw n samples with replacement from the program's between-process samples for A, and n
//     for B from the same samples multiplied by (1 + d). Two decision rules on each pair:
//       MW     the two-sided Mann-Whitney test at alpha 0.05 (exact null distribution; ties by mid-ranks and the
//              normal approximation with tie correction);
//       HL     the Hodges-Lehmann estimate of the shift of log-times with its distribution-free confidence interval
//              (Moses), at confidence >= 0.95: "B slower than A by at least m" holds when the interval's lower end
//              exceeds log(1 + m), with the minimum effect m = 1%.
//     d = 0 gives the false-positive rate. 2,000 trials per cell, seeded.
//
//   node 02-separation.mjs [01-noise-and-cost.out.txt]
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? new URL('01-noise-and-cost.out.txt', import.meta.url);
const rows = readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));

let seed = 12345;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const sorted = xs => [...xs].sort((a, b) => a - b);
const median = xs => {
  const s = sorted(xs);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const mad = xs => {
  const m = median(xs);
  return median(xs.map(x => Math.abs(x - m)));
};

/** Exact null distribution of U (count of pairs a < b) for sample sizes n, m without ties: counts[u]. */
const dists = new Map();
function uCounts(n, m) {
  const key = n + ',' + m;
  if (dists.has(key)) return dists.get(key);
  // f(n, m, u) = f(n - 1, m, u - m) + f(n, m - 1, u)
  const memo = new Map();
  const f = (a, b) => {
    const k = a + ',' + b;
    if (memo.has(k)) return memo.get(k);
    let out;
    if (a === 0 || b === 0) out = [1];
    else {
      const x = f(a - 1, b),
        y = f(a, b - 1);
      out = new Array(a * b + 1).fill(0);
      x.forEach((c, u) => (out[u + b] += c));
      y.forEach((c, u) => (out[u] += c));
    }
    memo.set(k, out);
    return out;
  };
  const counts = f(n, m);
  dists.set(key, counts);
  return counts;
}
/** The largest k with P(U <= k - 1) <= alpha / 2 (exact, no ties): Moses' interval is [D_(k), D_(nm + 1 - k)]. */
function mosesK(n, m, alpha) {
  const counts = uCounts(n, m);
  const total = counts.reduce((a, b) => a + b, 0);
  let cum = 0,
    k = 0;
  for (let u = 0; u < counts.length; u++) {
    cum += counts[u];
    if (cum / total > alpha / 2) break;
    k = u + 1;
  }
  return { k, confidence: 1 - (2 * counts.slice(0, k).reduce((a, b) => a + b, 0)) / total };
}
/** Two-sided Mann-Whitney p-value; exact when there are no ties. */
function mannWhitney(a, b) {
  const all = [...a.map(v => [v, 0]), ...b.map(v => [v, 1])].sort((x, y) => x[0] - y[0]);
  const ranks = new Array(all.length);
  let ties = 0;
  for (let i = 0; i < all.length; ) {
    let j = i;
    while (j + 1 < all.length && all[j + 1][0] === all[i][0]) j++;
    for (let k = i; k <= j; k++) ranks[k] = (i + j) / 2 + 1;
    if (j > i) ties += (j - i + 1) ** 3 - (j - i + 1);
    i = j + 1;
  }
  const n = a.length,
    m = b.length;
  const ra = all.reduce((s, [, g], i) => s + (g === 0 ? ranks[i] : 0), 0);
  const u = ra - (n * (n + 1)) / 2; // pairs with a > b
  if (!ties) {
    const counts = uCounts(n, m);
    const total = counts.reduce((x, y) => x + y, 0);
    const lo = Math.min(u, n * m - u);
    const tail = counts.slice(0, Math.floor(lo) + 1).reduce((x, y) => x + y, 0) / total;
    return Math.min(1, 2 * tail);
  }
  const N = n + m;
  const sd = Math.sqrt(((n * m) / 12) * (N + 1 - ties / (N * (N - 1))));
  const z = (Math.abs(u - (n * m) / 2) - 0.5) / sd;
  return Math.min(1, 2 * (1 - phi(z)));
}
function phi(z) {
  // Abramowitz-Stegun 26.2.17
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
/** Moses' interval for the shift of log-times from a to b. */
function hlInterval(a, b, alpha = 0.05) {
  const diffs = [];
  for (const x of a) for (const y of b) diffs.push(Math.log(y) - Math.log(x));
  diffs.sort((p, q) => p - q);
  const { k, confidence } = mosesK(a.length, b.length, alpha);
  if (k < 1) return { lo: -Infinity, hi: Infinity, estimate: median(diffs), confidence: 1 };
  return { lo: diffs[k - 1], hi: diffs[diffs.length - k], estimate: median(diffs), confidence };
}
const draw = (xs, n) => Array.from({ length: n }, () => xs[Math.floor(random() * xs.length)]);

const ns = [3, 4, 5, 7, 10, 15, 20];
const effects = [0, 0.01, 0.02, 0.05, 0.1, 0.2];
const trials = 2000;
const margin = Math.log(1.01);
for (const r of rows) {
  const spread = xs => ({
    median: +median(xs).toFixed(5),
    mad: +mad(xs).toFixed(5),
    robustCV: +((1.4826 * mad(xs)) / median(xs)).toFixed(4),
    min: Math.min(...xs),
    max: Math.max(...xs),
    maxOverMedian: +(Math.max(...xs) / median(xs)).toFixed(3),
  });
  const pool = r.between.gpuMs;
  const power = {};
  for (const n of ns) {
    power[n] = {};
    const { confidence } = mosesK(n, n, 0.05);
    for (const d of effects) {
      let mw = 0,
        hl = 0;
      for (let t = 0; t < trials; t++) {
        const a = draw(pool, n),
          b = draw(pool, n).map(x => x * (1 + d));
        if (mannWhitney(a, b) < 0.05) mw++;
        if (hlInterval(a, b).lo > margin) hl++;
      }
      power[n][d] = { mw: +(mw / trials).toFixed(3), hl: +(hl / trials).toFixed(3) };
    }
    power[n].hlConfidence = +confidence.toFixed(4);
  }
  console.log(
    JSON.stringify({
      name: r.name,
      between: spread(r.between.gpuMs),
      within: spread(r.within.gpuMs),
      wallMs: { betweenMedian: median(r.between.wallMs), withinCall: r.within.wallMs, calls: r.within.gpuMs.length },
      checkMs: r.checkMs,
      uncachedCallMs: r.uncachedCallMs,
      power,
    }),
  );
}
