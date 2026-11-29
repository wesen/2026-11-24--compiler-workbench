import assert from 'node:assert/strict';
import test from 'node:test';
import { defineIR } from '../../dist/framework/contracts/index.js';
import { createIRArtifact, defineAdapter } from '../../dist/framework/ir/index.js';
import { applyOutcomeSync, decision } from '../../dist/framework/passes/index.js';

const ir = defineIR({ id: 'decision.toy', version: '1', description: 'integer', validate() {} });
const entity = v => ({ id: 'n', kind: 'number', attributes: v });
const adapter = defineAdapter({
  id: 'decision.toy.adapter',
  version: '1',
  kind: ir.id,
  schemaVersion: ir.version,
  description: 'integer',
  relationKinds: {},
  entities: v => [entity(v)],
  relations: () => [],
  resolve: entity,
  describe: () => ({ label: 'n' }),
  validate: ir.validate,
});
const before = createIRArtifact(adapter, 'toy', { n: 1 });
const spec = {
  id: 'toy.decision',
  description: 'choose an integer',
  ir,
  adapter,
  writes: { entities: ['number'], relations: [] },
  eligible: (_, plan) => ({ ok: plan > 1, reason: 'plan must increase' }),
  prepare: (_, plan) => ({ native: { n: plan } }),
  conforms: (candidate, plan, original) => ({ ok: candidate.n === plan && original.n === 1 }),
};

test('decision refuses an ineligible plan and checks candidate conformance', () => {
  const pass = decision(spec);
  assert.equal(pass.obligations.ensures[0].id, 'toy.decision.conforms');
  assert.equal(applyOutcomeSync(pass, before, { params: 0 }).status, 'ineligible');
  const rogue = decision({ ...spec, prepare: () => ({ native: { n: 3 } }) });
  const rejected = applyOutcomeSync(rogue, before, { params: 2 });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.obligations[0].id, 'toy.decision.conforms');
  const accepted = applyOutcomeSync(pass, before, { params: 2 });
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.result.artifact.value.n, 2);
});
