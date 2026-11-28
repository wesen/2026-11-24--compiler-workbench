// IRWB-069: summary of 18-corpus-totals.sh output.   node 19-summarize-totals.mjs various/13-corpus-totals.jsonl
// Per series: each round's whole-process CPU seconds per build and their ratio; then the mean, median, minimum
// and range per build, the ratio of the medians and of the minima, and in how many rounds the new build was faster.
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .filter(l => l.startsWith('{') && l.endsWith('}'))
  .map(l => JSON.parse(l))
  .filter(r => r.cpuMs !== undefined); // the totals lines; the per-compile lines of script 16 are in the file too
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
for (const series of [...new Set(rows.map(r => r.series))]) {
  const rounds = [...new Set(rows.filter(r => r.series === series).map(r => r.round))];
  const of = build => rounds.map(round => rows.find(r => r.series === series && r.round === round && r.build === build)?.cpuMs / 1000);
  const b = of('base'),
    n = of('new');
  console.log(`\n${series}: whole-process CPU seconds (O2 and speed of every project in the series)`);
  console.log('| Round | first | base | new | new / base |');
  console.log('|---:|---|---:|---:|---:|');
  rounds.forEach((round, i) =>
    console.log(`| ${round + 1} | ${round % 2 ? 'new' : 'base'} | ${b[i].toFixed(2)} | ${n[i].toFixed(2)} | ${(n[i] / b[i]).toFixed(3)} |`),
  );
  const line = (label, xs) =>
    `| ${label} | ${mean(xs).toFixed(2)} | ${median(xs).toFixed(2)} | ${Math.min(...xs).toFixed(2)} | ${Math.max(...xs).toFixed(2)} |`;
  console.log('\n| Build | mean | median | min | max |');
  console.log('|---|---:|---:|---:|---:|');
  console.log(line('base', b));
  console.log(line('new', n));
  const ratios = n.map((x, i) => x / b[i]);
  console.log(
    `\nnew / base: of the medians ${(median(n) / median(b)).toFixed(3)}, of the minima ${(Math.min(...n) / Math.min(...b)).toFixed(3)}, of the means ${(mean(n) / mean(b)).toFixed(3)}; paired ratios from ${Math.min(...ratios).toFixed(3)} to ${Math.max(...ratios).toFixed(3)}; the new build used less CPU in ${ratios.filter(x => x < 1).length} of ${ratios.length} rounds.`,
  );
  console.log(
    `base's own run-to-run spread: (max − min) / median = ${((Math.max(...b) - Math.min(...b)) / median(b)).toFixed(3)}; the new build's: ${((Math.max(...n) - Math.min(...n)) / median(n)).toFixed(3)}.`,
  );
}
