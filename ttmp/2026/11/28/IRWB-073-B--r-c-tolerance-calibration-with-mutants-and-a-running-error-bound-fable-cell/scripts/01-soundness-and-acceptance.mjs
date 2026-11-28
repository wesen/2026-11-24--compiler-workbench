// IRWB-073-B probe 1: is the running bound sound, and how tight is it?
//   (a) the origin's own f32 evaluation and its split-sum form (and inline, both orders) must stay within the bound
//       on every case of today's set and of the two pools: the largest |a - b| / e must be <= 1;
//   (b) the corpus passes accepted today must be accepted under `running`, through the pass runner.
// Usage: node <this> [shapes=120]
import {
  PROGRAMS, program, T, P, pool, todayCases, judge, applyTransformationSync, TODAY_STREAMS, SCALE_STREAMS, fmt,
} from './00-lib.mjs';

const shapes = Number(process.argv[2] ?? 120);
console.log('## (a) soundness and tightness: the largest |a - b| / bound over all elements of all cases\n');
console.log('| program | form | cases | fixed: worst ratio | fixed: rejected cases | running: worst ratio | running: rejected cases | inconclusive cases |');
console.log('|---|---|---|---|---|---|---|---|');
let unsound = 0;
for (const name of PROGRAMS) {
  const p = program(name);
  const origin = p.origin.value.functions[0];
  const forms = { origin };
  for (const passes of [['split-sum'], ['inline'], ['inline', 'split-sum'], ['split-sum', 'inline']])
    forms[passes.join('+')] = T.optimizeTix(p, passes).program.current.value.functions[0];
  const sets = {
    today: todayCases(origin),
    random: pool(origin, { shapes, streams: TODAY_STREAMS, seed: 1 }),
    scale: pool(origin, { shapes, streams: SCALE_STREAMS, seed: 2 }),
  };
  for (const [form, fn] of Object.entries(forms))
    for (const [set, cases] of Object.entries(sets)) {
      let rf = 0, rr = 0, kf = 0, kr = 0, inconclusive = 0;
      for (const c of cases) {
        const j = judge(c, fn);
        rf = Math.max(rf, j.rFixed); rr = Math.max(rr, j.rRunning);
        kf += j.fixed ? 1 : 0; kr += j.running ? 1 : 0;
        if (!c.ref.data.some((a, i) => Number.isFinite(a) && c.ref.bound[i] < Infinity)) inconclusive++;
      }
      unsound += kr;
      console.log(`| ${name} | ${form} / ${set} | ${cases.length} | ${fmt(rf)} | ${kf} | ${fmt(rr)} | ${kr} | ${inconclusive} |`);
    }
}
console.log(`\nrunning-rule rejections of a legal form: ${unsound} (must be 0)\n`);

console.log('## (b) corpus acceptance through the pass runner\n');
console.log('| program | passes | fixed | running |');
console.log('|---|---|---|---|');
let changed = 0;
for (const name of PROGRAMS) {
  const p = program(name);
  for (const passes of [['split-sum'], ['inline'], ['inline', 'split-sum'], ['split-sum', 'inline']]) {
    const verdicts = [];
    for (const toleranceRule of ['fixed', 'running']) {
      let current = p.current, v = [];
      for (const pass of passes) {
        const definition = pass === 'inline' ? P.inlinePass : P.splitPass;
        try {
          current = applyTransformationSync(definition, current, { inputs: { origin: p.origin, toleranceRule } }).artifact;
          v.push('accepted');
        } catch (error) {
          v.push('REJECTED: ' + (error.evidence?.counterexamples?.[0]?.reason ?? error.message));
        }
      }
      verdicts.push(v.join(', '));
    }
    const today = T.optimizeTix(p, passes).steps.map(s => (s.accepted ? 'accepted' : 'REJECTED')).join(', ');
    if (verdicts[0] !== today || verdicts[1] !== today) changed++;
    console.log(`| ${name} | ${passes.join(', ')} | ${verdicts[0]} | ${verdicts[1]} |`);
  }
}
console.log(`\nverdicts differing from optimizeTix's (today's): ${changed} (must be 0)`);
process.exitCode = unsound || changed ? 1 : 0;
