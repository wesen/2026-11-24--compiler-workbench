#!/usr/bin/env node
// IRWB-132 script 03: the differential's reuse cache (REUSE_MAX = 4 baseline keys, contracts/differential.ts) and
// this lane's checks. (a) The rule campaigns run twice: they set no baseline key, so nothing is cached or replayed.
// (b) The passes test's workload: each corpus module through the four passes (obligation resultKept: per query, the
// differential only where the normal form answers unknown), then resultAgreesByQuery on every accepted application
// (ten queries per module, one baseline key per query and origin). Counted with differentialStats, reuse on and off.
//   node ttmp/2026/12/01/IRWB-132--*/scripts/03-reuse-cache.mjs
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(path.resolve(p)).href);
const F = await imp('dist/framework/index.js');
const D = await imp('dist/framework/contracts/differential.js');
const { bindQuery } = await imp('dist/query/bind.js');
const { parseQuery } = await imp('dist/query/parser.js');
const { logicalAdapter } = await imp('dist/query/ir.js');
const { resultAgreesByQuery } = await imp('dist/query/contract.js');
const { REWRITE_PASSES } = await imp('dist/query/passes.js');
const V = await imp('dist/query/rules-verify.js');

const show = s => `baseline runs ${s.baselineRuns}, subject runs ${s.subjectRuns}, replayed ${s.replayed}`;
console.log('# (a) rule campaigns, twice');
for (const run of [1, 2]) {
  D.differentialStats(true);
  const t = performance.now();
  for (const c of V.RULE_CAMPAIGNS) V.verifyRule(c);
  console.log(`  run ${run}: ${(performance.now() - t).toFixed(0)} ms, ${show(D.differentialStats())}`);
}

const RELATION = { kind: 'exact', observe: 'query.result', anchor: 'origin' };
function workload() {
  for (const schema of ['shop', 'uni', 'graph']) {
    const r0 = F.createIRArtifact(logicalAdapter, schema, bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'))));
    let before = r0;
    for (const pass of REWRITE_PASSES) {
      const r = F.runSync(F.step(pass), before, { origin: r0 });
      if (r.status === 'accepted') resultAgreesByQuery.run({ before, candidate: r.result.artifact, origin: r0, relation: RELATION });
      before = r.result.artifact;
    }
  }
}
console.log('# (b) the passes test workload (3 modules x 10 queries; 9 accepted applications)');
for (const reuse of [true, false]) {
  D.setDifferentialReuse(reuse);
  for (const run of [1, 2]) {
    D.differentialStats(true);
    const t = performance.now();
    workload();
    console.log(`  reuse ${reuse ? 'on ' : 'off'}, run ${run}: ${(performance.now() - t).toFixed(0)} ms, ${show(D.differentialStats())}`);
  }
}
D.setDifferentialReuse(true);
