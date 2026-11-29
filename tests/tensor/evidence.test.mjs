// IRWB-090-B (IRWB-083 lane 1C): Tix adopts the framework's evidence (IRWB-079 design 7.2 and D5).
//   - the meaning gate answers with the framework's three-valued Evidence: an element with no running bound decides
//     nothing, and a program with no conclusive case under `running` is `unknown`, not a rejection;
//   - the GPU check that cannot run is `undecided`, not a rejection (no GPU: a runner that fails stands in for the
//     machine);
//   - optimizeTix returns each step's evidence beside pass/accepted/changed.
// The rule itself (the bound, the element verdicts) is tested in tolerance.test.mjs; this file tests what the check
// and the driver *report*.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileTix, optimizeTix } from '../../dist/tensor/index.js';
import { cases, meaningGate, runningVerdict, seed } from '../../dist/tensor/contract.js';
import { evaluate } from '../../dist/tensor/evaluate.js';
import { createCudaLowering } from '../../dist/tensor/cuda-contract.js';
import { inlinePass, splitPass } from '../../dist/tensor/passes.js';
import { applyNativePassSync, applyOutcomeSync } from '../../dist/framework/passes/index.js';
import { seededRandom } from '../../dist/framework/contracts/index.js';

const corpus = name => compileTix(fs.readFileSync(`corpus/tensor/${name}/main.tix`, 'utf8'));
const gate = (p, relation, rule) => meaningGate(p.origin, relation, { rule })(p.current, p.current);
const mutate = (pass, change) => ({
  ...pass,
  run(ctx) {
    const native = structuredClone(pass.prepare(ctx).native);
    change(native.functions[0].statements.at(-1).expr);
    return { native };
  },
});
// a program whose bound is infinite at the elements that leave binary32's finite range, with a finite reference:
// `x*x`-style products overflow in the target format while `x * 1e38 * 1e38` stays finite in binary64. Every case
// has such an element and none of them differs, so the check establishes nothing — and its shape `f32[8]` has no
// zero-extent case to agree vacuously.
const OVERFLOW = 'fn f(x:f32[8]):f32[8]{p[i]=x[i]*1e38;y[i]=p[i]*1e38;return y;}';

