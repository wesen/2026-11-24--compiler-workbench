// IRWB-081-A: the cost table from probe 03's JSON. Per project the medians of each pair and their ratio; over the
// corpus the ratio of the summed medians (dominated by the large projects) and the geometric mean of the ratios
// (every project weighted alike).
//   node ttmp/2026/11/28/IRWB-081-A--*/scripts/05-cost-table.mjs .../various/03-cost.json
import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
// `cpu` as the third argument reads the CPU-time medians in place of wall time
const key = process.argv[3] === 'cpu' ? 'cpu' : 'median';
const all = [
  ['stepped', 'stepwise', 'stepwise / lowerImageStepped (same checks)'],
  ['validatedSymbolic', 'fusedSymbolicE2E', "fused / lowerImageValidated, both symbolic selection + end to end (same checks)"],
  ['validated', 'fused', 'fused (mach-agrees, no end to end) / lowerImageValidated (default)'],
  ['validated', 'fusedE2E', 'fused + end to end / lowerImageValidated (default)'],
];
const ids = Object.keys(data.projects);
const pairs = all.filter(([a, b]) => a in data.projects[ids[0]] && b in data.projects[ids[0]]);
console.log(`rounds: ${data.rounds}, ${data.node}, ${ids.length} projects, medians of ${key === 'cpu' ? 'CPU' : 'wall'} time\n`);
console.log('| project | ' + pairs.map(([a, b]) => `${a} | ${b} | ratio`).join(' | ') + ' |');
console.log('|---|' + pairs.map(() => '---:|---:|---:').join('|') + '|');
const sums = pairs.map(() => [0, 0]), logs = pairs.map(() => 0);
for (const id of ids) {
  const p = data.projects[id];
  const cells = pairs.map(([a, b], i) => {
    const x = p[a][key], y = p[b][key];
    sums[i][0] += x;
    sums[i][1] += y;
    logs[i] += Math.log(y / x);
    return `${x.toFixed(1)} | ${y.toFixed(1)} | ${(y / x).toFixed(3)}`;
  });
  console.log(`| ${id} | ${cells.join(' | ')} |`);
}
console.log(`| **sum of medians** | ${sums.map(([x, y]) => `${x.toFixed(0)} | ${y.toFixed(0)} | **${(y / x).toFixed(3)}**`).join(' | ')} |`);
console.log(`| **geometric mean of ratios** | ${logs.map(l => `| | **${Math.exp(l / ids.length).toFixed(3)}**`).join(' | ')} |`);
console.log();
pairs.forEach(([, , what], i) => console.log(`- ${what}: sum ${(sums[i][1] / sums[i][0]).toFixed(3)}, geomean ${Math.exp(logs[i] / ids.length).toFixed(3)}`));
