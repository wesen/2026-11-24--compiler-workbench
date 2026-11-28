// IRWB-071-B probe 8: where the time of an unchecked stepped lowering goes. Per step: the step function alone,
// making its output an artifact (freeze, canonical hash, validation), listing both sides' entities, and the
// whole pending application by the runner; then composing the three correspondences.
//   node <ticket>/scripts/08-step-overhead.mjs [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { createIRArtifact, openIR, composeCorrespondence } = await import('../../../../../../dist/framework/ir/index.js');
const { applyTransformation } = await import('../../../../../../dist/framework/passes/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['regalloc-lab', 'bytecode-vm', 'sha-chacha'];
const ms = f => { const t0 = performance.now(); const r = f(); return [performance.now() - t0, r]; };
for (const id of ids) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  const steps = B.backendSteps();
  for (let round = 0; round < 3; round++) {
    const line = [];
    const [f1, sel] = ms(() => B.selectMach(blocks, {}, facts).output);
    const [a1, selArt] = ms(() => createIRArtifact(B.machAdapter, 'm:sel', sel));
    const [e1] = ms(() => openIR(selArt, B.machAdapter).graph().entities.length);
    const [f2, phy] = ms(() => B.allocateMach(sel).output);
    const [a2, phyArt] = ms(() => createIRArtifact(B.machAdapter, 'm:phy', phy));
    const [e2] = ms(() => openIR(phyArt, B.machAdapter).graph().entities.length);
    const [f3, img] = ms(() => B.encodeMach(phy).output);
    const [a3, imgArt] = ms(() => createIRArtifact(B.imageAdapter, 'm:img', img));
    const [e3] = ms(() => openIR(imgArt, B.imageAdapter).graph().entities.length);
    const manager = new AnalysisManager(), pending = { pending: { reason: 'probe' } };
    let t0 = performance.now();
    const r1 = await applyTransformation(steps.select, blocks, { manager, params: {}, ...pending });
    const s1 = performance.now() - t0; t0 = performance.now();
    const r2 = await applyTransformation(steps.allocate, r1.artifact, { manager, params: {}, ...pending });
    const s2 = performance.now() - t0; t0 = performance.now();
    const r3 = await applyTransformation(steps.encode, r2.artifact, { manager, params: {}, ...pending });
    const s3 = performance.now() - t0;
    const [c] = ms(() => composeCorrespondence(composeCorrespondence(r1.correspondence, r2.correspondence), r3.correspondence));
    if (round === 2)
      console.log(`${id}: select fn ${f1.toFixed(1)} artifact ${a1.toFixed(1)} graph ${e1.toFixed(1)} step ${s1.toFixed(1)} | allocate fn ${f2.toFixed(1)} artifact ${a2.toFixed(1)} graph ${e2.toFixed(1)} step ${s2.toFixed(1)} | encode fn ${f3.toFixed(1)} artifact ${a3.toFixed(1)} graph ${e3.toFixed(1)} step ${s3.toFixed(1)} | compose ${c.toFixed(1)}`);
  }
}
