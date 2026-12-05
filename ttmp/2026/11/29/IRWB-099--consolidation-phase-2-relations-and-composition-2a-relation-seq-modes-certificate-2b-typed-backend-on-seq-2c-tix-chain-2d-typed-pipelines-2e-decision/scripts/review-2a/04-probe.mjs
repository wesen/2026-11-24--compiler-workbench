import { pathToFileURL } from 'node:url';
const W = process.argv[2];
const imp = p => import(pathToFileURL(`${W}/${p}`).href);
const C = await imp('dist/framework/contracts/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const { AnalysisManager, createArtifact, defineInvariant, defineTransformation, defineAnalysis, FiniteNumber } = C;
const inv = defineInvariant({ id: 'p.inv', version: '1', description: 'i', inputs: { input: ExpressionIR }, check: () => ({ ok: true }) });
const contract = defineTransformation({ id: 'p.contract', version: '1', description: 'c', inputs: { input: ExpressionIR }, outputs: { output: ExpressionIR }, requires: [{ invariant: inv, bindings: { input: { from: 'inputs', port: 'input' } } }] });
const slow = defineAnalysis({ id: 'p.slow', version: '1', description: 's', input: ExpressionIR, output: FiniteNumber, run: (_c, a) => a.value.root === 'never' ? 0 : Promise.resolve(1) });
const syncA = defineAnalysis({ id: 'p.sync', version: '1', description: 's', input: ExpressionIR, output: FiniteNumber, run: () => 1 });
const mk = (ensures, preserves = []) => Pz.transformation({ id: 'p', version: '1', description: 'd', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact', obligations: { ensures, preserves },
  prepare({ before }) { const nodes = structuredClone(before.value.nodes); delete nodes.squareCopy; for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => x === 'squareCopy' ? 'square' : x); return { native: { root: before.value.root, nodes } }; } });
for (const [name, t, prime] of [['async ensures after contract', mk([contract, { id: 'a', check: () => Promise.resolve({ ok: true }) }]), []], ['async preservation recompute', mk([contract], [syncA, slow]), [syncA]]]) {
  const m = new AnalysisManager(); const before = createArtifact(ExpressionIR, 'e', exampleExpression());
  for (const d of prime) m.analyseSync(d, before);
  if (name.includes('preservation')) await m.analyse(slow, before);
  let s; try { s = Pz.applyOutcomeSync(t, before, { manager: m }).status; } catch (e) { s = 'threw ' + e.message.slice(0, 40); }
  console.log(name, '|', s, '| executions', JSON.stringify(m.snapshot().executions.map(x => x.status)));
}
