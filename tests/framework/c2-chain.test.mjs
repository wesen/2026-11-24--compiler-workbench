import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';
import { plants } from '../typed/backend-steps-plants.mjs';
import {
  AnalysisManager,
  createArtifact,
  defineAnalysis,
  defineInvariant,
  defineTransformation,
  FiniteNumber,
} from '../../dist/framework/contracts/index.js';
import { IRStore } from '../../dist/framework/ir/index.js';
import { applyOutcomeSync, transformation } from '../../dist/framework/passes/index.js';
import { within } from '../../dist/framework/relation.js';
import * as S from '../../dist/framework/strategy/index.js';
import { ExpressionIR, expressionAdapter, exampleExpression } from '../../dist/labs/expressions.js';

await installVendor();
const B = await import('../../dist/typed/backend/index.js');
const { projectSource, ingestProject } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { PASSES, PIPELINES, optimizationContract } = await import('../../dist/typed/passes.js');

const modes = ['stepwise', 'fused'];
const initial = (id = 'expr') => createArtifact(ExpressionIR, id, exampleExpression());
const pass = (removed = 'squareCopy', extra = {}) =>
  transformation({
    id: 'c2.' + removed,
    version: '1',
    description: 'Drop an expression node',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare({ before }) {
      const nodes = structuredClone(before.value.nodes);
      delete nodes[removed];
      for (const n of Object.values(nodes))
        if (n.args) n.args = n.args.map(x => (x === removed ? 'square' : x));
      return { native: { root: before.value.root, nodes } };
    },
    ...extra,
  });

test('preservation claims refuse in either mode', { todo: 'chain skips preserves' }, () => {
  const count = defineAnalysis({
    id: 'c2.count',
    version: '1',
    description: 'Count expression nodes',
    input: ExpressionIR,
    output: FiniteNumber,
    run: (_ctx, a) => Object.keys(a.value.nodes).length,
  });
  const t = pass('squareCopy', { obligations: { preserves: [count] } });
  const before = initial();
  for (const mode of modes) {
    const manager = new AnalysisManager();
    manager.analyseSync(count, before);
    const o = S.runSync(t, before, { manager, mode });
    assert.equal(o.status, 'rejected', mode);
    assert.equal(o.refused.phase, 'preserves');
  }
});

test('step also runs the Typed meaning contract', { todo: 'chain ignores added obligations' }, () => {
  const source = projectSource('start-here', projectFiles('start-here'));
  const origin = ingestProject(source);
  const contract = optimizationContract({ inputs: source.meta.inputs ?? {}, count: 40, seed: 7 });
  const t = PIPELINES.O2.map(name => PASSES[name]).find(
    t => applyOutcomeSync(t, origin, { manager: new AnalysisManager() }).result?.changed,
  );
  assert.ok(t, 'an O2 pass changes the fixture');
  for (const mode of modes) {
    const o = S.runSync(S.step(t, { also: [contract] }), origin, {
      origin,
      manager: new AnalysisManager(),
      mode,
    });
    assert.equal(o.status, 'accepted');
    assert.equal(o.certificate.evidence.strength, 'sampled');
    assert.ok(o.obligations.some(x => x.id === contract.id));
  }
});

test(
  'default attempt rejects the coalescing plant in both modes',
  { todo: 'stepwise skips rejection' },
  async () => {
    const source = projectSource('bytecode-vm', projectFiles('bytecode-vm'));
    const before = Program.fromProject(source).artifact();
    const plant = plants(B).find(p => p.step === 'rv32.coalesce');
    for (const mode of modes) {
      const { hit, fns } = plant.fns();
      const o = await S.run(
        B.backendChain({ options: plant.options, fns, check: { inputs: source.meta.inputs } }),
        before,
        { mode, manager: new AnalysisManager() },
      );
      assert.ok(hit.at, mode);
      assert.equal(o.status, 'rejected', mode);
      assert.deepEqual(
        o.certificate.steps.filter(s => s.status === 'rejected').map(s => s.id),
        [plant.step],
      );
    }
  },
);

test('pending owes every step and publishes nothing', { todo: 'chain ignores pending' }, () => {
  const before = initial();
  const obligations = { ensures: [{ id: 'c2.owed', check: () => assert.fail('owed check ran') }] };
  for (const mode of modes) {
    const store = new IRStore();
    const a = pass('squareCopy', { obligations, id: 'c2.a' });
    const b = pass('squareCopy', {
      id: 'c2.b',
      obligations,
      prepare: ({ before }) => ({
        native: { ...before.value, nodes: { ...before.value.nodes, spare: { op: 'constant', value: 0 } } },
      }),
    });
    const o = S.runSync(S.seq(a, b), before, { mode, store, pending: { reason: 'deferred' } });
    assert.equal(o.status, 'undecided');
    assert.equal(o.result.pending, 'deferred');
    assert.deepEqual(
      o.certificate.steps.map(s => s.outcome.obligations[0].status),
      ['pending', 'pending'],
    );
    assert.equal(store.revisions(before.id).length, 0);
  }
});

