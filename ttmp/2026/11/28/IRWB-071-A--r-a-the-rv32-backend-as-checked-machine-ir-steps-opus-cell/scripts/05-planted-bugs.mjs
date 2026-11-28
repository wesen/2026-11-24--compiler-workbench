// IRWB-071-A probe 5: the planted-bug table. For each plant of tests/typed/backend-steps-plants.mjs: the stepwise
// lowering with every check (which step rejects, why, the traced statement), and the same lowering pending with
// only today's end-to-end check (rv32.image-agrees on the final image), to show the bug is real and what today's
// check says about it. Run from the worktree root after `npm run build`: node <this> [--json]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
const { PLANTS } = await import('../../../../../../tests/typed/backend-steps-plants.mjs');
const rows = [];
for (const p of PLANTS) {
  const prog = Program.fromProject(projectSource(p.project, projectFiles(p.project)));
  const art = prog.artifact(), st = storeOf(art.value);
  const row = { bug: p.bug, project: p.project, options: p.options, expected: p.step };
  try {
    await S.lowerImageInSteps(art, p.options, { manager: new AnalysisManager(), plant: p.plant });
    row.rejectedBy = null;
  } catch (e) {
    if (!(e instanceof S.StepRejected)) throw e;
    row.rejectedBy = e.step;
    row.reason = e.reason.replace(/^\[contractRejected\] /, '').slice(0, 220);
    const show = t => t && { entity: t.entity, side: t.side, statements: t.statements.map(s => `${s} (${st.get(s).op})`) };
    row.at = show(e.trace?.at);
    row.neededBy = show(e.trace?.neededBy);
    delete row.trace;
  }
  const pending = await S.lowerImageInSteps(art, p.options, { manager: new AnalysisManager(), plant: p.plant, pending: true });
  const ev = await new AnalysisManager().checkInvariant(B.imageAgrees(), { program: art, image: pending.image });
  row.endToEnd = ev.ok ? 'accepted' : ev.reason.slice(0, 160);
  rows.push(row);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
else for (const r of rows) console.log(r);
