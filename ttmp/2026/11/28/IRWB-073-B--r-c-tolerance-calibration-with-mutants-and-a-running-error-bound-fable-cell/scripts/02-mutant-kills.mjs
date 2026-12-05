// IRWB-073-B probe 2: every mutant of one corpus program's split-sum output, judged on three case sets under both
// rules and a sweep of bound scales. Writes scripts/results/02-kills-<program>.json (a summary per mutant; probe 3
// renders the tables).
// Usage: node <this> <program> [shapes=60]
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, program, T, C, IR, MUT, pool, todayCases, judge, effect, finiteRef, artifact, TODAY_STREAMS, SCALE_STREAMS,
} from './00-lib.mjs';

export const SCALES = [1 / 64, 1 / 16, 1 / 4, 1 / 2, 1, 2, 4, 16, 64, 256];
const name = process.argv[2];
const shapes = Number(process.argv[3] ?? 60);
const p = program(name);
const origin = p.origin.value.functions[0];
const base = T.optimizeTix(p, ['split-sum']).program.current.value.functions[0];
const baseArtifact = artifact(base);

const sets = {
  today: todayCases(origin),
  random: pool(origin, { shapes, streams: TODAY_STREAMS, seed: 1 }).filter(finiteRef),
  scale: pool(origin, { shapes, streams: SCALE_STREAMS, seed: 2 }).filter(finiteRef),
};
const conclusive = c => c.ref.data.some((a, i) => Number.isFinite(a) && c.ref.bound[i] < Infinity);
const setInfo = Object.fromEntries(
  Object.entries(sets).map(([k, cases]) => [
    k,
    {
      cases: cases.length,
      sampledByFixed: cases.filter(finiteRef).length,
      conclusive: cases.filter(conclusive).length,
      // cases on which the rule rejects the origin's own f32 evaluation
      originRejectedByFixed: cases.filter(c => judge(c, origin).fixed).length,
      originRejectedByRunning: cases.filter(c => judge(c, origin).running).length,
    },
  ]),
);

// the base (the legal split-sum output) on every case: a case on which a rule rejects the base cannot tell a mutant
// from it, so a rejection there is a false alarm, not a detection
const baseOn = Object.fromEntries(Object.entries(sets).map(([set, cases]) => [set, cases.map(c => judge(c, base))]));
function measure(fn) {
  const out = {};
  for (const [set, cases] of Object.entries(sets)) {
    const zeros = () => SCALES.map(() => 0);
    const fixedAt = zeros(), runningAt = zeros(), fixedCleanAt = zeros(), runningCleanAt = zeros();
    let fixed = 0, running = 0, fixedClean = 0, runningClean = 0, sampled = 0, maxEffect = 0;
    cases.forEach((c, ci) => {
      const j = judge(c, fn), b = baseOn[set][ci];
      if (j.fixed !== undefined) {
        sampled++;
        if (j.fixed) fixed++;
        if (j.fixed && !b.fixed) fixedClean++;
        SCALES.forEach((s, i) => {
          if (j.rFixed > s) fixedAt[i]++;
          if (j.rFixed > s && !(b.rFixed > s)) fixedCleanAt[i]++;
        });
      }
      if (j.running) running++;
      if (j.running && !b.running) runningClean++;
      SCALES.forEach((s, i) => {
        if (j.rRunning > s) runningAt[i]++;
        if (j.rRunning > s && !(b.rRunning > s)) runningCleanAt[i]++;
      });
      maxEffect = Math.max(maxEffect, effect(c, fn));
    });
    // fixed, running: the cases on which the rule rejects the candidate (fixed over the cases it samples);
    // ...Clean: of those, the cases on which the same rule accepts the base
    out[set] = {
      cases: cases.length, sampled, fixed, running, fixedClean, runningClean, fixedAt, runningAt, fixedCleanAt,
      runningCleanAt, maxEffect,
    };
  }
  return out;
}
function gates(fn) {
  const candidate = artifact(fn);
  const verdict = rule => {
    const r = C.meaningGate(p.origin, 'tolerance', { rule })(baseArtifact, candidate);
    return r.ok ? 'accepted' : 'rejected';
  };
  return { fixed: verdict('fixed'), running: verdict('running') };
}

const rows = [];
let invalid = 0, inconsistent = 0;
const all = [
  ...MUT.mutants(base),
  // the legal class: whole forms, one split at a time (of the origin), and real-equal rewrites of the base
  ...[['split-sum'], ['inline', 'split-sum'], ['split-sum', 'inline']].map(passes => ({
    cls: 'legal', op: 'pass:' + passes.join('+'), site: '', fn: T.optimizeTix(p, passes).program.current.value.functions[0],
  })),
  ...MUT.legal(origin).filter(m => m.op === 'split-one'),
  ...MUT.legal(base).filter(m => m.op !== 'split-one'),
];
for (const m of all) {
  try {
    IR.TixIR.validate({ functions: [m.fn] });
  } catch {
    invalid++;
    rows.push({ program: name, cls: m.cls, op: m.op, site: m.site, k: m.k, invalid: true });
    continue;
  }
  const sets_ = measure(m.fn), gate = gates(m.fn);
  // the per-case verdicts on today's set must be the gate's
  if ((gate.fixed === 'rejected') !== sets_.today.fixed > 0 || (gate.running === 'rejected') !== sets_.today.running > 0)
    inconsistent++;
  rows.push({ program: name, cls: m.cls, op: m.op, site: m.site, k: m.k, other: m.other, gate, sets: sets_ });
}
const file = path.join(ROOT, path.relative(ROOT, path.dirname(new URL(import.meta.url).pathname)), 'results', `02-kills-${name}.json`);
fs.writeFileSync(file, JSON.stringify({ program: name, shapes, scales: SCALES, sets: setInfo, invalid, inconsistent, rows }, (_k, v) => (v === Infinity ? 'inf' : v)));
console.log(name, 'mutants', rows.length, 'invalid', invalid, 'gate/per-case inconsistencies', inconsistent, JSON.stringify(setInfo));
