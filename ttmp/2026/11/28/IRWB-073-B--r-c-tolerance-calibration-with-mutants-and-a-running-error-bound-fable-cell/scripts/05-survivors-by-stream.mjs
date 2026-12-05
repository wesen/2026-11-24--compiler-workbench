// IRWB-073-B probe 5: the structural mutants no rule rejects on today's cases and the random pool (probe 3,
// table 10), stream by stream: which inputs show them? Reads probe 2's summaries for the survivor list.
// Usage: node <this> [shapes=60] > scripts/results/05-survivors-by-stream.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { program, T, MUT, pool, judge, finiteRef, STREAMS } from './00-lib.mjs';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'results');
const shapes = Number(process.argv[2] ?? 60);
const streams = Object.keys(STREAMS);
console.log('Rejections under each rule, per stream: cases on which the rule rejects the mutant and accepts the base, of the cases of that stream.\n');
console.log(`| program | mutant | rule | ${streams.join(' | ')} |`);
console.log(`|---|---|---|${streams.map(() => '---').join('|')}|`);
const totals = { fixed: streams.map(() => 0), running: streams.map(() => 0) };
let survivors = 0;
for (const f of fs.readdirSync(out).filter(f => /^02-kills-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(out, f), 'utf8'));
  const inf = x => (x === 'inf' ? Infinity : x);
  // live (not equivalent, as probe 3 defines it), structural, and never rejected by `running` on today + random
  const live = r => Math.max(...['today', 'random', 'scale'].map(s => inf(r.sets[s].maxEffect))) > 2 ** -20;
  const never = r =>
    !r.invalid && r.cls !== 'legal' && r.cls !== 'perturb' && live(r) && r.sets.today.runningClean === 0 && r.sets.random.runningClean === 0;
  const wanted = d.rows.filter(never);
  if (!wanted.length) continue;
  const p = program(d.program);
  const origin = p.origin.value.functions[0];
  const base = T.optimizeTix(p, ['split-sum']).program.current.value.functions[0];
  const all = MUT.mutants(base);
  const pools = streams.map(s => pool(origin, { shapes, streams: [s], seed: 3 }).filter(finiteRef));
  const baseOn = pools.map(cases => cases.map(c => judge(c, base)));
  for (const w of wanted) {
    const m = all.find(m => m.op === w.op && m.site === w.site && m.other === w.other);
    survivors++;
    for (const rule of ['fixed', 'running']) {
      const cells = pools.map((cases, si) => {
        const k = cases.filter((c, ci) => judge(c, m.fn)[rule] && !baseOn[si][ci][rule]).length;
        if (k) totals[rule][si]++;
        return `${k}/${cases.length}`;
      });
      console.log(`| ${d.program} | ${w.cls} ${w.op}${w.other ? ' → ' + w.other : ''} ${w.site} | ${rule} | ${cells.join(' | ')} |`);
    }
  }
}
console.log(`\nSurvivors rejected on at least one case of the stream, of ${survivors}:\n`);
console.log(`| rule | ${streams.join(' | ')} |`);
console.log(`|---|${streams.map(() => '---').join('|')}|`);
for (const rule of ['fixed', 'running']) console.log(`| ${rule} | ${totals[rule].join(' | ')} |`);
