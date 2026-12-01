// IRWB-140 script 03: compare probe 01's before and after outputs field by field (W3 must keep every physical
// module, relation and evidence strength; it may change only the steps' deciders and the choices).
// Usage: node 03-compare-certificates.mjs before.txt after.txt
import { readFileSync } from 'node:fs';
const read = f => readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const [before, after] = [read(process.argv[2]), read(process.argv[3])];
if (before.length !== after.length) throw Error(`${before.length} vs ${after.length} lines`);
before.forEach((b, i) => {
  const a = after[i];
  const differs = Object.keys(b).filter(k => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  console.log(`${b.project} ${b.cost}: ${differs.length ? 'differs in ' + differs.join(', ') : 'identical'}`);
  for (const k of differs.filter(k => k === 'steps' || k === 'choices'))
    console.log(`  ${k}\n    before ${JSON.stringify(b[k])}\n    after  ${JSON.stringify(a[k])}`);
});
