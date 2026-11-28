#!/usr/bin/env node
// IRWB-072-A: the trees the algebra table changes. Runs a pipeline with eqsat over simplify, fold and algebra on
// the given projects and prints each rewritten field whose explanation cites an algebra rule: before, after, the
// predicted cost, and the rules.   node <ticket>/scripts/06-algebra-sites.mjs [pipeline] [projects...]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PIPELINES, typedPass } = await imp('dist/typed/passes.js');
const { eqsatSpec } = await imp('dist/typed/eqsat.js');
const { storeOf } = await imp('dist/typed/ir.js');
const { show } = await imp('dist/typed/listing.js');
const { SIMPLIFY_RULES } = await imp('dist/typed/rules/simplify.js');
const { FOLD_RULES } = await imp('dist/typed/rules/fold.js');
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const [pipe = 'O2-eq', ...ids] = process.argv.slice(2);
const algebra = new Set(ALGEBRA_RULES.rules.map(r => r.name));
const shapes = new Map();
for (const id of ids.length ? ids : ['chess-search']) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const n of PIPELINES[pipe]) {
    if (n !== 'eqsat') { try { await p.apply(n); } catch (e) { if (e.code !== 'contractRejected') throw e; } continue; }
    const trees = [];
    const before = storeOf(p.head.value);
    const pass = typedPass(eqsatSpec({ tables: [SIMPLIFY_RULES, FOLD_RULES, ALGEBRA_RULES], onTree: t => t.changed && trees.push(t) }));
    const r = await p.apply(pass);
    if (!r.changed) continue;
    const after = storeOf(p.head.value);
    for (const t of trees) {
      const used = t.rules.filter(x => algebra.has(x));
      if (!used.length) continue;
      const a = show(before, before.get(t.stmt)[t.field]), b = show(after, after.get(t.stmt)[t.field]);
      const key = [...new Set(t.rules)].sort().join(' ');
      shapes.set(key, (shapes.get(key) ?? 0) + 1);
      if ((shapes.get(key)) <= 3) console.log(`${id} ${t.stmt}.${t.field}: ${a}  =>  ${b}   (${t.before} -> ${t.after}; ${key})`);
    }
  }
}
console.log('\nrule sets of the rewrites that cite an algebra rule:');
for (const [k, n] of [...shapes].sort((x, y) => y[1] - x[1])) console.log(String(n).padStart(5), k);
