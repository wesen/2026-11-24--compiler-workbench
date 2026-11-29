// IRWB-099: the baselines script's informational timing (inline on attention, 50 applications) for two builds,
// interleaved, to tell runner overhead from machine load. Usage: node 07-inline-timing.mjs <repoA> <repoB> [rounds]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [a, b, rounds = '15'] = process.argv.slice(2);
async function load(root) {
  const imp = p => import(pathToFileURL(resolve(root, p)).href);
  const T = await imp('dist/tensor/index.js');
  const { applyTransformationSync } = await imp('dist/framework/passes/index.js');
  const { inlinePass } = await imp('dist/tensor/passes.js');
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor/attention/main.tix'), 'utf8'));
  const unchecked = { ...inlinePass, obligations: { ...inlinePass.obligations, ensures: [{ id: 'gate', check: () => ({ ok: true }) }] } };
  return () => { const t0 = performance.now(); for (let i = 0; i < 50; i++) applyTransformationSync(unchecked, p.current); return (performance.now() - t0) / 50; };
}
const fa = await load(a), fb = await load(b);
for (let i = 0; i < 5; i++) { fa(); fb(); }
const ra = [], rb = [];
for (let i = 0; i < +rounds; i++) { if (i % 2) { rb.push(fb()); ra.push(fa()); } else { ra.push(fa()); rb.push(fb()); } }
const med = xs => [...xs].sort((x, y) => x - y)[xs.length >> 1];
console.log(`A ${a}: median ${med(ra).toFixed(3)} ms`);
console.log(`B ${b}: median ${med(rb).toFixed(3)} ms`);
console.log(`B/A ${(med(rb) / med(ra)).toFixed(3)}`);
