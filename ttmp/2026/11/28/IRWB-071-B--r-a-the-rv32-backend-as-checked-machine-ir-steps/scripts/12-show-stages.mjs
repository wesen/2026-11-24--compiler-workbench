// IRWB-071-B probe 12: one function's selected and physical code side by side with the witness, for reading a
// validator verdict by hand.   node <ticket>/scripts/12-show-stages.mjs <project> <function> [from] [to]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const [id, fn, from = 0, to = 1e9] = process.argv.slice(2);
const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
const sel = B.selectMach(blocks, {}, facts).output, phy = B.allocateMach(sel).output;
const s = sel.fns.find(f => f.name === fn), p = phy.fns.find(f => f.name === fn);
p.code.forEach((m, k) => {
  if (k < +from || k > +to) return;
  const o = p.origin[k];
  console.log(`${String(k).padStart(4)}  ${B.showInsn(m).padEnd(34)} <- ${o < 0 ? '(exit)' : String(o).padStart(4) + '  ' + B.showInsn(s.code[o], s.fregs)}   ${m.covers.join(' ')}`);
});
