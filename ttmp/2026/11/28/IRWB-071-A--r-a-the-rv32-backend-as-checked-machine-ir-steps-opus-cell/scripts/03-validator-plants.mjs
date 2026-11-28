// IRWB-071-A probe 3: the equation validator is not vacuous. On every function of a few projects, plant each
// allocation bug in finishCode's output and count how many the validator rejects:
//   drop-reload   remove one spill reload
//   same-reg      give one virtual register's instructions another live value's register (rewrite rd/rs in its range)
//   swap-ops      swap the source registers of one two-operand instruction (a wrong register read)
//   no-save       drop one callee-saved register's save
// Run from the worktree root after `npm run build`: node <this> [projects...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const C = await import('../../../../../../dist/typed/backend/compile.js');
const { checkBackendOptions } = await import('../../../../../../dist/typed/backend/options.js');
const { validateAssignment } = await import('../../../../../../dist/typed/backend/validate.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const { runImage } = await import('../../../../../../dist/typed/backend/run.js');
// soundness: an accepted mutant must agree with the evaluator (100 cases of every function, through the whole image)
const imageOf = (art, st, o, fname, code) => {
  const { liveness, ranges } = C.factsFor(art, o, {});
  const perFn = [...st.fns.values()].map(f => {
    const x = C.compileFunction(st, f, o, liveness, ranges);
    return { name: f.name, code: f.name === fname ? C.relaxBranches(code) : x.fin.code, frame: x.fin.frame, saved: x.fin.saved,
      spills: x.fin.spills, regs: x.fin.regs, vregs: x.sel.vregs, leaf: x.leaf, sig: C.sigOf(f) };
  });
  return C.encodeImage({ program: art.value.program, source: null, options: o }, perFn, c => st.has(c));
};
let unsound = 0, acceptedChecked = 0;
const agreesAll = (art, st, o, fname, code) => {
  const img = imageOf(art, st, o, fname, code);
  for (const fn of st.fns.keys())
    for (const c of E.casesFrom(st, fn, { count: 100, seed: 7 })) {
      const want = E.evaluate(st, fn, c.args, c.memory, { limit: 2e4 });
      const f = st.fn(fn);
      const got = runImage(img, fn, c.args, c.memory, { limit: 2e5, counts: false, sig: { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) } });
      if (want.limit || got.limit) continue;
      if (!E.agrees(want, { ...got, counts: null })) return false;
    }
  return true;
};
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['pressure', 'calls', 'regalloc-lab', 'sort', 'bytecode-vm'];
const tally = {};
const count = (k, rejected) => { tally[k] ??= { planted: 0, rejected: 0 }; tally[k].planted++; if (rejected) tally[k].rejected++; };
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  await p.pipeline('O2');
  const art = p.artifact(), st = storeOf(art.value);
  for (const options of [{}, { registers: 2 }]) {
    const o = checkBackendOptions(options);
    const { liveness, ranges } = C.factsFor(art, o, {});
    for (const f of st.fns.values()) {
      const { sel, alloc, leaf } = C.compileFunction(st, f, o, liveness, ranges);
      const fin = C.finishCode(f, sel.code, alloc, leaf, sel);
      const check = code => validateAssignment(sel.code, code, 'physical', { slotBase: 4 * sel.outgoing + sel.arrays }).ok;
      if (!check(fin.code)) throw new Error(`${id} ${f.name}: unplanted rejected`);
      fin.code.forEach((m, i) => {
        if (m.spill === 'reload') {
          const code = fin.code.filter((_, k) => k !== i);
          const rejected = !check(code);
          count('drop-reload', rejected);
          if (!rejected) { acceptedChecked++; if (!agreesAll(art, st, o, f.name, code)) { unsound++; console.log('UNSOUND drop-reload', id, f.name, i); } }
        }
        if (m.rs1 !== undefined && m.rs2 !== undefined && m.rs1 !== m.rs2 && m.rs1 > 4 && m.rs2 > 4 && !m.mv)
          count('swap-ops', !check(fin.code.map((x, k) => (k === i ? { ...x, rs1: x.rs2, rs2: x.rs1 } : x))));
        if (m.note?.startsWith('save ')) count('no-save', !check(fin.code.filter((_, k) => k !== i)));
      });
      // same-reg: for each pair of assigned virtual registers with distinct registers of one class, move the second
      // onto the first's register in all its instructions (a sample of pairs)
      const regs = [...alloc.assign].filter(([v]) => !sel.fregs.has(v)).slice(0, 8);
      for (const [v1, r1] of regs) for (const [v2, r2] of regs) {
        if (v1 >= v2 || r1 === r2) continue;
        const code = C.finishCode(f, sel.code, { assign: new Map([...alloc.assign].map(([v, r]) => [v, v === v2 ? r1 : r])), spilled: alloc.spilled }, leaf, sel).code;
        // whether the two intervals overlap decides if the merge is a bug: the validator must reject iff they interfere
        const rejected = !check(code);
        count('same-reg', rejected);
        if (!rejected) { acceptedChecked++; if (!agreesAll(art, st, o, f.name, code)) { unsound++; console.log('UNSOUND same-reg', id, f.name, v1, v2); } }
      }
    }
  }
}
console.log(tally, { acceptedChecked, unsound });
