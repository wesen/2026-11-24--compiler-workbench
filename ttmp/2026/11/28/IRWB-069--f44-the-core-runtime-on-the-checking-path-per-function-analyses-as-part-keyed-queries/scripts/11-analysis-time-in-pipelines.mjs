// IRWB-069: how much of a pipeline's compile time is spent answering analyses, base build against this build.
//   [PIPES=O2,speed] node 11-analysis-time-in-pipelines.mjs [rounds=3] [project ...]   default: a spread of sizes
// `AnalysisManager.prototype.analyseSteps` (the runner's entry for `needs` and preservation checks) is wrapped to
// accumulate the process's CPU time (wall time is several times larger and far noisier on the loaded machine) and
// to count requests and record computations; Typed's analyses answer synchronously, so the wrapped generator runs
// without yielding. Per project, pipeline and build, medians over the rounds: compile CPU ms, CPU ms inside
// analyseSteps, requests, and how many were computed (not answered from the revision's record).
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [rounds = '3', ...only] = process.argv.slice(2);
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
  setVendor({
    typedTape: globalThis.typedTape,
    typedWasm: globalThis.typedWasm,
    typedRv32Interp: globalThis.typedRv32Interp,
  });
  const { AnalysisManager } = await load(`${dist}/framework/contracts/index.js`);
  const meter = { ms: 0, requests: 0, depth: 0 };
  const original = AnalysisManager.prototype.analyseSteps;
  AnalysisManager.prototype.analyseSteps = function* (...args) {
    meter.requests++;
    const start = meter.depth++ ? undefined : process.cpuUsage();
    try {
      return yield* original.apply(this, args);
    } finally {
      if (!--meter.depth) {
        const used = process.cpuUsage(start);
        meter.ms += (used.user + used.system) / 1000;
      }
    }
  };
  builds[name] = {
    meter,
    Program: (await load(`${dist}/typed/program.js`)).Program,
    projectSource: (await load(`${dist}/typed/project.js`)).projectSource,
  };
}
const ids = only.length ? only : ['bytecode-vm', 'regex-nfa', 'sha-chacha', 'lz-roundtrip', 'chess-search'];
const median = xs => [...xs].sort((a, b) => a - b)[(xs.length - 1) >> 1];
const samples = {};
for (let round = 0; round < +rounds; round++)
  for (const [i, id] of ids.entries())
    for (const pipe of (process.env.PIPES ?? 'O2,speed').split(',')) {
      const heads = {};
      for (const build of (round + i) % 2 ? ['base', 'new'] : ['new', 'base']) {
        const { Program, projectSource, meter } = builds[build];
        const p = Program.fromProject(projectSource(id, projectFiles(id)));
        meter.ms = meter.requests = 0;
        const cpu0 = process.cpuUsage();
        await p.pipeline(pipe);
        const used = process.cpuUsage(cpu0);
        const computed = p.manager
          .snapshot()
          .events.filter(e => e.type === 'analysis.computed').length;
        heads[build] = p.artifact().revision;
        (samples[`${id}|${pipe}|${build}`] ??= []).push({
          cpu: (used.user + used.system) / 1000,
          analyses: meter.ms,
          requests: meter.requests,
          computed,
          functions: p.artifact().value.fnOrder.length,
          revisions: p.revisions.length,
        });
      }
      assert.equal(heads.new, heads.base, `${id} ${pipe}`);
    }
console.log('| Project | Functions | Pipeline | Build | compile CPU ms | in analyses CPU ms | share | requests | computed |');
console.log('|---|---:|---|---|---:|---:|---:|---:|---:|');
for (const [key, xs] of Object.entries(samples)) {
  const [id, pipe, build] = key.split('|');
  const cpu = median(xs.map(x => x.cpu)),
    a = median(xs.map(x => x.analyses));
  console.log(
    `| ${id} | ${xs[0].functions} | ${pipe} | ${build} | ${cpu.toFixed(0)} | ${a.toFixed(0)} | ${((a / cpu) * 100).toFixed(1)}% | ${xs[0].requests} | ${xs[0].computed} |`,
  );
}
