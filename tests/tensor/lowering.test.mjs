// IRWB-061 (IRWB-039 phase 4, item 4.2): the Tix lowering as a transformation on the pass runner,
// `tensor.lower-cuda`, from `tensor.tix` to `tensor.cuda-source`.
//   - `cudaSource()` is a pending application of it, and its text is byte-identical to the earlier construction
//     (`emitSchedule(lowerSchedule(f, fuse).value)`) on the whole corpus;
//   - its correspondence, composed from statements -> initial kernels, the schedule passes and the emission, is
//     today's `kernelCorrespondence` on the whole corpus, in the runner's result and in the record rebuilt from the
//     checked application's outcome (IRWB-117: the manager keeps no record of the GPU check any more);
//   - each IR type's entities are in its adapter's projection (what the dropped `kernels` requirement checked);
//   - the checked application runs under the asynchronous driver, publishes the unit in its own lineage when the
//     check accepts, and publishes nothing when it rejects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { AnalysisManager } from '../../dist/framework/contracts/index.js';
import { tallyOf } from '../../dist/framework/check/index.js';
import { IRStore, openIR } from '../../dist/framework/ir/index.js';
import {
  applyTransformation,
  applyTransformationSync,
  isCross,
  PassError,
  semanticCorrespondence,
} from '../../dist/framework/passes/index.js';
import { run } from '../../dist/framework/strategy/index.js';
import { compileTix, cudaSource, lowerTixCuda, optimizeTix } from '../../dist/tensor/index.js';
import {
  createCudaLowering,
  cudaAdapter,
  cudaArtifact,
  CudaIR,
  cudaLowering,
  cudaLoweringStep,
  kernelCorrespondence,
} from '../../dist/tensor/cuda-contract.js';
import { adapter as tixAdapter, TixIR } from '../../dist/tensor/ir.js';
import { emitSchedule } from '../../dist/tensor/cuda-source.js';
import { evaluate } from '../../dist/tensor/evaluate.js';
import { lowerSplitCuda } from '../../dist/tensor/split-lowering.js';
import { lowerSchedule, scheduleSplitFunction } from '../../dist/tensor/strategy.js';

const dir = new URL('../../corpus/tensor/', import.meta.url);
/** Every corpus program, as written and after `inline` + `split-sum`, with every function, fused and unfused. */
function* lowerings() {
  for (const name of readdirSync(dir)) {
    const r0 = compileTix(readFileSync(new URL(name + '/main.tix', dir), 'utf8'));
    for (const [label, program] of [
      ['r0', r0],
      ['optimized', optimizeTix(r0, ['inline', 'split-sum']).program],
    ])
      for (const f of program.current.value.functions)
        for (const fuse of [true, false])
          yield { program, f, fuse, what: `${name} ${label} ${f.name} fuse=${fuse}` };
  }
}
/** A correspondence as a set of (source, target) pairs: a grouped entry denotes every pair of its sides. */
const pairs = entries =>
  [...new Set(entries.flatMap(e => e.from.flatMap(a => e.to.map(b => `${a} -> ${b}`))))].sort();
const sorted = ids => [...ids].sort();
const engine = async (_source, f, cases) =>
  cases.map(inputs => ({ ...evaluate(f, inputs, 'f32'), gpuMs: 0 }));

test('tensor.lower-cuda is a cross-IR transformation with the GPU check as its ensures', () => {
  assert.equal(isCross(cudaLowering), true);
  assert.equal(cudaLowering.id, 'tensor.lower-cuda');
  assert.equal(cudaLowering.relation, 'exact');
  assert.deepEqual([cudaLowering.from.ir.id, cudaLowering.to.ir.id], ['tensor.tix', 'tensor.cuda-source']);
  assert.equal(cudaLowering.version, '5');
  // IRWB-117: the one obligation is the differential check of `tensor.cuda-meaning`, claimed as the lowering's
  // (the id of the v6 contract it replaced); its version is the differential's
  const [check] = cudaLowering.obligations.ensures;
  assert.equal(cudaLowering.obligations.ensures.length, 1);
  assert.equal(check.id, 'tensor.lower-cuda');
  assert.equal(check.invariant.id, 'tensor.cuda-meaning');
  assert.equal(check.version, check.invariant.version);
  // IRWB-111: the host is a declared input of the differential, so the check is told which GPU it decides for
  assert.equal(check.invariant.inputs.host.id, 'tensor.cuda-host');
});

