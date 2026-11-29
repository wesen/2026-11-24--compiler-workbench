#!/usr/bin/env node
// IRWB-105 probe 01, against the base build (p2w2-base): the chain facts the design note relies on.
//   (a) J1 on the chain: the certificate's premises include the range facts (div-checks), in both modes;
//   (b) a refused sampled selection: Outcome.refused, the refusing obligation's evidence method and its failing part
//       (the name today's StepRejected gives the check), and the candidate the outcome carries;
//   (c) the id of the spanning end-to-end check's obligation.
//   node 01-probe-assumptions.mjs   (after npm run build)
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
await (await imp('tools/node-vendor.mjs')).installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run } = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');
const { plants } = await import(pathToFileURL(resolve(root, 'tests/typed/backend-steps-plants.mjs')).href);
const blocksOf = id => Program.fromProject(projectSource(id, projectFiles(id))).artifact();

for (const mode of ['stepwise', 'fused']) {
  const o = await run(B.backendChain({ selection: 'symbolic', endToEnd: true }), blocksOf('div-checks'), {
    manager: new AnalysisManager(),
    mode,
  });
  const p = o.certificate.evidence.premises;
  console.log(`(a) ${mode} ${o.status}: premises ${p.length}, ranges ${p.filter(x => x.startsWith('fact:ranges(')).length}`);
  console.log(`    obligations ${o.obligations.map(x => x.id).join(', ')}`);
}
const src = projectSource('regalloc-lab', projectFiles('regalloc-lab'));
const blocks = Program.fromProject(src).artifact();
const plant = plants(B).find(x => x.id === 'select-wrong-opcode');
const { fns } = plant.fns();
const o = await run(B.backendChain({ fns, check: { inputs: src.meta?.inputs } }), blocks, {
  manager: new AnalysisManager(),
});
const ob = o.obligations.findLast(x => x.id === o.refused.id);
console.log(`(b) ${o.status} refused ${JSON.stringify(o.refused)} method ${ob.check.method}`);
console.log(`    failing parts ${ob.check.parts.filter(x => x.verdict !== 'holds').map(x => x.claim).join(', ')}`);
console.log(`    candidate ${o.candidate?.id} stage ${o.candidate?.value?.stage}; chain ${o.certificate.chain.length}`);
console.log(`    error.evidence ${JSON.stringify(o.error.evidence).slice(0, 120)}`);
