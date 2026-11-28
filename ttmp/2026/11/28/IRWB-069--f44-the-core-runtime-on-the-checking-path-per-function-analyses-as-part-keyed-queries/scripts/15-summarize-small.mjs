// IRWB-069: per-project medians and minima of 05-corpus-compile-time.mjs output run with many rounds on a few
// small projects (the first two rounds are warm-up and are dropped).   node 15-summarize-small.mjs FILE.jsonl
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .filter(l => l.startsWith('{"round"'))
  .map(l => JSON.parse(l))
  .filter(r => r.round > 1);
const median = xs => [...xs].sort((a, b) => a - b)[(xs.length - 1) >> 1];
console.log('| Project | Functions | Pipeline | base CPU ms median (min) | new CPU ms median (min) | new / base median | new / base min |');
console.log('|---|---:|---|---:|---:|---:|---:|');
const ratios = [];
for (const id of [...new Set(rows.map(r => r.id))])
  for (const pipe of ['O2', 'speed']) {
    const of = build => rows.filter(r => r.id === id && r.pipe === pipe && r.build === build).map(r => r.cpu);
    const b = of('base'),
      n = of('new');
    ratios.push(Math.min(...n) / Math.min(...b));
    console.log(
      `| ${id} | ${rows.find(r => r.id === id).functions} | ${pipe} | ${median(b).toFixed(1)} (${Math.min(...b).toFixed(1)}) | ${median(n).toFixed(1)} (${Math.min(...n).toFixed(1)}) | ${(median(n) / median(b)).toFixed(3)} | ${(Math.min(...n) / Math.min(...b)).toFixed(3)} |`,
    );
  }
console.log(`\nmedian of the minimum ratios: ${median(ratios).toFixed(3)} (${ratios.length} project-pipelines, ${new Set(rows.map(r => r.round)).size} rounds each)`);