test('cudaSource() is a pending application: byte-identical source on the whole corpus, with the check recorded as owed', () => {
  let n = 0;
  for (const { program, f, fuse, what } of lowerings()) {
    const earlier = emitSchedule(lowerSchedule(f, fuse).value);
    assert.equal(cudaSource(program, f.name, { fuse }), earlier, what);
    const result = lowerTixCuda(program, f.name, { fuse });
    assert.equal(result.artifact.value.source, earlier, what);
    assert.equal(result.artifact.kind, 'tensor.cuda-source');
    assert.match(result.pending, /tensor\.cuda-meaning/);
    assert.deepEqual(
      result.obligations.map(o => [o.phase, o.id, o.check.reason]),
      [['ensures', 'tensor.lower-cuda', 'owed: ' + result.pending]],
    );
    n++;
  }
  assert.equal(n, 24);
});

test('split lowering preserves the earlier split CUDA source and traces kernels through the schedule', () => {
  for (const { program, f, fuse, what } of lowerings()) {
    const earlier = emitSchedule(scheduleSplitFunction(f, fuse).schedule.value);
    const result = lowerTixCuda(program, f.name, { fuse, split: true });
    assert.equal(result.artifact.value.source, earlier, what);
    assert.equal(lowerSplitCuda(program, f.name, { fuse }).value.source, earlier, what);
    const mapped = result.correspondence.entries.filter(e => e.from.length && e.to.length);
    assert.deepEqual(
      pairs(mapped),
      pairs(kernelCorrespondence(program.current, result.artifact).entities),
      what,
    );
    for (const entry of mapped) assert.match(entry.relation, /^scheduled > .*emitted$/, what);
  }
});

test("the composed correspondence equals today's kernelCorrespondence on the whole corpus", async () => {
  const check = createCudaLowering('lowering-test-corpus', engine);
  for (const { program, f, fuse, what } of lowerings()) {
    const result = lowerTixCuda(program, f.name, { fuse });
    const { source, kernels } = result.artifact.value;
    // the unit is the artifact today's `cudaArtifact` builds
    const unit = cudaArtifact(f.name, source, kernels);
    assert.equal(result.artifact.revision, unit.revision, what);
    assert.equal(result.artifact.id, unit.id, what);
    const today = kernelCorrespondence(program.current, unit);
    // the runner's correspondence (over the adapters' entities): the same statement-to-kernel pairs
    const c = result.correspondence;
    assert.deepEqual(pairs(c.entries), pairs(today.entities), what);
    assert.deepEqual(c.from, today.from, what);
    assert.deepEqual(c.to, today.to, what);
    assert.deepEqual(sorted(c.targetEntities), sorted(today.targetEntities), what);
    assert.ok(
      today.sourceEntities.every(id => c.sourceEntities.includes(id)),
      what,
    );
    // every mapped entry went through the chain: scheduled, then the passes, then emitted
    for (const e of c.entries.filter(e => e.from.length && e.to.length))
      assert.match(e.relation, /^scheduled > .*emitted$/, what);
    // the record the contract's `kernels` requirement built for the checked application, rebuilt from its outcome's
    // correspondence over the two IR types' entities (IRWB-117): today's, entity for entity
    const checked = await run(cudaLoweringStep(check.lowering), program.current, {
      manager: new AnalysisManager(),
      params: { fn: f.name, fuse },
    });
    assert.equal(checked.status, 'accepted', what);
    const record = semanticCorrespondence(checked.result.correspondence, today.id, today.relation, {
      source: TixIR.entities(program.current.value),
      target: CudaIR.entities(checked.result.artifact.value),
    });
    assert.equal(record.id, today.id);
    assert.equal(record.relation, today.relation);
    assert.deepEqual(record.from, today.from, what);
    assert.deepEqual(record.to, today.to, what);
    assert.deepEqual(sorted(record.sourceEntities), sorted(today.sourceEntities), what);
    assert.deepEqual(sorted(record.targetEntities), sorted(today.targetEntities), what);
    assert.deepEqual(pairs(record.entities), pairs(today.entities), what);
    // one entry per kernel, as today's
    assert.equal(record.entities.filter(e => e.to.length).length, today.entities.length, what);
  }
});

