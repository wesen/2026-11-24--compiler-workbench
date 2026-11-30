import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/framework/contracts/index.js';
import * as checks from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/framework/check/index.js';
import { createIRArtifact } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/framework/ir/index.js';
import { applyOutcome } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/framework/passes/index.js';
import { installVendor } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/tools/node-vendor.mjs';
import { projectFiles } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/tools/corpus.mjs';

await installVendor();
const { ingestProject, projectSource } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/typed/project.js');
const { meaningKept } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/typed/evaluate.js');
const { blocksAdapter } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/typed/ir.js');
const { PASSES } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/typed/passes.js');
const { cudaAdapter } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-e1-op-irwb-116-a/dist/tensor/cuda-contract.js');

const project = () => ingestProject(projectSource('wrong-shift', projectFiles('wrong-shift')));
const toy = (id, options = {}) =>
  C.differential({
    id,
    version: '1',
    description: 'Evaluate two integers on the same offsets',
    inputs: { a: C.Integer, b: C.Integer },
    baseline: 'a',
    subject: 'b',
    count: 2,
    cases: () => [0, 1],
    run: (_, value, n) => value + n,
    compare: (a, b) => a === b,
    baselineKey: ({ a }) => String(a),
    subjectKey: b => String(b),
    ...options,
  });
const ports = { a: 1, b: 2 };

test('a synchronous toy check replays its invariant’s counterexamples under the default claim', async () => {
  const inv = toy('c5.toy');
  const want = await new C.AnalysisManager().checkInvariant(inv, ports);
  C.differentialStats(true);
  const check = C.differentialCheck(inv, app => app.params);
  const got = check.run({ params: ports });
  assert.equal(check.invariant, inv);
  assert.equal(check.version, inv.version);
  assert.equal(got.claim, inv.id);
  assert.equal(got.verdict, 'fails');
  assert.deepEqual(got.detail, want.evidence);
  assert.deepEqual(got.witness, want.evidence.counterexamples[0]);
  assert.equal(C.differentialStats().replayed, want.evidence.total);
});

test('a Typed meaning obligation preserves the original tally under a contract claim', async () => {
  const origin = project();
  const manager = new C.AnalysisManager();
  const inv = meaningKept();
  const bind = ({ origin, candidate }) => ({ origin, candidate });
  const check = C.differentialCheck(inv, bind, { claim: 'typed.optimization' });
  const outcome = await applyOutcome(PASSES['div-to-shift'], origin, { manager, ensures: [check] });
  assert.equal(outcome.status, 'rejected');
  const got = outcome.obligations.find(o => o.check.claim === check.id).check;
  const want = await manager.checkInvariant(inv, { origin, candidate: outcome.candidate });
  assert.equal(got.claim, 'typed.optimization');
  assert.equal(got.verdict, 'fails');
  assert.deepEqual(got.detail, want.evidence);
});

