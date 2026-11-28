#!/usr/bin/env node
// IRWB-072-A: how well eqsat's cost model predicts the RV32 lowering. For every eqsat application of a pipeline
// on every corpus project, each statement eqsat rewrote: the model's predicted saving (input cost - extracted cost,
// summed over the statement's fields) against the static instructions the image spends on that statement (the
// instructions whose `covers` name it) before and after the application.
//   node <ticket>/scripts/04-cost-model.mjs [pipeline] [tables]    (default O2-eq simplify,fold)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PIPELINES, typedPass } = await imp('dist/typed/passes.js');
const { eqsatSpec } = await imp('dist/typed/eqsat.js');
const { lowerToImage } = await imp('dist/typed/backend/index.js');
const { RULE_SETS } = await imp('dist/typed/rules/listing.js');
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const SETS = { ...RULE_SETS, algebra: ALGEBRA_RULES };
const [pipe = 'O2-eq', tables = 'simplify,fold', ties = 'rules'] = process.argv.slice(2);

const perStmt = image => {
  const m = new Map();
  for (const i of image.value.insns) for (const c of i.covers ?? []) if (c.startsWith('s:')) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
};
const tally = { stmts: 0, exact: 0, better: 0, worse: 0, predicted: 0, actual: 0, wrongSign: 0 };
const worst = [];
for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  if (p.status !== 'ok') continue;
  for (const n of PIPELINES[pipe]) {
    if (n !== 'eqsat') {
      try { await p.apply(n); } catch (e) { if (e.code !== 'contractRejected') throw e; }
      continue;
    }
    const trees = [];
    const pass = typedPass(eqsatSpec({ tables: tables.split(',').map(t => SETS[t]), ties, onTree: t => t.changed && trees.push(t) }));
    const before = p.head;
    const r = await p.apply(pass);
    if (!r.changed) continue;
    const a = perStmt(lowerToImage(before).image), b = perStmt(lowerToImage(p.head).image);
    const byStmt = new Map();
    for (const t of trees) byStmt.set(t.stmt, (byStmt.get(t.stmt) ?? 0) + (t.before - t.after));
    for (const [s, pred] of byStmt) {
      const act = (a.get(s) ?? 0) - (b.get(s) ?? 0);
      tally.stmts++;
      tally.predicted += pred;
      tally.actual += act;
      if (act === pred) tally.exact++;
      else if (act > pred) tally.better++;
      else tally.worse++;
      if (pred > 0 && act <= 0) tally.wrongSign++;
      if (act !== pred) worst.push({ id, s, pred, act });
    }
  }
}
console.log(JSON.stringify({ pipe, tables, ties, ...tally }));
for (const w of worst.slice(0, 25)) console.log(`  ${w.id} ${w.s}: predicted ${w.pred}, image ${w.act}`);
