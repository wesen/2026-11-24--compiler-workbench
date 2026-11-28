import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { differential, functionCheck } = await import('../../dist/framework/check/index.js');
const { differentialSpec } = await import('../../dist/framework/contracts/differential.js');
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { createIRArtifact, IRStore } = await import('../../dist/framework/ir/index.js');
const { run, seq } = await import('../../dist/framework/strategy/index.js');
const { compileTix } = await import('../../dist/tensor/index.js');
const { tixChain } = await import('../../dist/tensor/chain.js');
const { Program } = await import('../../dist/typed/program.js');
const { projectSource } = await import('../../dist/typed/project.js');
const B = await import('../../dist/typed/backend/index.js');

function source(id) {
  return projectSource(id, projectFiles(id));
}

test('the CPU-only mlp chain compiles CUDA as a candidate and names its unchecked obligation', async () => {
  const p = compileTix(readFileSync(new URL('../../corpus/tensor/mlp/main.tix', import.meta.url), 'utf8'));
  const store = new IRStore();
  const manager = new AnalysisManager();
  const out = await run(tixChain({ fn: 'mlp', fuse: true }), p.origin, { store, manager, mode: 'fused' });
  assert.equal(out.status, 'undecided');
  assert.equal(out.artifact.kind, 'tensor.cuda-source');
  assert.deepEqual(out.certificate.origin, { artifact: p.origin.id, revision: p.origin.revision });
  assert.deepEqual(out.certificate.relation, {
    kind: 'within',
    anchor: 'origin',
    observe: 'tix.f32-words',
    bound: 'higham-running/binary32',
  });
  assert.equal(out.certificate.evidence.verdict, 'unknown');
  assert.deepEqual(
    out.certificate.evidence.parts.map(e => e.verdict),
    ['holds', 'holds', 'unknown'],
  );
  assert.match(out.certificate.evidence.parts[2].reason, /^owed:/);
  assert.equal(out.certificate.correspondence.to.revision, out.artifact.revision);
  assert.equal(store.head(p.origin.id).revision, p.origin.revision);
  assert.deepEqual(store.revisions(out.artifact.id), []);
  assert.deepEqual(manager.snapshot().executions, []);
});

test('both backend modes match their baselines, and fused publishes only the result and its execution', async () => {
  const blocks = Program.fromProject(source('regalloc-lab')).artifact();
  const steppedManager = new AnalysisManager();
  const fusedManager = new AnalysisManager();
  const store = new IRStore();
  const chain = B.backendChain({});
  const stepped = await run(chain, blocks, { manager: steppedManager });
  const fused = await run(chain, blocks, { manager: fusedManager, store, mode: 'fused' });
  const oldStepped = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
  const oldFused = await B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager() });
  assert.equal(stepped.status, 'accepted');
  assert.equal(fused.status, 'accepted');
  assert.deepEqual(stepped.artifact.value, oldStepped.image.value);
  assert.deepEqual(fused.artifact.value, oldFused.image.value);
  const pairs = out => B.correspondencePairs(out);
  assert.deepEqual(pairs(stepped.certificate.correspondence), pairs(oldStepped.correspondence));
  assert.deepEqual(pairs(fused.certificate.correspondence), pairs(oldFused.correspondence));
  assert.deepEqual(fused.certificate.evidence, stepped.certificate.evidence);
  const [execution] = fusedManager.snapshot().executions;
  assert.equal(execution.status, 'accepted');
  assert.ok(execution.checks.some(c => c.phase === 'correspondence' && c.ok));
  assert.ok(execution.checks.some(c => c.phase === 'ensures' && c.ok));
  assert.equal(execution.correspondence[0].id, 'covers');
  assert.deepEqual(fused.certificate.evidence.parts[0].parts[0].record, execution);
  assert.equal(store.head(fused.artifact.id).revision, fused.artifact.revision);
  assert.deepEqual(store.revisions(execution.correspondence[0].to.artifact), []);
});

test('symbolic selection keeps block counts, proof premises, and a function-scoped sampled fallback', async () => {
  for (const id of ['div-checks', 'sha-chacha']) {
    const project = source(id);
    const blocks = Program.fromProject(project).artifact();
    const chain = B.backendChain({}, { selection: 'symbolic', check: { inputs: project.meta?.inputs } });
    const a = await run(chain, blocks, { manager: new AnalysisManager() });
    const b = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'fused' });
    assert.equal(a.certificate.evidence.verdict, 'holds');
    assert.equal(a.artifact.revision, b.artifact.revision);
    assert.deepEqual(a.certificate.evidence, b.certificate.evidence);
    const selection = a.certificate.evidence.parts[0].parts[0];
    assert.equal(selection.counts.unit, 'block');
    assert.equal(selection.counts.holds, selection.parts.length);
    if (id === 'div-checks') {
      assert.equal(selection.strength, 'proved');
      assert.ok(selection.premises.some(p => p.startsWith('fact:ranges(')));
    } else {
      assert.equal(selection.strength, 'sampled');
      assert.ok(selection.parts.some(p => p.counts?.unit === 'case' && p.counts.holds > 0));
    }
  }
});

test('a differential accepts the selected instructions while the v6 execution rejects a mismatch in its correspondence requirement', async () => {
  const blocks = Program.fromProject(source('across-calls')).artifact();
  const { select } = B.backendSteps();
  const check = differential(differentialSpec(B.selectionContract().ensures[0].invariant));
  const relation = { kind: 'exact', anchor: 'input', observe: 'typed.backend-behavior' };
  const manager = new AnalysisManager();
  const out = await run(
    {
      relation,
      pass: {
        ...select,
        async prepare(ctx) {
          const prepared = await select.prepare(ctx);
          const mach = createIRArtifact(select.to.adapter, prepared.outputId, prepared.output);
          assert.equal((await check.run({ program: blocks, mach })).verdict, 'holds');
          return prepared;
        },
        bind({ candidate }) {
          return {
            inputs: { program: createIRArtifact(select.from.adapter, 'another-program', blocks.value) },
            outputs: { mach: candidate },
          };
        },
      },
    },
    blocks,
    { manager },
  );
  assert.equal(out.status, 'rejected');
  const [execution] = manager.snapshot().executions;
  assert.equal(execution.status, 'rejected');
  assert.equal(execution.error.message, 'Correspondence must identify exact input/output artifact revisions');
});

test('a later function check rejection rolls back the fused selection execution', async () => {
  const blocks = Program.fromProject(source('across-calls')).artifact();
  const { select, allocate } = B.backendSteps();
  const reject = functionCheck('mutant', '1', () => ({ ok: false, reason: 'planted rejection' }));
  const relation = { kind: 'exact', anchor: 'input', observe: 'typed.backend-behavior' };
  const term = seq(
    { pass: select, relation },
    {
      relation,
      pass: {
        ...allocate,
        obligations: {
          ...allocate.obligations,
          ensures: [
            {
              id: reject.id,
              async check(ctx) {
                const evidence = await reject.run(ctx);
                return { ok: evidence.verdict === 'holds', evidence };
              },
            },
          ],
        },
      },
    },
  );
  const manager = new AnalysisManager();
  const store = new IRStore();
  const out = await run(term, blocks, { manager, store, mode: 'fused' });
  assert.equal(out.status, 'rejected');
  const [execution] = manager.snapshot().executions;
  assert.equal(execution.status, 'rolled-back');
  assert.deepEqual(store.revisions(out.artifact.id), []);
});
