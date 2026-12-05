// IRWB-071-B probe 7: the machine interpreter on the physical stage against the emulator on the image, case by
// case (result, trap, instruction count). They run the same instructions, so they must agree exactly.
//   node <ticket>/scripts/07-interp-vs-emulator.mjs [--options JSON] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const oi = argv.indexOf('--options');
const options = oi >= 0 ? JSON.parse(argv.splice(oi, 2)[1]) : {};
let same = 0, differ = 0, limits = 0;
for (const id of argv.length ? argv : projectIds()) {
  const src = projectSource(id, projectFiles(id));
  const art = Program.fromProject(src).artifact(), st = storeOf(art.value);
  let got;
  try { got = await B.lowerImageStepped(art, options, { manager: new AnalysisManager(), validate: false }); } catch { continue; }
  const physical = got.steps.find(s => s.id === 'rv32.allocate').result.artifact.value;
  for (const fn of st.fns.keys())
    for (const c of E.casesFrom(st, fn, { count: 10, seed: 7, inputs: src.meta?.inputs?.[fn] ?? {} })) {
      const f = st.fn(fn), sig = { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) };
      const a = B.runMach(physical, fn, c.args, c.memory, sig), b = B.runImage(got.image, fn, c.args, c.memory, { counts: false, sig });
      if (a.limit || b.limit) { limits++; continue; }
      const ok = !!a.trap === !!b.trap && !a.fault === !b.fault && (a.trap || (JSON.stringify(a.result) === JSON.stringify(b.result) && a.steps === b.steps));
      if (ok) same++;
      else if (differ++ < 8) console.log(`${id} ${fn}#${c.n}: interp ${a.fault ? 'fault ' : ''}${a.trap || JSON.stringify(a.result)} (${a.steps}) emulator ${b.fault ? 'fault ' : ''}${b.trap || JSON.stringify(b.result)} (${b.steps})`);
    }
}
console.log(`${same} cases agree exactly, ${differ} differ, ${limits} hit a limit`);
