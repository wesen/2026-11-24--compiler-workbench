// IRWB-130 script 02: what the per-query checks cost, and how the differential's reuse cache (REUSE_MAX = 4 baseline
// keys, contracts/differential.ts) behaves when a module has more queries than that. Runs resultAgreesByQuery twice
// on the same application (the second run should replay every verdict from the memo) for modules of 3 and 6 queries,
// counting sides run and verdicts replayed (differentialStats), and timing each run.
//   node ttmp/2026/12/01/IRWB-130--*/scripts/02-reuse-and-cost.mjs
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const dist = p => import(pathToFileURL(path.resolve('dist', p)).href);
const F = await dist('framework/index.js');
const { differentialStats } = await dist('framework/contracts/differential.js');
const { logicalAdapter } = await dist('query/ir.js');
const { resultAgreesByQuery, resultAgrees, resultKept } = await dist('query/contract.js');

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const catalog = { tables: { t: { name: 't', columns: [{ name: 'a', type: 'int', nullable: true }, { name: 'b', type: 'int', nullable: false }], stats } } };
const query = i => ({
  name: `q${i}`, root: 's', ordered: false, output: [{ name: 'b', id: 't.b', type: 'int', nullable: false }],
  nodes: { t: { op: 'scan', table: 't', alias: 't', columns: ['a', 'b'] }, s: { op: 'select', input: 't', pred: { kind: 'cmp', op: '>=', args: [{ kind: 'col', id: 't.a' }, { kind: 'lit', value: i }] } } },
});
const relation = { kind: 'exact', observe: 'query.result', anchor: 'origin' };
for (const n of [3, 6]) {
  const origin = F.createIRArtifact(logicalAdapter, `m${n}`, { catalog, queries: Array.from({ length: n }, (_, i) => query(i)) });
  const app = { before: origin, candidate: origin, origin, relation };
  for (const [name, check] of [['resultAgreesByQuery', resultAgreesByQuery], ['resultAgrees', resultAgrees], ['resultKept', resultKept]]) {
    const row = [];
    for (let run = 1; run <= 2; run++) {
      differentialStats(true);
      const t0 = performance.now();
      const e = check.run(app);
      const ms = performance.now() - t0;
      const s = differentialStats(true);
      row.push(`run ${run}: ${e.verdict}/${e.strength} ${ms.toFixed(1)} ms, baseline runs ${s.baselineRuns}, subject runs ${s.subjectRuns}, replayed ${s.replayed}`);
    }
    console.log(`${n} queries, ${name}:\n  ${row.join('\n  ')}`);
  }
}
