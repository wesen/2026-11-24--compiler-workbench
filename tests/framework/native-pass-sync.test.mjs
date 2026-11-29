import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalysisManager, defineIR } from '../../dist/framework/contracts/index.js';
import { createIRArtifact, defineAdapter } from '../../dist/framework/ir/index.js';
import { transformation, applyTransformation, applyTransformationSync } from '../../dist/framework/passes/index.js';

/**
 * A caller's gate as the pass's one `ensures` obligation, in place of its own (what `applyNativePassSync`'s gate
 * argument did; `TransformationOptions.ensures` would add it beside the pass's own instead).
 */
const gateCheck = gate => ({ id: 'gate', check: ({ before, candidate }) => gate(before, candidate) });

test('synchronous native passes share validation and write checks, and skip the gate on identity', () => {
  const ir = defineIR({
    id: 'probe',
    version: '1',
    description: 'test',
    validate(v) {
      assert.ok(Number.isInteger(v.n));
    },
  });
  const entity = v => ({ id: 'n', kind: 'number', attributes: v });
  const adapter = defineAdapter({
    id: 'probe.adapter',
    version: '1',
    kind: ir.id,
    schemaVersion: ir.version,
    description: 'test',
    relationKinds: {},
    entities: v => [entity(v)],
    relations: () => [],
    resolve: entity,
    describe: () => ({ label: 'n' }),
    validate: ir.validate,
  });
  const before = createIRArtifact(adapter, 'test', { n: 1 });
  const pass = transformation({
    id: 'increment',
    version: '1',
    ir,
    adapter,
    description: 'test',
    relation: 'exact',
    writes: { entities: ['number'], relations: [] },
    prepare: () => ({ native: { n: 2 } }),
  });
  const gate = (a, b) => ({ ok: a.value.n + 1 === b.value.n });
  assert.equal(
    applyTransformationSync(pass, before, { ensures: [gateCheck(gate)] }).artifact.value.n,
    2,
  );
  assert.throws(
    () => applyTransformationSync(pass, before, { ensures: [gateCheck(() => ({ ok: false }))] }),
    /contractRejected/,
  );
  assert.throws(
    () =>
      applyTransformationSync(
        { ...pass, writes: { entities: [], relations: [] } },
        before,
        { ensures: [gateCheck(gate)] },
      ),
    /undeclaredWrite/,
  );
  assert.throws(
    () => applyTransformationSync({ ...pass, needs: { x: {} } }, before, { ensures: [gateCheck(gate)] }),
    /analysis manager/,
  );
  assert.throws(
    () =>
      applyTransformationSync(
        { ...pass, obligations: { ...pass.obligations, preserves: [{}] } },
        before,
        { ensures: [gateCheck(gate)] },
      ),
    /analysis manager/,
  );
  assert.throws(() =>
    applyTransformationSync(
      { ...pass, prepare: () => ({ native: { n: 'two' } }) },
      before,
      { ensures: [gateCheck(gate)] },
    ),
  );
  assert.equal(
    applyTransformationSync(
      { ...pass, prepare: () => ({ native: before.value }) },
      before,
      { ensures: [gateCheck(assert.fail)] },
    ).artifact,
    before,
  );
});

test('the runner opens its edit only when the pass reads it (IRWB-019 F13)', async () => {
  const ir = defineIR({
    id: 'probe-lazy',
    version: '1',
    description: 'test',
    validate(v) {
      assert.ok(Number.isInteger(v.n));
    },
  });
  const entity = v => ({ id: 'n', kind: 'number', attributes: v });
  // no rebuild: the adapter cannot open an edit
  const adapter = defineAdapter({
    id: 'probe-lazy.adapter',
    version: '1',
    kind: ir.id,
    schemaVersion: ir.version,
    description: 'test',
    relationKinds: {},
    entities: v => [entity(v)],
    relations: () => [],
    resolve: entity,
    describe: () => ({ label: 'n' }),
    validate: ir.validate,
  });
  const before = createIRArtifact(adapter, 'test', { n: 1 });
  const pass = transformation({
    id: 'increment',
    version: '1',
    ir,
    adapter,
    description: 'test',
    relation: 'exact',
    writes: { entities: ['number'], relations: [] },
    prepare: () => ({ native: { n: 2 } }),
  });
  const manager = new AnalysisManager();
  const result = await applyTransformation(pass, before, { manager });
  assert.equal(result.changed, true);
  assert.equal(result.artifact.value.n, 2);
  const identity = await applyTransformation({ ...pass, prepare: () => {} }, before, { manager });
  assert.equal(identity.changed, false);
  assert.equal(identity.artifact, before);
  await assert.rejects(
    applyTransformation({ ...pass, prepare: ctx => void ctx.edit }, before, { manager }),
    e => e.code === 'ir.capability',
  );
});

test('a pass refuses an inapplicable step before prepare, in both drivers (IRWB-033-D)', async () => {
  const ir = defineIR({
    id: 'probe.legal',
    version: '1',
    description: 'test',
    validate: v => assert.ok(Number.isInteger(v.n)),
  });
  const entity = v => ({ id: 'n', kind: 'number', attributes: v });
  const adapter = defineAdapter({
    id: 'probe.legal.adapter',
    version: '1',
    kind: ir.id,
    schemaVersion: ir.version,
    description: 'test',
    relationKinds: {},
    entities: v => [entity(v)],
    relations: () => [],
    resolve: entity,
    describe: () => ({ label: 'n' }),
    validate: ir.validate,
  });
  let ran = 0;
  const pass = transformation({
    id: 'halve',
    version: '1',
    ir,
    adapter,
    description: 'test',
    relation: 'exact',
    writes: { entities: ['number'], relations: [] },
    eligible: ({ before }) => (before.value.n % 2 ? { ok: false, reason: 'odd' } : { ok: true }),
    prepare: ({ before }) => (ran++, { native: { n: before.value.n / 2 } }),
  });
  const odd = createIRArtifact(adapter, 'test', { n: 3 });
  assert.throws(
    () => applyTransformationSync(pass, odd, { ensures: [gateCheck(() => ({ ok: true }))] }),
    {
      code: 'illegal',
      message: /odd/,
    },
  );
  await assert.rejects(applyTransformation(pass, odd, { manager: new AnalysisManager() }), { code: 'illegal' });
  assert.equal(ran, 0);
  const even = createIRArtifact(adapter, 'test', { n: 4 });
  assert.equal(
    applyTransformationSync(pass, even, { ensures: [gateCheck(() => ({ ok: true }))] }).artifact.value.n,
    2,
  );
  assert.throws(() => transformation({ ...pass, id: 'bad', eligible: 1 }), /eligible must be a function/);
});