// IRWB-117: what the dropped `kernels` requirement still checked with substance (the manager's correspondence
// validation): every entity an IR type declares is one its adapter projects, on both sides of the lowering. The
// requirement checked it per application; this checks it once per corpus lowering.
test("each IR type's entities are in its adapter's projection: tensor.tix -> tensor.cuda-source", () => {
  const projected = (artifact, adapter) =>
    new Set(
      openIR(artifact, adapter)
        .graph()
        .entities.map(e => e.id),
    );
  let n = 0;
  for (const { program, f, fuse, what } of lowerings()) {
    const unit = lowerTixCuda(program, f.name, { fuse }).artifact;
    for (const [type, artifact, adapter] of [
      [TixIR, program.current, tixAdapter],
      [CudaIR, unit, cudaAdapter],
    ]) {
      const declared = type.entities(artifact.value),
        projection = projected(artifact, adapter);
      assert.ok(declared.length > 0, `${what}: ${type.id} declares entities`);
      const missing = declared.filter(id => !projection.has(id));
      assert.deepEqual(missing, [], `${what}: ${type.id} entities outside the adapter's projection`);
    }
    n++;
  }
  assert.ok(n > 10, `${n} lowerings`);
});

test('the checked lowering runs on the runner: asynchronous driver, published when accepted, nothing when rejected', async () => {
  const p = compileTix('fn f(x:f32[N,M]):f32[N]{a[i,j]=x[i,j]*2;y[i]=sum(j) a[i,j];return y;}');
  const params = { fn: 'f', fuse: true };
  const { lowering } = createCudaLowering('lowering-test-runner', engine);
  assert.notEqual(lowering, cudaLowering); // one per profile; the same id and version
  assert.deepEqual([lowering.id, lowering.version], [cudaLowering.id, cudaLowering.version]);
  // the check answers from the (stand-in) GPU: the synchronous driver cannot wait for it
  assert.throws(
    () => applyTransformationSync(lowering, p.current, { manager: new AnalysisManager(), params }),
    /asynchronous|promise/i,
  );
  // IRWB-117: the check needs no analysis manager (the v6 contract did), so without one it reaches the GPU too
  assert.throws(() => applyTransformationSync(lowering, p.current, { params }), /asynchronous|promise/i);
  const manager = new AnalysisManager(),
    store = new IRStore();
  store.retain(p.current);
  const result = await applyTransformation(lowering, p.current, { manager, store, params });
  assert.equal(result.pending, undefined);
  assert.equal(result.artifact.value.source, cudaSource(p, 'f'));
  assert.equal(store.head('tix-cuda/f').revision, result.artifact.revision);
  assert.equal(store.head(p.current.id).revision, p.current.revision);
  assert.deepEqual(
    result.obligations.map(o => [o.phase, o.id, o.check.verdict]),
    [['ensures', 'tensor.lower-cuda', 'holds']],
  );
  assert.ok(tallyOf(result.evidence).agree > 0);
  // a wrong GPU answer: rejected by the same transformation, and the store holds no unit
  const wrong = async (_source, f, cases) =>
    cases.map(inputs => {
      const r = evaluate(f, inputs, 'f32');
      if (r.data.length) r.data[0] += 1;
      return { ...r, gpuMs: 0 };
    });
  const m2 = new AnalysisManager(),
    s2 = new IRStore();
  s2.retain(p.current);
  await assert.rejects(
    applyTransformation(createCudaLowering('lowering-test-wrong', wrong).lowering, p.current, {
      manager: m2,
      store: s2,
      params,
    }),
    // IRWB-117: refused by the check, whose tally is the error's evidence (no manager `ContractError` cause)
    e => e instanceof PassError && e.code === 'contractRejected' && e.evidence.disagree > 0,
  );
  assert.deepEqual(s2.revisions('tix-cuda/f'), []);
});

test('schedule memo retains pass results and separates changed functions and fusion choices', async () => {
  const { scheduleFunction } = await import('../../dist/tensor/strategy.js');
  const program = compileTix(readFileSync(new URL('matmul/main.tix', dir), 'utf8'));
  const fn = program.current.value.functions[0];
  const fused = scheduleFunction(fn, true);
  assert.equal(scheduleFunction(structuredClone(fn), true), fused);
  assert.equal(fused.results.length, 2);
  for (const result of fused.results.filter(r => r.changed)) assert.ok(result.correspondence);
  const unfused = scheduleFunction(fn, false);
  assert.notEqual(unfused, fused);
  assert.deepEqual(unfused.results, []);
  const renamed = structuredClone(fn);
  renamed.name += '_changed';
  assert.notEqual(scheduleFunction(renamed, true), fused);
});
