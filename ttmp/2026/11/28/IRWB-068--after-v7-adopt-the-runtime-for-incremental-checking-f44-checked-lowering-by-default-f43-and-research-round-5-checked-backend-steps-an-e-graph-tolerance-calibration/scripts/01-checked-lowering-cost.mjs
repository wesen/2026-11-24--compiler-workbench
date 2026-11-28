// IRWB-068 guide probe: cost of the checked lowering (lowerImageChecked, rv32.image-agrees at 40 cases per function)
// against the pending one (lowerToImage), after O2, on a few corpus projects. Read-only; prints one line per project.
// Run from the repository root after `npm run build`: node <ticket>/scripts/01-checked-lowering-cost.mjs [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['first-steps', 'bytecode-vm', 'regex-nfa', 'chess-search'];
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const p = Program.fromProject(src);
  await p.pipeline('O2');
  const t0 = performance.now();
  const plain = B.lowerToImage(p.head);
  const t1 = performance.now();
  const checked = await B.lowerImageChecked(p.head, {}, { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs } });
  const t2 = performance.now();
  const same = plain.image.value.insns.length === checked.image.value.insns.length;
  console.log(`${id}: functions ${p.head.value.fnOrder?.length ?? '?'}  lowerToImage ${(t1 - t0).toFixed(1)} ms  lowerImageChecked ${(t2 - t1).toFixed(1)} ms  same length ${same}`);
}
