// IRWB-071-A probe 2: the equation validator (validate.ts) on every function of the corpus, before the machine-IR
// steps exist: allocation (selected or coalesced code -> finishCode) under several backend options, and
// coalescing (selected -> coalesced) under { coalesce: true }. Prints every rejection; a correct backend has none.
// Run from the worktree root after `npm run build`: node <this> [projects...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const C = await import('../../../../../../dist/typed/backend/compile.js');
const { checkBackendOptions } = await import('../../../../../../dist/typed/backend/options.js');
const { coalesceCopies } = await import('../../../../../../dist/typed/backend/coalesce.js');
const { blockFrequencies } = await import('../../../../../../dist/typed/backend/frequency.js');
const { validateAssignment } = await import('../../../../../../dist/typed/backend/validate.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds();
const OPTIONS = [{}, { registers: 1 }, { registers: 3, order: 'callee' }, { coalesce: true }, { spill: 'current', registers: 2 }];
let n = 0, bad = 0, ms = 0;
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const pipe of ['r0', 'O2']) {
    if (pipe === 'O2') await p.pipeline('O2');
    const art = p.artifact(), st = storeOf(art.value);
    for (const options of OPTIONS) {
      const o = checkBackendOptions({ ...options, chains: false, homes: false, coalesce: false });
      const { liveness, ranges } = C.factsFor(art, o, {});
      for (const f of st.fns.values()) {
        const { sel, alloc, leaf } = C.compileFunction(st, f, o, liveness, ranges);
        let vcode = sel.code;
        if (options.coalesce) {
          const co = coalesceCopies(sel, blockFrequencies(st, f)).sel;
          const t0 = performance.now();
          const v = validateAssignment(sel.code, co.code, 'virtual');
          ms += performance.now() - t0;
          n++;
          if (!v.ok) { bad++; console.log('COALESCE', id, pipe, f.name, JSON.stringify(v.failure), co.code[v.failure.at]); }
          vcode = co.code;
          const { allocate } = await import('../../../../../../dist/typed/backend/regalloc.js');
          const a2 = allocate(co.code, co.hints, o, leaf, co.fregs);
          const fin = C.finishCode(f, co.code, a2, leaf, co);
          const t1 = performance.now();
          const w = validateAssignment(co.code, fin.code, 'physical', { slotBase: 4 * co.outgoing + co.arrays });
          ms += performance.now() - t1;
          n++;
          if (!w.ok) { bad++; console.log('ALLOC+co', id, pipe, f.name, JSON.stringify(w.failure), fin.code[w.failure.at]); }
          continue;
        }
        const fin = C.finishCode(f, vcode, alloc, leaf, sel);
        const t0 = performance.now();
        const v = validateAssignment(vcode, fin.code, 'physical', { slotBase: 4 * sel.outgoing + sel.arrays });
        ms += performance.now() - t0;
        n++;
        if (!v.ok) { bad++; if (bad < 40) console.log('ALLOC', id, pipe, JSON.stringify(options), f.name, JSON.stringify(v.failure), fin.code[v.failure.at]); }
      }
    }
  }
}
console.log({ validations: n, rejected: bad, ms: +ms.toFixed(1) });