test(
  'an object relation reaches the application with its string spelling',
  { todo: 'constructor rejects objects' },
  () => {
    const relation = within('tix.f32-words', 'b');
    let claimed;
    const t = pass('squareCopy', { relation });
    const check = {
      id: 'c2.relation',
      version: '1',
      run(app) {
        claimed = app.relation;
        return { claim: 'c2.relation', verdict: 'holds', strength: 'proved', method: 'test', premises: [] };
      },
    };
    const o = S.runSync(S.step(t, { obligations: [check] }), initial());
    assert.equal(o.status, 'accepted');
    assert.equal(t.relation, 'tolerance');
    assert.deepEqual(claimed, relation);
  },
);

test(
  'explicit origin reaches ensures and the default origin port',
  { todo: 'runner ignores explicit origin' },
  () => {
    const origin = initial('origin');
    const before = initial();
    const invariant = defineInvariant({
      id: 'c2.sees-origin',
      version: '1',
      description: 'Read origin through a port',
      inputs: { origin: ExpressionIR },
      check: (_ctx, a) => ({ ok: a.origin.revision === origin.revision }),
    });
    const contract = defineTransformation({
      id: 'c2.origin-port',
      version: '1',
      description: 'Bind an explicit origin',
      inputs: { origin: ExpressionIR },
      outputs: { output: ExpressionIR },
      requires: [{ invariant, bindings: { origin: { from: 'inputs', port: 'origin' } } }],
    });
    const t = pass('squareCopy', {
      obligations: {
        ensures: [{ id: 'c2.origin', check: ctx => ({ ok: ctx.origin === origin }) }, contract],
      },
    });
    assert.equal(applyOutcomeSync(t, before, { origin, manager: new AnalysisManager() }).status, 'accepted');
  },
);

test(
  'Evidence premises survive in the obligation and certificate',
  { todo: 'runner expects CheckResult' },
  () => {
    const evidence = {
      claim: 'c2.proof',
      verdict: 'holds',
      strength: 'proved',
      premises: ['range'],
      method: 'proof',
    };
    const t = pass('squareCopy', {
      obligations: { ensures: [{ id: evidence.claim, check: () => evidence }] },
    });
    const before = initial();
    const applied = applyOutcomeSync(t, before);
    assert.equal(applied.status, 'accepted');
    assert.deepEqual(applied.obligations[0].check, evidence);
    const o = S.runSync(t, before);
    assert.equal(o.status, 'accepted');
    assert.deepEqual(o.result.obligations[0].check, evidence);
    assert.deepEqual(o.certificate.evidence.premises, evidence.premises);
  },
);

test(
  'composed certificates agree with seq on relation, evidence and pairs',
  { todo: 'composition is missing' },
  () => {
    assert.equal(typeof S.composeCertificate, 'function');
    const a = pass();
    const b = pass('squareCopy', {
      id: 'c2.next',
      prepare: ({ before }) => ({
        native: { ...before.value, nodes: { ...before.value.nodes, spare: { op: 'constant', value: 0 } } },
      }),
    });
    const before = initial();
    const first = S.runSync(a, before);
    const second = S.runSync(b, first.result.artifact);
    const composed = S.composeCertificate(first.certificate, second.certificate);
    const whole = S.runSync(S.seq(a, b), before).certificate;
    const core = ({ verdict, strength, premises }) => ({ verdict, strength, premises });
    assert.deepEqual(composed.relation, whole.relation);
    assert.deepEqual(core(composed.evidence), core(whole.evidence));
    assert.deepEqual(composed.correspondence, whole.correspondence);
    assert.deepEqual(composed.chain, whole.chain);
    assert.equal(S.composeCertificate(second.certificate, first.certificate), undefined);
  },
);

test(
  'the chain outcome records the same obligations as the application',
  { todo: 'chain has no runner result' },
  () => {
    const t = pass('squareCopy', {
      obligations: {
        ensures: [{ id: 'c2.checked', check: () => ({ ok: true, evidence: { method: 'exact' } }) }],
      },
    });
    const before = initial();
    const applied = applyOutcomeSync(t, before);
    const chained = S.runSync(t, before);
    assert.equal(chained.status, 'accepted');
    assert.deepEqual(chained.result.obligations, applied.result.obligations);
  },
);
