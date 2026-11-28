// IRWB-071-A probe 8: the encode step's exact check (encode-check.ts, rv32.encoding-faithful) on the whole corpus,
// at r0 and O2, under four option sets: every image must read back, word by word through the disassembler, as the
// physical machine code it was encoded from. Prints every rejection and the check's total time.
// Run from the worktree root after `npm run build`: node <this> [projects...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
const { checkEncoding } = await import('../../../../../../dist/typed/backend/encode-check.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds();
let n = 0, bad = 0, ms = 0;
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const pipe of ['r0', 'O2']) {
    if (pipe === 'O2') await p.pipeline('O2');
    for (const options of [{}, { registers: 1 }, { coalesce: true }, { chains: true, coalesce: true, homes: true }]) {
      const r = await S.lowerImageInSteps(p.artifact(), options, { manager: new AnalysisManager(), pending: true });
      const phys = r.steps.at(-2).result.artifact.value;
      const t0 = performance.now();
      const f = checkEncoding(phys.fnOrder, Object.fromEntries(phys.fnOrder.map(k => [k, phys.fns[k].code])), r.image.value);
      ms += performance.now() - t0;
      n++;
      if (f) { bad++; console.log(id, pipe, JSON.stringify(options), JSON.stringify(f)); }
    }
  }
}
console.log({ images: n, rejected: bad, ms: +ms.toFixed(1) });
