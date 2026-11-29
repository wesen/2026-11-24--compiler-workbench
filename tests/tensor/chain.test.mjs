// IRWB-081-A (IRWB-079 lane 0C): the Tix chain inline ; split-sum ; lower-cuda on the prototype core
// (src/tensor/chain.ts, src/framework/strategy/chain.ts), with the lowering owed (no GPU in this round):
//   - on every corpus program, seq(attemptStep(inline), attemptStep(split-sum)) gives optimizeTix's revision, in
//     both modes and under both drivers;
//   - the certificate of the chain with the lowering names the origin, the relation (within, at the origin, on the
//     f32 words), and evidence unknown with the owed reason; the two checked steps are sampled with case counts;
//   - the lowering's candidate is the unit `lowerTixCuda` makes;
//   - the law's boundary: an attempted step whose check fails is skipped stepwise, and rejects the fused run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const { compileTix, optimizeTix, lowerTixCuda } = await import('../../dist/tensor/index.js');
const { run, runSync, seq, step, attemptStep } = await import('../../dist/framework/strategy/index.js');
const { inlineStep, splitStep, lowerStep, TIX_OBSERVATION } = await import('../../dist/tensor/chain.js');
const { contractPass, inlinePass, splitPass, tixStep } = await import('../../dist/tensor/passes.js');
const { splitKPass, splitMaxPass } = await import('../../dist/tensor/split-k.js');
const { createCudaLowering } = await import('../../dist/tensor/cuda-contract.js');
const { evaluate } = await import('../../dist/tensor/evaluate.js');

const dir = new URL('../../corpus/tensor/', import.meta.url);
const programs = readdirSync(dir).map(name => ({
  name,
  program: compileTix(readFileSync(new URL(`${name}/main.tix`, dir), 'utf8')),
}));
const core = e => ({ verdict: e.verdict, strength: e.strength });
const mlp = programs.find(p => p.name === 'mlp').program;
const pairs = c => c.entries.flatMap(e => e.from.flatMap(f => e.to.map(t => JSON.stringify([f, t])))).sort();

test('optimizeTix certifies split-sum at the origin with the selected bound', () => {
  for (const rule of ['fixed', 'running']) {
    const result = optimizeTix(mlp, ['split-sum'], { rule });
    const { certificate, program } = result;
    assert.equal(certificate, program.certificate);
    assert.deepEqual(certificate.origin, { artifact: mlp.origin.id, revision: mlp.origin.revision });
    assert.equal(certificate.result.revision, program.current.revision);
    assert.deepEqual(certificate.relation, {
      kind: 'within',
      observe: 'tix.f32-words',
      anchor: 'origin',
      bound: `tix.${rule}/binary32`,
    });
    assert.deepEqual(core(certificate.evidence), { verdict: 'holds', strength: 'sampled' });
    for (const pass of [splitPass, splitKPass, contractPass]) {
      assert.equal(pass.relation, 'tolerance');
      assert.deepEqual(tixStep(pass, rule).relation, certificate.relation);
    }
    for (const pass of [inlinePass, splitMaxPass]) {
      assert.equal(pass.relation, 'exact');
      assert.deepEqual(tixStep(pass, rule).relation, {
        kind: 'exact',
        observe: 'tix.f32-words',
        anchor: 'input',
      });
    }
  }
  const noFiniteCase = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}');
  const undecided = optimizeTix(noFiniteCase, ['split-sum'], { rule: 'running' });
  assert.equal(undecided.program.current, noFiniteCase.current);
  assert.equal(undecided.certificate.steps[0].status, 'undecided');
  assert.equal(undecided.steps[0].reason, '[contractRejected] No conclusive case for f');
});

test('optimizing twice composes the same certificate as optimizing once', () => {
  const first = optimizeTix(mlp, ['inline']);
  const second = optimizeTix(first.program, ['split-sum']);
  const once = optimizeTix(mlp, ['inline', 'split-sum']);
  const actual = second.program.certificate;
  const expected = once.program.certificate;
  assert.deepEqual(actual.origin, expected.origin);
  assert.deepEqual(actual.input, expected.input);
  assert.deepEqual(actual.result, expected.result);
  assert.deepEqual(actual.relation, expected.relation);
  assert.deepEqual(core(actual.evidence), core(expected.evidence));
  assert.deepEqual(pairs(actual.correspondence), pairs(expected.correspondence));
});

test('the CUDA run receipt composes optimization and supplied-unit lowering on CPU', async () => {
  const { program } = optimizeTix(mlp, ['inline', 'split-sum']);
  const unit = lowerTixCuda(program, 'mlp').artifact;
  const checker = createCudaLowering('irwb-106-cpu', async (source, fn, cases) => {
    assert.equal(source, unit.value.source);
    return cases.map(inputs => ({ ...evaluate(fn, inputs, 'f32'), gpuMs: 0 }));
  });
  const checked = {
    shape: [1],
    data: new Float32Array([0]),
    gpuMs: 0,
    ...(await checker.certify(program, 'mlp', unit)),
  };
  assert.deepEqual(checked.lowering, { status: 'accepted', check: 'tensor.cuda-meaning', relation: 'exact' });
  const c = checked.certificate;
  assert.deepEqual(c.origin, program.certificate.origin);
  assert.deepEqual(c.input, program.certificate.input);
  assert.deepEqual(c.result, { artifact: unit.id, revision: unit.revision });
  assert.deepEqual(c.relation, program.certificate.relation);
  assert.deepEqual(core(c.evidence), { verdict: 'holds', strength: 'sampled' });
  assert.deepEqual(
    c.steps.map(s => s.id),
    ['tensor.inline', 'tensor.split-sum', 'tensor.lower-cuda'],
  );
  assert.ok(pairs(c.correspondence).length);
  const owed = await checker.certify(program, 'mlp', unit, { pending: { reason: 'CPU only' } });
  assert.deepEqual(owed.lowering, { status: 'pending', check: 'tensor.cuda-meaning', reason: 'CPU only' });
  assert.deepEqual(owed.certificate.result, c.result);
  assert.deepEqual(owed.certificate.relation, c.relation);
  assert.equal(owed.certificate.evidence.verdict, 'unknown');
  assert.equal(owed.certificate.evidence.reason, 'owed: CPU only');
});

