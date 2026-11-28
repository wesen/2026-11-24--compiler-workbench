import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const entries = [
  ['evidence', 'RULE_EVIDENCE', 'EVIDENCE_OPTIONS'],
  ['evidence-algebra', 'ALGEBRA_EVIDENCE', 'ALGEBRA_EVIDENCE_OPTIONS'],
];
for (const [name, records, options] of entries) {
  const file = `src/typed/rules/${name}`;
  const original = execFileSync('git', ['show', `f2c0d10:${file}.ts`], { encoding: 'utf8' });
  const js = ts.transpileModule(original, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const old = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
  if (process.argv.includes('--write')) writeFileSync(`${file}.json`, JSON.stringify({ options: old[options], evidence: old[records] }, null, 2) + '\n');
  const current = JSON.parse(readFileSync(`${file}.json`, 'utf8'));
  assert.deepStrictEqual(current, { options: old[options], evidence: old[records] });
  const compiled = await import(new URL(`../../../../../../dist/typed/rules/${name}.js`, import.meta.url));
  assert.deepStrictEqual(compiled[records], old[records]);
  assert.deepStrictEqual(compiled[options], old[options]);
  console.log(`${name}: ${Object.keys(current.evidence).length} records and options identical`);
}
