// IRWB-116-A probe 03: what record does a cross-IR application with an empty correspondence list carry, and what
// do the manager (a contract's requirement) and the coverage check decide on it? Run from the worktree root after
// `npm run build`.
import * as C from '../../../../../../dist/framework/contracts/index.js';
import * as K from '../../../../../../dist/framework/check/index.js';
import * as IR from '../../../../../../dist/framework/ir/index.js';
import * as T from '../../../../../../dist/framework/passes/index.js';
import * as L from '../../../../../../dist/labs/expressions.js';

const validate = v => {
  if (!Array.isArray(v?.code)) throw new Error('Invalid stack code');
};
const StackIR = C.defineIR({ id: 'p03.stack', version: '1', description: 's', validate,
  entities: v => v.code.filter(i => i.op === 'add' || i.op === 'mul').map(i => i.id) });
const ents = v => v.code.map(({ id, op }) => ({ id, kind: 'insn.' + op, attributes: {} }));
const adapter = IR.defineAdapter({ id: 'p03.a', version: '1', description: 'a', kind: StackIR.id, schemaVersion: '1',
  validate, relationKinds: {}, entities: ents, relations: () => [], resolve: (v, id) => ents(v).find(e => e.id === id),
  describe: (_, id) => ({ label: id }) });
const code = [{ id: 'i0', op: 'const', value: 1 }, { id: 'i1', op: 'const', value: 2 }, { id: 'i2', op: 'add' }];
const t = ensures => T.transformation({
  id: 'p03.lower', version: '1', description: 'x',
  from: { ir: L.ExpressionIR, adapter: L.expressionAdapter }, to: { ir: StackIR, adapter },
  relation: 'exact', prepare: () => ({ output: { code }, outputId: 's', correspondence: [] }),
  bind: ({ before, candidate }) => ({ inputs: { program: before }, outputs: { code: candidate } }),
  obligations: { ensures },
});
const r0 = C.createArtifact(L.ExpressionIR, 'e', L.exampleExpression());
console.log('ExpressionIR.entities:', typeof L.ExpressionIR.entities);
const o = await T.applyOutcome(t([K.coverage({ id: 'c', relation: 'r', coverage: 'nonempty', from: L.ExpressionIR, to: StackIR })]), r0);
console.log('coverage check:', o.status, JSON.stringify(o.obligations[0].check.detail));
const def = C.defineTransformation({ id: 'p03.c', version: '1', description: 'c', inputs: { program: L.ExpressionIR },
  outputs: { code: StackIR }, correspondence: [{ id: 'c', from: 'program', to: 'code', relation: 'r', coverage: 'nonempty' }], ensures: [] });
const m = new C.AnalysisManager();
const o2 = await T.applyOutcome(t([def]), r0, { manager: m });
console.log('contract:', o2.status, JSON.stringify(m.snapshot().executions.at(-1).checks.map(c => [c.phase, c.evidence])));
console.log('runner correspondence:', JSON.stringify(o.result?.correspondence));
// every coverage value on the runner-completed record (the producer's empty list), and on a supplied empty one
for (const coverage of ['nonempty', 'partial', 'source', 'target', 'both']) {
  const check = correspondence =>
    K.coverage({ id: 'c', relation: 'r', coverage, from: L.ExpressionIR, to: StackIR, ...(correspondence ? { correspondence } : {}) });
  const completed = await T.applyOutcome(t([check()]), r0);
  const supplied = await T.applyOutcome(t([check(app => ({ ...app.correspondence, entries: [] }))]), r0);
  console.log(`${coverage}: completed ${completed.status}; supplied empty ${supplied.status} ${supplied.obligations[0].check.reason ?? ''}`);
}
