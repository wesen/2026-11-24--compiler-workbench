// IRWB-069: the functions with the most self time in the newest .cpuprofile of a directory.
// Usage: node 04-top-self-time.mjs DIR [rows=22]
import { readFileSync, readdirSync, statSync } from 'node:fs';
const [dir, rows = '22'] = process.argv.slice(2);
const file = readdirSync(dir)
  .map(x => `${dir}/${x}`)
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
const p = JSON.parse(readFileSync(file, 'utf8'));
const self = new Map(),
  byId = new Map(p.nodes.map(n => [n.id, n]));
p.samples.forEach((id, i) => {
  const f = byId.get(id).callFrame;
  const k = `${f.functionName} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber}`;
  self.set(k, (self.get(k) ?? 0) + p.timeDeltas[i]);
});
const total = [...self.values()].reduce((a, b) => a + b, 0);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, +rows))
  console.log(`${((v / total) * 100).toFixed(1)}% ${k}`);
// With a third argument NAME: the call paths (four frames up) that lead to self time in function NAME.
const name = process.argv[4];
if (name) {
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const paths = new Map();
  p.samples.forEach((id, i) => {
    if (byId.get(id).callFrame.functionName !== name) return;
    const frames = [];
    for (let at = parent.get(id); at !== undefined && frames.length < 5; at = parent.get(at)) {
      const f = byId.get(at).callFrame;
      frames.push(`${f.functionName}:${f.lineNumber}`);
    }
    const k = frames.join(' < ');
    paths.set(k, (paths.get(k) ?? 0) + p.timeDeltas[i]);
  });
  console.log(`-- callers of ${name}`);
  for (const [k, v] of [...paths].sort((a, b) => b[1] - a[1]).slice(0, 8))
    console.log(`${((v / total) * 100).toFixed(1)}% ${k}`);
}
// With `--under NAME` as the third and fourth arguments: total time of samples that have NAME on their stack, and
// the self-time ranking restricted to them.
if (process.argv[4] === '--under') {
  const under = process.argv[5];
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const has = new Map();
  const onStack = id => {
    if (has.has(id)) return has.get(id);
    const n = byId.get(id);
    const v = n.callFrame.functionName === under || (parent.has(id) && onStack(parent.get(id)));
    has.set(id, v);
    return v;
  };
  const selfUnder = new Map();
  let sum = 0;
  p.samples.forEach((id, i) => {
    if (!onStack(id)) return;
    const f = byId.get(id).callFrame;
    const k = `${f.functionName} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber}`;
    selfUnder.set(k, (selfUnder.get(k) ?? 0) + p.timeDeltas[i]);
    sum += p.timeDeltas[i];
  });
  console.log(`-- under ${under}: ${((sum / total) * 100).toFixed(1)}% of the profile (${(sum / 1000).toFixed(0)} ms)`);
  for (const [k, v] of [...selfUnder].sort((a, b) => b[1] - a[1]).slice(0, +rows || 14))
    console.log(`${((v / total) * 100).toFixed(1)}% ${k}`);
}
// With `--callers NAME ANCESTOR`: self time of NAME by its nearest ancestor that is not NAME, for samples under
// ANCESTOR.
if (process.argv[4] === '--callers') {
  // further arguments: function names to look through (e.g. `immutable` when NAME is its inner `build`)
  const [name, ancestor, ...through] = process.argv.slice(5);
  const skip = new Set(through);
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const by = new Map();
  p.samples.forEach((id, i) => {
    if (byId.get(id).callFrame.functionName !== name) return;
    let at = id,
      caller,
      under = false;
    while (parent.has(at)) {
      at = parent.get(at);
      const f = byId.get(at).callFrame;
      if (!caller && f.functionName !== name && !skip.has(f.functionName)) caller = `${f.functionName} ${f.url.split('/').slice(-1)[0]}:${f.lineNumber}`;
      if (f.functionName === ancestor) under = true;
    }
    if (under) by.set(caller, (by.get(caller) ?? 0) + p.timeDeltas[i]);
  });
  console.log(`-- ${name} under ${ancestor}, by caller`);
  for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`${(v / 1000).toFixed(1)} ms ${k}`);
}
