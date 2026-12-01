// IRWB-090-A (IRWB-083 lane 1C, decision D5): Tix's checks answer with evidence. The meaning gate's verdicts
// (agree, differ, an inconclusive element, no conclusive case) under both tolerance rules, the GPU check's
// undecided path (a runner that fails to run, not the machine), and optimizeTix's step evidence.
// The running rule's F15 behaviour and the corpus acceptances are pinned in tolerance.test.mjs, unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTix, optimizeTix } from '../../dist/tensor/index.js';
import { createCudaLowering } from '../../dist/tensor/cuda-contract.js';
import { meaningGate } from '../../dist/tensor/contract.js';
import { splitPass } from '../../dist/tensor/passes.js';
import { evaluate } from '../../dist/tensor/evaluate.js';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { runSync, step } from '../../dist/framework/strategy/index.js';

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

const run = (p, pass, rule) =>
  applyTransformationSync(pass, p.current, {
    inputs: { origin: p.origin, ...(rule ? { toleranceRule: rule } : {}) },
  });
/** A transformation's candidate, prepared with its check owed (`pending`), for calling the gate directly. */
const candidateOf = (pass, p, rule) =>
  applyTransformationSync(pass, p.current, {
    inputs: { origin: p.origin, ...(rule ? { toleranceRule: rule } : {}) },
    pending: { reason: 'the candidate only; the gate is called directly below' },
  }).artifact;
const gate = (p, rule) => meaningGate(p.origin, 'tolerance', rule ? { rule } : {});
const mutate = change => ({
  ...splitPass,
  prepare(ctx) {
    const native = structuredClone(splitPass.prepare(ctx).native);
    change(native.functions[0].statements.at(-1).expr);
    return { native };
  },
});
const addsFour = mutate(e => {
  e.body.body = { kind: 'op', op: '+', args: [e.body.body, { kind: 'literal', text: '4' }] };
});

test('the gate agrees on a legal split and differs on a mutant, under both rules', () => {
  const p = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
  const good = candidateOf(splitPass, p);
  for (const rule of ['fixed', 'running']) {
    const agree = gate(p, rule)(p.current, good);
    assert.equal(agree.verdict, 'holds');
    assert.equal(agree.detail.status, 'agree');
    assert.equal(agree.detail.inconclusive, 0);
    const bad = gate(p, rule)(p.current, candidateOf(addsFour, p, rule));
    assert.equal(bad.verdict, 'fails');
    assert.ok(bad.detail.disagree > 0);
    assert.match(bad.reason, /at \[0\] expected/);
    // the application statuses the runner derives from those verdicts
    assert.equal(
      outcomeOf(splitPass, p.current, {
        inputs: { origin: p.origin, ...(rule === 'running' ? { toleranceRule: rule } : {}) },
      }).status,
      'accepted',
    );
    assert.equal(
      outcomeOf(addsFour, p.current, {
        inputs: { origin: p.origin, ...(rule === 'running' ? { toleranceRule: rule } : {}) },
      }).status,
      'rejected',
    );
  }
});

test('D5: an inconclusive element makes its case inconclusive, not agreeing (running rule only)', () => {
  // the origin is NaN exactly where x is 0 (0/0 inside the product); the candidate returns x, so those elements
  // are inconclusive (a non-finite reference the candidate does not match) and the others agree conclusively.
  // The half-ulp stream puts zeros in every case of extent >= 2, so exactly the three such shapes flip.
  const origin = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]*(x[i]/x[i]);return y;}');
  const candidate = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i];return y;}');
  const running = gate(origin, 'running')(origin.current, candidate.current);
  assert.equal(running.verdict, 'holds'); // the cases without a zero still agree
  assert.equal(running.detail.inconclusive, 3); // today these counted as agree
  assert.equal(running.detail.agree, 12);
  assert.deepEqual(running.counts, { unit: 'case', holds: 12, fails: 0, unknown: 3 });
  // the fixed rule has no bounds and skips the cases whose reference is not finite: no inconclusive case exists
  const fixed = gate(origin)(origin.current, candidate.current);
  assert.equal(fixed.verdict, 'holds');
  assert.equal(fixed.detail.inconclusive, 0);
  // a differ still absorbs: a candidate that differs on the conclusive elements is a decided rejection even
  // though the same cases carry inconclusive elements
  const plusOne = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]+1;return y;}');
  const differ = gate(origin, 'running')(origin.current, plusOne.current);
  assert.equal(differ.verdict, 'fails');
  assert.ok(differ.detail.disagree > 0);
  assert.match(differ.reason, /at \[0\] expected/);
});

