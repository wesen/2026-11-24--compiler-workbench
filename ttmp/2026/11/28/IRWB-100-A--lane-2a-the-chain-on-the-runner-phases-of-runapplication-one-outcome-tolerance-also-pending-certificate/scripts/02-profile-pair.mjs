#!/usr/bin/env node
// IRWB-100-A probe 02: one project's fused chain against lowerImageValidated (probe 01's pairing), for profiling.
//   node --cpu-prof --cpu-prof-dir=<dir> 02-profile-pair.mjs [project=chess-search] [which=fused|validated|both] [n=1]
// Prints the CPU ms of each run. Run under --cpu-prof to attribute the time.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run } = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');
const [id = 'chess-search', which = 'both', n = '1'] = process.argv.slice(2);
const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
const configs = {
  validated: () => B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager(), selection: 'symbolic' }),
  fused: () =>
    run(B.backendChain({ selection: 'symbolic', endToEnd: true }), blocks, { manager: new AnalysisManager(), mode: 'fused' }),
};
const cpu = async f => {
  const c0 = process.cpuUsage();
  const out = await f();
  const c = process.cpuUsage(c0);
  return [(c.user + c.system) / 1000, out];
};
for (let i = 0; i < Number(n); i++)
  for (const k of which === 'both' ? ['validated', 'fused'] : [which]) {
    const [ms, out] = await cpu(configs[k]);
    console.log(`${id} ${k} ${ms.toFixed(0)} ms ${out.status ?? 'accepted'}`);
  }
