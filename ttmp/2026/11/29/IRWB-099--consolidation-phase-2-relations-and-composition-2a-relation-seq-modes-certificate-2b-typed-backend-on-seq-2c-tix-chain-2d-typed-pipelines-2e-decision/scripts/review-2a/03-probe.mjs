import { pathToFileURL } from 'node:url';
const W = process.argv[2];
const imp = p => import(pathToFileURL(`${W}/${p}`).href);
const C = await imp('dist/framework/contracts/index.js');
const { IRStore } = await imp('dist/framework/ir/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const { AnalysisManager, createArtifact, defineInvariant, defineTransformation } = C;
const initial = (id = 'expr') => createArtifact(ExpressionIR, id, exampleExpression());
const pass = (id, extra = {}) => Pz.transformation({
  id, version: '1', description: 'drop', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    if (!('squareCopy' in nodes)) nodes['n' + Object.keys(nodes).length] = { op: 'constant', value: 1 };
    delete nodes.squareCopy;
    for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
    return { native: { root: before.value.root, nodes } };
  }, ...extra });
const inv = defineInvariant({ id: 'p.inv', version: '1', description: 'i', inputs: { input: ExpressionIR, origin: ExpressionIR }, check: () => ({ ok: true }) });
const contract = defineTransformation({ id: 'p.contract', version: '1', description: 'c', inputs: { input: ExpressionIR, origin: ExpressionIR }, outputs: { output: ExpressionIR }, requires: [{ invariant: inv, bindings: { input: { from: 'inputs', port: 'input' }, origin: { from: 'inputs', port: 'origin' } } }] });
for (const mode of ['stepwise', 'fused']) for (const how of ['reject', 'async', 'throw', 'stale-publish']) {
  const manager = new AnalysisManager(), store = new IRStore();
  const a = pass('p.a', { obligations: { ensures: [contract] } });
  const a2 = pass('p.a2', { obligations: { ensures: [contract] } });
  const b = pass('p.b', { obligations: { ensures: [{ id: 'p.no', check: ({ before }) => {
    if (how === 'reject') return { ok: false, reason: 'no' };
    if (how === 'async') return Promise.resolve({ ok: true });
    if (how === 'throw') throw new Error('boom');
    // another writer moves the input's head: the one publication must fail
    const input = store.head('expr');
    store.publish(createArtifact(ExpressionIR, 'expr', { ...input.value, nodes: { ...input.value.nodes, z: { op: 'constant', value: 3 } } }), { base: input, generation: store.generation('expr') });
    return { ok: true };
  } }] } });
  const input = initial(); store.retain(input);
  let status;
  try { status = S.runSync(S.seq(a, a2, b), input, { manager, mode, store }).status; } catch (e) { status = 'threw: ' + e.message.slice(0, 50); }
  const ex = manager.snapshot().executions.map(x => x.status);
  console.log(mode.padEnd(8), how.padEnd(13), String(status).padEnd(60), 'executions:', JSON.stringify(ex), 'head revs:', store.revisions('expr').length);
}
