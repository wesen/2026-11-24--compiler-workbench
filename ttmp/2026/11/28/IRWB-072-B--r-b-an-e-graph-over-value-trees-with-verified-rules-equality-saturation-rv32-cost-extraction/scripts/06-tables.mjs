#!/usr/bin/env node
// IRWB-072-B: the report's tables from the result files of 05-measure.mjs.
//   node 06-tables.mjs <base.json> <variant.json> [--all]
// Prints: instructions (seed 7 / 10 cases and held-out 1103 / 20) per project that differs and in total; compile
// time; the meaning checks of eqsat's applications; saturation statistics; the rules eqsat's edits cite; and the
// value edits (`replace` records) of both pipelines by the weakest evidence among the rules they cite.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { ALL_EVIDENCE } = await imp('dist/typed/rules/listing.js');
const { ALGEBRA_EVIDENCE } = await imp('dist/typed/rules/evidence-algebra.js');
const EVIDENCE = { ...ALL_EVIDENCE, ...ALGEBRA_EVIDENCE };
const [baseFile, varFile, flag] = process.argv.slice(2);
const A = JSON.parse(readFileSync(baseFile, 'utf8')), B = JSON.parse(readFileSync(varFile, 'utf8'));
const ids = Object.keys(B.projects).filter(id => A.projects[id]);
const pct = (a, b) => `${(100 * (b - a) / a).toFixed(2)}%`;
const pad = (s, n) => String(s).padStart(n);

console.log(`## ${B.variant} against ${A.variant} (${ids.length} projects; budget ${JSON.stringify(B.params)})\n`);
const errors = ids.filter(id => A.projects[id].error || B.projects[id].error);
if (errors.length) console.log(`errors: ${errors.map(id => `${id}: ${A.projects[id].error ?? B.projects[id].error}`).join('; ')}\n`);
const ok = ids.filter(id => !errors.includes(id));
console.log(`| project | ${A.variant} | ${B.variant} | change | held-out ${A.variant} | held-out ${B.variant} | change | eqsat edits |`);
console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
const sum = { a: 0, b: 0, ha: 0, hb: 0 }, tally = { better: 0, worse: 0, same: 0 }, htally = { better: 0, worse: 0, same: 0 };
for (const id of ok) {
  const a = A.projects[id], b = B.projects[id];
  sum.a += a.instructions; sum.b += b.instructions; sum.ha += a.heldout; sum.hb += b.heldout;
  tally[b.instructions < a.instructions ? 'better' : b.instructions > a.instructions ? 'worse' : 'same']++;
  htally[b.heldout < a.heldout ? 'better' : b.heldout > a.heldout ? 'worse' : 'same']++;
  const n = b.edits.filter(e => e.pass === 'eqsat').length;
  if (flag === '--all' || a.instructions !== b.instructions || a.heldout !== b.heldout || n)
    console.log(`| ${id} | ${a.instructions} | ${b.instructions} | ${pct(a.instructions, b.instructions)} | ${a.heldout} | ${b.heldout} | ${pct(a.heldout, b.heldout)} | ${n} |`);
}
console.log(`| **all ${ok.length}** | ${sum.a} | ${sum.b} | ${pct(sum.a, sum.b)} | ${sum.ha} | ${sum.hb} | ${pct(sum.ha, sum.hb)} | ${ok.reduce((n, id) => n + B.projects[id].edits.filter(e => e.pass === 'eqsat').length, 0)} |`);
console.log(`\nseed 7: ${tally.better} projects better, ${tally.worse} worse, ${tally.same} unchanged; held-out: ${htally.better} better, ${htally.worse} worse, ${htally.same} unchanged.`);
const limited = ok.filter(id => A.projects[id].limited || B.projects[id].limited);
if (limited.length) console.log(`runs at the step limit: ${limited.join(', ')}`);

const t = f => ok.reduce((n, id) => n + f(id), 0);
console.log(`\ncompile time (one run each, not interleaved): ${A.variant} ${t(id => A.projects[id].ms)} ms, ${B.variant} ${t(id => B.projects[id].ms)} ms; of which eqsat applications ${t(id => B.projects[id].eqsatApplyMs)} ms (pass body ${t(id => B.projects[id].stats.ms)} ms, the rest is the runner's checks)`);

