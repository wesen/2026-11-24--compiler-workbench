// IRWB-075-A probe 7: the same plants under today's sampled check (lowerImageStepped, default selection): rejected
// or not, and what it blames (a statement), for comparison with probe 4.   node <ticket>/scripts/07-plants-sampled.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
import { symbolicPlants } from '../../../../../../tests/typed/select-symbolic-plants.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const projects = ['regalloc-lab', 'bytecode-vm', 'div-checks', 'bounds-lab', 'sort'];
for (const plant of symbolicPlants(B)) {
  for (const id of projects) {
    const src = projectSource(id, projectFiles(id)), art = Program.fromProject(src).artifact();
    const { hit, fns } = plant.fns();
    const e = await B.lowerImageStepped(art, {}, { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs }, fns }).then(() => null, x => x);
    if (!hit.fn) continue;
    const t = e?.traces?.[0];
    console.log(`${plant.id.padEnd(22)} ${id}/${hit.fn}: ${e ? `rejected by ${e.check}${t ? `, blames ${t.problem.output} [${t.statements.join(', ')}]` : ''}` : 'ACCEPTED'}`);
    break;
  }
}
