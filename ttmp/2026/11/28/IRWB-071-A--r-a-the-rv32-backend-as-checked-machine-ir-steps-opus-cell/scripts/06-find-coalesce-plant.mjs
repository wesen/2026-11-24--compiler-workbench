// IRWB-071-A probe 6: where a coalescing bug can be planted. Under { coalesce: true }, list the functions whose
// variant choice took coalescing, and the virtual copies the coalescer kept (both sides virtual): merging one of
// those is the planted "interfering copy merged". Run from the worktree root after `npm run build`.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  const r = await S.lowerImageInSteps(p.artifact(), { coalesce: true }, { manager: new AnalysisManager(), pending: true });
  const co = r.steps.find(s => s.step === 'typed.coalesce');
  if (!co) continue;
  for (const f of Object.values(co.result.artifact.value.fns)) {
    if (!f.coalesceBy) continue;
    const kept = f.code.filter(m => m.mv && m.rd >= 64 && m.rs1 >= 64 && m.rd !== m.rs1).length;
    const removed = r.steps[0].result.artifact.value.fns[f.name].code.filter(m => m.op !== 'label').length - f.code.filter(m => m.op !== 'label').length;
    console.log(id, f.name, { removed, kept });
  }
}