const checks = ok.flatMap(id => B.projects[id].checks.map(c => [id, c]));
const bad = checks.filter(([, c]) => !/^(\d+)\/\1$/.test(c));
const rejected = ok.flatMap(id => B.projects[id].rejected.map(r => `${id}: ${r}`)), rejectedA = ok.flatMap(id => A.projects[id].rejected.map(r => `${id}: ${r}`));
console.log(`\nmeaning checks: ${checks.length} eqsat applications changed a program; ${checks.length - bad.length} agreed on every case${bad.length ? `; NOT: ${bad.map(x => x.join(' ')).join(', ')}` : ''}.`);
console.log(`rejected applications: ${B.variant} ${rejected.length ? rejected.join('; ') : 'none'}; ${A.variant} ${rejectedA.length ? rejectedA.join('; ') : 'none'}.`);

const S = { regions: 0, rewritten: 0, saturated: 0, hitNodes: 0, hitIterations: 0, nodes: 0 };
for (const id of ok) for (const k of Object.keys(S)) S[k] += B.projects[id].stats[k];
console.log(`\nsaturation: ${S.regions} regions, ${S.nodes} e-nodes (${(S.nodes / S.regions).toFixed(1)} per region); ${S.saturated} saturated, ${S.hitNodes} stopped at the node budget, ${S.hitIterations} at the iteration budget; ${S.rewritten} rewritten.`);

const replayed = t(id => B.projects[id].stats.replayed ?? 0), failed = ok.flatMap(id => (B.projects[id].stats.replayFailed ?? []).map(x => `${id} ${x}`));
if (replayed) console.log(`\nexplanations replayed: ${replayed} rewritten regions; the cited rules alone proved ${replayed - failed.length}${failed.length ? `; NOT: ${failed.join(', ')}` : ''}.`);

const cite = new Map();
for (const id of ok) for (const e of B.projects[id].edits) if (e.pass === 'eqsat') for (const r of e.rules) cite.set(r, (cite.get(r) ?? 0) + 1);
console.log(`\nrules cited by eqsat's edits: ${[...cite].sort((x, y) => y[1] - x[1]).map(([r, n]) => `${r} ${n}`).join(', ')}`);

const ORDER = ['proof', 'exhaustive', 'by-construction', 'reduced-width+argument', 'sampled'];
const weakest = rules => rules.length ? ORDER[Math.max(...rules.map(r => ORDER.indexOf(EVIDENCE[r.split('/')[1]]?.strength ?? 'sampled')))] : 'no rule (a pass decision)';
const table = R => {
  const rows = new Map();
  for (const id of ok) for (const e of R.projects[id].edits) {
    const group = ['fold', 'simplify', 'identities', 'eqsat'].includes(e.pass) ? e.pass : 'other passes';
    const row = rows.get(group) ?? {};
    const k = weakest(e.rules);
    row[k] = (row[k] ?? 0) + 1;
    rows.set(group, row);
  }
  return rows;
};
for (const R of [A, B]) {
  const rows = table(R), cols = [...ORDER.slice(0, 4), 'no rule (a pass decision)'];
  console.log(`\nvalue edits of ${R.variant} by the weakest evidence among the rules each cites\n`);
  console.log(`| pass | edits | ${cols.join(' | ')} | proof or exhaustive | proof, exhaustive or by construction |`);
  console.log(`|---|---:|${cols.map(() => '---:').join('|')}|---:|---:|`);
  const total = {};
  const line = (name, row) => {
    const n = Object.values(row).reduce((x, y) => x + y, 0);
    const strong = (row.proof ?? 0) + (row.exhaustive ?? 0);
    const share = k => `${n ? ((100 * k) / n).toFixed(1) : '0.0'}%`;
    console.log(`| ${name} | ${n} | ${cols.map(c => row[c] ?? 0).join(' | ')} | ${share(strong)} | ${share(strong + (row['by-construction'] ?? 0))} |`);
  };
  for (const [name, row] of rows) {
    line(name, row);
    if (name !== 'other passes') for (const [k, n] of Object.entries(row)) total[k] = (total[k] ?? 0) + n;
  }
  line('**rule passes**', total);
}
