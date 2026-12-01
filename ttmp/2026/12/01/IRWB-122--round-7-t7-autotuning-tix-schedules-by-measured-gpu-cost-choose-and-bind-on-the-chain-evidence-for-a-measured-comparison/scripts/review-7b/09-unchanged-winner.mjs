// Review 7B: a choose whose only alternative is an unchanged step: the certificate's evidence, against the step
// alone and the step written in a seq. Usage: node 09-unchanged-winner.mjs <worktree root>
import path from 'node:path';
const root = path.resolve(process.argv[2]);
const D = p => import(path.join(root, 'dist', p));
const { createArtifact } = await D('framework/contracts/index.js');
const { transformation } = await D('framework/passes/index.js');
const { exactCost } = await D('framework/measure/index.js');
const { runSync, seq, step, choose } = await D('framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await D('labs/expressions.js');
const input = createArtifact(ExpressionIR, 'expr', exampleExpression());
const rename = transformation({
  id: 'rename', version: '1', relation: 'exact', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: [] },
  prepare({ before, params }) {
    return { native: { ...before.value, nodes: { ...before.value.nodes, x: { ...before.value.nodes.x, name: params } } }, correspondence: [] };
  },
});
const s = step(rename, { params: 'x' }); // the name is already x: unchanged
const never = exactCost('never', '1', 'u', () => { throw new Error('observed'); });
const show = o => JSON.stringify({ status: o.status, outcomeEv: [o.evidence.claim, o.evidence.verdict, o.evidence.strength], certEv: [o.certificate.evidence.claim, o.certificate.evidence.verdict, o.certificate.evidence.strength, (o.certificate.evidence.parts ?? []).map(p => p.claim)] });
console.log('step     ', show(runSync(s, input)));
console.log('seq(step)', show(runSync(seq(s), input)));
console.log('choose   ', show(runSync(choose('c', [{ name: 'u', term: s }], never), input)));
console.log('seq(choose, step)', show(runSync(seq(choose('c', [{ name: 'u', term: s }], never), step(rename, { params: 'y' })), input)));
console.log('seq(step, step)  ', show(runSync(seq(s, step(rename, { params: 'y' })), input)));
