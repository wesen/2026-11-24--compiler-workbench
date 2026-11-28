#!/usr/bin/env node
// IRWB-072-B: verify every rule of the algebra table (src/typed/rules/algebra.ts) with verifyAlgebraRule
// (verifyRule, then the polynomial and shift-amount decision procedures of decide.ts) and record the evidence.
//   node 02-algebra-evidence.mjs          print the table
//   node 02-algebra-evidence.mjs write    also write src/typed/rules/evidence-algebra.ts
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const { verifyAlgebraRule } = await imp('dist/typed/rules/decide.js');
const { ruleText } = await imp('dist/typed/rules/form.js');
// maxW8 2^16: the 8-bit enumeration runs for rules of up to two variables (the comparison laws need it); the
// three-variable laws are proved by a normal form or at width 1, and 2^24 cases each took 340 s in all.
const OPTIONS = { random: 100000, seed: 7, maxW8: 65536 };
const t0 = performance.now();
const out = {};
const counts = {};
for (const r of ALGEBRA_RULES.rules) {
  const e = verifyAlgebraRule(r, OPTIONS);
  out[r.name] = e;
  const label = e.verdict === 'sound' ? e.strength : 'UNSOUND';
  counts[label] = (counts[label] ?? 0) + 1;
  const by = e.methods.filter(m => m.verdict === 'pass').map(m => m.method).join(', ');
  console.log(`${r.name.padEnd(18)} ${label.padEnd(24)} ${ruleText(r)}\n${' '.repeat(19)}${by}${e.counterexample ? ' ' + JSON.stringify(e.counterexample) : ''}${e.reason ? ' ' + e.reason : ''}`);
}
const ms = Math.round(performance.now() - t0);
console.log(`\n${ALGEBRA_RULES.rules.length} rules: ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')} (${ms} ms)`);
if (process.argv[2] === 'write') {
  // timings vary from run to run; the record keeps the methods and their verdicts, not their milliseconds
  for (const e of Object.values(out)) e.methods = e.methods.map(({ ms: _ms, ...m }) => m);
  writeFileSync(resolve(root, 'src/typed/rules/evidence-algebra.json'), JSON.stringify({ options: OPTIONS, evidence: out }, null, 2) + '\n');
  console.log('wrote src/typed/rules/evidence-algebra.json');
}
