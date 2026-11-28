// IRWB-069: medians of 06-e1-real-path.mjs output (JSON lines on stdin or in the files given).
//   node 07-summarize-e1.mjs various/03-e1-real-path-*.jsonl
// Per program size and arm: E1's cost per edit (three analyses + meaning check), its parts, and the three dataflow
// analyses, as wall and CPU milliseconds (median, with the minimum and maximum of the E1 cost).
import { readFileSync } from 'node:fs';
const lines = (process.argv.length > 2 ? process.argv.slice(2) : ['/dev/stdin'])
  .flatMap(f => readFileSync(f, 'utf8').split('\n'))
  .filter(l => l.startsWith('{'))
  .map(l => JSON.parse(l));
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const groups = new Map();
let current;
for (const l of lines) {
  if (l.id) {
    const key = `${l.id}/${l.functions}`;
    if (!groups.has(key)) groups.set(key, { id: l.id, functions: l.functions, edits: [] });
    current = groups.get(key);
  } else current.edits.push(l);
}
const r = x => x.toFixed(1);
console.log(
  '| Program | Functions | Edits | Arm | E1 wall (min–max) | E1 CPU (min–max) | 3 analyses CPU | meaning CPU | 3 dataflow CPU | six + meaning CPU |',
);
console.log('|---|---:|---:|---|---:|---:|---:|---:|---:|---:|');
for (const g of groups.values()) {
  const stat = {};
  for (const arm of ['base', 'new']) {
    const e = g.edits.map(x => x[arm]);
    const wall = e.map(x => x.a3Ms + x.meaningMs),
      cpu = e.map(x => x.a3Cpu + x.meaningCpu);
    stat[arm] = { cpu: median(cpu), all: median(e.map(x => x.a3Cpu + x.meaningCpu + x.dfCpu)) };
    console.log(
      `| ${g.id} | ${g.functions} | ${e.length} | ${arm} | ${r(median(wall))} (${r(Math.min(...wall))}–${r(Math.max(...wall))}) | ${r(median(cpu))} (${r(Math.min(...cpu))}–${r(Math.max(...cpu))}) | ${r(median(e.map(x => x.a3Cpu)))} | ${r(median(e.map(x => x.meaningCpu)))} | ${r(median(e.map(x => x.dfCpu)))} | ${r(stat[arm].all)} |`,
    );
  }
  console.log(
    `| ${g.id} | ${g.functions} | | new / base | | ${(stat.new.cpu / stat.base.cpu).toFixed(3)} | | | | ${(stat.new.all / stat.base.all).toFixed(3)} |`,
  );
}
