// IRWB-090-A probe 01: the gate's verdicts under D5, before the tests are written.
// Run: node ttmp/2026/11/28/IRWB-090-A--lane-1c-tix-adopts-evidence-with-d5/scripts/01-gate-verdicts.mjs
import { compileTix, optimizeTix } from '../../../../../../dist/tensor/index.js';
import { splitPass } from '../../../../../../dist/tensor/passes.js';
import { meaningGate } from '../../../../../../dist/tensor/contract.js';
import {
  applyOutcomeSync,
  applyTransformationSync,
} from '../../../../../../dist/framework/passes/index.js';

// a mutant's candidate, prepared without its check (pending leaves the ensures owed)
const candidateOf = (pass, p, rule) =>
  applyTransformationSync(pass, p.current, {
    inputs: { origin: p.origin, ...(rule ? { toleranceRule: rule } : {}) },
    pending: { reason: 'probe' },
  }).artifact;
const show = (label, r) =>
  console.log(
    label,
    JSON.stringify({
      ok: r.ok,
      verdict: r.verdict,
      reason: r.reason,
      tally:
        r.evidence && {
          status: r.evidence.status,
          agree: r.evidence.agree,
          disagree: r.evidence.disagree,
          inconclusive: r.evidence.inconclusive,
          counts: r.evidence.counts,
          claim: r.evidence.claim,
        },
    }),
  );
const gate = (p, rule) => meaningGate(p.origin, 'tolerance', rule ? { rule } : {});

// 1. agree: a legal split, fixed and running
const sum = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
const splitCandidate = candidateOf(splitPass, sum);
show('agree/fixed  ', gate(sum)(sum.current, splitCandidate));
show('agree/running', gate(sum, 'running')(sum.current, splitCandidate));

// 2. differ: the adds-four mutant (differ under both rules), and the dropped tail under running
const mutate = (change) => ({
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
const dropsTail = mutate(e => {
  e.axes[0].extent.rounding = 'floor';
});
show('differ/fixed  ', gate(sum)(sum.current, candidateOf(addsFour, sum)));
show('differ/running', gate(sum, 'running')(sum.current, candidateOf(addsFour, sum, 'running')));
const small = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k]*0.0000001;return y;}');
show('differ/running drops-tail', gate(small, 'running')(small.current, candidateOf(dropsTail, small, 'running')));

// 3. inconclusive element (running): origin x*(x/x) is NaN at the zeros, candidate x is 0 there
const nanAtZero = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]*(x[i]/x[i]);return y;}');
const identity = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i];return y;}');
show('inconclusive-el/running', gate(nanAtZero, 'running')(nanAtZero.current, identity.current));
show('inconclusive-el/fixed  ', gate(nanAtZero)(nanAtZero.current, identity.current));

// 4. no conclusive case (running): the all-NaN program
const never = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}');
show('no-conclusive/running', gate(never, 'running')(never.current, candidateOf(splitPass, never, 'running')));
const outcome = applyOutcomeSync(splitPass, never.current, {
  inputs: { origin: never.origin, toleranceRule: 'running' },
});
console.log(
  'no-conclusive outcome',
  JSON.stringify({ status: outcome.status, evidence: outcome.evidence, revision: never.current.revision }),
);
try {
  applyTransformationSync(splitPass, never.current, { inputs: { origin: never.origin, toleranceRule: 'running' } });
  console.log("no-conclusive/running did NOT throw");
} catch (e) {
  console.log(
    "no-conclusive throws today's error",
    JSON.stringify({ code: e.code, message: e.message, verdict: e.evidence?.verdict }),
  );
}
show('no-conclusive/fixed  ', gate(never)(never.current, candidateOf(splitPass, never)));

// 5. F15 under running: acceptance and decided rejection unchanged
const f15 = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}');
const f15ok = applyOutcomeSync(splitPass, f15.current, { inputs: { origin: f15.origin, toleranceRule: 'running' } });
console.log('F15 accept/running', JSON.stringify({ status: f15ok.status, changed: f15ok.result.changed }));
const f15bad = applyOutcomeSync(addsFour, f15.current, { inputs: { origin: f15.origin, toleranceRule: 'running' } });
console.log(
  'F15 reject/running',
  JSON.stringify({ status: f15bad.status, verdict: f15bad.evidence.verdict, evidence: f15bad.evidence }),
);

// 6. optimizeTix step evidence (accepted, unchanged, rejected)
for (const s of optimizeTix(sum, ['split-sum', 'split-sum']).steps)
  console.log(
    'step',
    s.pass,
    JSON.stringify({
      accepted: s.accepted,
      changed: s.changed,
      evidence: { claim: s.evidence?.claim, verdict: s.evidence?.verdict, strength: s.evidence?.strength, reason: s.evidence?.reason },
    }),
  );
for (const s of optimizeTix(never, ['split-sum']).steps)
  console.log('undecided step', s.pass, JSON.stringify({ accepted: s.accepted, reason: s.reason, evidence: s.evidence }));
for (const s of optimizeTix(f15, ['split-sum']).steps)
  console.log(
    'rejected step',
    s.pass,
    JSON.stringify({
      accepted: s.accepted,
      reason: s.reason,
      evidence: { verdict: s.evidence?.verdict, counterexamples: s.evidence?.counterexamples?.length },
    }),
  );
