#!/usr/bin/env node
// IRWB-132: the generator of src/query/rules-evidence.json. Runs every rule's campaign (src/query/rules-verify.ts)
// on the built dist/ and prints each rule's verdict, strength, counts and time; then the mutants' campaigns.
//   node ttmp/2026/12/01/IRWB-132--*/scripts/01-rules-evidence.mjs          print only
//   node ttmp/2026/12/01/IRWB-132--*/scripts/01-rules-evidence.mjs write    also write src/query/rules-evidence.json
//   node ttmp/2026/12/01/IRWB-132--*/scripts/01-rules-evidence.mjs check    compare fingerprints with the recorded file
// After `write`, rebuild (npm run build) so that dist/ carries the file.
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(path.resolve(p)).href);
const V = await imp('dist/query/rules-verify.js');
const mode = process.argv[2] ?? 'print';
const file = 'src/query/rules-evidence.json';

if (mode === 'check') {
  const recorded = JSON.parse(readFileSync(file, 'utf8'));
  let stale = 0;
  for (const c of V.RULE_CAMPAIGNS) {
    const ok = recorded[c.rule.name]?.fingerprint === V.ruleFingerprint(c);
    if (!ok) stale++;
    console.log(`${ok ? 'current' : 'STALE  '} ${c.rule.name}`);
  }
  process.exit(stale ? 1 : 0);
}

const records = {};
let total = 0;
for (const c of V.RULE_CAMPAIGNS) {
  const r = V.verifyRule(c);
  total += r.ms;
  records[r.rule] = r;
  const e = r.evidence;
  console.log(`${e.verdict.padEnd(5)} ${e.strength.padEnd(7)} ${r.rule.padEnd(28)} ${JSON.stringify(e.counts)} ${r.ms} ms  (${c.description})`);
  if (e.verdict !== 'holds') console.log(`  ${e.reason}\n  witness ${JSON.stringify(e.witness)}`);
}
console.log(`rules: ${total} ms`);
for (const c of V.MUTANT_CAMPAIGNS) {
  const r = V.verifyRule(c);
  const e = r.evidence;
  console.log(`mutant ${e.verdict.padEnd(5)} ${e.strength.padEnd(7)} ${r.rule} ${JSON.stringify(e.counts)} ${r.ms} ms`);
  if (e.witness) console.log(`  witness ${JSON.stringify(e.witness)}`);
}
if (mode === 'write') {
  writeFileSync(file, JSON.stringify(records, null, 2) + '\n');
  console.log(`wrote ${file}`);
}
