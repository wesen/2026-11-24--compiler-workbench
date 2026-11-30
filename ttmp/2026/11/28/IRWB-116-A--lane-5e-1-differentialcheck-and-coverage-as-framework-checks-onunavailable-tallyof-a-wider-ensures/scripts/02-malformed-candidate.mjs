// IRWB-116-A probe 02 (decision 5E-7): is a malformed candidate refused before any obligation runs, without a
// contract's port validation? A cross-IR toy (expression -> stack code) whose prepare returns an output the
// target IR's validator rejects, under applyOutcome (async), applyOutcomeSync, and a one-step chain in both modes
// (fused prepares lazily). Also: a cross-IR result with an empty correspondence list, accepted by the runner?
// Run from the worktree root after `npm run build`.
import {
  AnalysisManager,
  createArtifact,
  defineIR,
} from '../../../../../../dist/framework/contracts/index.js';
import { defineAdapter } from '../../../../../../dist/framework/ir/index.js';
import { applyOutcome, applyOutcomeSync, transformation } from '../../../../../../dist/framework/passes/index.js';
import { run, step } from '../../../../../../dist/framework/strategy/index.js';
import { ExpressionIR, expressionAdapter, exampleExpression } from '../../../../../../dist/labs/expressions.js';

const validate = value => {
  if (!Array.isArray(value?.code) || value.code.some(i => typeof i.id !== 'string' || !i.op))
    throw new Error('Invalid stack code');
};
const StackIR = defineIR({ id: 'p02.stack', version: '1', description: 'stack code', validate, entities: v => v.code.map(i => i.id) });
const entities = v => (Array.isArray(v?.code) ? v.code : []).map(({ id, op }) => ({ id: String(id), kind: 'insn.' + op, attributes: {} }));
const stackAdapter = defineAdapter({
  id: 'p02.stack.adapter', version: '1', description: 'instructions', kind: StackIR.id, schemaVersion: StackIR.version,
  validate, relationKinds: {}, entities, relations: () => [],
  resolve: (v, id) => entities(v).find(e => e.id === id), describe: (_, id) => ({ label: id }),
});
let ran = 0;
const seen = { id: 'p02.seen', check: () => (ran++, { ok: true }) };
const lowering = output =>
  transformation({
    id: 'p02.lower', version: '1', description: 'toy',
    from: { ir: ExpressionIR, adapter: expressionAdapter },
    to: { ir: StackIR, adapter: stackAdapter },
    relation: 'exact',
    prepare: () => ({ output, outputId: 'stack:e', correspondence: [] }),
    obligations: { ensures: [seen] },
  });
const r0 = () => createArtifact(ExpressionIR, 'e', exampleExpression());
const malformed = { code: [{ id: 7, op: 'add' }] };
const show = async (label, f) => {
  ran = 0;
  try {
    const o = await f();
    console.log(`${label}: status ${o.status}; obligations ran ${ran}`);
  } catch (e) {
    console.log(`${label}: threw ${e.constructor.name}: ${e.message}; obligations ran ${ran}`);
  }
};
const m = () => ({ manager: new AnalysisManager() });
await show('malformed, applyOutcome', () => applyOutcome(lowering(malformed), r0(), m()));
await show('malformed, applyOutcomeSync', () => applyOutcomeSync(lowering(malformed), r0(), m()));
await show('malformed, chain stepwise', () => run(step(lowering(malformed)), r0(), { ...m(), mode: 'stepwise' }));
await show('malformed, chain fused', () => run(step(lowering(malformed)), r0(), { ...m(), mode: 'fused' }));
const empty = { code: [{ id: 'i0', op: 'const', value: 1 }] };
await show('well-formed, empty correspondence, applyOutcome', () => applyOutcome(lowering(empty), r0(), m()));
await show('well-formed, empty correspondence, chain fused', () => run(step(lowering(empty)), r0(), { ...m(), mode: 'fused' }));
