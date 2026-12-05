import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalysisManager, defineIR } from '../../dist/framework/contracts/index.js';
import { createIRArtifact, defineAdapter } from '../../dist/framework/ir/index.js';
import {
  transformation,
  applyTransformationSync,
  applyTransformation,
} from '../../dist/framework/passes/index.js';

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
    writes: { entities: ['number'], relations: [] },
    relation: 'exact',
    prepare: () => ({ native: { n: 2 } }),
    obligations: {
      ensures: [
        { id: 'gate', check: ({ before, candidate }) => ({ ok: before.value.n + 1 === candidate.value.n }) },
      ],
    },
  });
  assert.equal(applyTransformationSync(pass, before).artifact.value.n, 2);
  assert.throws(
    () =>
      applyTransformationSync(
        {
          ...pass,
          obligations: { ...pass.obligations, ensures: [{ id: 'gate', check: () => ({ ok: false }) }] },
        },
        before,
      ),
    /contractRejected/,
  );
  assert.throws(
    () => applyTransformationSync({ ...pass, writes: { entities: [], relations: [] } }, before),
    /undeclaredWrite/,
  );
  assert.throws(() => applyTransformationSync({ ...pass, needs: { x: {} } }, before), /analysis manager/);
  assert.throws(
    () => applyTransformationSync({ ...pass, obligations: { ...pass.obligations, preserves: [{}] } }, before),
    /analysis manager/,
  );
  assert.throws(() =>
    applyTransformationSync({ ...pass, prepare: () => ({ native: { n: 'two' } }) }, before),
  );
  assert.equal(
    applyTransformationSync(
      {
        ...pass,
        prepare: () => ({ native: before.value }),
        obligations: { ...pass.obligations, ensures: [{ id: 'gate', check: assert.fail }] },
      },
      before,
    ).artifact,
    before,
  );
});

test('applyTransformation opens its edit only when the pass reads it (IRWB-019 F13)', async () => {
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
    writes: { entities: ['number'], relations: [] },
    relation: 'exact',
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

test('a pass refuses an inapplicable step before run, in both apply functions (IRWB-033-D)', async () => {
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
    writes: { entities: ['number'], relations: [] },
    relation: 'exact',
    eligible: ({ before }) => (before.value.n % 2 ? { ok: false, reason: 'odd' } : { ok: true }),
    prepare: ({ before }) => (ran++, { native: { n: before.value.n / 2 } }),
  });
  const odd = createIRArtifact(adapter, 'test', { n: 3 });
  const checked = {
    ...pass,
    obligations: { ...pass.obligations, ensures: [{ id: 'gate', check: () => ({ ok: true }) }] },
  };
  assert.throws(() => applyTransformationSync(checked, odd), {
    code: 'illegal',
    message: /odd/,
  });
  await assert.rejects(applyTransformation(pass, odd, { manager: new AnalysisManager() }), {
    code: 'illegal',
  });
  assert.equal(ran, 0);
  const even = createIRArtifact(adapter, 'test', { n: 4 });
  assert.equal(applyTransformationSync(checked, even).artifact.value.n, 2);
  assert.throws(() => transformation({ ...pass, id: 'bad', eligible: 1 }), /eligible must be a function/);
});
