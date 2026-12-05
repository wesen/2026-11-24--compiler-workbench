// IRWB-069: summary of 05-corpus-compile-time.mjs output.   node 10-summarize-compile-time.mjs FILE.jsonl
// Per pipeline: the corpus total per round and build (CPU and wall seconds) and new / base; the same without the
// largest project; and the per-project ratios (median over rounds of new CPU / base CPU, paired by round).
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .filter(l => l.startsWith('{"round"'))
  .map(l => JSON.parse(l));
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const rounds = [...new Set(rows.map(r => r.round))];
// only rounds in which every project was measured by both builds
const complete = rounds.filter(round => {
  const n = rows.filter(r => r.round === round).length;
  return n === rows.filter(r => r.round === rounds[0]).length;
});
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
for (const pipe of ['O2', 'speed']) {
  const of = (round, build, skip) =>
    rows.filter(r => r.pipe === pipe && r.round === round && r.build === build && r.id !== skip);
  const largest = [...rows.filter(r => r.pipe === pipe)].sort((a, b) => b.cpu - a.cpu)[0].id;
  for (const [label, skip] of [
    ['corpus', undefined],
    [`corpus without ${largest}`, largest],
  ]) {
    console.log(`\n${pipe}, ${label} (${of(complete[0], 'base', skip).length} projects)`);
    console.log('| Round | base CPU s | new CPU s | new / base (CPU) | base wall s | new wall s | new / base (wall) |');
    console.log('|---:|---:|---:|---:|---:|---:|---:|');
    for (const round of complete) {
      const b = of(round, 'base', skip),
        n = of(round, 'new', skip);
      const bc = sum(b, r => r.cpu) / 1000,
        nc = sum(n, r => r.cpu) / 1000,
        bw = sum(b, r => r.ms) / 1000,
        nw = sum(n, r => r.ms) / 1000;
      console.log(
        `| ${round + 1} | ${bc.toFixed(1)} | ${nc.toFixed(1)} | ${(nc / bc).toFixed(3)} | ${bw.toFixed(1)} | ${nw.toFixed(1)} | ${(nw / bw).toFixed(3)} |`,
      );
    }
  }
  const ids = [...new Set(rows.map(r => r.id))];
  const ratios = ids.map(id => {
    const per = complete.map(round => {
      const get = build => rows.find(r => r.pipe === pipe && r.round === round && r.build === build && r.id === id);
      return get('new').cpu / get('base').cpu;
    });
    const base = median(complete.map(round => rows.find(r => r.pipe === pipe && r.round === round && r.build === 'base' && r.id === id).cpu));
    return { id, ratio: median(per), base, functions: rows.find(r => r.id === id).functions };
  });
  const rs = ratios.map(r => r.ratio).sort((a, b) => a - b);
  console.log(
    `\n${pipe}: per-project new / base CPU (median of ${complete.length} rounds): median ${median(rs).toFixed(3)}, min ${rs[0].toFixed(3)}, max ${rs.at(-1).toFixed(3)}; ${rs.filter(x => x < 1).length} of ${rs.length} below 1`,
  );
  console.log('| Project | Functions | base CPU ms | new / base |');
  console.log('|---|---:|---:|---:|');
  for (const r of [...ratios].sort((a, b) => b.base - a.base).slice(0, 8))
    console.log(`| ${r.id} | ${r.functions} | ${r.base.toFixed(0)} | ${r.ratio.toFixed(3)} |`);
}
