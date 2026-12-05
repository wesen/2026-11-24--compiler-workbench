import { readFileSync } from 'node:fs';
import { compileQuery, optimizeQuery, runQuery } from '../../../../../../dist/query/index.js';
import { databases } from '../../../../../../dist/query/generate.js';
import { seededRandom } from '../../../../../../dist/framework/index.js';

const origin = compileQuery(readFileSync('corpus/query/star/main.sql', 'utf8'));
const { physical, certificate } = optimizeQuery(origin);
for (const s of certificate.steps) console.log(s.id, s.status, s.evidence.verdict, s.evidence.strength, s.evidence.method, s.evidence.counts, s.correspondence?.to);
console.log('chain', certificate.chain.map(c => c.to));
for (const c of certificate.choices) console.log(c.id, c.chosen, c.alternatives.map(a => [a.name, a.observation]), c.comparisons.map(e => [e.verdict, e.strength, e.method]));
const query = physical.value.queries.find(q => q.name === 'coast_formats');
console.log(query.root, Object.entries(query.nodes).map(([id, n]) => [id, n.op]));
console.log(runQuery(physical, query.name, databases(origin.value, seededRandom(138), 3).at(-1)));
for (let seed = 1; seed <= 138; seed++) {
  const sample = runQuery(physical, query.name, databases(origin.value, seededRandom(seed), 3).at(-1));
  if (sample.rows.length) {
    console.log('First nonempty seed', seed, sample);
    break;
  }
}
for (const c of certificate.choices) console.log(c.id, c.alternatives.map(a => [a.name, a.observation?.values]));
console.log('relation', certificate.relation);
for (const node of ['n3', 'n5']) {
  const id = 'coast_formats/' + node;
  const mapped = certificate.correspondence.entries.filter(e => e.from.includes(id)).flatMap(e => e.to);
  console.log('join trace', id, mapped);
}