test('D5: no conclusive case is unknown under the running rule, a decided rejection under the fixed rule', () => {
  const p = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}');
  const candidate = candidateOf(splitPass, p, 'running');
  const gateRunning = gate(p, 'running')(p.current, candidate);
  assert.equal(gateRunning.verdict, 'unknown');
  assert.equal(gateRunning.reason, 'No conclusive case for f');
  assert.deepEqual(gateRunning.counts, { unit: 'case', holds: 0, fails: 0, unknown: 21 });
  assert.equal(gateRunning.strength, 'sampled');
  // the application is undecided and publishes nothing; today's driver still throws the same error
  const outcome = outcomeOf(splitPass, p.current, {
    inputs: { origin: p.origin, toleranceRule: 'running' },
  });
  assert.equal(outcome.status, 'undecided');
  assert.equal(outcome.evidence.verdict, 'unknown');
  assert.throws(
    () => run(p, splitPass, 'running'),
    e => e.code === 'contractRejected' && /No conclusive case for f/.test(e.message),
  );
  assert.equal(p.current.revision, p.origin.revision);
  // under the fixed rule every case's reference is non-finite, so none is sampled: a decided coverage rejection
  const gateFixed = gate(p)(p.current, candidateOf(splitPass, p));
  assert.equal(gateFixed.verdict, 'fails');
  assert.equal(gateFixed.reason, 'No comparable case for f');
});

test("optimizeTix returns each step's evidence", () => {
  const sum = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
  const both = optimizeTix(sum, ['split-sum', 'split-sum']);
  const [changed, unchanged] = both.steps;
  assert.equal(changed.accepted, true);
  assert.equal(changed.changed, true);
  assert.equal(changed.evidence.claim, 'tensor.split-sum');
  assert.equal(changed.evidence.verdict, 'holds');
  assert.equal(changed.evidence.strength, 'sampled');
  assert.equal(unchanged.accepted, true);
  assert.equal(unchanged.changed, false);
  assert.equal(unchanged.evidence.verdict, 'holds');
  assert.equal(unchanged.evidence.strength, 'declared');
  assert.equal(unchanged.evidence.reason, 'unchanged');
  // a rejected step (the fixed rule rejects the ill-conditioned F15 program) carries the failing tally
  const f15 = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}');
  const rejected = optimizeTix(f15, ['split-sum']);
  assert.equal(rejected.steps[0].accepted, false);
  assert.equal(rejected.steps[0].evidence.verdict, 'fails');
  assert.ok(rejected.steps[0].evidence.counterexamples.length > 0);
  assert.equal(rejected.steps[0].reason, rejected.steps[0].evidence.counterexamples[0].reason);
  assert.equal(rejected.program.current.revision, f15.origin.revision); // not published
  // a coverage refusal (a function too large to sample) is decided and carries its own evidence
  const never = compileTix(
    'fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}fn g(x:f32[5000]):f32[5000]{return x;}',
  );
  const uncovered = optimizeTix(never, ['split-sum', 'inline']);
  assert.equal(uncovered.steps[0].accepted, false);
  assert.equal(uncovered.steps[0].evidence.verdict, 'fails');
  assert.equal(uncovered.steps[0].evidence.reason, 'No comparable case for g');
  assert.equal(uncovered.steps[0].evidence.strength, 'declared');
});

test('the GPU check: a check that cannot run is undecided; a counterexample is rejected', async () => {
  const p = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]+1;return y;}');
  const engine = mode => async (_source, f, cases) => {
    if (mode === 'fail') throw Error('no engine on this machine');
    return cases.map(inputs => {
      const out = evaluate(f, inputs, 'f32');
      if (mode === 'ulp') {
        // one ulp off on the first finite nonzero element: a decided counterexample
        const w = new Uint32Array(out.data.buffer, out.data.byteOffset, out.data.length);
        for (let i = 0; i < w.length; i++)
          if (Number.isFinite(out.data[i]) && out.data[i] !== 0) {
            w[i] += 1;
            break;
          }
      }
      return { ...out, gpuMs: 0 };
    });
  };
  const undecided = await createCudaLowering('irwb-090-a-fail', engine('fail'))(p.current, 'f');
  assert.equal(undecided.accepted, false);
  assert.equal(undecided.status, 'undecided');
  assert.match(undecided.reason, /CUDA evidence unavailable: no engine on this machine/);
  const rejected = await createCudaLowering('irwb-090-a-ulp', engine('ulp'))(p.current, 'f');
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.status, 'rejected');
  assert.match(rejected.reason, /At \[0\], expected/);
  const accepted = await createCudaLowering('irwb-090-a-exact', engine('exact'))(p.current, 'f');
  assert.deepEqual(accepted, { accepted: true, relation: 'exact' });
});
