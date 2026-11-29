#!/usr/bin/env node
// IRWB-100-A probe 03: summarize a V8 .cpuprofile: self time per function (top N), and inclusive time of functions
// whose name matches a pattern.
//   node 03-prof-summary.mjs <file.cpuprofile> [top=25] [inclusive-pattern]
import { readFileSync } from 'node:fs';
const [file, topArg = '25', pat] = process.argv.slice(2);
const p = JSON.parse(readFileSync(file, 'utf8'));
const byId = new Map(p.nodes.map(n => [n.id, n]));
const dt = new Map();
for (let i = 0; i < p.samples.length; i++) dt.set(p.samples[i], (dt.get(p.samples[i]) ?? 0) + (p.timeDeltas[i] ?? 0));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const name = n => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`;
const self = new Map();
let total = 0;
for (const n of p.nodes) {
  const t = dt.get(n.id) ?? 0;
  total += t;
  self.set(name(n), (self.get(name(n)) ?? 0) + t);
}
console.log(`total ${(total / 1000).toFixed(0)} ms`);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, Number(topArg)))
  console.log(`${(v / 1000).toFixed(0).padStart(7)} ms  ${k}`);
if (pat) {
  const re = new RegExp(pat);
  const incl = new Map();
  for (const n of p.nodes) {
    const t = dt.get(n.id) ?? 0;
    if (!t) continue;
    const seen = new Set();
    for (let id = n.id; id !== undefined; id = parent.get(id)) {
      const k = name(byId.get(id));
      if (re.test(k) && !seen.has(k)) {
        seen.add(k);
        incl.set(k, (incl.get(k) ?? 0) + t);
      }
    }
  }
  console.log(`\ninclusive, /${pat}/:`);
  for (const [k, v] of [...incl].sort((a, b) => b[1] - a[1]).slice(0, 40))
    console.log(`${(v / 1000).toFixed(0).padStart(7)} ms  ${k}`);
}
