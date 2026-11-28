// IRWB-069: the heap a program handle retains after a pipeline (its manager's records, and in this build the
// manager's query runtime), one build per process.
//   node --expose-gc 12-retained-heap.mjs <dist> [project=chess-search] [pipeline=O2]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [dist = 'dist', project = 'chess-search', pipe = 'O2'] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
await installVendor();
const { setVendor } = await load(`${dist}/typed/vendor.js`);
setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const { Program } = await load(`${dist}/typed/program.js`);
const { projectSource } = await load(`${dist}/typed/project.js`);
const heap = () => {
  globalThis.gc();
  globalThis.gc();
  return process.memoryUsage().heapUsed / 2 ** 20;
};
const p = Program.fromProject(projectSource(project, projectFiles(project)));
const before = heap();
await p.pipeline(pipe);
const after = heap();
const snapshot = p.manager.snapshot();
const queries = p.manager.queries?.snapshot();
console.log(
  JSON.stringify({
    dist,
    project,
    pipe,
    revisions: p.revisions.length,
    heapBeforeMiB: +before.toFixed(1),
    heapAfterMiB: +after.toFixed(1),
    retainedMiB: +(after - before).toFixed(1),
    analysisRecords: snapshot.analyses.length,
    events: snapshot.events.length,
    ...(queries
      ? { runtimeRuns: queries.runs.length, runtimeInvocations: queries.invocations.length, runtimeArtifacts: queries.artifacts.length }
      : {}),
  }),
);
