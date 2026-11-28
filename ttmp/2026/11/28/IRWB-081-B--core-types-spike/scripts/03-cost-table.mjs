import { readFileSync } from 'node:fs';

const { rows } = JSON.parse(readFileSync(new URL('02-backend-cost.json', import.meta.url)));
const columns = ['stepped', 'stepwise', 'stepDelta', 'validated', 'fused', 'fusedDelta'];
const timed = rows.filter(row => !row.error);
const summary = key => {
  const deltas = timed.map(row => row[key]).sort((a, b) => a - b);
  const middle = Math.floor(deltas.length / 2);
  const median = deltas.length % 2 ? deltas[middle] : (deltas[middle - 1] + deltas[middle]) / 2;
  return { median, overBudget: deltas.filter(delta => delta > 5).length };
};
console.log('| Project | Stepped ms | Stepwise ms | Δ % | Validated ms | Fused ms | Δ % |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const row of rows) {
  const values = row.error ? [row.error, '', '', '', '', ''] : columns.map(key => row[key].toFixed(2));
  console.log(`| ${row.id} | ${values.join(' | ')} |`);
}
console.error({ projects: timed.length, stepwise: summary('stepDelta'), fused: summary('fusedDelta') });
