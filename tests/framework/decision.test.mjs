import assert from 'node:assert/strict';
import test from 'node:test';
import { defineIR } from '../../dist/framework/contracts/index.js';
import { createIRArtifact, defineAdapter } from '../../dist/framework/ir/index.js';
import { decision } from '../../dist/framework/passes/index.js';
import { runSync, step } from '../../dist/framework/strategy/index.js';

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
/**
 * One step of `t` under the synchronous driver, without the chain's certificate: what the deleted
 * `applyOutcomeSync` gave (IRWB-121, 5P-2).
 */
const outcomeOf = (t, input, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = runSync(step(t, { also: ensures, outputId, params }), input, {
    ...ctx,
    params,
  });
  return outcome;
};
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
  assert.equal(outcomeOf(pass, before, { params: 0 }).status, 'ineligible');
  const rogue = decision({ ...spec, prepare: () => ({ native: { n: 3 } }) });
  const rejected = outcomeOf(rogue, before, { params: 2 });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.obligations[0].id, 'toy.decision.conforms');
  const accepted = outcomeOf(pass, before, { params: 2 });
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.result.artifact.value.n, 2);
});

test('decision eligibility and conformance accept equivalent evidence and shorthand', () => {
  for (const callback of ['eligible', 'conforms']) {
    const claim = callback === 'eligible' ? spec.id : spec.id + '.conforms';
    for (const ok of [true, false]) {
      // IRWB-140 (census F2): a `conforms` shorthand decides the one candidate it is given, so it is `proved` with
      // method `conforms`; an `eligible` shorthand stays a plain function check
      const check = {
        claim,
        verdict: ok ? 'holds' : 'fails',
        strength: callback === 'conforms' ? 'proved' : 'sampled',
        method: callback === 'conforms' ? 'conforms' : 'function',
        premises: [],
      };
      const apply = value => outcomeOf(decision({ ...spec, [callback]: () => value }), before, { params: 2 });
      const shorthand = apply({ ok });
      assert.equal(shorthand.status, ok ? 'accepted' : callback === 'eligible' ? 'ineligible' : 'rejected');
      assert.deepEqual(apply(check), shorthand);
    }
  }
});
