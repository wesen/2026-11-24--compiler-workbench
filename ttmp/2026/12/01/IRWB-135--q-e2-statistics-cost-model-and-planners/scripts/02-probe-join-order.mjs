#!/usr/bin/env node
// IRWB-135 probe 02: every corpus schema after Q-D's rewrites, through the join-order step (bind + decision) and the
// lowering with the cost planner: the planned blocks, the step outcomes and evidence, the reordered plans.
//   node ttmp/2026/12/01/IRWB-135--*/scripts/02-probe-join-order.mjs > .../scripts/02-probe-join-order.out.txt
import { readFileSync } from 'node:fs';
import { createIRArtifact, runSync, step } from '../../../../../../dist/framework/index.js';
import { bindQuery } from '../../../../../../dist/query/bind.js';
import { logicalAdapter } from '../../../../../../dist/query/ir.js';
import { parseQuery } from '../../../../../../dist/query/parser.js';
import { REWRITE_PASSES } from '../../../../../../dist/query/passes.js';
import { printLogicalQuery } from '../../../../../../dist/query/print.js';
import { planBlocks } from '../../../../../../dist/query/planner.js';
import { joinStep } from '../../../../../../dist/query/reorder.js';
import { lowerStep } from '../../../../../../dist/query/lower.js';

const t0 = performance.now();
for (const schema of ['shop', 'uni', 'graph']) {
  const r0 = createIRArtifact(
    logicalAdapter,
    schema,
    bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'))),
  );
  let a = r0;
  for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
  console.log(`# ${schema}`);
  for (const p of planBlocks(a.value))
    console.log(`  ${p.query}/${p.root}: ${p.leaves} leaves, ${p.method}, cost ${p.cost.toPrecision(6)}, rows ${p.rows.toPrecision(6)}, ${JSON.stringify(p.tree)}`);
  const r = runSync(joinStep(), a, { origin: r0 });
  console.log(`join-order: ${r.status}; ${r.evidence.verdict}/${r.evidence.strength}; ${r.evidence.reason ?? ''}`);
  if (r.status === 'accepted') {
    const parts = r.result.evidence.parts?.[0]?.parts ?? [];
    console.log('  per query:', parts.map(e => `${e.claim.split('/')[1]} ${e.verdict}/${e.strength}/${e.method}`).join('; '));
    console.log('  derivation:', JSON.stringify(r.result.derivation.steps.map(s => [s.consumes, s.produces])));
    for (const q of r.result.artifact.value.queries)
      if (r.result.derivation.steps.some(s => s.consumes[0].startsWith(q.name + '/'))) console.log(printLogicalQuery(q));
  }
  const b = r.status === 'accepted' ? r.result.artifact : a;
  const l = runSync(lowerStep(b.value, 'cost'), b, { origin: r0 });
  console.log(`lower cost: ${l.status}; ${l.evidence.verdict}/${l.evidence.strength}; relation ${JSON.stringify(l.certificate.relation)}`);
  console.log('  choice:', JSON.stringify(l.result?.report?.choice));
}
console.log(`elapsed ${Math.round(performance.now() - t0)} ms`);
