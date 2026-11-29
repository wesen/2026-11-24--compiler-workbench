#!/usr/bin/env node
// IRWB-099 probe 01: the cost of the spike's two modes against today's two backend lowerings, at p2-base.
//   node 01-mode-cost.mjs [rounds=3] [project ...]      (run from anywhere after `npm run build`)
// Pairs (the same checks on both sides, as IRWB-081-A report section 5 chose them):
//   stepped  = lowerImageStepped(blocks, {}, { manager })                          vs stepwise = run(backendChain({}), blocks, { mode: 'stepwise' })
//   validated = lowerImageValidated(blocks, {}, { manager, selection: 'symbolic' }) vs fused   = run(backendChain({ selection: 'symbolic', endToEnd: true }), blocks, { mode: 'fused' })
// Per project: one warm-up of each configuration, then `rounds` rounds in an order rotated by the round, a fresh
// AnalysisManager per run; CPU time (user + system) by process.cpuUsage. Prints per project the median ratios and,
// over the corpus, the ratio of summed medians and the geometric mean of the per-project ratios, plus how many
// projects exceed the 5% gate of design 7.2 (0C).
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run } = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');

const [roundsArg, ...only] = process.argv.slice(2);
const rounds = Number(roundsArg ?? 3);
const ids = only.length ? only : projectIds();
const cpu = async f => {
  global.gc?.();
  const c0 = process.cpuUsage();
  await f();
  const c = process.cpuUsage(c0);
  return (c.user + c.system) / 1000;
};
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const rows = [];
for (const id of ids) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  const configs = {
    stepped: () => B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() }),
    stepwise: () => run(B.backendChain({}), blocks, { manager: new AnalysisManager(), mode: 'stepwise' }),
    validated: () => B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager(), selection: 'symbolic' }),
    fused: () =>
      run(B.backendChain({ selection: 'symbolic', endToEnd: true }), blocks, {
        manager: new AnalysisManager(),
        mode: 'fused',
      }),
  };
  const names = Object.keys(configs);
  const times = Object.fromEntries(names.map(n => [n, []]));
  for (const n of names) {
    const out = await configs[n]();
    if (out.status && out.status !== 'accepted') throw Error(`${id} ${n}: ${out.status}`);
  }
  for (let r = 0; r < rounds; r++)
    for (let k = 0; k < names.length; k++) {
      const n = names[(k + r) % names.length];
      times[n].push(await cpu(configs[n]));
    }
  const m = Object.fromEntries(names.map(n => [n, median(times[n])]));
  rows.push({ id, ...m, stepRatio: m.stepwise / m.stepped, fusedRatio: m.fused / m.validated });
  console.log(
    `${id.padEnd(16)} stepped ${m.stepped.toFixed(0).padStart(6)} stepwise ${m.stepwise.toFixed(0).padStart(6)} (${(m.stepwise / m.stepped).toFixed(3)})` +
      `  validated ${m.validated.toFixed(0).padStart(6)} fused ${m.fused.toFixed(0).padStart(6)} (${(m.fused / m.validated).toFixed(3)})`,
  );
}
const sum = k => rows.reduce((s, r) => s + r[k], 0);
const geo = k => Math.exp(rows.reduce((s, r) => s + Math.log(r[k]), 0) / rows.length);
console.log(`\nprojects ${rows.length}, rounds ${rounds}, CPU ms medians`);
console.log(`stepwise / stepped:  sum ${(sum('stepwise') / sum('stepped')).toFixed(3)}  geomean ${geo('stepRatio').toFixed(3)}  over 1.05: ${rows.filter(r => r.stepRatio > 1.05).length}`);
console.log(`fused / validated:   sum ${(sum('fused') / sum('validated')).toFixed(3)}  geomean ${geo('fusedRatio').toFixed(3)}  over 1.05: ${rows.filter(r => r.fusedRatio > 1.05).length}`);
