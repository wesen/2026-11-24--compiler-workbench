// IRWB-071-A probe 1: the shape of the corpus's machine code under the default backend, at r0 and O2:
// functions, virtual registers per function (max), whether a spill-everything frame would fit 12-bit offsets,
// the ops selection emits, and lowerToImage time per project. Run from the worktree root after `npm run build`.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const ops = new Map();
let fns = 0, over = 0, maxV = 0, maxAt = '';
for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const pipe of ['r0', 'O2']) {
    if (pipe === 'O2') await p.pipeline('O2');
    const t0 = performance.now();
    const img = B.lowerToImage(p.artifact()).image.value;
    const ms = performance.now() - t0;
    for (const f of Object.values(img.fns)) {
      fns++;
      if (f.vregs > maxV) { maxV = f.vregs; maxAt = `${id}/${pipe}/${f.name}`; }
      if (f.vregs * 4 + 64 > 2032) over++;
    }
    for (const m of img.insns) ops.set(m.op, (ops.get(m.op) ?? 0) + 1);
    if (pipe === 'O2') console.log(id, Object.keys(img.fns).length, 'fns', img.insns.length, 'insns', ms.toFixed(1), 'ms');
  }
}
console.log({ fns, over, maxV, maxAt });
console.log([...ops].sort((a, b) => b[1] - a[1]).map(([o, n]) => `${o}:${n}`).join(' '));
