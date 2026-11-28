// IRWB-073-B probe 3: the tables of the report, from probe 2's summaries (scripts/results/02-kills-*.json).
// Usage: node <this> > scripts/results/03-tables.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'results');
const files = fs.readdirSync(out).filter(f => /^02-kills-.*\.json$/.test(f)).sort();
const data = files.map(f =>
  JSON.parse(fs.readFileSync(path.join(out, f), 'utf8'), (_k, v) => (v === 'inf' ? Infinity : v)),
);
const SCALES = data[0].scales;
const rows = data.flatMap(d => d.rows);
const CLASSES = ['drop-term', 'dup-term', 'off-by-one', 'wrong-op', 'sign', 'swap', 'perturb'];
const EQUIVALENT = 2 ** -20;
const SETS = ['today', 'random', 'scale'];
const effectOf = r => Math.max(...SETS.map(s => r.sets[s].maxEffect));
const mutants = rows.filter(r => r.cls !== 'legal');
const valid = mutants.filter(r => !r.invalid);
const equivalent = valid.filter(r => effectOf(r) <= EQUIVALENT);
const live = valid.filter(r => effectOf(r) > EQUIVALENT);
const legal = rows.filter(r => r.cls === 'legal' && !r.invalid);
const pct = (n, d) => (d ? ((100 * n) / d).toFixed(1) + ' %' : '–');
// the mean over the mutants that have a value (a mutant whose program's pool is smaller than N has none)
const mean = all => {
  const xs = all.filter(x => !Number.isNaN(x));
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
};
const p100 = x => (Number.isNaN(x) ? '–' : (100 * x).toFixed(1));
function missAt(size, kills, n) {
  if (n === 'all') return kills ? 0 : 1;
  if (n > size) return NaN;
  let p = 1;
  for (let i = 0; i < n; i++) p *= (size - kills - i) / (size - i);
  return Math.max(p, 0);
}
/** A mutant's kills and pool size on a set under a rule (at a scale index, or the gate's own verdict functions). */
function kills(r, set, rule, scale) {
  const s = r.sets[set];
  // a detection is a rejection on a case where the same rule accepts the base (the legal split-sum output)
  const k = scale === undefined ? s[rule + 'Clean'] : s[rule + 'CleanAt'][scale];
  return { size: rule === 'fixed' ? s.sampled : s.cases, kills: k };
}
const missRate = (list, set, rule, n, scale) =>
  mean(list.map(r => { const { size, kills: k } = kills(r, set, rule, scale); return missAt(size, k, n); }));
const say = s => console.log(s);

say('# IRWB-073-B: mutant tables\n');
say(`Produced by \`scripts/03-tables.mjs\` from \`scripts/results/02-kills-*.json\` (probe 2; shape draws per pool: ${data.map(d => d.program + ' ' + d.shapes).join(', ')}).\n`);
say('## 0. The case sets\n');
say("| program | set | cases | sampled by `fixed` (finite reference) | conclusive under `running` | origin's own f32 result rejected by `fixed` | by `running` |");
say('|---|---|---|---|---|---|---|');
for (const d of data) for (const s of SETS) say(`| ${d.program} | ${s} | ${d.sets[s].cases} | ${d.sets[s].sampledByFixed} | ${d.sets[s].conclusive} | ${d.sets[s].originRejectedByFixed} | ${d.sets[s].originRejectedByRunning} |`);
say('\nIn every table below, a mutant counts as rejected on a case only if the same rule accepts the base (the legal `split-sum` output) on that case: a rule that rejects both tells nothing apart.');
say(`\nGate verdicts against per-case verdicts on today's set: ${data.reduce((a, d) => a + d.inconsistent, 0)} inconsistencies (must be 0).\n`);

say('## 1. The population\n');
say('| class | generated | invalid IR | equivalent | live |');
say('|---|---|---|---|---|');
for (const c of [...CLASSES, 'all']) {
  const f = r => c === 'all' || r.cls === c;
  say(`| ${c} | ${mutants.filter(f).length} | ${mutants.filter(r => f(r) && r.invalid).length} | ${equivalent.filter(f).length} | ${live.filter(f).length} |`);
}
say(`\nEquivalent: the mutant's f64 result stays within 2^-20 of the bound of the origin's on every element of every case of all three sets.\n`);

