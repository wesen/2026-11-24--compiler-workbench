// IRWB-081-A probe 01: today's two backend compositions per corpus project at r0, one run each after a warm-up,
// and what composing the stepped chain's correspondence costs next to coverEntries. Run from the worktree root
// after `npm run build`: node ttmp/2026/11/28/IRWB-081-A--*/scripts/01-baseline-timings.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const ms = t => (performance.now() - t).toFixed(1);
for (const id of projectIds()) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
  let t = performance.now();
  const s = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
  const stepped = ms(t);
  t = performance.now();
  const pairs = B.correspondencePairs(s.correspondence).size;
  const compose = ms(t);
  t = performance.now();
  const v = await B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager() });
  const validated = ms(t);
  t = performance.now();
  B.coverEntries(blocks, v.image.value);
  const cover = ms(t);
  console.log(`${id.padEnd(22)} stepped ${stepped.padStart(8)} ms  validated ${validated.padStart(8)} ms  compose ${compose.padStart(7)} ms (${pairs} pairs)  coverEntries ${cover.padStart(6)} ms  same image ${s.image.revision === v.image.revision}`);
}
