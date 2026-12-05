// IRWB-001 E3 (transformation / applyTransformation) and E6 (passes and analyses as strategy algorithms).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalysisManager, createArtifact, defineAnalysis, defineType } from '../../dist/framework/contracts/index.js';
import { transformation, applyTransformation, PassError } from '../../dist/framework/passes/index.js';
import {
  AlgorithmRegistry,
  passAlgorithm,
  analysisAlgorithm,
  plan,
  sequence,
  apply,
  algorithm,
  attempt,
  execute,
  executeOrThrow,
} from '../../dist/framework/strategy/index.js';
import { ExpressionIR, expressionAdapter, exampleExpression, evaluateExpression } from '../../dist/labs/expressions.js';
import { expressionContract } from '../../dist/labs/contracts.js';

const ALL_EXPR = ['expression.*'];
const env = { x: 3, y: 4 };

// Native style: merge squareCopy into square (a CSE), with explicit correspondence.
const cseNative = transformation({
  id: 'test.cse-native', version: '1', description: 'merge squareCopy into square', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ALL_EXPR, relations: ['operand', 'contains'] },
  obligations: { ensures: [expressionContract] },
  relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    if (!nodes.squareCopy) return;
    delete nodes.squareCopy;
    for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(a => (a === 'squareCopy' ? 'square' : a));
    return { native: { root: before.value.root, nodes }, correspondence: [{ from: ['square', 'squareCopy'], to: ['square'], relation: 'cse', because: ['squareCopy'] }], edits: 2 };
  },
});

// Edit style: the same CSE through a v6 IREdit with reasons.
const cseEdit = transformation({
  id: 'test.cse-edit', version: '1', description: 'merge squareCopy into square (IREdit)', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ALL_EXPR, relations: ['operand', 'contains'] },
  obligations: { ensures: [expressionContract] },
  relation: 'exact',
  prepare({ edit, view }) {
    if (!view.entities().some(r => r.entity === 'squareCopy')) return;
    edit.redirectReferences('squareCopy', 'square', { because: ['squareCopy'], note: 'equal content' });
    edit.remove('squareCopy', { because: ['square'] });
    edit.correspond(['square', 'squareCopy'], ['square'], 'cse', { because: ['squareCopy'] });
  },
});

// Wrong: turn the final add into a mul. Semantics change; the contract must reject it.
const wrongPass = transformation({
  id: 'test.wrong', version: '1', description: 'sum becomes a product', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ALL_EXPR, relations: ['operand', 'contains'] },
  obligations: { ensures: [expressionContract] },
  relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    nodes.sum = { op: 'mul', args: nodes.sum.args };
    return { native: { root: before.value.root, nodes } };
  },
});

// Declares it writes only operand edges, but changes an entity: undeclaredWrite.
const sneaky = transformation({
  id: 'test.sneaky', version: '1', description: 'changes a constant it did not declare', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: [], relations: ['operand'] },
  relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    nodes.double = { op: 'add', args: ['y', 'y'] }; // unchanged content
    nodes.extra = { op: 'constant', value: 1 };
    return { native: { root: before.value.root, nodes } };
  },
});

// Analyses for preservation claims.
const Count = defineType({ id: 'test.count', version: '1', description: 'a count', validate(v) { if (!Number.isInteger(v)) throw new Error('int'); } });
const variableCount = defineAnalysis({
  id: 'test.variables', version: '1', description: 'number of variable nodes', input: ExpressionIR, output: Count,
  run: (_c, a) => Object.values(a.value.nodes).filter(n => n.op === 'variable').length,
});
const nodeCount = defineAnalysis({
  id: 'test.nodes', version: '1', description: 'number of nodes', input: ExpressionIR, output: Count,
  run: (_c, a) => Object.keys(a.value.nodes).length,
});

