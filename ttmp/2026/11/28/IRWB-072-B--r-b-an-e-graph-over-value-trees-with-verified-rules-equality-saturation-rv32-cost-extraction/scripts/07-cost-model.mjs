#!/usr/bin/env node
// IRWB-072-B: how well does the cost model predict? For every statement eqsat rewrote, the instructions the
// model predicted it would save against the instructions the backend actually emits for that statement before
// and after (the image's instructions whose `covers` name the statement), and the change of the whole image.
//   node 07-cost-model.mjs <pipeline> [project...]        (default projects: every corpus project)
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PIPELINES } = await imp('dist/typed/passes.js');
const { lowerToImage } = await imp('dist/typed/backend/index.js');
const { eqsatObserver, newStats } = await imp('dist/typed/eqsat.js');
const [pipe, ...only] = process.argv.slice(2);
const perStmt = art => {
  const m = new Map();
  const insns = lowerToImage(art).image.value.insns;
  for (const i of insns) for (const c of i.covers ?? []) if (c.startsWith('s:')) m.set(c, (m.get(c) ?? 0) + 1);
  return { m, total: insns.length };
};
const rows = [];
let imageDelta = 0, predictedSum = 0;
for (const id of only.length ? only : projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const name of PIPELINES[pipe]) {
    eqsatObserver.stats = newStats();
    let r;
    try { r = await p.apply(name); } catch (e) { if (e.code !== 'contractRejected') throw e; continue; }
    if (name !== 'eqsat' || !r.changed) continue;
    const predicted = new Map();
    for (const x of eqsatObserver.stats.predicted) predicted.set(x.stmt, (predicted.get(x.stmt) ?? 0) + x.after - x.before);
    const before = perStmt(p.revisions.at(-2).artifact), after = perStmt(p.revisions.at(-1).artifact);
    imageDelta += after.total - before.total;
    for (const [stmt, d] of predicted) {
      predictedSum += d;
      rows.push({ id, stmt, predicted: d, actual: (after.m.get(stmt) ?? 0) - (before.m.get(stmt) ?? 0) });
    }
  }
  eqsatObserver.stats = null;
}
const exact = rows.filter(r => r.predicted === r.actual).length;
const better = rows.filter(r => r.actual < r.predicted).length, worse = rows.filter(r => r.actual > r.predicted).length;
console.log(`${pipe}: ${rows.length} rewritten statements; predicted saving ${-predictedSum} instructions, the statements' own instructions changed by ${rows.reduce((n, r) => n + r.actual, 0)}, the images by ${imageDelta}`);
console.log(`  prediction exact for ${exact}; the backend saved more than predicted for ${better}, less for ${worse}; a rewrite that did not shrink its statement: ${rows.filter(r => r.actual >= 0).length}`);
for (const r of rows.filter(r => r.predicted !== r.actual)) console.log(`  ${r.id} ${r.stmt}: predicted ${r.predicted}, actual ${r.actual}`);
