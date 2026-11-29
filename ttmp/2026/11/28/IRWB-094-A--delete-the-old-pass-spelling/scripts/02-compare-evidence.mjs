import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (phase, name) => readFileSync(new URL(`../various/${phase}/${name}`, import.meta.url), 'utf8');
const phases = ['before', 'after'];
const stems = ['mutation', 'candela'];

function omitTelemetry(key, value) {
  if (['ms', 'gateMs', 'mem'].includes(key)) return undefined;
  return value;
}

function stableText(stream, value) {
  if (stream === 'stdout') {
    return value.replace(/^gate time \(ms\): .+\n/m, '').replace(/^total \d+ ms\n/m, '');
  }
  return value
    .replace(/\bingest \+ bcm \d+ ms;/g, 'ingest + bcm;')
    .replace(
      /  \{"build":\d+,"judge":\d+,"classify":\d+\} \{"rssMB":\d+,"heapMB":\d+,"peakRssMB":\d+,"afterGc":(?:true|false)\}/g,
      '',
    )
    .replace(/  \d+ ms$/gm, '');
}

for (const stem of stems) {
  for (const stream of ['stdout', 'stderr', 'json', 'jsonl']) {
    const [before, after] = phases.map(phase => {
      const value = read(phase, `${stem}.${stream}`);
      if (stream === 'json') return JSON.stringify(JSON.parse(value), omitTelemetry);
      if (stream === 'jsonl')
        return value
          .trimEnd()
          .split('\n')
          .map(line => JSON.stringify(JSON.parse(line), omitTelemetry))
          .join('\n');
      return stableText(stream, value);
    });
    assert.equal(after, before, `${stem}.${stream}`);
  }
  const summary = JSON.parse(read('after', `${stem}.json`));
  const { mutants, killed } = summary.total.default;
  assert.ok(mutants > 0, `${stem} sample must exercise mutants`);
  console.log(
    `${stem}: stable stdout, stderr, JSON and JSONL match (${killed}/${mutants} default-gate kills)`,
  );
}

for (const phase of phases) {
  const { exports } = JSON.parse(read(phase, 'various/02-census.json'));
  console.log(phase);
  for (const file of ['define-pass.ts', 'transformation.ts', 'index.ts', 'bridge.ts']) {
    const rows = exports.filter(row => row.definition === `src/framework/passes/${file}`);
    const unused = rows.filter(row => Object.keys(row.users).length === 0).map(row => row.name);
    console.log(`  ${file}: ${unused.length}/${rows.length} nobody (${unused.join(', ') || 'none'})`);
  }
}
