// The gate's cost per rule (design note §4.6): the tolerance gate on inline + split-sum, today's case set, for each
// corpus program split-sum changes, under the four rules, interleaved (each repetition runs the rules in a fresh
// random order) because the machine is shared. Prints median and interquartile range in ms.
//   node <ticket>/scripts/05-gate-cost.mjs [repetitions = 15]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = process.cwd();
const T = await import(resolve(root, 'dist/tensor/index.js'));
const C = await import(resolve(root, 'dist/tensor/contract.js'));
const { inlinePass, splitPass } = await import(resolve(root, 'dist/tensor/passes.js'));
const reps = Number(process.argv[2] ?? 15);
const RULES = {
  fixed: {},
  'fixed+origin': { originCheck: true },
  running: { rule: 'running' },
  'running+origin': { rule: 'running', originCheck: true },
};
const q = (xs, f) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(f * s.length))];
};
const rows = [];
for (const name of ['attention', 'layernorm', 'matmul', 'mlp', 'softmax']) {
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor', name, 'main.tix'), 'utf8'));
  const inl = { ...p.origin, value: inlinePass.prepare({ before: p.origin }).native };
  const cand = { ...p.origin, value: splitPass.prepare({ before: inl }).native };
  const times = Object.fromEntries(Object.keys(RULES).map(r => [r, []]));
  for (const r of Object.keys(RULES)) C.meaningGate(p.origin, 'tolerance', RULES[r])(inl, cand); // warm up
  for (let i = 0; i < reps; i++) {
    const order = Object.keys(RULES).sort(() => Math.random() - 0.5);
    for (const r of order) {
      const t0 = performance.now();
      if (!C.meaningGate(p.origin, 'tolerance', RULES[r])(inl, cand).ok) throw Error(`${name} ${r} rejected`);
      times[r].push(performance.now() - t0);
    }
  }
  const row = { program: name };
  for (const [r, ts] of Object.entries(times))
    row[r] = `${q(ts, 0.5).toFixed(1)} [${q(ts, 0.25).toFixed(1)}–${q(ts, 0.75).toFixed(1)}]`;
  row['running/fixed'] = (q(times.running, 0.5) / q(times.fixed, 0.5)).toFixed(2);
  rows.push(row);
}
console.table(rows);
