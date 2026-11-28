// IRWB-069: fixed costs the change could add where no analysis is separable, base build against this one,
// interleaved: constructing an AnalysisManager, and the baselines script's informational timing (Tix `inline`
// applied to corpus/tensor/attention through applyNativePassSync).
//   node 08-fixed-costs.mjs [rounds=7]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const rounds = +(process.argv[2] ?? 7);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const builds = {};
for (const [name, dist] of [
  ['base', 'out/base/dist'],
  ['new', 'dist'],
]) {
  const { AnalysisManager } = await load(`${dist}/framework/contracts/index.js`);
  const { applyNativePassSync } = await load(`${dist}/framework/passes/index.js`);
  const { inlinePass } = await load(`${dist}/tensor/passes.js`);
  const T = await load(`${dist}/tensor/index.js`);
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor/attention/main.tix'), 'utf8'));
  builds[name] = {
    manager: () => {
      for (let i = 0; i < 2000; i++) new AnalysisManager();
      return 2000;
    },
    inline: () => {
      for (let i = 0; i < 50; i++) applyNativePassSync(inlinePass, p.current, () => ({ ok: true }));
      return 50;
    },
  };
}
const median = xs => [...xs].sort((a, b) => a - b)[(xs.length - 1) >> 1];
const samples = {};
for (let round = 0; round < rounds; round++)
  for (const what of ['manager', 'inline'])
    for (const name of round % 2 ? ['base', 'new'] : ['new', 'base']) {
      const cpu = process.cpuUsage();
      const n = builds[name][what]();
      const used = process.cpuUsage(cpu);
      (samples[`${what}/${name}`] ??= []).push((used.user + used.system) / 1000 / n);
    }
for (const [k, xs] of Object.entries(samples))
  console.log(
    `${k}: median ${median(xs).toFixed(4)} ms CPU each (min ${Math.min(...xs).toFixed(4)}, max ${Math.max(...xs).toFixed(4)}, ${rounds} rounds)`,
  );
