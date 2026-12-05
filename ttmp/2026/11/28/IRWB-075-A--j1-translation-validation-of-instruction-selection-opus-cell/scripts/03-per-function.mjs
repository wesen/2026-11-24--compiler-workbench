// IRWB-075-A probe 3: the symbolic check's time per function of one project (to find a slow block), with each
// function's block count, instruction count and outcomes.   node <ticket>/scripts/03-per-function.mjs <id> [--O2]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const [id, o2] = process.argv.slice(2);
const p = Program.fromProject(projectSource(id, projectFiles(id)));
if (o2) await p.pipeline('O2');
const art = p.artifact();
const facts = { liveness: livenessAnalysis.solveArtifact(art), ranges: rangesAnalysis.solveArtifact(art) };
const sel = B.selectMach(art, {}, facts).output;
for (const f of sel.fns) {
  const t0 = performance.now();
  const v = B.validateSelection(art, { ...sel, fns: [f] }, facts);
  const ms = performance.now() - t0;
  const by = {}; for (const o of v.blocks) by[o.outcome] = (by[o.outcome] ?? 0) + 1;
  console.log(`${f.name.padEnd(24)} ${ms.toFixed(1).padStart(9)} ms  ${f.code.length} insns  ${JSON.stringify(by)}`);
}
