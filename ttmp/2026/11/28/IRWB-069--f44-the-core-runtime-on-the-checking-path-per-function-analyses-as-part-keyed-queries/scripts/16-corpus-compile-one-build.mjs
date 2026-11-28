// IRWB-069: the corpus compiled by one build in one process: every project under O2 and under `speed`, each from
// a fresh Program, in corpus order. One JSON line per compile, in the format of 05-corpus-compile-time.mjs, so
// 10-summarize-compile-time.mjs reads it.
//   node 16-corpus-compile-one-build.mjs <base|new> <round> [dist] [project ...]
// Run it alternately for the two builds (17-corpus-compile-rounds.sh). Two builds in one process (script 05)
// disturb each other: a build's compiled code is discarded while the other build runs, and a compile that
// follows is up to 1.7 times slower (sha-chacha under O2: 1.45 s or 2.3–2.7 s in the same process, for either
// build; 0.9 s for both builds when each has a process of its own).
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [build = 'new', round = '0', distArg, ...only] = process.argv.slice(2);
const dist = distArg ?? (build === 'base' ? 'out/base/dist' : 'dist');
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectIds, projectFiles } = await load('tools/corpus.mjs');
await installVendor();
const { setVendor } = await load(`${dist}/typed/vendor.js`);
setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const { Program } = await load(`${dist}/typed/program.js`);
const { projectSource } = await load(`${dist}/typed/project.js`);
// With GC=1: the garbage collector's pauses on the main thread, and the totals, on stderr at the end.
const gc = { ms: 0, n: 0 };
if (process.env.GC) {
  const { PerformanceObserver } = await import('node:perf_hooks');
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      gc.ms += e.duration;
      gc.n++;
    }
  }).observe({ entryTypes: ['gc'] });
}
const total = { cpu: process.cpuUsage(), t: performance.now() };
for (const id of only.length ? only : projectIds())
  for (const pipe of ['O2', 'speed']) {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    const cpu0 = process.cpuUsage(),
      t = performance.now();
    await p.pipeline(pipe);
    const ms = +(performance.now() - t).toFixed(2),
      used = process.cpuUsage(cpu0);
    console.log(
      JSON.stringify({
        round: +round,
        id,
        build,
        pipe,
        ms,
        cpu: +((used.user + used.system) / 1000).toFixed(2),
        functions: p.artifact().value.fnOrder.length,
        head: p.artifact().revision.slice(0, 12),
      }),
    );
  }
if (process.env.GC) {
  await new Promise(r => setTimeout(r, 50)); // let the observer deliver its last entries
  const used = process.cpuUsage(total.cpu);
  console.error(
    JSON.stringify({
      build,
      cpuMs: +((used.user + used.system) / 1000).toFixed(0),
      userMs: +(used.user / 1000).toFixed(0),
      wallMs: +(performance.now() - total.t).toFixed(0),
      gcPauseMs: +gc.ms.toFixed(0),
      gcCount: gc.n,
      heapUsedMiB: +(process.memoryUsage().heapUsed / 2 ** 20).toFixed(0),
      rssMiB: +(process.memoryUsage().rss / 2 ** 20).toFixed(0),
    }),
  );
}