say("## 2. Today's case set, judged by the gate itself (`meaningGate(origin, 'tolerance', { rule })`)\n");
say('| class | live | missed by `fixed` | miss rate | missed by `running` | miss rate |');
say('|---|---|---|---|---|---|');
for (const c of [...CLASSES, 'all but perturb', 'all']) {
  const l = live.filter(r => (c === 'all' ? true : c === 'all but perturb' ? r.cls !== 'perturb' : r.cls === c));
  const mf = l.filter(r => r.gate.fixed === 'accepted').length, mr = l.filter(r => r.gate.running === 'accepted').length;
  say(`| ${c} | ${l.length} | ${mf} | ${pct(mf, l.length)} | ${mr} | ${pct(mr, l.length)} |`);
}

const NS = [1, 2, 4, 8, 16, 32, 64, 128, 'all'];
for (const set of ['random', 'scale']) {
  say(`\n## ${set === 'random' ? 3 : 4}. Miss rate (%) against the number of cases: the ${set} pool\n`);
  say(set === 'random'
    ? "The gate's three streams over random shapes (every symbol 1..8). For a mutant rejected on k of the pool's P cases, the expected miss of a random N-case subset is C(P-k, N)/C(P, N); `all` is the whole pool.\n"
    : 'Streams the fixed bound was not tuned on: `tiny` (×2^-20), `huge` (×2^20), `offset` (1024 + noise), `alternating` (±(1024 + noise)).\n');
  say("At N = 64 and 128 the mean is over the five programs whose pool is that large (conv2d's pools have 33 and 60 cases).\n");
  say(`| class | live | rule | ${NS.map(n => 'N=' + n).join(' | ')} |`);
  say(`|---|---|---|${NS.map(() => '---').join('|')}|`);
  for (const c of [...CLASSES, 'all but perturb']) {
    const l = live.filter(r => (c === 'all but perturb' ? r.cls !== 'perturb' : r.cls === c));
    for (const rule of ['fixed', 'running'])
      say(`| ${c} | ${l.length} | ${rule} | ${NS.map(n => p100(missRate(l, set, rule, n))).join(' | ')} |`);
  }
}

say('\n## 5. The detection threshold: `perturb` by magnitude (a value multiplied by 1 + 2^-k)\n');
say('Miss rate (%) with every case of the set.\n');
say('| k | relative change | live | today: fixed | today: running | random: fixed | random: running | scale: fixed | scale: running |');
say('|---|---|---|---|---|---|---|---|---|');
for (const k of [...new Set(live.filter(r => r.cls === 'perturb').map(r => r.k))].sort((a, b) => b - a)) {
  const l = live.filter(r => r.cls === 'perturb' && r.k === k);
  const cell = (set, rule) => p100(missRate(l, set, rule, 'all'));
  say(`| ${k} | ${(2 ** -k).toExponential(1)} | ${l.length} | ${SETS.flatMap(s => [cell(s, 'fixed'), cell(s, 'running')]).join(' | ')} |`);
}

say('\n## 6. The miss rate against the tolerance: both bounds multiplied by a scale\n');
say('Miss rate (%) with every case of the random pool, and the legal variants each rule then rejects (on at least one case of the random pool / of the scale pool). `running` below scale 1 is unsound; it is measured to show the slack. A row where a rule rejects legal variants on the random pool is not a usable setting, and its miss rate is not comparable with the others: a mutant counts as rejected only on cases where the rule accepts the base, and at such a scale it often does not.\n');
say('| scale | fixed: miss, all but perturb | fixed: miss, perturb | fixed: legal rejected (random / scale) | running: miss, all but perturb | running: miss, perturb | running: legal rejected (random / scale) |');
say('|---|---|---|---|---|---|---|');
const structural = live.filter(r => r.cls !== 'perturb'), perturb = live.filter(r => r.cls === 'perturb');
SCALES.forEach((s, i) => {
  const cells = ['fixed', 'running'].flatMap(rule => [
    p100(missRate(structural, 'random', rule, 'all', i)),
    p100(missRate(perturb, 'random', rule, 'all', i)),
    `${legal.filter(r => r.sets.random[rule + 'At'][i] > 0).length} / ${legal.filter(r => r.sets.scale[rule + 'At'][i] > 0).length} of ${legal.length}`,
  ]);
  say(`| ${s >= 1 ? s : '1/' + 1 / s} | ${cells.join(' | ')} |`);
});

