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
const { splitPass } = await import('../../dist/tensor/passes.js');

const dir = new URL('../../corpus/tensor/', import.meta.url);
const programs = readdirSync(dir).map(name => ({
  name,
  program: compileTix(readFileSync(new URL(`${name}/main.tix`, dir), 'utf8')),
}));
const core = e => ({ verdict: e.verdict, strength: e.strength });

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
  // IRWB-100-A (2A-3): attemptStep tolerates only ineligibility unless asked; this boundary asks for rejection too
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
