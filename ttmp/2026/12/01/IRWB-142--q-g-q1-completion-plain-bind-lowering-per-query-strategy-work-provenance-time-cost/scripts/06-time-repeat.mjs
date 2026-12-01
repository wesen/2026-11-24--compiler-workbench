// IRWB-142 probe 06: how stable the time cost's per-query choices are: five independent runs of the time cost on
// star and uni at 10% (as probe 05), each printing the chosen strategy and the comparison verdicts per query.
import { readFileSync } from 'node:fs';
const root = new URL('../../../../../../', import.meta.url);
const { compileQuery, optimizeQueryAsync } = await import(new URL('dist/query/index.js', root));
for (const schema of ['star', 'uni']) {
  const full = readFileSync(new URL(`corpus/query/${schema}/main.sql`, root), 'utf8');
  const origin = compileQuery(full.replace(/\bROWS (\d+)/g, (_, r) => `ROWS ${Math.ceil(Number(r) / 10)}`));
  const rows = [];
  for (let k = 0; k < 5; k++) {
    const { certificate } = await optimizeQueryAsync(origin, { cost: 'time' });
    rows.push(certificate.choices.map(r => `${r.chosen[0]}${r.comparisons.map(e => e.verdict[0]).join('')}`));
  }
  console.log(`## ${schema}: per query, five runs (o/s/n = optimizer/syntactic/naive; then each look's verdict h/f/u)`);
  for (const [i, q] of origin.value.queries.entries()) console.log(`${q.name.padEnd(22)} ${rows.map(r => r[i].padEnd(5)).join(' ')}`);
}