test('coverage applies the same cross-IR projection and refusal as the manager', async () => {
  const type = id => C.defineIR({ id, version: '1', description: id, validate() {}, entities: v => v });
  const from = type('c5.source'),
    to = type('c5.target');
  const before = C.createArtifact(from, 'input', ['x']),
    candidate = C.createArtifact(to, 'output', ['y']);
  const ref = a => ({ artifact: a.id, revision: a.revision });
  const correspondence = {
    formatVersion: 1,
    from: ref(before),
    to: ref(candidate),
    sourceEntities: ['x', 'meta'],
    targetEntities: ['y', 'meta'],
    entries: [{ relation: 'retained', from: ['meta'], to: ['meta'] }],
  };
  const manager = new C.AnalysisManager();
  for (const coverage of ['partial', 'nonempty']) {
    const req = { id: 'covers', relation: 'lowered', coverage };
    const contract = C.defineTransformation({
      id: 'c5.' + coverage,
      description: 'Coverage',
      version: '1',
      inputs: { input: from },
      outputs: { output: to },
      correspondence: [{ ...req, from: 'input', to: 'output' }],
    });
    const app = {
      before,
      candidate,
      cross: true,
      correspondence,
      manager,
      publication: new checks.Publication(),
      ports: () => ({ inputs: { input: before }, outputs: { output: candidate } }),
    };
    const legacy = await checks.contractCheck(contract).run(app);
    const got = checks.coverage({ ...req, from, to }).run(app);
    assert.equal(got.verdict, coverage === 'partial' ? 'holds' : 'fails');
    assert.equal(got.strength, 'proved');
    assert.equal(got.verdict, legacy.verdict);
    if (coverage === 'partial') {
      const recorded = manager.snapshot().executions.find(e => e.transformation.id === contract.id);
      assert.deepEqual(got.detail, recorded.checks.find(c => c.phase === 'correspondence').evidence);
      assert.deepEqual(got.detail.entities, []);
    } else {
      assert.equal(got.reason, 'Correspondence mapping is empty');
      assert.equal(got.reason, legacy.reason);
    }
  }
});

test('a rejected executor leaves the application undecided and its cases available for retry', async () => {
  let available = false;
  const batches = [];
  const inv = toy('c5.executor', {
    async decide(_, cases, todo) {
      batches.push([...todo]);
      if (!available) throw Error('executor offline');
      return todo.map(() => ({ v: 'agree' }));
    },
  });
  const bind = () => ({ a: 1, b: 1 });
  const check = C.differentialCheck(inv, bind);
  const outcome = await applyOutcome(PASSES['div-to-shift'], project(), {
    manager: new C.AnalysisManager(),
    ensures: [check],
  });
  assert.equal(outcome.status, 'undecided');
  const evidence = outcome.obligations.find(o => o.check.claim === inv.id).check;
  assert.equal(evidence.verdict, 'unknown');
  assert.equal(evidence.reason, 'executor offline');
  assert.deepEqual(evidence.counts, { unit: 'case', holds: 0, fails: 0, unknown: 2 });
  await assert.rejects(inv.check({}, bind()), /executor offline/);
  available = true;
  assert.equal((await check.run({})).verdict, 'holds');
  assert.equal(check.run({}).verdict, 'holds');
  assert.deepEqual(batches, [
    [0, 1],
    [0, 1],
    [0, 1],
  ]);
});

test('generation, execution, comparison and executor protocol faults propagate', async () => {
  for (const name of ['cases', 'run', 'compare', 'decide']) {
    const fault = new Error(name);
    const inv = toy('c5.fault.' + name, {
      [name]() {
        throw fault;
      },
    });
    assert.throws(
      () => C.differentialCheck(inv, () => ports).run({}),
      e => e === fault,
    );
  }
  const short = toy('c5.short', { decide: async () => [] });
  await assert.rejects(C.differentialCheck(short, () => ports).run({}), /decide returned 0 of 2/);
});

test('tallyOf searches detail first and parts in depth-first order', () => {
  const leaf = id => C.differentialCheck(toy(id), () => ports).run({});
  const left = leaf('c5.left'),
    right = leaf('c5.right');
  const root = checks.all('root', checks.all('nested', checks.all('empty'), left), right);
  assert.equal(checks.tallyOf(root), left.detail);
  assert.equal(checks.tallyOf({ ...root, detail: right.detail }), right.detail);
  assert.equal(checks.tallyOf(checks.all('empty')), undefined);
  assert.equal(checks.tallyOf(undefined), undefined);
});

test('Typed and CUDA candidate construction refuse malformed values at the adapter', () => {
  assert.throws(() => createIRArtifact(blocksAdapter, 'bad', {}), /formatVersion 1 required/);
  assert.throws(
    () => createIRArtifact(cudaAdapter, 'bad', { fn: 'f', kernels: [] }),
    /Invalid CUDA translation unit/,
  );
});
