// The mutant tables (design note §6) from 03-mutant-margins.mjs's output (<ticket>/various/03-mutants/*.json):
//   A. per class: mutants, equivalent ones, miss rate per rule on today's case set and on the large one;
//   B. miss rate against the number of cases k, drawn uniformly from the large set (exact: C(N−K,k)/C(N,k));
//   C. miss rate and legal false rejections against the tolerance scale s (a rule scaled by s);
//   D. the legal (equivalent) mutants: rejections and the largest margin.
// A miss is a non-equivalent mutant the gate accepts. Writes <ticket>/various/04-mutant-tables.md.
//   node <ticket>/scripts/04-mutant-tables.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, '../various/03-mutants');
const RULES = ['fixed', 'fixed+origin', 'running', 'running+origin'];
const all = [];
const programs = [];
for (const f of readdirSync(dir).sort()) {
  const d = JSON.parse(readFileSync(resolve(dir, f), 'utf8'));
  programs.push(`${d.program} (${d.mutants.length} mutants, large set draws = ${d.largeDraws}, ${d.ms} ms)`);
  for (const m of d.mutants) all.push({ program: d.program, ...m });
}
const num = x => (x === 'inf' ? Infinity : x);
const legal = m => m.cls.startsWith('legal-');
const killers = (m, rule, set, s = 1) => m.rules[rule][set].margins.filter(x => num(x) > s).length;
const missed = (m, rule, set, s = 1) => killers(m, rule, set, s) === 0;
/** P(no killing case among k drawn without replacement from N cases of which K kill). */
function survive(N, K, k) {
  if (k > N) k = N;
  let p = 1;
  for (let j = 0; j < k; j++) p *= Math.max(N - K - j, 0) / (N - j);
  return p;
}
const pct = x => (100 * x).toFixed(1) + '%';
const lines = [];
const table = (head, rows) => {
  lines.push('| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|');
  for (const r of rows) lines.push('| ' + r.join(' | ') + ' |');
  lines.push('');
};
lines.push('# Mutant tables (IRWB-073-A)', '', 'Programs: ' + programs.join('; ') + '.', '');
const real = all.filter(m => !legal(m) && !m.equivalent);
const classes = [...new Set(all.map(m => m.cls))];

lines.push('## A. Miss rate per class at scale 1', '');
lines.push(
  'Miss rate = share of non-equivalent mutants the gate accepts. `today` is the gate as it runs (draws = 1); `large` adds draws and the tiny stream. Cells: today / large.',
  '',
);
const rowsA = [];
for (const cls of classes.filter(c => !c.startsWith('legal-'))) {
  const ms = all.filter(m => m.cls === cls);
  const r = ms.filter(m => !m.equivalent);
  rowsA.push([
    cls,
    r.length,
    ms.length - r.length,
    ...RULES.map(rule =>
      r.length
        ? `${pct(r.filter(m => missed(m, rule, 'today')).length / r.length)} / ${pct(r.filter(m => missed(m, rule, 'large')).length / r.length)}`
        : '—',
    ),
  ]);
}
rowsA.push([
  '**all**',
  real.length,
  all.filter(m => !legal(m) && m.equivalent).length,
  ...RULES.map(
    rule =>
      `${pct(real.filter(m => missed(m, rule, 'today')).length / real.length)} / ${pct(real.filter(m => missed(m, rule, 'large')).length / real.length)}`,
  ),
]);
table(['class', 'mutants', 'equivalent', ...RULES], rowsA);

lines.push('## The surviving mutants (scale 1, large set, any rule)', '');
const survivors = real.filter(m => RULES.some(rule => missed(m, rule, 'large')));
table(
  ['program', 'class', 'site', ...RULES.map(r => r + ' (killing cases today, large)')],
  survivors.map(m => [
    m.program,
    m.cls,
    m.site,
    ...RULES.map(rule => `${killers(m, rule, 'today')}/${m.rules[rule].today.margins.length}, ${killers(m, rule, 'large')}/${m.rules[rule].large.margins.length}`),
  ]),
);
lines.push('## The equivalent mutants (excluded from miss rates)', '');
table(
  ['program', 'class', 'site', 'accepted by'],
  all
    .filter(m => !legal(m) && m.equivalent)
    .map(m => [m.program, m.cls, m.site, RULES.filter(rule => missed(m, rule, 'large')).join(', ') || 'none']),
);

