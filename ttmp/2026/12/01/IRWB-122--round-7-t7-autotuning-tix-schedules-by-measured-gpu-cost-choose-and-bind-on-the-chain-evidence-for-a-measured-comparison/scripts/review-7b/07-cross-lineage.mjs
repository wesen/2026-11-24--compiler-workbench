// Review 7B: a winner that ends in another lineage (a lowering-like cross step), followed by a suffix, with a store;
// optionally another writer moves the destination's head while the cost runs. Y's scenario, reported per lane.
// Usage: node 07-cross-lineage.mjs <worktree root>
import path from 'node:path';
const root = path.resolve(process.argv[2]);
const D = p => import(path.join(root, 'dist', p));
const { createArtifact } = await D('framework/contracts/index.js');
const { transformation } = await D('framework/passes/index.js');
const { IRStore } = await D('framework/ir/index.js');
const { exactCost } = await D('framework/measure/index.js');
const { runSync, seq, step, choose } = await D('framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await D('labs/expressions.js');
const input = createArtifact(ExpressionIR, 'expr', exampleExpression());
const label = a => a.value.nodes.x.name;
const rename = transformation({
  id: 'rename', version: '1', relation: 'exact', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: [] },
  prepare({ before, params }) {
    return { native: { ...before.value, nodes: { ...before.value.nodes, x: { ...before.value.nodes.x, name: params } } }, correspondence: [] };
  },
});
const alt = n => step(rename, { params: n });
const destination = { ...input, id: 'other' };
const copy = transformation({
  id: 'copy', version: '1', relation: 'exact',
  from: { ir: ExpressionIR, adapter: expressionAdapter }, to: { ir: ExpressionIR, adapter: expressionAdapter },
  prepare({ before }) { return { output: before.value, outputId: destination.id, correspondence: [] }; },
});
for (const mode of ['stepwise', 'fused'])
  for (const race of [false, true]) {
    const store = new IRStore();
    store.retain(input);
    store.retain(destination);
    let moved = false;
    const k = exactCost('time', '1', 'ops', a => {
      if (race && !moved) { moved = true; runSync(alt('new-head'), destination, { store }); }
      return Number(label(a));
    });
    const candidates = ['2', '1'].map(n => ({ name: n, term: seq(alt(n), copy) }));
    let r;
    try {
      const o = runSync(seq(choose('lower', candidates, k), alt('suffix')), input, { mode, store });
      r = { status: o.status, result: label(o.result.artifact) };
    } catch (e) { r = { threw: e.message.slice(0, 100) }; }
    console.log(`${mode} race=${race}`, JSON.stringify({ ...r, destination: store.revisions(destination.id).map(label), input: store.revisions(input.id).map(label) }));
  }