test('seq(attemptStep(inline), attemptStep(split-sum)) is optimizeTix, in both modes and drivers', async () => {
  const chain = seq(attemptStep(inlineStep), attemptStep(splitStep));
  for (const { name, program } of programs) {
    const today = optimizeTix(program, ['inline', 'split-sum']);
    const ctx = { origin: program.origin };
    const outcomes = [
      runSync(chain, program.origin, ctx),
      runSync(chain, program.origin, { ...ctx, mode: 'fused' }),
      await run(chain, program.origin, ctx),
    ];
    for (const o of outcomes) {
      assert.ok(['accepted', 'unchanged'].includes(o.status), `${name}: ${o.status}`);
      assert.equal(o.result.artifact.revision, today.program.current.revision, name);
      assert.deepEqual(
        o.certificate.steps.map(s => s.status === 'accepted'),
        today.steps.map(s => s.accepted && s.changed),
        `${name}: the steps optimizeTix applied`,
      );
    }
    assert.deepEqual(core(outcomes[0].evidence), core(outcomes[1].evidence), name);
  }
});

test('the chain with the lowering owed: origin, within at the origin, unknown with the owed reason', async () => {
  const mlp = programs.find(p => p.name === 'mlp').program;
  const chain = seq(attemptStep(inlineStep), attemptStep(splitStep), lowerStep);
  const ctx = { origin: mlp.origin, params: { fn: 'mlp', fuse: true }, owed: 'no GPU in this test' };
  const outcomes = [await run(chain, mlp.origin, ctx), runSync(chain, mlp.origin, { ...ctx, mode: 'fused' })];
  const optimized = optimizeTix(mlp, ['inline', 'split-sum']).program;
  const unit = lowerTixCuda(optimized, 'mlp').artifact;
  for (const o of outcomes) {
    assert.equal(o.status, 'undecided');
    assert.equal(o.candidate.revision, unit.revision, 'the lowering made the unit lowerTixCuda makes');
    const c = o.certificate;
    assert.equal(c.origin.revision, mlp.origin.revision);
    assert.equal(c.result.revision, unit.revision);
    assert.deepEqual(c.relation, {
      kind: 'within',
      observe: TIX_OBSERVATION,
      anchor: 'origin',
      bound: 'tix.fixed/binary32',
    });
    assert.deepEqual(
      c.steps.map(s => [s.id, s.status]),
      [
        ['tensor.inline', 'accepted'],
        ['tensor.split-sum', 'accepted'],
        ['tensor.lower-cuda', 'undecided'],
      ],
    );
    assert.equal(c.evidence.verdict, 'unknown');
    assert.equal(c.evidence.reason, 'owed: no GPU in this test');
    const [inline, split, lower] = c.evidence.parts;
    for (const e of [inline, split]) {
      assert.deepEqual(core(e), { verdict: 'holds', strength: 'sampled' }, e.claim);
      assert.equal(e.parts[0].counts.unit, 'case');
      assert.ok(e.parts[0].counts.holds > 0 && e.parts[0].counts.fails === 0);
    }
    assert.deepEqual(core(lower), { verdict: 'unknown', strength: 'declared' });
    // the correspondence is the three steps' composed: every kernel comes from a statement of mlp
    assert.ok(c.correspondence.entries.some(e => e.to.length && e.from.some(f => f.startsWith('mlp/'))));
  }
  assert.deepEqual(core(outcomes[0].evidence), core(outcomes[1].evidence));
});

test("the law's boundary: a failing attempted step is skipped stepwise and rejects the fused run", () => {
  const mlp = programs.find(p => p.name === 'mlp').program;
  const refuse = {
    id: 'refuse',
    version: '1',
    run: () => ({
      claim: 'refuse',
      verdict: 'fails',
      strength: 'proved',
      method: 'test',
      premises: [],
      reason: 'planted',
    }),
  };
  const failing = step(splitPass, { relation: splitStep.relation, obligations: [refuse] });
  const chain = seq(attemptStep(inlineStep), attemptStep(failing, { tolerate: ['ineligible', 'rejected'] }));
  const ctx = { origin: mlp.origin };
  const stepwise = runSync(chain, mlp.origin, ctx);
  assert.equal(stepwise.status, 'accepted');
  assert.equal(stepwise.result.artifact.revision, optimizeTix(mlp, ['inline']).program.current.revision);
  assert.deepEqual(
    stepwise.certificate.steps.map(s => s.status),
    ['accepted', 'rejected'],
  );
  assert.equal(stepwise.certificate.relation.kind, 'exact', 'the skipped step contributes no relation');
  const fused = runSync(chain, mlp.origin, { ...ctx, mode: 'fused' });
  assert.equal(fused.status, 'rejected');
  assert.equal(fused.evidence.reason, 'planted');
});
