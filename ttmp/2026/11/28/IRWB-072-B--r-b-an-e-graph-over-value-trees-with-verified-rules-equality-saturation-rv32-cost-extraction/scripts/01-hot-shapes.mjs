#!/usr/bin/env node
// IRWB-072-B: where the executed instructions of the corpus are after a pipeline, by statement shape, over all
// projects (the per-project tool is tools/missed.mjs). Used to choose which algebraic rules could pay.
//   node 01-hot-shapes.mjs [pipeline=O2] [top=60]
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const [pipe = 'O2', top = '60'] = process.argv.slice(2);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { storeOf } = await imp('dist/typed/ir.js');
const { casesFrom } = await imp('dist/typed/evaluate.js');
const { hotShapes } = await imp('dist/typed/missed.js');
const stm = new Map(), nodes = new Map();
let total = 0;
for (const id of projectIds()) {
  try {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    await p.pipeline(pipe);
    const st = storeOf(p.head.value);
    for (const fn of p.head.value.fnOrder) {
      const calls = casesFrom(st, fn, { count: 10, seed: 7, inputs: p.inputs[fn] ?? {} });
      for (const c of calls) {
        let h;
        try { h = hotShapes(p.head, [c]); } catch { continue; }
        total += h.total;
        for (const [m, rows] of [[stm, h.statements], [nodes, h.nodes]])
          for (const r of rows) {
            const a = m.get(r.shape) ?? { n: 0, ex: `${id}: ${r.example.text}`, projects: new Set() };
            a.n += r.instructions; a.projects.add(id); m.set(r.shape, a);
          }
      }
    }
  } catch (e) { console.error(id, String(e.message).slice(0, 100)); }
}
console.log(`${pipe}: ${total} instructions`);
for (const [title, m] of [['statement shapes', stm], ['node patterns', nodes]]) {
  console.log(`\n${title}`);
  for (const [shape, a] of [...m].sort((x, y) => y[1].n - x[1].n).slice(0, +top))
    console.log(`${String(a.n).padStart(9)} ${(100 * a.n / total).toFixed(1).padStart(5)}% ${String(a.projects.size).padStart(2)}p  ${shape}    [${a.ex}]`);
}