test('the gate answers with Evidence: holds, fails, and the tally unchanged in shape', () => {
  const p = corpus('mlp');
  const holds = gate(p, 'tolerance');
  assert.equal(holds.ok, true);
  assert.equal(holds.verdict, 'holds');
  // the result's own record is still the differential's tally: the fields every caller reads
  assert.equal(holds.evidence.status, 'agree');
  assert.ok(holds.evidence.agree > 0);
  assert.deepEqual(holds.evidence.counterexamples, []);
  assert.equal(holds.evidence.strength, 'sampled');
  assert.equal(holds.evidence.verdict, 'holds');
  assert.equal(holds.evidence.claim, 'tensor.meaning.tolerance');
  assert.deepEqual(holds.evidence.counts.unit, 'case');
  // a refuted candidate: `fails`, with its first counterexample's coordinate as the reason
  const sum = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
  const dropsTail = mutate(splitPass, e => {
    e.axes[0].extent.rounding = 'floor';
  });
  const fails = applyNativePassSync(dropsTail, sum.current, () => ({ ok: true }));
  const refuted = meaningGate(sum.origin, 'tolerance')(sum.current, fails.artifact);
  assert.equal(refuted.ok, false);
  assert.equal(refuted.verdict, 'fails');
  assert.ok(refuted.evidence.disagree > 0);
  assert.match(refuted.reason, /^at \[/);
  assert.equal(refuted.reason, refuted.evidence.counterexamples[0].reason);
  // the signature check decides exactly, before any case
  const other = compileTix('fn g(x:f32[N,K]):f32[N]{y[i]=sum(k)x[i,k];return y;}');
  const mismatch = meaningGate(other.origin, 'tolerance')(other.current, p.current);
  assert.equal(mismatch.verdict, 'fails');
  assert.equal(mismatch.evidence.strength, 'proved');
  assert.equal(mismatch.reason, 'Function signatures differ');
});

test('running: an element with no bound decides nothing, so a check with no conclusive case is unknown (D5)', () => {
  const p = compileTix(OVERFLOW);
  const bad = mutate(inlinePass, e => {
    e.args[0] = { kind: 'op', op: '+', args: [e.args[0], { kind: 'literal', text: '1' }] };
  });
  const refuted = applyNativePassSync(bad, p.current, () => ({ ok: true })).artifact;
  const honest = applyNativePassSync(inlinePass, p.current, () => ({ ok: true })).artifact;
  const fails = meaningGate(p.origin, 'tolerance', { rule: 'running' })(p.current, refuted);
  // a candidate that adds 1 where the bound is finite and leaves the rest (infinite bounds) alone: `fails` absorbs,
  // so a real disagreement is never hidden by the elements beside it that have no claim
  assert.equal(fails.verdict, 'fails');
  // the same tally holds the cases that decide nothing and the case that disagrees (measured: 2 and 1 of 3), and
  // the check is still `fails`
  assert.ok(fails.evidence.disagree > 0);
  assert.ok(fails.evidence.inconclusive > 0);
  assert.equal(fails.evidence.counts.unknown, fails.evidence.inconclusive);
  // the honest candidate: it overflows exactly where the origin's own f32 does, but the fixed rule compares against
  // the binary64 reference, so it is rejected there (F15) and undecided under `running`
  assert.equal(meaningGate(p.origin, 'tolerance')(p.current, honest).verdict, 'fails');
  const unknown = meaningGate(p.origin, 'tolerance', { rule: 'running' })(p.current, honest);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.verdict, 'unknown');
  assert.equal(unknown.evidence.status, 'inconclusive');
  assert.equal(unknown.evidence.agree, 0);
  assert.ok(unknown.evidence.inconclusive > 0);
  assert.deepEqual(unknown.evidence.counts, {
    unit: 'case',
    holds: 0,
    fails: 0,
    unknown: unknown.evidence.inconclusive,
  });
  assert.match(unknown.reason, /^no decided case among 3 \(all inconclusive\)$/);
  // the elements the tally counts: every case of this program has an inconclusive element
  let inconclusiveCases = 0;
  const origin = p.origin.value.functions[0];
  for (const s of cases(origin, origin, 'tolerance', seededRandom(seed), false, 'running')) {
    const got = evaluate(honest.value.functions[0], s.inputs, 'f32');
    let inconclusive = false;
    for (let i = 0; i < s.reference.data.length; i++)
      inconclusive ||= runningVerdict(s.reference.data[i], s.reference.bound[i], got.data[i]) === 'inconclusive';
    if (inconclusive) inconclusiveCases++;
  }
  assert.equal(inconclusiveCases, unknown.evidence.total);
  // (the `undecided` outcome this implies is tested below, on a pass whose obligation is the gate itself:
  // `optimizeTix` and the passes run the fixed rule, so the element rule is exercised at the gate's own interface)
});

test('a program with no conclusive case under running is unknown, and the fixed rule still refuses it', () => {
  const never = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}');
  const unknown = gate(never, 'tolerance', 'running');
  assert.equal(unknown.verdict, 'unknown');
  assert.equal(unknown.evidence.claim, 'tensor.meaning.tolerance.running');
  assert.match(unknown.reason, /^No conclusive case for f/);
  const outcome = applyOutcomeSync(splitPass, never.current, {
    inputs: { origin: never.origin, toleranceRule: 'running' },
  });
  assert.equal(outcome.status, 'undecided');
  assert.equal(outcome.evidence.verdict, 'unknown');
  assert.equal('result' in outcome, false, 'undecided publishes nothing, as when it was a rejection');
  // the fixed rule does not sample those cases at all, and a function it never reaches is still refused
  assert.equal(gate(never, 'tolerance').verdict, 'fails');
  assert.match(gate(never, 'tolerance').reason, /^No comparable case for f/);
});

