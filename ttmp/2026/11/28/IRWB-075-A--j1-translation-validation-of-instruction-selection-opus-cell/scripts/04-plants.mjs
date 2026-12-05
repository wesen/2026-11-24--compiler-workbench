// IRWB-075-A probe 4: the plant table. Each plant of tests/typed/select-symbolic-plants.mjs, on the first of a few
// corpus projects that gives it a place: the symbolic check's outcome for the planted block, the instruction it
// blames, whether that is the planted one, and the message.   node <ticket>/scripts/04-plants.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
import { symbolicPlants } from '../../../../../../tests/typed/select-symbolic-plants.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const projects = ['regalloc-lab', 'bytecode-vm', 'div-checks', 'bounds-lab', 'sort', 'branches', 'sha-chacha', 'lz-roundtrip', 'strings'];
for (const plant of symbolicPlants(B)) {
  let row = `${plant.id.padEnd(22)} no place`;
  for (const id of projects) {
    const art = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
    const facts = { liveness: livenessAnalysis.solveArtifact(art), ranges: rangesAnalysis.solveArtifact(art) };
    const { hit, fns } = plant.fns();
    const sel = B.selectMach(art, {}, facts, { ...B.stepFunctions, ...fns }).output;
    if (!hit.fn) continue;
    const v = B.validateSelection(art, sel, facts);
    const bad = v.blocks.filter(o => o.outcome !== 'equal' && o.fn === hit.fn);
    const f = sel.fns.find(x => x.name === hit.fn);
    const o = bad[0];
    const show = k => (k >= 0 && f.code[k] ? B.showInsn(f.code[k], f.fregs) : '?');
    row = o
      ? `${plant.id.padEnd(22)} ${id}/${hit.fn} ${o.outcome}${o.outcome === 'different' ? ` at ${o.at} \`${show(o.at)}\` (planted ${hit.at} \`${show(hit.at)}\`: ${o.at === hit.at ? 'same' : 'OTHER'}) — ${o.message}` : `: ${o.reason}`}`
      : `${plant.id.padEnd(22)} ${id}/${hit.fn} ACCEPTED (planted ${hit.at} \`${show(hit.at)}\`)`;
    break;
  }
  console.log(row);
}
