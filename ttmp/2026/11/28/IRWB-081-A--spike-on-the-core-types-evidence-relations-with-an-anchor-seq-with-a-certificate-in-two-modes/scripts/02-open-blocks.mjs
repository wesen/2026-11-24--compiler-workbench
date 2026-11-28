// IRWB-081-A probe 02: which corpus projects at r0 have blocks the symbolic selection check leaves open
// (inconclusive), so the chain test of firstDecided(symbolic, sampled) exercises its fallback.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
for (const id of projectIds()) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  const mach = B.selectMach(blocks, {}, facts).output;
  const v = B.validateSelection(blocks, mach, facts);
  const open = v.blocks.filter(b => b.outcome === 'inconclusive');
  if (open.length) console.log(id, v.blocks.length, open.length, open.map(b => `${b.fn}/${b.block}: ${b.reason}`).slice(0, 2).join(' | '));
}
