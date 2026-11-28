// IRWB-075-A probe 1: which constructs the selected code of the corpus blocks contains (before any validator exists).
// Per pipeline (r0, O2), per block of every function: intra-block branches by kind (the `why` the selector gives),
// divisions, divmagic sequences, calls, record results, f32 rounding sequences, zero loops.
//   node <ticket>/scripts/01-constructs.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
for (const pipe of ['r0', 'O2']) {
  const count = {}, blocksWith = {};
  let blocks = 0, projects = 0;
  for (const id of projectIds()) {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    try { if (pipe === 'O2') await p.pipeline('O2'); } catch { continue; }
    const art = p.artifact();
    const facts = { liveness: livenessAnalysis.solveArtifact(art), ranges: rangesAnalysis.solveArtifact(art) };
    let sel;
    try { sel = B.selectMach(art, {}, facts).output; } catch { continue; }
    projects++;
    for (const f of sel.fns) {
      let cur = null;
      const flush = () => { if (cur) { blocks++; for (const k of cur) blocksWith[k] = (blocksWith[k] ?? 0) + 1; } };
      for (const m of f.code) {
        if (m.op === 'label' && m.block) { flush(); cur = new Set(); continue; }
        if (!cur) continue;
        const k = m.why === 'division by zero' && m.op !== 'ebreak' ? 'div-zero-test'
          : m.why === 'overflow' ? 'div-overflow-test'
          : m.why?.startsWith('|x|') ? 'f32-round'
          : m.why === 'zero the next word' ? 'zero-loop'
          : m.why === 'checked address' ? 'caddr'
          : ['div', 'rem', 'mulh', 'call'].includes(m.op) ? m.op
          : m.op.endsWith('.s') ? 'f32-op' : null;
        if (k) { count[k] = (count[k] ?? 0) + 1; cur.add(k); }
      }
      flush();
    }
  }
  console.log(pipe, `${projects} projects, ${blocks} blocks`);
  for (const k of Object.keys(count).sort()) console.log(`  ${k.padEnd(18)} ${String(count[k]).padStart(5)} instructions in ${blocksWith[k]} blocks`);
}
