import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { seededRandom } from '../../../../../../dist/framework/index.js';
import { boundedColumns } from '../../../../../../dist/query/evaluate.js';
import { databases } from '../../../../../../dist/query/generate.js';
import { compileQuery, optimizeQuery } from '../../../../../../dist/query/index.js';
import { floatSum } from '../../../../../../dist/query/lower.js';
import { observeQuery, sameOutcomes } from '../../../../../../dist/query/observe.js';
import { columnTypes } from '../../../../../../dist/query/physical.js';

let checked = 0;
for (const dir of readdirSync('corpus/query', { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const origin = compileQuery(readFileSync(`corpus/query/${dir.name}/main.sql`, 'utf8'));
  const { physical, certificate } = optimizeQuery(origin);
  const cases = databases(origin.value, seededRandom(138000), 1000);
  for (const [i, query] of origin.value.queries.entries()) {
    const plan = physical.value.queries[i];
    const types = columnTypes(plan, physical.value.catalog);
    const running =
      certificate.relation.kind === 'within' &&
      Object.values(plan.nodes).some(node => node.op === 'hashagg' && floatSum(node, types));
    const bounded = running && boundedColumns(query, origin.value.catalog);
    const columns = () => bounded;
    for (const [j, db] of cases.entries()) {
      const reference = observeQuery(
        origin,
        query.name,
        db,
        running ? { columns, reference: true } : undefined,
      );
      const outcome = observeQuery(
        physical,
        query.name,
        db,
        running ? { columns, reference: false } : undefined,
      );
      assert.deepEqual(sameOutcomes([reference], [outcome]), true, `${dir.name}.${query.name} #${j}`);
      checked++;
    }
    console.log(`${dir.name}.${query.name} ${running ? 'within' : 'exact'} ${cases.length}/${cases.length}`);
  }
}
console.log(`${checked} comparisons agreed (seed 138000)`);
