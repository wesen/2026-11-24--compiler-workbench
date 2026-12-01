// IRWB-122 probe 04 (CPU only): the guide's proposed decision rule for `choose` by a sampled cost, exercised two ways.
//
// The rule (guide section 6.4): the first alternative is the incumbent. At each look n in LOOKS, take the first n
// samples of every accepted alternative; the challenger is the alternative with the least median; compare
// "challenger faster than incumbent by at least MARGIN" with Moses' interval for the Hodges-Lehmann shift of
// log-times at confidence >= 1 - ALPHA / LOOKS.length (Bonferroni over the looks):
//   holds   -> the challenger wins; stop
//   fails   -> the incumbent stays; stop
//   unknown -> next look; after the last look the incumbent stays.
//
// 1. Simulation on probe 01's between-process samples: k alternatives besides the incumbent, all drawn from one
//    program's samples; under the null every alternative is the incumbent's distribution (how often does the rule
//    switch?), else one alternative is faster by d (how often does it find it?). 2,000 trials, seeded.
// 2. Replay on probe 03's measured candidates: what the rule would have chosen for each program, with the samples in
//    the order they were taken, and the winner's true median ratio to the default.
//
//   node 04-choose-rule.mjs [01-noise-and-cost.out.txt] [03-knob-sweep.out.txt]
import { readFileSync } from 'node:fs';

const LOOKS = [5, 10, 15],
  MARGIN = 0.02,
  ALPHA = 0.05;
const here = name => new URL(name, import.meta.url);
const noise = readFileSync(process.argv[2] ?? here('01-noise-and-cost.out.txt'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const sweep = readFileSync(process.argv[3] ?? here('03-knob-sweep.out.txt'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

let seed = 777;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const memo = new Map();
function uCounts(n, m) {
  const k = n + ',' + m;
  if (memo.has(k)) return memo.get(k);
  let out;
  if (n === 0 || m === 0) out = [1];
  else {
    const x = uCounts(n - 1, m),
      y = uCounts(n, m - 1);
    out = new Array(n * m + 1).fill(0);
    x.forEach((c, u) => (out[u + m] += c));
    y.forEach((c, u) => (out[u] += c));
  }
  memo.set(k, out);
  return out;
}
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
  return k;
}
/** Evidence-shaped comparison: is `a` faster than `b` by at least MARGIN? (speedup = b / a) */
function faster(a, b, alpha) {
  const d = [];
  for (const x of a) for (const y of b) d.push(Math.log(y) - Math.log(x)); // log speedup
  d.sort((p, q) => p - q);
  const k = mosesK(a.length, b.length, alpha);
  const lo = k ? d[k - 1] : -Infinity,
    hi = k ? d[d.length - k] : Infinity;
  const need = Math.log(1 + MARGIN);
  const verdict = lo >= need ? 'holds' : hi < need ? 'fails' : 'unknown';
  return { verdict, speedup: [Math.exp(lo), Math.exp(median(d)), Math.exp(hi)].map(v => +v.toFixed(4)) };
}
function decide(alternatives) {
  // alternatives: [{ name, samples }], index 0 the incumbent; all accepted
  for (const [i, n] of LOOKS.entries()) {
    const cut = alternatives.map(a => ({ ...a, s: a.samples.slice(0, n) }));
    const challenger = cut.slice(1).reduce((best, a) => (!best || median(a.s) < median(best.s) ? a : best), undefined);
    if (!challenger) return { winner: cut[0].name, look: n, reason: 'one alternative' };
    const e = faster(challenger.s, cut[0].s, ALPHA / LOOKS.length);
    if (e.verdict === 'holds') return { winner: challenger.name, look: n, comparison: e };
    if (e.verdict === 'fails') return { winner: cut[0].name, look: n, challenger: challenger.name, comparison: e };
    if (i === LOOKS.length - 1) return { winner: cut[0].name, look: n, challenger: challenger.name, comparison: e, reason: 'unknown after the last look' };
  }
}

// 1. simulation
const draw = (xs, n) => Array.from({ length: n }, () => xs[Math.floor(random() * xs.length)]);
const trials = 2000;
for (const r of noise) {
  const pool = r.between.gpuMs;
  const rows = {};
  for (const k of [1, 4, 8])
    for (const d of [0, 0.02, 0.05, 0.1, 0.2]) {
      let switched = 0,
        found = 0,
        samples = 0;
      for (let t = 0; t < trials; t++) {
        const alts = [{ name: 'incumbent', samples: draw(pool, 15) }];
        for (let j = 0; j < k; j++)
          alts.push({ name: 'a' + j, samples: draw(pool, 15).map(x => (j === 0 ? x / (1 + d) : x)) });
        const out = decide(alts);
        if (out.winner !== 'incumbent') switched++;
        if (out.winner === 'a0') found++;
        samples += out.look * (k + 1);
      }
      rows[`k=${k},d=${d}`] = {
        switched: +(switched / trials).toFixed(3),
        foundFaster: +(found / trials).toFixed(3),
        meanSamples: +(samples / trials).toFixed(1),
      };
    }
  console.log(JSON.stringify({ simulation: r.name, rule: { LOOKS, MARGIN, ALPHA }, rows }));
}

// 2. replay
const programs = [...new Set(sweep.filter(l => l.candidate).map(l => l.program))];
for (const p of programs) {
  const cands = sweep.filter(l => l.program === p && l.candidate && l.check === 'exact' && l.samples.length);
  const out = decide(cands.map(c => ({ name: c.candidate, samples: c.samples })));
  const winner = cands.find(c => c.candidate === out.winner);
  const best = cands.reduce((b, c) => (median(c.samples) < median(b.samples) ? c : b));
  console.log(
    JSON.stringify({
      replay: p,
      candidates: cands.length,
      refused: sweep.filter(l => l.program === p && l.candidate && l.check !== 'exact').map(l => l.candidate),
      ...out,
      winnerRatioToDefault: winner.ratio,
      fastestByMedian: best.candidate,
      fastestRatio: best.ratio,
    }),
  );
}
