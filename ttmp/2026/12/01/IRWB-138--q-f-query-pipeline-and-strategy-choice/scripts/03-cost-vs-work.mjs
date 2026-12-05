import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { seededRandom } from '../../../../../../dist/framework/index.js';
import { planCost } from '../../../../../../dist/query/cost.js';
import { sampleDatabase } from '../../../../../../dist/query/generate.js';
import { compileQuery, optimizeQuery, runQuery } from '../../../../../../dist/query/index.js';
import { joinShape } from './01-join-orders.mjs';

const strategy = result => result.certificate.choices.find(choice => choice.id === 'query.strategy');
const inputs = readdirSync('corpus/query', { withFileTypes: true }).filter(dir => dir.isDirectory());
const rows = [];
const reorderings = [];
const differences = [];
console.log('## Sample sizes');
console.log(
  'Both choices use the listed scale, with row counts rounded up. Other STATS entries stay at their stated values.',
);
for (const dir of inputs) {
  const source = readFileSync(`corpus/query/${dir.name}/main.sql`, 'utf8');
  const full = optimizeQuery(compileQuery(source));
  const divisor = dir.name === 'star' || dir.name === 'uni' ? 10 : 100;
  const scaled = source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / divisor)}`);
  const origin = compileQuery(scaled);
  const { catalog } = origin.value;
  const db = sampleDatabase(origin.value, seededRandom(1));
  const estimate = optimizeQuery(origin);
  const work = optimizeQuery(origin, { cost: 'work' });
  console.log(
    `- ${dir.name} (${100 / divisor}%): ${Object.entries(db)
      .map(([table, rows]) => `${table} ${rows.length}`)
      .join(', ')}.`,
  );

  const estimateChoice = strategy(estimate);
  const workChoice = strategy(work);
  const fullChoice = strategy(full);
  const counts = result => result.physical.value.queries.map(q => runQuery(result.physical, q.name, db).work);
  const estimatedWork = counts(estimate);
  const countedWork = counts(work);
  const chosenObservation = workChoice.alternatives.find(alt => alt.name === workChoice.chosen).observation;
  assert.equal(
    countedWork.reduce((a, b) => a + b, 0),
    chosenObservation.values[0],
  );

  for (const [i, query] of origin.value.queries.entries()) {
    const qualified = `${dir.name}.${query.name}`;
    const estimated = planCost(estimate.physical.value.queries[i], catalog).total;
    const counted = planCost(work.physical.value.queries[i], catalog).total;
    rows.push(
      `| ${qualified} | ${fullChoice.chosen} | ${estimateChoice.chosen} | ${estimated.toFixed(2)} | ${estimatedWork[i]} | ${workChoice.chosen} | ${counted.toFixed(2)} | ${countedWork[i]} |`,
    );
    if (joinShape(full.origin.value.queries[i]) !== joinShape(full.physical.value.queries[i]))
      reorderings.push(qualified);
    if (estimateChoice.chosen !== workChoice.chosen) differences.push(qualified);
  }
}
console.log(
  '\n| Query | Full estimate choice | Scaled estimate choice | Estimate | Work | Scaled work choice | Estimate | Work |',
);
console.log('|---|---|---|---:|---:|---|---:|---:|');
console.log(rows.join('\n'));
console.log(`\nSelected plans with changed trees (${reorderings.length}): ${reorderings.join(', ')}.`);
console.log(
  `\nDifferent choices at sampled scales (${differences.length} queries): ${differences.join(', ') || 'none'}.`,
);
