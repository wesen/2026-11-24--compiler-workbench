#!/usr/bin/env node
// IRWB-099 probe 02: what the spike's chain (framework/strategy/chain.ts) checks for a Typed pass, against the
// runner as Program.apply uses it, at p2-base.
//   node 02-chain-drops-obligations.mjs [project=start-here]
// For each pass of O2 that changes the program (applied in order, the program advancing as Program.pipeline does):
//   runner: applyOutcome(pass, cur, { manager, ensures: [optimizationContract], inputs: { origin } }), with every
//           analysis the pass claims to preserve computed on `cur` first (so the preservation claims run);
//   chain:  runSync(step(pass), cur, { manager, origin }) on a fresh manager with the same analyses computed.
// Prints the claims each one's evidence is made of. Expected from the code: the chain has neither the meaning
// contract (Typed passes have no ensures of their own, chain.ts:87 reads only t.obligations.ensures) nor the
// preservation claims (chain.ts make() runs the runner with `pending`, which skips them; no chain code runs them).
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { applyOutcome } = await imp('dist/framework/passes/index.js');
const { runSync, step } = await imp('dist/framework/strategy/index.js');
const { projectSource, ingestProject } = await imp('dist/typed/project.js');
const { PASSES, PIPELINES, optimizationContract } = await imp('dist/typed/passes.js');

const id = process.argv[2] ?? 'start-here';
const p = projectSource(id, projectFiles(id));
const r0 = ingestProject(p);
const contract = optimizationContract({ inputs: p.meta.inputs ?? {}, count: 40, seed: 7 });
const claims = e => (e.parts ?? [e]).map(x => `${x.claim}:${x.verdict}/${x.strength}`);
let cur = r0;
for (const name of PIPELINES.O2) {
  const pass = PASSES[name];
  const prime = async m => {
    for (const def of pass.obligations.preserves) await m.analyse(def, cur);
    return m;
  };
  const o = await applyOutcome(pass, cur, { manager: await prime(new AnalysisManager()), ensures: [contract], inputs: { origin: r0 } });
  if (!('result' in o) || !o.result.changed) continue;
  const c = runSync(step(pass), cur, { manager: await prime(new AnalysisManager()), origin: r0 });
  console.log(`${name.padEnd(9)} preserves [${pass.obligations.preserves.map(d => d.id).join(', ')}]`);
  console.log(`  runner ${o.status.padEnd(9)} ${claims(o.evidence).join('  ')}`);
  console.log(`  chain  ${c.status.padEnd(9)} ${claims(c.certificate.evidence.parts?.[0] ?? c.certificate.evidence).join('  ')}`);
  console.log(`  same artifact: ${c.artifact.revision === o.result.artifact.revision}`);
  cur = o.result.artifact;
}
