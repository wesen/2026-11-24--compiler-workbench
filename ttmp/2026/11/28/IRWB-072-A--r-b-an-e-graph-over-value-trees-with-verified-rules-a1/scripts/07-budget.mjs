#!/usr/bin/env node
// IRWB-072-A: the node budget against the algebra table. O2-eq with eqsat over simplify, fold and algebra on the
// given projects (default: those whose trees hit the budget in m3), at several node budgets: instructions (seed 7,
// 10 cases), trees stopped by the budget, the largest graph, and the time saturation and extraction took.
//   [NODES=100,400,1600] node <ticket>/scripts/07-budget.mjs [projects...]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { measure } = await imp('dist/typed/strategies.js');
const { PIPELINES, typedPass } = await imp('dist/typed/passes.js');
const { eqsatSpec } = await imp('dist/typed/eqsat.js');
const { SIMPLIFY_RULES } = await imp('dist/typed/rules/simplify.js');
const { FOLD_RULES } = await imp('dist/typed/rules/fold.js');
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const ids = process.argv.slice(2);
for (const id of ids)
  for (const nodes of (process.env.NODES ?? "100,400,1600").split(",").map(Number)) {
    const trees = [];
    const pass = typedPass(eqsatSpec({ tables: [SIMPLIFY_RULES, FOLD_RULES, ALGEBRA_RULES], budget: { iterations: 12, nodes }, onTree: t => trees.push(t) }));
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    for (const n of PIPELINES['O2-eq']) await p.apply(n === 'eqsat' ? pass : n);
    const m = measure(p, p.artifact(), { count: 10, seed: 7 }).instructions;
    console.log(JSON.stringify({ id, nodes, instructions: m, stops: trees.filter(t => t.stop).length, maxNodes: Math.max(...trees.map(t => t.nodes)), maxIter: Math.max(...trees.map(t => t.iterations)), ms: +trees.reduce((s, t) => s + t.ms, 0).toFixed(0) }));
  }
