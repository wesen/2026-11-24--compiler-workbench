#!/usr/bin/env node
// IRWB-097-B lane K4: the census's "nobody" rows for this lane's files (a row whose `users` is empty: no file outside
// the defining file imports the name), with how often the name occurs in its own file (2: the declaration and one
// use, so the code stays and only the `export` goes; 1: nothing uses it, so it is deleted).
//   node scripts/03-census-summary.mjs [label]      reads various/census-<label>.json
import { readFileSync } from 'node:fs';

const label = process.argv[2] ?? 'before';
const ticket = 'ttmp/2026/11/28/IRWB-097-B--lane-k4-dead-exports-duplicate-names-and-the-two-dataflow-shims';
const census = JSON.parse(readFileSync(`${ticket}/various/census-${label}.json`, 'utf8'));
const mine = r =>
  r.definition.startsWith('src/framework/core/') ||
  r.definition.startsWith('src/framework/ir/') ||
  r.definition.startsWith('src/framework/dataflow/') ||
  r.definition === 'src/framework/contracts/differential.ts';
const rows = census.exports.filter(mine);
const nobody = rows.filter(r => Object.keys(r.users).length === 0);
const byFile = {};
for (const r of nobody) {
  const s = readFileSync(r.definition, 'utf8');
  const occurrences = (s.match(new RegExp(`\\b${r.name}\\b`, 'g')) ?? []).length;
  (byFile[r.definition] ??= []).push(`${r.name} (x${occurrences})`);
}
console.log(`label ${label}: ${rows.length} defining symbols in this lane's files, ${nobody.length} with nobody`);
for (const [f, names] of Object.entries(byFile).sort()) console.log(`  ${f}: ${names.join(', ')}`);
