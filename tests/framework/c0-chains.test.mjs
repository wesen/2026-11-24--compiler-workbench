import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';
import { AnalysisManager } from '../../dist/framework/contracts/index.js';
import { IRStore } from '../../dist/framework/ir/index.js';
import { run } from '../../dist/framework/strategy/index.js';
import {
  backendChain,
  lowerImageValidated,
  lowerImageStepped,
  correspondencePairs,
} from '../../dist/typed/backend/index.js';
import { Program } from '../../dist/typed/program.js';
import { projectSource } from '../../dist/typed/project.js';
import { compileTix, lowerTixCuda, optimizeTix } from '../../dist/tensor/index.js';
import { tixChain } from '../../dist/tensor/chain.js';
await installVendor();
const blocks = id => Program.fromProject(projectSource(id, projectFiles(id))).artifact();

test('MLP checks both transformations and produces exactly the existing owed CUDA candidate', async () => {
  const program = compileTix(
    readFileSync(new URL('../../corpus/tensor/mlp/main.tix', import.meta.url), 'utf8'),
  );
  const old = lowerTixCuda(optimizeTix(program, ['inline', 'split-sum']).program, 'mlp');
  const { certificate: c, artifact } = await run(tixChain(), program.origin, {
    params: { fn: 'mlp', fuse: true },
    owed: 'CPU only',
  });
  assert.equal(artifact.revision, old.artifact.revision);
  assert.equal(c.correspondence.from.revision, program.origin.revision);
  assert.equal(c.correspondence.to.revision, artifact.revision);
  assert.equal(c.relation.bound, 'higham-running/binary32');
  assert.deepEqual(
    c.evidence.parts.map(e => e.verdict),
    ['holds', 'holds', 'unknown'],
  );
  for (const e of c.evidence.parts.slice(0, 2)) assert.ok(e.parts[0].counts.holds > 0);
});

test('both modes preserve the managed execution, its checks, bound ports and cover requirement', async () => {
  const b = blocks('first-steps'),
    opts = { coalesce: true },
    chain = backendChain({ options: opts });
  const referenceManager = new AnalysisManager();
  const old = await lowerImageStepped(b, opts, { manager: referenceManager });
  const expected = referenceManager.snapshot().executions[0];
  const fusedImage = await lowerImageValidated(b, opts, { manager: new AnalysisManager() });
  let evidence;
  for (const mode of ['stepwise', 'fused']) {
    const manager = new AnalysisManager(),
      store = new IRStore();
    const { certificate: c, artifact } = await run(chain, b, { mode, manager, store });
    assert.equal(artifact.revision, (mode === 'fused' ? fusedImage : old).image.revision);
    assert.deepEqual(correspondencePairs(c.correspondence), correspondencePairs(old.correspondence));
    if (evidence) assert.deepEqual(c.evidence, evidence);
    evidence = c.evidence;
    const records = manager.snapshot().executions;
    assert.equal(records.length, 1);
    const [record] = records;
    for (const key of ['transformation', 'status', 'checks', 'inputs', 'outputs', 'correspondence'])
      assert.deepEqual(record[key], expected[key], key);
    assert.ok(record.checks.some(c => c.phase === 'correspondence'));
    assert.equal(record.correspondence[0].id, 'covers');
    assert.equal(store.head(artifact.id).revision, artifact.revision);
    if (mode === 'fused') {
      const generation = store.generation(artifact.id);
      await run(chain, b, { mode, manager, store });
      assert.equal(store.generation(artifact.id), generation + 1);
    }
    assert.equal(store.revisions('mach:' + b.value.program + ':selected').length, mode === 'fused' ? 0 : 1);
  }
});

test('J1 block proofs retain range premises and only undecided blocks take the function differential', async () => {
  for (const id of ['div-checks', 'sha-chacha']) {
    const b = blocks(id);
    const term = backendChain({ selection: 'symbolic' });
    const stepped = await run(term, b);
    const fused = await run(term, b, { mode: 'fused' });
    assert.deepEqual(stepped.certificate.evidence, fused.certificate.evidence);
    const selection = stepped.certificate.evidence.parts[0].parts[0];
    assert.equal(selection.counts.unit, 'block');
    assert.equal(selection.counts.holds, selection.parts.length);
    if (id === 'div-checks') assert.ok(selection.premises.some(s => s.startsWith('fact:ranges(')));
    else
      assert.ok(selection.parts.some(e => e.method === 'function differential' && e.strength === 'sampled'));
  }
});

test('a late fused rejection discards the prepared selection execution', async () => {
  const b = blocks('first-steps'),
    manager = new AnalysisManager(),
    store = new IRStore();
  const chain = backendChain({});
  const last = chain.at(-1);
  const broken = {
    ...last,
    transformation: {
      ...last.transformation,
      obligations: {
        requires: [],
        ensures: [{ id: 'plant', check: () => ({ ok: false, reason: 'planted late rejection' }) }],
      },
    },
  };
  await assert.rejects(
    run([...chain.slice(0, -1), broken], b, { mode: 'fused', manager, store }),
    /planted late rejection/,
  );
  assert.equal(store.revisions('img:' + b.value.program).length, 0);
  assert.equal(manager.snapshot().executions[0].status, 'rolled-back');
});

test('a missing selection cover rejects the v6 check even for the correct machine code', async () => {
  const { applicationCheck } = await import('../../dist/framework/check/application.js');
  const { selectionContract } = await import('../../dist/typed/backend/steps.js');
  const before = blocks('first-steps');
  const stepped = await lowerImageStepped(before, {}, { manager: new AnalysisManager() });
  const { artifact: candidate, correspondence } = stepped.steps[0].result;
  const manager = new AnalysisManager();
  const app = {
    manager,
    before,
    candidate,
    origin: before,
    relation: { kind: 'exact', anchor: 'input', observe: 'typed.run' },
    inputs: {},
    params: {},
    correspondence: { ...correspondence, entries: [] },
    ports: { inputs: { program: before }, outputs: { mach: candidate } },
    stage() {
      assert.fail('a rejected execution must not be offered for publication');
    },
  };
  await assert.rejects(applicationCheck(selectionContract()).run(app), /Correspondence mapping is empty/);
  const [rejected] = manager.snapshot().executions;
  assert.equal(rejected.error.code, 'correspondence');
  assert.equal(rejected.correspondence[0].id, 'covers');
});
