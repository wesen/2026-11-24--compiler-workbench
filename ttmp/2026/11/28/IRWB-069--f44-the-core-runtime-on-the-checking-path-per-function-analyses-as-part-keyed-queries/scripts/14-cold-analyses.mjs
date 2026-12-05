// IRWB-069 probe: the six analyses computed from nothing (a fresh manager each time), where the part queries can
// reuse nothing: the fixed cost of answering through the runtime, base build against this build, interleaved.
//   node 14-cold-analyses.mjs [project=orders] [times=200]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [project = 'orders', times = '200'] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
await installVendor();
const builds = {};
for (const [name, dist] of [
  ['base', 'out/base/dist'],
  ['new', 'dist'],
]) {
  const { setVendor } = await load(`${dist}/typed/vendor.js`);
  setVendor({ typedTape: globalThis.typedTape, typedWasm: globalThis.typedWasm, typedRv32Interp: globalThis.typedRv32Interp });
  const { Program } = await load(`${dist}/typed/program.js`);
  const { projectSource } = await load(`${dist}/typed/project.js`);
  builds[name] = {
    ...(await load(`${dist}/framework/contracts/index.js`)),
    ANALYSES: (await load(`${dist}/typed/analyses.js`)).ANALYSES,
    origin: Program.fromProject(projectSource(project, projectFiles(project))).artifact(),
  };
}
const names = Object.keys(builds.new.ANALYSES);
const sum = Object.fromEntries(Object.keys(builds).map(b => [b, Object.fromEntries(names.map(n => [n, 0]))]));
for (let i = 0; i < +times + 20; i++)
  for (const b of i % 2 ? ['base', 'new'] : ['new', 'base']) {
    const { AnalysisManager, ANALYSES, origin } = builds[b];
    const manager = new AnalysisManager();
    for (const n of names) {
      const cpu = process.cpuUsage();
      manager.analyseSync(ANALYSES[n], origin);
      const used = process.cpuUsage(cpu);
      if (i >= 20) sum[b][n] += (used.user + used.system) / 1000; // the first 20 rounds warm both builds up
    }
  }
const r = x => +(x / +times).toFixed(3);
for (const b of Object.keys(sum))
  console.log(JSON.stringify({ project, build: b, cpuMsPerRequest: Object.fromEntries(names.map(n => [n, r(sum[b][n])])), all: r(names.reduce((t, n) => t + sum[b][n], 0)) }));
