#!/usr/bin/env node
// IRWB-072-B: one pipeline variant over the corpus, measured as the baselines script measures (RV32 instructions
// at seed 7 with 10 cases and at the held-out seed 1103 with 20), plus what the lane reports: compile time, the
// meaning check of every eqsat application, saturation statistics, and every value edit with the rules it cites.
//   node 05-measure.mjs <variant> <out.json> [project...]
// variants: O2, speed, O2+egraph, speed+egraph (PIPELINES), O2=egraph, speed=egraph (eqsat instead of fold,
// simplify and identities). Environment: EQSAT_NODES, EQSAT_ITERS (the budget), EQSAT_TIES=1 (rewrite on equal
// instructions and fewer nodes), EQSAT_TABLES=simplify,fold,identities (saturate with these tables only),
// EQSAT_REPLAY=1 (check every rewrite's explanation: its cited rules alone must prove it; see stats.replayed).
import { writeFileSync } from 'node:fs';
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
const { measure } = await imp('dist/typed/strategies.js');
const { PIPELINES } = await imp('dist/typed/passes.js');
const { eqsatObserver, newStats, EQSAT_TABLES } = await imp('dist/typed/eqsat.js');

const [variant, outFile, ...only] = process.argv.slice(2);
const REPLACED = new Set(['fold', 'simplify', 'identities']);
const names = variant.includes('=')
  ? PIPELINES[variant.replace('=', '+')].filter(n => !REPLACED.has(n))
  : PIPELINES[variant];
if (!names) throw new Error(`no variant ${variant}`);
const env = process.env;
const params = {
  ...(env.EQSAT_NODES ? { maxNodes: +env.EQSAT_NODES } : {}),
  ...(env.EQSAT_ITERS ? { maxIterations: +env.EQSAT_ITERS } : {}),
  ...(env.EQSAT_TIES ? { ties: true } : {}),
  ...(env.EQSAT_REPLAY ? { replay: true } : {}),
  ...(env.EQSAT_TABLES
    ? { rules: EQSAT_TABLES.filter(t => env.EQSAT_TABLES.split(',').includes(t.name)).flatMap(t => t.rules) }
    : {}),
};
const out = { variant, passes: names, params: { ...params, rules: env.EQSAT_TABLES ?? 'all' }, projects: {} };
for (const id of only.length ? only : projectIds()) {
  const row = { rejected: [], checks: [], edits: [] };
  try {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    eqsatObserver.stats = newStats();
    const t0 = performance.now();
    let eqsatApply = 0;
    for (const name of names) {
      try {
        const r = await p.apply(name, name === 'eqsat' ? { params } : {});
        if (name === 'eqsat') {
          eqsatApply += r.ms;
          if (r.changed) row.checks.push(r.check ?? 'no evidence');
        }
      } catch (e) {
        if (e.code !== 'contractRejected') throw e;
        row.rejected.push(`${name}: ${e.message.split('\n')[0]}`);
      }
    }
    row.ms = Math.round(performance.now() - t0);
    row.eqsatApplyMs = Math.round(eqsatApply);
    row.stats = eqsatObserver.stats;
    row.stats.ms = Math.round(row.stats.ms);
    eqsatObserver.stats = null;
    const m = s => measure(p, p.artifact(), s);
    const a = m({ count: 10, seed: 7 }), b = m({ count: 20, seed: 1103 });
    row.instructions = a.instructions;
    row.heldout = b.instructions;
    row.limited = a.limited + b.limited;
    row.bytes = a.bytes;
    // every value edit (a `replace` record) with the rules its derivation steps cite
    for (const r of p.revisions.slice(1))
      for (const e of r.edits) {
        if (e.kind !== 'replace') continue;
        const steps = r.derivation?.steps ?? [];
        const rules = [...new Set((e.steps ?? []).map(i => steps[i]?.by).filter(b => b && b.rule).map(b => `${b.table}/${b.rule}`))];
        row.edits.push({ pass: r.pass, stmt: e.stmt, rules });
      }
  } catch (e) {
    row.error = String(e.message).slice(0, 300);
  }
  out.projects[id] = row;
  console.error(`${variant} ${id}: ${row.error ?? `${row.instructions} / ${row.heldout}, ${row.ms} ms, eqsat ${row.stats.rewritten}/${row.stats.regions}${row.rejected.length ? ', REJECTED ' + row.rejected.join('; ') : ''}`}`);
}
writeFileSync(outFile, JSON.stringify(out, null, 1));
