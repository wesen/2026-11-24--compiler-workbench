import { readFileSync, readdirSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const queryFiles = readdirSync('tests/query').filter(name => name.endsWith('.test.mjs'));
const existing = queryFiles.filter(name => name !== 'corpus.test.mjs');
const matches = (text, label) =>
  [...text.matchAll(new RegExp(`^ℹ ${label} ([\\d.]+)$`, 'gm'))].map(match => Number(match[1]));
const sum = values => values.reduce((total, value) => total + value, 0);

const base = read('00-query-before.out.txt');
const corpus = read('01-query-corpus-only.out.txt');
const after = read('08-query-after.out.txt');

console.log('| Suite | Pass | Fail | Skipped |');
console.log('|---|---:|---:|---:|');
for (const name of ['typed', 'framework', 'workbench', 'stdlib', 'labs', 'query', 'tensor']) {
  const log = name === 'query' ? after : read(`07-suite-${name}.out.txt`);
  console.log(
    `| ${name} | ${['pass', 'fail', 'skipped'].map(label => sum(matches(log, label))).join(' | ')} |`,
  );
}

const beforeMs = matches(base, 'duration_ms');
const corpusMs = matches(corpus, 'duration_ms');
const afterMs = matches(after, 'duration_ms');
if (
  beforeMs.length !== existing.length ||
  corpusMs.length !== existing.length ||
  afterMs.length !== queryFiles.length
)
  throw new Error('Incomplete query timing logs');

console.log('\nQuery elapsed time across separate Node invocations, from their reported durations');
console.log(`- Base (${sum(matches(base, 'pass'))} pass): ${(sum(beforeMs) / 1000).toFixed(2)} s.`);
console.log(`- Corpus only: ${(sum(corpusMs) / 1000).toFixed(2)} s.`);
console.log(`- Final: ${(sum(afterMs) / 1000).toFixed(2)} s.`);
console.log(
  `- New corpus tests (${matches(after, 'pass')[queryFiles.indexOf('corpus.test.mjs')]} pass): ${(afterMs[queryFiles.indexOf('corpus.test.mjs')] / 1000).toFixed(2)} s.`,
);
console.log('\nExisting files exceeding twice the base duration');
for (const [i, name] of existing.entries()) {
  const phases = [
    ['corpus-only', corpusMs[i]],
    ['final', afterMs[queryFiles.indexOf(name)]],
  ];
  for (const [label, elapsed] of phases)
    if (elapsed > 2 * beforeMs[i])
      console.log(`- ${name} ${label}: ${beforeMs[i].toFixed(0)} → ${elapsed.toFixed(0)} ms.`);
}
