// IRWB-069: medians of 01-e1-irwb066-original.mjs output (its "today" arm is the default path of the build in
// dist/, its "runtime" arm IRWB-066's prototype).   node 22-summarize-irwb066.mjs FILE.jsonl
import { readFileSync } from 'node:fs';
const lines = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .filter(Boolean)
  .map(l => JSON.parse(l));
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const groups = [];
for (const l of lines)
  if (l.id) groups.push({ id: l.id, functions: l.functions, today: [], runtime: [] });
  else {
    groups.at(-1).today.push(l.todayMs);
    groups.at(-1).runtime.push(l.runtimeMs);
  }
console.log('| Program | Functions | Edits | default path, wall ms | IRWB-066 prototype, wall ms | prototype / default |');
console.log('|---|---:|---:|---:|---:|---:|');
for (const g of groups)
  console.log(
    `| ${g.id} | ${g.functions} | ${g.today.length} | ${median(g.today).toFixed(1)} | ${median(g.runtime).toFixed(1)} | ${(median(g.runtime) / median(g.today)).toFixed(3)} |`,
  );