test('the GPU check: a runner that fails is undecided, a runner that answers is rejected or accepted', async () => {
  const p = compileTix('fn f(x:f32[8]):f32[8]{y[i]=x[i]*2+1;return y;}');
  const fails = createCudaLowering('irwb-090-b-unavailable', async () => {
    throw Error('no CUDA device is reachable');
  });
  const unavailable = await fails(p.current, 'f');
  assert.equal(unavailable.accepted, false);
  assert.equal(unavailable.status, 'undecided');
  assert.equal(unavailable.relation, 'exact');
  assert.match(unavailable.reason, /^CUDA evidence unavailable: no CUDA device is reachable/);
  // a rule that refuses the unit before verification began is not a refutation either
  const refuses = createCudaLowering('irwb-090-b-refuses', async () => {
    throw new Error('Wrong CUDA response case count');
  });
  assert.equal((await refuses(p.current, 'f')).status, 'undecided');
  // an executor that answers, and answers wrongly: `rejected`, with the disagreement named
  const wrong = createCudaLowering('irwb-090-b-wrong', async (_source, fn, cases) =>
    cases.map(inputs => {
      const out = evaluate(fn, inputs, 'f32');
      if (out.data.length) out.data[0] = Math.fround(out.data[0] + 1);
      return { ...out, gpuMs: 0 };
    }),
  );
  const refuted = await wrong(p.current, 'f');
  assert.equal(refuted.accepted, false);
  assert.equal(refuted.status, 'rejected');
  assert.match(refuted.reason, /^\{.*At \[.*\], expected/);
  assert.equal(refuted.evidence.verdict, 'fails');
  // and one that answers correctly: the accepted shape is what it always was
  const right = createCudaLowering('irwb-090-b-right', async (_source, fn, cases) =>
    cases.map(inputs => ({ ...evaluate(fn, inputs, 'f32'), gpuMs: 0 })),
  );
  assert.deepEqual(await right(p.current, 'f'), { accepted: true, relation: 'exact' });
});

test('optimizeTix reports each step\'s evidence beside pass, accepted and changed', () => {
  const p = corpus('mlp');
  const result = optimizeTix(p, ['split-sum', 'inline']);
  assert.deepEqual(
    result.steps.map(s => [s.pass, s.accepted, s.changed]),
    [
      ['split-sum', true, true],
      ['inline', true, true],
    ],
  );
  for (const step of result.steps) {
    assert.equal(step.evidence.verdict, 'holds');
    assert.equal(step.evidence.claim, 'tensor.' + step.pass);
    assert.equal(step.evidence.strength, 'sampled');
    const obligation = step.evidence.parts[0];
    assert.equal(obligation.claim, 'tix.meaning-gate');
    assert.equal(obligation.verdict, 'holds');
    assert.equal(obligation.counts.unit, 'case');
    assert.ok(obligation.counts.holds > 0);
    assert.equal(obligation.counts.fails + obligation.counts.unknown, 0);
  }
  // a step the gate refutes: `fails`, not published, and the program is the one it was
  const f15 = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}');
  const rejected = optimizeTix(f15, ['split-sum']);
  assert.equal(rejected.program.current, f15.current);
  assert.deepEqual([rejected.steps[0].pass, rejected.steps[0].accepted], ['split-sum', false]);
  assert.equal(rejected.steps[0].evidence.claim, 'tensor.split-sum');
  assert.equal(rejected.steps[0].evidence.verdict, 'fails');
  assert.equal(rejected.steps[0].evidence.parts[0].verdict, 'fails');
  assert.equal(rejected.steps[0].reason, rejected.steps[0].evidence.parts[0].witness.reason);
});
