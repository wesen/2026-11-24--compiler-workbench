// IRWB-083 probe 01 (lane 4B): do the four call-graph walks of src/typed agree?
//   - mutate.ts callGraph / inline.ts cyclic / passes.ts dfe walk statement roots (value, cond, addr) through args;
//   - parts.ts calleesOf scans every value record of a function part.
// For every corpus project at r0 and after each pass of the O2 pipeline (applied without the meaning check,
// so it is fast), compare the callee sets per function. Reads dist/ only; writes nothing.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { callGraph } = await import('../../../../../../dist/typed/mutate.js');
const { partsOf, calleesOf } = await import('../../../../../../dist/typed/parts.js');
const { PIPELINES } = await import('../../../../../../dist/typed/passes.js');
const pipeline = process.argv[2] ?? 'O2';
let revisions = 0, functions = 0;
const differ = [];
const compare = (id, rev, value) => {
  revisions++;
  const walk = callGraph(Store.from(value));
  const parts = partsOf(value);
  for (const [fn, callees] of walk) {
    functions++;
    const a = [...callees].sort().join(','), b = [...calleesOf(parts.get(fn))].join(',');
    if (a !== b) differ.push({ id, rev, fn, walk: a, parts: b });
  }
};
for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  compare(id, 0, p.head.value);
  for (const name of PIPELINES[pipeline]) {
    try { await p.apply(name, { check: false }); } catch (e) { continue; }
    compare(id, p.rev, p.head.value);
  }
}
console.log(JSON.stringify({ pipeline, projects: projectIds().length, revisions, functions, differences: differ.length, first: differ.slice(0, 10) }, null, 1));
