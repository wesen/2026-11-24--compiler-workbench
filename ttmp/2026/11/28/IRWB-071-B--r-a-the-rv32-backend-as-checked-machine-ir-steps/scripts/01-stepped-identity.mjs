// IRWB-071-B probe 1: the step functions, called directly (no runner), on every corpus project under r0, O2 and
// speed: is the stepped image the image of compileImage, and do the validators accept every function?
//   node <ticket>/scripts/01-stepped-identity.mjs [--options '{"coalesce":true}'] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const argv = process.argv.slice(2);
const oi = argv.indexOf('--options');
const options = oi >= 0 ? JSON.parse(argv.splice(oi, 2)[1]) : {};
const ids = argv.length ? argv : projectIds();
let bad = 0, fnsN = 0, total = 0;
for (const id of ids) for (const pipe of ['r0', 'O2', 'speed']) {
  let p;
  try {
    p = Program.fromProject(projectSource(id, projectFiles(id)));
    if (pipe !== 'r0') await p.pipeline(pipe);
  } catch (e) { console.log(`${id} ${pipe}: pipeline error ${String(e.message).slice(0, 80)}`); continue; }
  const blocks = p.artifact();
  let ref;
  try { ref = B.compileImage(blocks, options); } catch (e) { console.log(`${id} ${pipe}: compileImage refuses: ${String(e.message).slice(0, 80)}`); continue; }
  total++;
  try {
    const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
    const sel = B.selectMach(blocks, options, facts).output;
    let virt = sel, coa = null;
    if (B.wantsCoalescing(sel)) { virt = B.coalesceMach(sel).output; coa = B.checkEquations(sel, virt); }
    const phy = B.allocateMach(virt).output;
    const img = B.encodeMach(phy).output;
    const same = JSON.stringify(img) === JSON.stringify(ref);
    const eq = B.checkEquations(virt, phy);
    const dec = B.checkEncoding(phy, img);
    fnsN += phy.fns.length;
    const ok = same && eq.ok && dec.ok && (!coa || coa.ok);
    if (!ok) {
      bad++;
      console.log(`${id} ${pipe}: identical ${same} equations ${eq.ok} decode ${dec.ok}${coa ? ' coalesce ' + coa.ok : ''}`);
      for (const r of [coa, eq, dec]) if (r && !r.ok) console.log('   ', r.reason, JSON.stringify(r.evidence?.problems?.slice(0, 3)));
    }
  } catch (e) { bad++; console.log(`${id} ${pipe}: threw ${e.stack.split('\n').slice(0, 4).join(' | ')}`); }
}
console.log(`${total} compilations, ${fnsN} functions, ${bad} with a difference or a rejection`);
