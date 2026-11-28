// IRWB-069 probe: one build compiling one project under one pipeline, repeated, for --cpu-prof, or without it to
// see each compile's time in a process of its own (step 16: sha-chacha O2, six compiles, three processes per build).
//   node --cpu-prof --cpu-prof-dir=DIR 13-profile-pipeline.mjs <dist> [project=bytecode-vm] [pipeline=speed] [times=5]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [dist = 'dist', project = 'bytecode-vm', pipe = 'speed', times = '5'] = process.argv.slice(2);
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
const cpu0 = process.cpuUsage(),
  each = [];
for (let i = 0; i < +times; i++) {
  const p = Program.fromProject(projectSource(project, projectFiles(project)));
  const c = process.cpuUsage(),
    t = performance.now();
  await p.pipeline(pipe);
  const u = process.cpuUsage(c);
  each.push(`${((u.user + u.system) / 1000).toFixed(0)}/${(performance.now() - t).toFixed(0)}`);
}
const used = process.cpuUsage(cpu0);
console.log(
  JSON.stringify({
    dist,
    project,
    pipe,
    cpuMsEach: +((used.user + used.system) / 1000 / +times).toFixed(1),
    // CPU/wall ms of each compile in order (the first one in a process includes the compiler's warm-up)
    ...(+times <= 12 ? { each } : {}),
  }),
);
