#!/usr/bin/env node
// IRWB-135 probe 03: is the brute-force test discriminating? On the same generated blocks as planner.test.mjs
// (seed 135): how often the planner keeps the current tree, how often greedy is worse than the dynamic program, and
// per block how many trees of the search space cost more than the minimum (a planner returning one of them fails).
//   node ttmp/2026/12/01/IRWB-135--*/scripts/03-discrimination.mjs > .../scripts/03-discrimination.out.txt
import { pathToFileURL } from 'node:url';
const W = pathToFileURL(process.cwd() + '/').href;
const { seededRandom } = await import(W + 'dist/framework/index.js');
const { estimateModule } = await import(W + 'dist/query/cost.js');
const { planBlock, MARGIN } = await import(W + 'dist/query/planner.js');
// reuse the test's generator by importing the test file's helpers is not possible (node:test); copy them via eval
const src = (await import('node:fs')).readFileSync('tests/query/planner.test.mjs', 'utf8');
const body = src.slice(src.indexOf('function generatedBlock'), src.indexOf('const BLOCKS'));
const helpers = new Function('bit', 'seededRandom', `${body}; function treeBits(m) { let k = 0; for (; m; m &= m - 1) k++; return k; } return { generatedBlock, allTrees, inSpace };`)(
  i => 1 << i,
  seededRandom,
);
const { createIRArtifact, runSync, step } = await import(W + 'dist/framework/index.js');
const { bindQuery } = await import(W + 'dist/query/bind.js');
const { logicalAdapter } = await import(W + 'dist/query/ir.js');
const { parseQuery } = await import(W + 'dist/query/parser.js');
const { REWRITE_PASSES } = await import(W + 'dist/query/passes.js');
const { blocksOf } = await import(W + 'dist/query/reorder.js');
const random = seededRandom(135);
const { materialize } = await import(W + 'dist/query/lower.js');
const { physicalChoice } = await import(W + 'dist/query/planner.js');
const { planCost } = await import(W + 'dist/query/cost.js');
const { rebuild } = await import(W + 'dist/query/reorder.js');
const costOf = (m, root, t) => {
  const r = rebuild(m, { q: { [root]: t } }).module;
  const p = materialize(r, physicalChoice(r), 'cost', 'p').output;
  return planCost(p.queries[0], p.catalog).total;
};
const stats = { blocks: 0, current: 0, greedyWorse: 0, blocksWithWorseTrees: 0, trees: 0, worseTrees: 0, maxRatio: 1 };
for (let k = 2; k <= 5; k++)
  for (const connectedGraph of [true, false])
    for (let i = 0; i < (k === 2 && !connectedGraph ? 2 : 6); i++) {
      const r0 = createIRArtifact(logicalAdapter, 'b', bindQuery(parseQuery(helpers.generatedBlock(random, k, connectedGraph))));
      let a = r0;
      for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
      const q = a.value.queries[0];
      const [block] = blocksOf(q, a.value.catalog);
      const est = estimateModule(a.value)[q.name];
      const dp = planBlock(q, block, est);
      const greedy = planBlock(q, block, est, { dpLimit: 0 });
      stats.blocks++;
      if (dp.method === 'current') stats.current++;
      if (greedy.cost > dp.cost * (1 + MARGIN)) stats.greedyWorse++;
      const costs = [...helpers.allTrees(block.leaves)].filter(t => helpers.inSpace(block, t)).map(t => costOf(a.value, block.root, t));
      const min = Math.min(...costs), max = Math.max(...costs);
      const worse = costs.filter(c => c > min * (1 + MARGIN)).length;
      stats.trees += costs.length;
      stats.worseTrees += worse;
      if (worse) stats.blocksWithWorseTrees++;
      stats.maxRatio = Math.max(stats.maxRatio, max / min);
    }
console.log(JSON.stringify(stats));
