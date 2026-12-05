// IRWB-071-B probe 6: the coalescing validator against forced merges. Under { coalesce: true }, for each function
// whose variant coalesces: every copy between two virtual registers of one class that the coalescer KEPT (so its
// interference graph has an edge between them) is merged anyway, one at a time, and the result is given to
//   - the equation validator (checkEquations on the selected and the forced code), and
//   - the machine interpreter against the evaluator on the function's 40 cases (rv32.mach-agrees by hand).
// Reported: how many forced merges each rejects. A merge the validator accepts and a run refutes would be an
// unsoundness; a merge it rejects that no run refutes is either a bug the 40 cases miss or an incompleteness.
//   node <ticket>/scripts/06-forced-merges.mjs [--count N] [ids...]     N cases per function (default 40)
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const ci = argv.indexOf('--count');
const count = ci >= 0 ? +argv.splice(ci, 2)[1] : 40;
const ids = argv.length ? argv : projectIds();
const isV = r => r !== undefined && r >= 64;
const tally = { functions: 0, kept: 0, bothAccept: 0, bothReject: 0, onlyValidator: 0, onlyRuns: 0 };
const examples = [];
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const blocks = Program.fromProject(src).artifact(), st = storeOf(blocks.value);
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  let sel;
  try { sel = B.selectMach(blocks, { coalesce: true }, facts).output; } catch { continue; }
  if (!B.wantsCoalescing(sel)) continue;
  const coa = B.coalesceMach(sel).output;
  for (const [fi, f] of coa.fns.entries()) {
    if (!sel.fns[fi].coalesce) continue;
    tally.functions++;
    const fregs = new Set(f.fregs);
    const cases = E.casesFrom(st, f.name, { count, seed: 7, inputs: src.meta?.inputs?.[f.name] ?? {} });
    const fr = st.fn(f.name), sig = { params: fr.params, result: fr.result, ...(fr.results ? { results: fr.results } : {}) };
    const expected = cases.map(c => E.evaluate(st, c.fn, c.args, c.memory, { limit: 2e4 }));
    f.code.forEach((m, pick) => {
      if (!(m.mv && isV(m.rd) && isV(m.rs1) && m.rd !== m.rs1 && fregs.has(m.rd) === fregs.has(m.rs1))) return;
      tally.kept++;
      const ren = r => (r === m.rd ? m.rs1 : r);
      const code = [], origin = [];
      f.code.forEach((x, k) => {
        if (k === pick) return;
        code.push(x.op === 'label' ? x : JSON.parse(JSON.stringify({ ...x, rd: ren(x.rd), rs1: ren(x.rs1), rs2: ren(x.rs2) })));
        origin.push(f.origin[k]);
      });
      const forced = { ...coa, fns: coa.fns.map((g, k) => (k === fi ? { ...g, code, origin } : g)) };
      const v = B.checkEquations(sel, forced);
      let refuted = false;
      for (const [i, c] of cases.entries()) {
        const got = B.runMach(forced, c.fn, c.args, c.memory, sig);
        if (expected[i].limit || got.limit) continue;
        if (!E.agrees(expected[i], { ...got, counts: null })) { refuted = true; break; }
      }
      const kind = v.ok ? (refuted ? 'onlyRuns' : 'bothAccept') : refuted ? 'bothReject' : 'onlyValidator';
      tally[kind]++;
      if (examples.length < 6 || kind === 'onlyRuns' || kind === 'onlyValidator' || kind === 'bothAccept') examples.push(`${id}/${f.name} item ${pick} (${B.showInsn(m, f.fregs)}): ${kind}${v.ok ? '' : ' :: ' + v.reason}`);
    });
  }
}
console.log(`${count} cases per function: ` + JSON.stringify(tally));
console.log('  functions that coalesce; copies the coalescer kept, each force-merged;');
console.log('  bothAccept: validator accepts, no run refutes   bothReject: validator rejects, a run refutes');
console.log('  onlyValidator: validator rejects, 40 cases agree   onlyRuns: validator accepts, a run refutes (unsound)');
for (const e of examples) console.log('  ' + e);
