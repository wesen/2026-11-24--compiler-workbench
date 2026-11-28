// IRWB-071-B probe 13: one function's selected code beside its coalesced code (under { coalesce: true }), for
// reading a forced-merge verdict by hand.   node <ticket>/scripts/13-show-coalesced.mjs <project> <function>
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const [id, fn] = process.argv.slice(2);
const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
const sel = B.selectMach(blocks, { coalesce: true }, facts).output, coa = B.coalesceMach(sel).output;
const s = sel.fns.find(f => f.name === fn), c = coa.fns.find(f => f.name === fn);
c.code.forEach((m, k) => console.log(`${String(k).padStart(4)}  ${B.showInsn(m, c.fregs).padEnd(30)} <- ${String(c.origin[k]).padStart(4)}  ${B.showInsn(s.code[c.origin[k]], s.fregs).padEnd(30)} ${m.covers.at(-1) ?? ''}`));
