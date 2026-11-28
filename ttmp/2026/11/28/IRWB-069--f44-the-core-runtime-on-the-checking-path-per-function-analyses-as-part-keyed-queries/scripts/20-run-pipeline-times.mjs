// IRWB-069 probe (diary step 9): how long `runPipeline` takes per project and pipeline with a fresh manager, to
// choose projects for tests/typed/analyses-by-part.test.mjs (chess-search under O1 took 39.6 s on the loaded machine).
//   node 20-run-pipeline-times.mjs
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
await installVendor();
const { projectSource, ingestProject, runPipeline } = await load('dist/typed/project.js');
const { AnalysisManager } = await load('dist/framework/contracts/index.js');
for (const [id, pipes] of [
  ['blend', ['O2', 'speed']],
  ['call-chain', ['O2', 'speed']],
  ['bytecode-vm', ['O2', 'speed']],
  ['regex-nfa', ['O2', 'speed']],
  ['chess-search', ['O1']],
])
  for (const pipe of pipes) {
    const p = projectSource(id, projectFiles(id)),
      r0 = ingestProject(p);
    const t = performance.now();
    const run = await runPipeline(r0, pipe, { manager: new AnalysisManager(), inputs: p.meta.inputs });
    console.log(id, pipe, (performance.now() - t).toFixed(0), 'ms,', run.steps.filter(s => s.changed).length, 'revisions');
  }
