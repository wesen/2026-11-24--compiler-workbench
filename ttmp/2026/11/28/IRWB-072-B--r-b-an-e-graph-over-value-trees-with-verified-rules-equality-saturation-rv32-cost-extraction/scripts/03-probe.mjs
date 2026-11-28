#!/usr/bin/env node
// IRWB-072-B: probe the eqsat pass on some projects: instructions under a pipeline and its +egraph variant, and
// every statement eqsat rewrote (with the rules its derivation cites).
//   node 03-probe.mjs [base=O2] project...
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { measure } = await imp('dist/typed/strategies.js');
const { eqsatObserver, newStats } = await imp('dist/typed/eqsat.js');
const [base, ...ids] = process.argv.slice(2);
for (const id of ids) {
  const run = async pipe => {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    const t = performance.now();
    const r = await p.pipeline(pipe);
    const ms = performance.now() - t;
    const rejected = r.steps.filter(s => s.rejected).map(s => `${s.pass}: ${s.rejected}`);
    return { p, ms, rejected, n: measure(p, p.artifact(), { count: 10, seed: 7 }).instructions };
  };
  const a = await run(base);
  eqsatObserver.stats = newStats();
  const b = await run(`${base}+egraph`);
  const s = eqsatObserver.stats;
  eqsatObserver.stats = null;
  console.log(`${id}: ${base} ${a.n} (${a.ms.toFixed(0)} ms), ${base}+egraph ${b.n} (${b.ms.toFixed(0)} ms), ${b.n - a.n}`);
  console.log(`  regions ${s.regions}, rewritten ${s.rewritten}, saturated ${s.saturated}, node budget ${s.hitNodes}, iteration budget ${s.hitIterations}, nodes ${s.nodes}`);
  for (const x of [...a.rejected, ...b.rejected]) console.log(`  REJECTED ${x}`);
  for (const r of b.p.revisions.slice(1)) {
    if (r.pass !== 'eqsat') continue;
    const steps = r.derivation?.steps ?? r.result?.derivation?.steps ?? [];
    for (const e of r.edits) {
      const rules = (e.steps ?? []).map(i => steps[i]?.by?.rule).filter(Boolean);
      console.log(`  r${r.rev} ${e.stmt} ${e.field}: ${e.from} -> ${e.to}  [${[...new Set(rules)].join(', ')}]`);
    }
  }
}
