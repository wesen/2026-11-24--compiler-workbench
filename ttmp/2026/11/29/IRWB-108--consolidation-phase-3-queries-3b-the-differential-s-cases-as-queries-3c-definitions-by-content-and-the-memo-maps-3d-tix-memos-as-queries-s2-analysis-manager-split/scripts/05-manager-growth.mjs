// IRWB-108 probe 05: what a refused contract costs the runner today, and what a long-lived manager holds.
// check/application.ts contractSteps finds a rejected execution with `manager.snapshot().executions.find(...)`; the
// snapshot copies every analysis, fact, execution and event the manager has kept. This probe runs O2 on a corpus
// project (one manager, as Program keeps it), then times manager.snapshot() and counts what it holds, and repeats
// after a second and third pipeline run. Read-only, against dist/.
//   node 05-manager-growth.mjs [project]
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const [id = 'chess-search'] = process.argv.slice(2);

const p = Program.fromProject(projectSource(id, projectFiles(id)));
for (const pipe of ['O2', 'speed', 'O2']) {
  await p.pipeline(pipe);
  const t0 = performance.now();
  const s = p.manager.snapshot();
  const ms = performance.now() - t0;
  const runtime = p.manager.queries.snapshot();
  console.log(`${id} after ${pipe}: snapshot ${ms.toFixed(1)} ms; analyses ${s.analyses.length}, facts ${s.facts.length}, executions ${s.executions.length}, events ${s.events.length}; query runtime: runs ${runtime.runs.length}, invocations ${runtime.invocations.length}, artifacts ${runtime.artifacts.length}`);
}
