#!/usr/bin/env node
// IRWB-072-A: where would the algebra table have something to do? Count, over every corpus project, the value-tree
// nodes of the shape op(op(x, #a), #b) for an associative op (add, mul, and, or, xor), and add/sub mixes
// (x ± #a) ± #b, in the trees eqsat sees (the revision before each eqsat application of O2-eq) and in the final
// O2 revision (after subst has merged single-use temporaries into their readers).
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PIPELINES } = await imp('dist/typed/passes.js');
const { storeOf } = await imp('dist/typed/ir.js');
const { show } = await imp('dist/typed/listing.js');
const AC = new Set(['add', 'mul', 'and', 'or', 'xor']);
const PM = new Set(['add', 'sub']);
function count(art, out, examples) {
  const st = storeOf(art.value);
  const isC = id => st.get(id).op === 'const';
  for (const f of st.fns.values())
    for (const b of f.blocks)
      for (const sid of b.stmts) {
        const s = st.get(sid);
        const walk = id => {
          if (!id) return;
          const v = st.get(id);
          v.args.forEach(walk);
          if (v.args.length !== 2 || !isC(v.args[1])) return;
          const inner = st.get(v.args[0]);
          if (inner.args?.length !== 2 || !isC(inner.args[1])) return;
          const k = AC.has(v.op) && v.op === inner.op ? 'assoc' : PM.has(v.op) && PM.has(inner.op) ? 'add/sub' : null;
          if (!k) return;
          out[k] = (out[k] ?? 0) + 1;
          if (examples.length < 8) examples.push(show(st, id));
        };
        [s.value, s.cond, s.addr].forEach(walk);
      }
}
const before = {}, after = {}, ex1 = [], ex2 = [];
for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  if (p.status !== 'ok') continue;
  for (const n of PIPELINES['O2-eq']) {
    if (n === 'eqsat') count(p.head, before, ex1);
    try { await p.apply(n); } catch (e) { if (e.code !== 'contractRejected') throw e; }
  }
  const q = Program.fromProject(projectSource(id, projectFiles(id)));
  await q.pipeline('O2');
  count(q.head, after, ex2);
}
console.log('in eqsat inputs (O2-eq):', JSON.stringify(before), ex1);
console.log('in the final O2 revision:', JSON.stringify(after), ex2);
