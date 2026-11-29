#!/usr/bin/env node
// IRWB-099 probe 05: the planted coalescing bug (tests/typed/backend-steps-plants.mjs, 'coalesce-interfering')
// under today's lowerImageStepped and under the spike's term, which wraps coalescing in attemptStep.
//   node 05-coalesce-plant.mjs
// Expected from the code: lowerImageStepped applies coalescing whenever a function chose it and throws
// StepRejected('rv32.coalesce') when its check fails (steps.ts:1247-1248); the term's attemptStep(coalesce)
// (typed/backend/chain.ts:92) tolerates a rejection stepwise (chain.ts:357-360) and goes on without it, and fused
// rejects the whole run (chain.ts:362-363). The image differs from today's, or the run is accepted where today's
// is rejected.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { plants } = await imp('tests/typed/backend-steps-plants.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run } = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');

const plant = plants(B).find(p => p.step === 'rv32.coalesce');
for (const id of ['regalloc-lab', 'bytecode-vm', 'sha-chacha', 'lz-roundtrip']) {
  const src = projectSource(id, projectFiles(id));
  const blocks = Program.fromProject(src).artifact();
  const check = { inputs: src.meta?.inputs };
  const today = plant.fns();
  const stepped = await B.lowerImageStepped(blocks, plant.options, { manager: new AnalysisManager(), check, fns: today.fns }).then(
    r => `accepted ${r.image.revision.slice(0, 8)}`,
    e => `${e.name} at ${e.step}`,
  );
  if (!today.hit.at) {
    console.log(`${id}: the plant did not strike`);
    continue;
  }
  const line = [`${id}: lowerImageStepped ${stepped}`];
  for (const mode of ['stepwise', 'fused']) {
    const { fns } = plant.fns();
    const o = await run(B.backendChain({ options: plant.options, fns, check }), blocks, { manager: new AnalysisManager(), mode });
    line.push(`${mode} ${o.status}${o.artifact ? ' ' + o.artifact.revision.slice(0, 8) : ''} [${o.certificate.steps.map(s => `${s.id.slice(5)}:${s.status}`).join(' ')}]`);
  }
  console.log(line.join('\n    '));
}
