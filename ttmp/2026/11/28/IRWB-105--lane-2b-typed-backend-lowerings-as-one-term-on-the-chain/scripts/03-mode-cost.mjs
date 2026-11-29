#!/usr/bin/env node
// IRWB-105 probe 03: probe 01 of IRWB-099 (copied), paired against a base build. Today's two lowerings (a build of
// p2w2-base in BASE) against this tree's, which are now the two modes of backendTerm:
//   stepped   = base lowerImageStepped(blocks, {}, { manager })                          vs stepwise = this tree's
//   validated = base lowerImageValidated(blocks, {}, { manager, selection: 'symbolic' }) vs fused    = this tree's
// Both trees are loaded in this one process (two module graphs); each side lowers blocks built by its own tree.
// Per project: one warm-up of each configuration, then `rounds` rounds in an order rotated by the round, a fresh
// AnalysisManager per run; CPU time (user + system) by process.cpuUsage. Prints per project the median ratios and,
// over the corpus, the ratio of summed medians and the geometric mean of the per-project ratios.
//   BASE=<base tree> node --expose-gc 03-mode-cost.mjs [rounds=5] [project ...]      (after npm run build in both)
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const mine = resolve(here, '../../../../../..');
const base = process.env.BASE;
if (!base) throw Error('BASE=<a build of p2w2-base> is required');
const tree = async root => {
  const imp = p => import(pathToFileURL(resolve(root, p)).href);
  await (await imp('tools/node-vendor.mjs')).installVendor();
  const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
  const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
  const { projectSource } = await imp('dist/typed/project.js');
  const { Program } = await imp('dist/typed/program.js');
  const B = await imp('dist/typed/backend/index.js');
  return { projectIds, AnalysisManager, B, blocksOf: id => Program.fromProject(projectSource(id, projectFiles(id))).artifact() };
};
const today = await tree(base),
  now = await tree(mine);
if (!now.B.backendTerm || today.B.backendTerm) throw Error('BASE must be the base build, this tree the lane');

const [roundsArg, ...only] = process.argv.slice(2);
const rounds = Number(roundsArg ?? 5);
const ids = only.length ? only : now.projectIds();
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
  const b0 = today.blocksOf(id),
    b1 = now.blocksOf(id);
  if (b0.revision !== b1.revision) throw Error(`${id}: the two trees build different blocks`);
  const configs = {
    stepped: () => today.B.lowerImageStepped(b0, {}, { manager: new today.AnalysisManager() }),
    stepwise: () => now.B.lowerImageStepped(b1, {}, { manager: new now.AnalysisManager() }),
    validated: () =>
      today.B.lowerImageValidated(b0, {}, { manager: new today.AnalysisManager(), selection: 'symbolic' }),
    fused: () => now.B.lowerImageValidated(b1, {}, { manager: new now.AnalysisManager(), selection: 'symbolic' }),
  };
  const names = Object.keys(configs);
  const times = Object.fromEntries(names.map(n => [n, []]));
  const images = {};
  for (const n of names) images[n] = (await configs[n]()).image.revision;
  if (new Set(Object.values(images)).size !== 1) throw Error(`${id}: images differ ${JSON.stringify(images)}`);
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
