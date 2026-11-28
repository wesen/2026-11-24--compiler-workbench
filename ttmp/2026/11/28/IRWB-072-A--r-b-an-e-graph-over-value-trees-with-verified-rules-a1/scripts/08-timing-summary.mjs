#!/usr/bin/env node
// IRWB-072-A: summarize a --repeat run of 02-measure.mjs: per pipeline, the sum over projects of the median pipeline
// time and of the rule passes' time (fold + simplify, or eqsat, each with its meaning check), and the per-project
// ratio against the base pipeline (median and range over projects).   node 08-timing-summary.mjs <m4-timing.json>
import { readFileSync } from 'node:fs';
const m = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const base = p => (p.startsWith('speed') ? 'speed' : 'O2');
const q = (xs, f) => [...xs].sort((a, b) => a - b)[Math.floor(f * (xs.length - 1))];
console.log(`${m.repeat} interleaved runs per project and pipeline, ${Object.keys(m.res).length} projects`);
console.log('pipeline      pipeline ms  rule passes ms  ratio to base (median [p10, p90] over projects)  rule-pass ratio');
for (const p of m.pipes) {
  const rows = Object.values(m.res).filter(r => r[p] && !r[p].error);
  const sum = k => rows.reduce((s, r) => s + r[p][k], 0);
  const ratios = rows.map(r => r[p].ms / r[base(p)].ms);
  const rr = rows.map(r => r[p].rulesMs / r[base(p)].rulesMs).filter(Number.isFinite);
  const spread = rows.map(r => (Math.max(...r[p].msAll) - Math.min(...r[p].msAll)) / r[p].ms);
  console.log(
    p.padEnd(12),
    sum('ms').toFixed(0).padStart(12),
    sum('rulesMs').toFixed(0).padStart(15),
    `  ${q(ratios, 0.5).toFixed(3)} [${q(ratios, 0.1).toFixed(3)}, ${q(ratios, 0.9).toFixed(3)}]`.padEnd(48),
    `${q(rr, 0.5).toFixed(3)} [${q(rr, 0.1).toFixed(3)}, ${q(rr, 0.9).toFixed(3)}]`,
    `  run spread median ${(100 * q(spread, 0.5)).toFixed(0)}%`,
  );
}
