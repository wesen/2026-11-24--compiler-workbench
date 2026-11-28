#!/usr/bin/env node
// IRWB-072-A probe 1: run O2 and O2-eq (and speed, speed-eq) on a few corpus projects; print instructions
// (seed 7, 10 cases), rejected passes and eqsat edits. Run from the repository root after `npm run build`:
//   node ttmp/2026/11/28/IRWB-072-A--*/scripts/01-smoke.mjs [project ids...]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { measure } = await imp('dist/typed/strategies.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds().slice(0, 6);
for (const id of ids) {
  const row = [];
  for (const pipe of ['O2', 'O2-eq', 'speed', 'speed-eq']) {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    const t = performance.now();
    const run = await p.pipeline(pipe);
    const ms = performance.now() - t;
    const rej = run.steps.filter(s => s.rejected).map(s => s.pass);
    const eq = p.revisions.filter(r => r.pass === 'eqsat').reduce((n, r) => n + r.edits.length, 0);
    const m = measure(p, p.artifact(), { count: 10, seed: 7 }).instructions;
    row.push(`${pipe}=${m}${rej.length ? ` REJ[${rej}]` : ''}${eq ? ` eq${eq}` : ''} ${ms.toFixed(0)}ms`);
  }
  console.log(id.padEnd(28), row.join('  '));
}
