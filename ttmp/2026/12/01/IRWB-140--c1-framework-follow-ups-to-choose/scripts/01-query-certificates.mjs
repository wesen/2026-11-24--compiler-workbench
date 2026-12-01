// IRWB-140 probe 01: every query corpus project's certificate summary (relation, evidence claim/verdict/strength
// recursively, steps with the decider that decided them, choices with reason, chosen and number of alternatives,
// and the physical module's hash), under the `estimate` cost on the corpus sources and the `work` cost on the
// sources scaled to 0.5 % of their rows (as tests/query/corpus.test.mjs does: full-size nested loops take minutes).
// Run before and after W3 and compare. Usage: node 01-query-certificates.mjs [dist root, default this worktree's]
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dist = process.argv[2]
  ? pathToFileURL(process.argv[2].replace(/\/?$/, '/'))
  : new URL('../../../../../../dist/', import.meta.url);
const { compileQuery, optimizeQuery } = await import(new URL('query/index.js', dist));
const corpus = new URL('../../../../../../corpus/query/', import.meta.url);
const scale = source => source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / 200)}`);
for (const { name } of readdirSync(corpus, { withFileTypes: true }).filter(e => e.isDirectory())) {
  const source = readFileSync(new URL(name + '/main.sql', corpus), 'utf8');
  for (const cost of ['estimate', 'work']) {
    const { certificate: c, physical } = optimizeQuery(compileQuery(cost === 'work' ? scale(source) : source), {
      cost,
    });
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
