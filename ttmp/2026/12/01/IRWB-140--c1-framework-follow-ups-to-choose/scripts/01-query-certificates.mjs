// IRWB-140 probe 01: every query corpus project's certificate summary (relation, evidence verdict/strength,
// choices with reason and chosen, step ids with decided-by). Run before and after W3; outputs are compared.
// Usage: node 01-query-certificates.mjs  (after npm run build, from the worktree root)
import { readdirSync, readFileSync } from 'node:fs';
import { compileQuery, optimizeQuery } from '../../../../../../dist/query/index.js';

const corpus = new URL('../../../../../../corpus/query/', import.meta.url);
for (const { name } of readdirSync(corpus, { withFileTypes: true }).filter(e => e.isDirectory())) {
  for (const cost of ['estimate', 'work']) {
    const source = readFileSync(new URL(name + '/main.sql', corpus), 'utf8');
    const { certificate: c, physical } = optimizeQuery(compileQuery(source), { cost });
    const strengths = e => [e.claim, e.verdict, e.strength, ...(e.parts ?? []).map(p => strengths(p))];
    console.log(
      JSON.stringify({
        project: name,
        cost,
        physical: physical.contentHash,
        relation: c.relation,
        evidence: strengths(c.evidence),
        steps: c.steps.map(s => [s.id, s.status, s.decided?.by]),
        choices: (c.choices ?? []).map(ch => [ch.id, ch.reason, ch.chosen, ch.alternatives.length]),
      }),
    );
  }
}
