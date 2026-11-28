// IRWB-071-B probe 4: one plant on one project, with the rejection's full evidence (for debugging a validator).
//   node <ticket>/scripts/04-one-plant.mjs <plant-id> <project> [--options JSON]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
import { plants } from '../../../../../../tests/typed/backend-steps-plants.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const [plantId, id] = process.argv.slice(2);
const src = projectSource(id, projectFiles(id));
const art = Program.fromProject(src).artifact();
const plant = plants(B).find(p => p.id === plantId);
const { hit, fns } = plant.fns();
try {
  await B.lowerImageStepped(art, plant.options, { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs }, fns });
  console.log('accepted; planted at', hit.at);
} catch (e) {
  console.log('planted at', hit.at);
  console.log(e.name, e.message.slice(0, 400));
  console.log(JSON.stringify(e.evidence ?? null).slice(0, 800));
  console.log(JSON.stringify(e.traces ?? null, null, 1).slice(0, 1500));
  if (e.name !== 'StepRejected') console.log(e.stack);
}
