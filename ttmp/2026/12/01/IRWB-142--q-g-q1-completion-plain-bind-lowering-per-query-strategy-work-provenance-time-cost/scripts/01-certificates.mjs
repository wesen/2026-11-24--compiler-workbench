// IRWB-142 probe 01: per corpus schema, the optimizer's certificate summary under the module-level choice:
// physical revision, relation, evidence parts and strengths, the strategy chosen, its module totals.
// Run at the base (writes 01-certificates-base.json) and after item 1 (compares with it).
// Usage: node 01-certificates.mjs record|compare
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../../../../../', import.meta.url);
const { compileQuery, optimizeQuery } = await import(new URL('dist/query/index.js', root));
const corpus = new URL('corpus/query/', root);
const out = new URL('01-certificates-base.json', import.meta.url);
const summary = {};
for (const { name } of readdirSync(corpus, { withFileTypes: true }).filter(e => e.isDirectory())) {
  const source = readFileSync(new URL(name + '/main.sql', corpus), 'utf8');
  const scaled = source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / 200)}`);
  for (const [cost, text] of [['estimate', source], ['work', scaled]]) {
    const r = optimizeQuery(compileQuery(text), { cost, choice: 'module' });
    const c = r.certificate;
    const choice = c.choices.find(x => x.id === 'query.strategy');
    summary[`${name}/${cost}`] = {
      physical: r.physical.revision,
      relation: c.relation,
      evidence: [c.evidence.verdict, c.evidence.strength],
      parts: c.evidence.parts.map(p => `${p.claim}:${p.verdict}:${p.strength}`),
      chosen: choice.chosen,
      totals: choice.alternatives.map(a => [a.name, a.observation?.values[0]]),
    };
  }
}
if (process.argv[2] === 'record') {
  writeFileSync(out, JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
} else {
  const base = JSON.parse(readFileSync(out, 'utf8'));
  let same = 0;
  for (const [k, v] of Object.entries(summary)) {
    const b = base[k];
    const diff = Object.keys(v).filter(f => JSON.stringify(v[f]) !== JSON.stringify(b[f]));
    if (diff.length) console.log(k, 'differs in', diff.join(', '), JSON.stringify({ base: b, now: v }, null, 1));
    else same++;
  }
  console.log(`${same}/${Object.keys(summary).length} identical to the base`);
}