lines.push('## B. Miss rate against the number of cases (scale 1)', '');
lines.push(
  'k cases drawn uniformly without replacement from each program\'s large set; the expected share of non-equivalent mutants with no killing case among them (coverage not required). For reference, today\'s set has ' +
    [...new Set(all.map(m => `${m.program} ${m.rules.fixed.today.margins.length}`))].join(', ') +
    ' decided cases (fixed rule).',
  '',
);
const ks = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
table(
  ['rule', ...ks.map(k => 'k=' + k)],
  RULES.map(rule => [
    rule,
    ...ks.map(k => {
      let sum = 0;
      for (const m of real) {
        const ms = m.rules[rule].large.margins;
        sum += survive(ms.length, killers(m, rule, 'large'), k);
      }
      return pct(sum / real.length);
    }),
  ]),
);
lines.push('Per class, where any rule misses at k = 8:', '');
const rowsB = [];
for (const cls of classes.filter(c => !c.startsWith('legal-'))) {
  const r = real.filter(m => m.cls === cls);
  if (!r.length) continue;
  const at = (rule, k) => r.reduce((s, m) => s + survive(m.rules[rule].large.margins.length, killers(m, rule, 'large'), k), 0) / r.length;
  if (RULES.every(rule => at(rule, 8) === 0)) continue;
  rowsB.push([cls, r.length, ...RULES.map(rule => [1, 8, 32, 512].map(k => pct(at(rule, k))).join(' · '))]);
}
table(['class', 'mutants', ...RULES.map(r => r + ' (k = 1 · 8 · 32 · 512)')], rowsB);

lines.push('## C. Miss rate and false rejections against the tolerance scale (large set)', '');
lines.push(
  'A rule scaled by s accepts a case iff its margin ≤ s. Miss = non-equivalent mutants accepted; false rejections = legal mutants of the reassociation the bound covers (`legal-split`, `legal-permuted-axes`, `legal-commuted`) rejected; `legal-reassociated-op` (outside the bound\'s domain, design note §4.4) is counted separately.',
  '',
);
const scales = [1e-3, 1e-2, 0.1, 0.5, 1, 2, 10, 100, 1e3, 1e4];
const covered = all.filter(m => legal(m) && m.cls !== 'legal-reassociated-op');
const outside = all.filter(m => m.cls === 'legal-reassociated-op');
for (const rule of RULES)
  table(
    [rule, ...scales.map(s => 's=' + s)],
    [
      ['miss', ...scales.map(s => pct(real.filter(m => missed(m, rule, 'large', s)).length / real.length))],
      ['false rej. (covered)', ...scales.map(s => covered.filter(m => !missed(m, rule, 'large', s)).length + '/' + covered.length)],
      ['rej. reassociated-op', ...scales.map(s => outside.filter(m => !missed(m, rule, 'large', s)).length + '/' + outside.length)],
    ],
  );

lines.push('## D. Legal mutants (must be accepted)', '');
const maxMargin = (m, rule, set) => Math.max(0, ...m.rules[rule][set].margins.map(num));
table(
  ['program', 'class', 'site', ...RULES.map(r => r + ' (largest margin today, large)')],
  all
    .filter(legal)
    .map(m => [
      m.program,
      m.cls,
      m.site,
      ...RULES.map(rule => `${maxMargin(m, rule, 'today').toPrecision(3)}, ${maxMargin(m, rule, 'large').toPrecision(3)}`),
    ]),
);
const out = resolve(here, '../various/04-mutant-tables.md');
writeFileSync(out, lines.join('\n'));
console.log(lines.slice(0, 40).join('\n'));
console.log('wrote', out);