test('E3: a native-style pass is diffed, checked against its contract and published with correspondence', async () => {
  const manager = new AnalysisManager();
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  const r = await applyTransformation(cseNative, r0, { manager });
  assert.equal(r.changed, true);
  assert.equal(r.edits, 2);
  assert.ok(!('squareCopy' in r.artifact.value.nodes));
  assert.equal(evaluateExpression(r.artifact.value, env), evaluateExpression(r0.value, env));
  const cse = r.correspondence.entries.find(e => e.relation === 'cse');
  assert.deepEqual(cse.from, ['square', 'squareCopy']);
  assert.deepEqual(cse.because, ['squareCopy']);
  assert.ok(r.changes.entities.some(c => c.entity === 'squareCopy' && c.kind === 'removed'));
  // a pass with nothing to do returns the same artifact
  const again = await applyTransformation(cseNative, r.artifact, { manager });
  assert.equal(again.changed, false);
  assert.equal(again.artifact, r.artifact);
});

test('E3: an edit-style pass produces the same revision as the native one', async () => {
  const manager = new AnalysisManager();
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  const a = await applyTransformation(cseNative, r0, { manager }), b = await applyTransformation(cseEdit, r0, { manager });
  assert.equal(a.artifact.revision, b.artifact.revision);
  const op = b.changes.operations.find(o => o.kind === 'redirectReferences');
  assert.equal(op.data.note, 'equal content');
});

test('E3: a semantically wrong pass is rejected by its contract; nothing is published', async () => {
  const manager = new AnalysisManager();
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  await assert.rejects(applyTransformation(wrongPass, r0, { manager }), e => e instanceof PassError && e.code === 'contractRejected');
});

test('E3: a change outside the declared writes is undeclaredWrite', async () => {
  const manager = new AnalysisManager();
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  await assert.rejects(applyTransformation(sneaky, r0, { manager }), e => {
    assert.equal(e.code, 'undeclaredWrite');
    assert.ok(e.evidence.undeclared.some(u => u.includes('extra')));
    return true;
  });
});

test('E3: preservation claims are checked: confirmed by recompute, or preserveViolated', async () => {
  const manager = new AnalysisManager();
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  await manager.analyse(variableCount, r0);
  await manager.analyse(nodeCount, r0);
  const keepsVariables = transformation({ ...cseNative, id: 'test.cse-keeps-vars', obligations: { ...cseNative.obligations, preserves: [variableCount] } });
  const r = await applyTransformation(keepsVariables, r0, { manager });
  assert.deepEqual(r.preserved, [{ analysis: 'test.variables', how: 'confirmed-by-recompute', evidence: { equalValue: true } }]);
  const lies = transformation({ ...cseNative, id: 'test.cse-lies', obligations: { ...cseNative.obligations, preserves: [nodeCount] } });
  await assert.rejects(applyTransformation(lies, r0, { manager }), e => e instanceof PassError && e.code === 'preserveViolated');
});

test('E6: passes run as Strategy IR transforms; results are reported to the host', async () => {
  const manager = new AnalysisManager(), results = [];
  const registry = new AlgorithmRegistry();
  registry.register(passAlgorithm(cseNative, { manager, onResult: r => results.push(r) }));
  registry.register(analysisAlgorithm(variableCount, { manager }));
  const p = plan('test.plan', sequence('steps', apply('cse', algorithm('test.cse-native', '1')), apply('again', algorithm('test.cse-native', '1'))));
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  const exec = await executeOrThrow(p, registry, r0);
  assert.equal(exec.status, 'succeeded');
  assert.ok(!('squareCopy' in exec.value.value.nodes));
  assert.deepEqual(results.map(r => r.changed), [true, false]);
});

test('E6: a contract rejection inside a strategy is a recoverable rejection, not a crash', async () => {
  const manager = new AnalysisManager(), registry = new AlgorithmRegistry();
  registry.register(passAlgorithm(wrongPass, { manager }));
  const p = plan('test.reject', apply('wrong', algorithm('test.wrong', '1')));
  const { execute } = await import('../../dist/framework/strategy/index.js');
  const exec = await execute(p, registry, createArtifact(ExpressionIR, 'e', exampleExpression()));
  assert.equal(exec.status, 'rejected');
  assert.equal(exec.error.code, 'contract-rejected');
});

