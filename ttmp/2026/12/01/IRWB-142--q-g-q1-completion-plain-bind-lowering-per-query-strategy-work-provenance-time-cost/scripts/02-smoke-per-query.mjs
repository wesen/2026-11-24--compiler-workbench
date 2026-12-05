// IRWB-142 probe 02: per-query optimization of one schema; prints the per-query section of explain and the
// certificate's relation, evidence and step ids. Usage: node 02-smoke-per-query.mjs <schema> [estimate|work]
import { readFileSync } from 'node:fs';
const root = new URL('../../../../../../', import.meta.url);
const { compileQuery, optimizeQuery, explain } = await import(new URL('dist/query/index.js', root));
const [schema = 'star', cost = 'estimate'] = process.argv.slice(2);
let source = readFileSync(new URL(`corpus/query/${schema}/main.sql`, root), 'utf8');
if (cost === 'work') source = source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / 200)}`);
const t0 = performance.now();
const r = optimizeQuery(compileQuery(source), { cost });
console.log(`optimized in ${(performance.now() - t0).toFixed(0)} ms`);
const text = explain(r);
console.log(text.slice(text.indexOf('Per query'), text.indexOf('Certificate\n')));
const c = r.certificate;
console.log('relation', JSON.stringify(c.relation));
console.log('evidence', c.evidence.verdict, c.evidence.strength, c.evidence.parts.map(p => `${p.claim}:${p.strength}`).join(' '));
console.log('steps', c.steps.map(s => `${s.id}:${s.status}`).join(' '));
console.log('choices', c.choices.map(x => `${x.part}:${x.chosen}`).join(' '));
console.log('correspondence entries', c.correspondence.entries.length);
