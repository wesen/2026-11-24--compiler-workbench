#!/usr/bin/env node
// IRWB-090-B probe 02: the gate's verdict per element, on the programs the tests pin, before and after D5.
//
// For each program: the per-case element census under `running`, the gate's `CheckResult` (ok, the tally's status and
// counts, the reason), and — once `applyOutcomeSync` is used — the outcome status. Run it against the build before
// and after the lane and diff the two outputs:
//   node ttmp/2026/11/28/IRWB-090-B--*/scripts/02-gate-verdicts.mjs > 02-gate-verdicts.before.txt
//   node ttmp/2026/11/28/IRWB-090-B--*/scripts/02-gate-verdicts.mjs > 02-gate-verdicts.after.txt
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { cases, meaningGate, runningVerdict, seed } from '../../../../../../dist/tensor/contract.js';
import { evaluate } from '../../../../../../dist/tensor/evaluate.js';
import { inlinePass, splitPass } from '../../../../../../dist/tensor/passes.js';
import { applyNativePassSync } from '../../../../../../dist/framework/passes/index.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';

const PROGRAMS = {
  // tolerance.test.mjs:134 — a case the fixed rule does not sample (log of a negative sum is NaN on both sides)
  log: ['fn f(x:f32[N,K]):f32[N]{y[i]=log(sum(k)x[i,k]);return y;}', splitPass, 'tolerance'],
  // tolerance.test.mjs:137 — (sum)/(x-x): no element has a finite bound
  never: ['fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}', splitPass, 'tolerance'],
  // tolerance.test.mjs:106 — F15's ill-conditioned origin
  f15: ['fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}', splitPass, 'tolerance'],
  // tolerance.test.mjs:123 — F22: a dropped tail at small scale
  f22: ['fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k]*0.0000001;return y;}', splitPass, 'tolerance'],
  // a program whose bound overflows at some elements of every case, with finite reference values: no bound, no
  // differ. It has no shape symbol on purpose: with one, the zero-extent cases agree vacuously and keep the check
  // `holds` (the gate's coverage pre-check is what stops a check resting on them alone)
  overflow: ['fn f(x:f32[8]):f32[8]{p[i]=x[i]*1e38;y[i]=p[i]*1e38;return y;}', inlinePass, 'tolerance'],
};

for (const [name, [source, pass, relation]] of Object.entries(PROGRAMS)) {
  const p = compileTix(source);
  const fn = p.origin.value.functions[0];
  const candidate = applyNativePassSync(pass, p.current, () => ({ ok: true }));
  let census = { agree: 0, inconclusive: 0, differ: 0, cases: 0, casesWithOneInconclusive: 0 };
  for (const s of cases(fn, fn, relation, seededRandom(seed), false, 'running')) {
    census.cases++;
    let one = false;
    for (let i = 0; i < s.reference.data.length; i++) {
      const v = runningVerdict(s.reference.data[i], s.reference.bound[i], evaluate(candidate.artifact.value.functions[0], s.inputs, 'f32').data[i]);
      census[v]++;
      if (v === 'inconclusive') one = true;
    }
    if (one) census.casesWithOneInconclusive++;
  }
  for (const rule of ['fixed', 'running']) {
    const r = meaningGate(p.origin, relation, { rule })(p.current, candidate.artifact);
    const e = r.evidence ?? {};
    console.log(
      JSON.stringify({
        name,
        rule,
        ok: r.ok,
        verdict: r.verdict,
        reason: r.reason,
        status: e.status,
        agree: e.agree,
        inconclusive: e.inconclusive,
        disagree: e.disagree,
        total: e.total,
        ...(rule === 'running' ? { elements: census } : {}),
      }),
    );
  }
}