say('\n## 7. The legal class (must be accepted)\n');
say('| variant | count | gate today: fixed | gate today: running | rejected cases, random pool: fixed | running | rejected cases, scale pool: fixed | running |');
say('|---|---|---|---|---|---|---|---|');
for (const o of [...new Set(legal.map(r => r.op))]) {
  const l = legal.filter(r => r.op === o);
  const acc = rule => `${l.filter(r => r.gate[rule] === 'accepted').length}/${l.length} accepted`;
  const rej = (set, rule) => `${l.reduce((a, r) => a + r.sets[set][rule], 0)}/${l.reduce((a, r) => a + (rule === 'fixed' ? r.sets[set].sampled : r.sets[set].cases), 0)}`;
  say(`| ${o} | ${l.length} | ${acc('fixed')} | ${acc('running')} | ${rej('random', 'fixed')} | ${rej('random', 'running')} | ${rej('scale', 'fixed')} | ${rej('scale', 'running')} |`);
}

say('\n## 8. By operator\n');
say('Miss rate (%): today (the gate), and every case of the random pool.\n');
say('| class | operator | live | equivalent | today: fixed | today: running | random: fixed | random: running | scale: fixed | scale: running |');
say('|---|---|---|---|---|---|---|---|---|---|');
for (const c of CLASSES.filter(c => c !== 'perturb'))
  for (const o of [...new Set(valid.filter(r => r.cls === c).map(r => r.op))]) {
    const l = live.filter(r => r.cls === c && r.op === o);
    const gate = rule => p100(mean(l.map(r => (r.gate[rule] === 'accepted' ? 1 : 0))));
    say(`| ${c} | ${o} | ${l.length} | ${equivalent.filter(r => r.cls === c && r.op === o).length} | ${gate('fixed')} | ${gate('running')} | ${p100(missRate(l, 'random', 'fixed', 'all'))} | ${p100(missRate(l, 'random', 'running', 'all'))} | ${p100(missRate(l, 'scale', 'fixed', 'all'))} | ${p100(missRate(l, 'scale', 'running', 'all'))} |`);
  }

say('\n## 9. What hides: the miss rate by the size of the bug\n');
say("A mutant's effect is the largest |mutant f64 − origin f64| / bound over the elements of today's and the random pool's cases: its real change in units of the derived bound. Miss rate (%) with every case of today's set and the random pool together.\n");
say('| effect | live (all classes) | missed by `fixed` | missed by `running` |');
say('|---|---|---|---|');
const eff2 = r => Math.max(r.sets.today.maxEffect, r.sets.random.maxEffect);
const never = (r, rule) => r.sets.today[rule + 'Clean'] === 0 && r.sets.random[rule + 'Clean'] === 0;
for (const [lo, hi] of [[0, 1], [1, 4], [4, 16], [16, 64], [64, 1024], [1024, 2 ** 20], [2 ** 20, Infinity]]) {
  const l = live.filter(r => eff2(r) > lo && eff2(r) <= hi);
  say(`| (${lo}, ${hi}] | ${l.length} | ${l.filter(r => never(r, 'fixed')).length} (${pct(l.filter(r => never(r, 'fixed')).length, l.length)}) | ${l.filter(r => never(r, 'running')).length} (${pct(l.filter(r => never(r, 'running')).length, l.length)}) |`);
}

say('\n## 10. Survivors: live mutants outside `perturb` that a rule never rejects on today\'s set and the random pool\n');
for (const rule of ['fixed', 'running']) {
  const s = structural.filter(r => never(r, rule));
  say(`### ${rule}: ${s.length} of ${structural.length}\n`);
  say('| program | class | operator | site | effect (today + random) | rejected on the scale pool |');
  say('|---|---|---|---|---|---|');
  for (const r of s) say(`| ${r.program} | ${r.cls} | ${r.op}${r.other ? ' → ' + r.other : ''} | ${r.site} | ${eff2(r).toPrecision(3)} | ${r.sets.scale[rule + 'Clean']} of ${rule === 'fixed' ? r.sets.scale.sampled : r.sets.scale.cases} |`);
  say('');
}
say('## 11. Equivalent mutants (excluded)\n');
say('| program | class | operator | site | largest effect |');
say('|---|---|---|---|---|');
for (const r of equivalent.filter(r => r.cls !== 'perturb')) say(`| ${r.program} | ${r.cls} | ${r.op}${r.other ? ' → ' + r.other : ''} | ${r.site} | ${effectOf(r).toPrecision(3)} |`);
say(`\nplus ${equivalent.filter(r => r.cls === 'perturb').length} equivalent \`perturb\` mutants (a literal whose scaled value rounds to the same f32, or is the same double).`);