// IRWB-119 (lane 5B-3): the law of a plan leaf. A leaf runs one transformation on the chain, so a refusal by an
// obligation is a rejected candidate that `attempt`, `fork` and `chooseBest` can discard, while an ineligible input
// fails the plan (decision 5B-5 (a): Tix's schedule relies on it). Before the lane the leaf mapped `PassError.code`,
// so a false preservation claim failed the plan and only a contract rejection was a rejection.
const preserveLies = transformation({
  ...cseNative,
  id: 'test.cse-lies',
  obligations: { ...cseNative.obligations, preserves: [nodeCount] },
});
// Never applicable on any input: `eligible` refuses before anything is prepared.
const neverApplies = transformation({
  id: 'test.never',
  version: '1',
  description: 'never applicable',
  ir: ExpressionIR,
  adapter: expressionAdapter,
  writes: { entities: ALL_EXPR, relations: ['operand'] },
  relation: 'exact',
  eligible: () => ({ ok: false, reason: 'not this shape' }),
  prepare: () => undefined,
});
const keepAlgorithm = { id: 'test.keep', version: '1', kind: 'transform', description: 'the input', run: (_c, a) => a };

test('E6 (5B-3): a plan leaf whose obligation refuses is a rejected candidate', async () => {
  const manager = new AnalysisManager(),
    registry = new AlgorithmRegistry().register(passAlgorithm(wrongPass, { manager })).register(keepAlgorithm);
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  // alone: a rejection with the check's evidence, not a fault
  const alone = await execute(plan('test.refuse-alone', apply('wrong', algorithm('test.wrong', '1'))), registry, r0);
  assert.equal(alone.status, 'rejected');
  assert.equal(alone.error.code, 'contract-rejected');
  assert.ok(alone.error.evidence, 'the rejection carries the refusing check evidence');
  // inside attempt: the fallback runs and the plan keeps the input
  const tried = await execute(
    plan('test.refuse-try', attempt('try', apply('wrong', algorithm('test.wrong', '1')), apply('keep', algorithm('test.keep', '1')))),
    registry,
    r0,
  );
  assert.equal(tried.status, 'succeeded');
  assert.equal(tried.value.revision, r0.revision);
});

test('E6 (5B-3): a plan leaf whose input is ineligible is a failed plan', async () => {
  const registry = new AlgorithmRegistry().register(passAlgorithm(neverApplies, {}));
  const exec = await execute(
    plan('test.ineligible', apply('never', algorithm('test.never', '1'))),
    registry,
    createArtifact(ExpressionIR, 'e', exampleExpression()),
  );
  assert.equal(exec.status, 'failed');
  assert.match(exec.error.message, /not this shape/);
});

test('E6 (5B-3): a plan leaf whose preservation claim is false is a rejected candidate', async () => {
  const manager = new AnalysisManager(),
    registry = new AlgorithmRegistry().register(passAlgorithm(preserveLies, { manager }));
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression());
  // the claim is decided against the input's own fact, so it must be cached (as the E3 test above does)
  await manager.analyse(nodeCount, r0);
  const exec = await execute(
    plan('test.preserve-lies', apply('lies', algorithm('test.cse-lies', '1'))),
    registry,
    r0,
  );
  assert.equal(exec.status, 'rejected');
  assert.equal(exec.error.code, 'contract-rejected');
  assert.match(exec.error.message, /claims to preserve test\.nodes/);
});

test('E6 (5B-3): the leaf passes the origin as a field and leaves `inputs` to the caller', async () => {
  const manager = new AnalysisManager(),
    seen = [];
  const peek = { id: 'test.peek', check: ctx => (seen.push(ctx), { ok: true }) };
  const r0 = createArtifact(ExpressionIR, 'e', exampleExpression()),
    origin = createArtifact(ExpressionIR, 'e', exampleExpression());
  const registry = new AlgorithmRegistry().register(passAlgorithm(cseNative, { manager, origin, also: [peek] }));
  const exec = await executeOrThrow(plan('test.origin', apply('cse', algorithm('test.cse-native', '1'))), registry, r0);
  assert.equal(exec.status, 'succeeded');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].origin, origin, 'the check sees the leaf option origin');
  assert.deepEqual(seen[0].inputs, {}, 'no origin in the application inputs unless the caller put it there');
  // the plan node keeps the runner's record of the application, next to the host's result
  assert.deepEqual(
    exec.records.flatMap(r => r.evidence).find(e => e.label === 'pass')?.data,
    { pass: 'test.cse-native', changed: true, edits: 2, revision: exec.value.revision },
  );
});
