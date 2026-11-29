import { pathToFileURL } from 'node:url';
const W = process.argv[2];
const imp = p => import(pathToFileURL(`${W}/${p}`).href);
const C = await imp('dist/framework/contracts/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { canonical, immutable } = await imp('dist/framework/core/data.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const { AnalysisManager, createArtifact, defineInvariant, defineTransformation } = C;
const initial = (id = 'expr') => createArtifact(ExpressionIR, id, exampleExpression());
const pass = (id, extra = {}) => Pz.transformation({
  id, version: '1', description: 'drop', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    if (!('squareCopy' in nodes)) nodes.spare = { op: 'constant', value: 1 };
    delete nodes.squareCopy;
    for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
    return { native: { root: before.value.root, nodes } };
  }, ...extra });
// P2b: a v6 contract with only an `input` port on a chain step (and on runApplication)
const inv = defineInvariant({ id: 'p.inv', version: '1', description: 'i', inputs: { input: ExpressionIR }, check: () => ({ ok: true }) });
const contract = defineTransformation({ id: 'p.contract', version: '1', description: 'c', inputs: { input: ExpressionIR }, outputs: { output: ExpressionIR }, requires: [{ invariant: inv, bindings: { input: { from: 'inputs', port: 'input' } } }] });
const a = pass('p.a', { obligations: { ensures: [contract] } });
let o = Pz.applyOutcomeSync(a, initial(), { manager: new AnalysisManager() });
console.log('P2b runApplication, input-only contract:', o.status, o.error?.message?.slice(0, 120) ?? '');
for (const mode of ['stepwise', 'fused']) {
  o = S.runSync(a, initial(), { manager: new AnalysisManager(), mode });
  console.log('P2b chain', mode, 'input-only contract:', o.status, o.error?.message?.slice(0, 140) ?? '');
}
// P7b: each operation on a fused cross-IR stage, separately
const ops = { freeze: c => Object.isFrozen(Object.freeze(c)), isFrozen: c => Object.isFrozen(c), json: c => JSON.stringify(c).length, keys: c => Object.keys(c).join(','), spread: c => Object.keys({ ...c }).length, canonical: c => canonical(c).length, immutable: c => typeof immutable(c), clone: c => typeof structuredClone(c), hasOwn: c => Object.hasOwn(c, 'revision') };
for (const [name, op] of Object.entries(ops)) {
  let seen;
  const lower = Pz.transformation({
    id: 'p.cross', version: '1', description: 'x', from: { ir: ExpressionIR, adapter: expressionAdapter }, to: { ir: ExpressionIR, adapter: expressionAdapter }, relation: 'exact',
    prepare: ({ before }) => ({ output: structuredClone(before.value), outputId: 'lowered', correspondence: [] }),
    obligations: { ensures: [{ id: 'p.look', check: ctx => { try { seen = op(ctx.candidate); } catch (e) { seen = 'THREW ' + e.constructor.name + ': ' + e.message.slice(0, 70); } return { ok: true }; } }] },
  });
  const r = S.runSync(S.seq(lower, pass('p.after')), initial(), { mode: 'fused' });
  console.log('P7b fused', name.padEnd(9), r.status, '->', seen);
}
