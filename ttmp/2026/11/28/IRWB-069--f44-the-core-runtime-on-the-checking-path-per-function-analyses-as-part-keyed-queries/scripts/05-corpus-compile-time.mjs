// IRWB-069: corpus compile time under O2 and `speed`, the base commit's build against this checkout's, interleaved.
//   node 05-corpus-compile-time.mjs [rounds=3] [base=out/base/dist] [new=dist] [project ...]
// Per round and project, each build compiles the project under each pipeline from a fresh Program (and so a fresh
// analysis manager); which build goes first alternates by round and project. Prints one JSON line per measurement
// (wall and CPU milliseconds) and, at the end, the totals per build, pipeline and round. Head revisions must agree between the builds.
// The base build: git archive <base commit> src tsconfig.json | tar -x -C out/base; tsc -p out/base/tsconfig.json
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [rounds = '3', baseDist = 'out/base/dist', newDist = 'dist', ...only] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectIds, projectFiles } = await load('tools/corpus.mjs');
await installVendor();
const builds = {};
for (const [name, dist] of [
  ['base', baseDist],
  ['new', newDist],
]) {
  const { setVendor } = await load(`${dist}/typed/vendor.js`);
  setVendor({
    typedTape: globalThis.typedTape,
    typedWasm: globalThis.typedWasm,
    typedRv32Interp: globalThis.typedRv32Interp,
  });
  builds[name] = {
    Program: (await load(`${dist}/typed/program.js`)).Program,
    projectSource: (await load(`${dist}/typed/project.js`)).projectSource,
  };
}
const ids = only.length ? only : projectIds();
const totals = {};
for (let round = 0; round < +rounds; round++) {
  for (const [i, id] of ids.entries()) {
    const order = (round + i) % 2 ? ['base', 'new'] : ['new', 'base'];
    const heads = {};
    for (const build of order) {
      const { Program, projectSource } = builds[build];
      for (const pipe of ['O2', 'speed']) {
        const p = Program.fromProject(projectSource(id, projectFiles(id)));
        const cpu0 = process.cpuUsage(),
          t = performance.now();
        await p.pipeline(pipe);
        const ms = +(performance.now() - t).toFixed(2),
          used = process.cpuUsage(cpu0),
          cpu = +((used.user + used.system) / 1000).toFixed(2);
        heads[`${build}/${pipe}`] = p.artifact().revision;
        console.log(
          JSON.stringify({ round, id, build, pipe, ms, cpu, functions: p.artifact().value.fnOrder.length }),
        );
        const k = `${build}/${pipe}`;
        (totals[k] ??= Array(+rounds).fill(0))[round] += ms;
        (totals[`${k}/cpu`] ??= Array(+rounds).fill(0))[round] += cpu;
      }
    }
    for (const pipe of ['O2', 'speed']) assert.equal(heads[`new/${pipe}`], heads[`base/${pipe}`], `${id} ${pipe}`);
  }
}
console.log(JSON.stringify({ totalsMsPerRound: totals }));
