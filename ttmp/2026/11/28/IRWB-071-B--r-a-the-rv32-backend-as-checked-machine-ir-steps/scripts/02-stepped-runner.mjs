// IRWB-071-B probe 2: lowerImageStepped through the runner (all four checks on), per corpus project at r0 and
// after O2: the image equals compileImage's, the composed correspondence relates the same entities as
// imageCorrespondence, and every step's check accepts.
//   node <ticket>/scripts/02-stepped-runner.mjs [--options JSON] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { createIRArtifact } = await import('../../../../../../dist/framework/ir/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const oi = argv.indexOf('--options');
const options = oi >= 0 ? JSON.parse(argv.splice(oi, 2)[1]) : {};
const ids = argv.length ? argv : projectIds();
let bad = 0, total = 0;
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const p = Program.fromProject(src);
  const arts = [['r0', p.artifact()]];
  try { await p.pipeline('O2'); arts.push(['O2', p.artifact()]); } catch (e) { console.log(`${id}: O2 error`); }
  for (const [pipe, art] of arts) {
    let want;
    try { want = createIRArtifact(B.imageAdapter, `img:${art.value.program}`, B.compileImage(art, options)); }
    catch (e) { console.log(`${id} ${pipe}: compileImage refuses`); continue; }
    total++;
    try {
      const t0 = performance.now();
      const got = await B.lowerImageStepped(art, options, { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs } });
      const ms = performance.now() - t0;
      const same = got.image.revision === want.revision;
      const a = B.correspondencePairs(got.correspondence), b = B.correspondencePairs(B.imageCorrespondence(art, want));
      const onlyA = [...a].filter(x => !b.has(x)), onlyB = [...b].filter(x => !a.has(x));
      const ok = same && !onlyA.length && !onlyB.length;
      if (!ok) bad++;
      console.log(`${id} ${pipe}: ${ok ? 'ok' : 'DIFFERS'} image ${same} pairs ${a.size}/${b.size} steps ${got.steps.map(s => s.id.slice(5)).join(',')} ${ms.toFixed(0)} ms`);
      if (onlyA.length || onlyB.length) console.log('   only composed:', onlyA.slice(0, 4), ' only image:', onlyB.slice(0, 4));
    } catch (e) { bad++; console.log(`${id} ${pipe}: ${e.name} ${String(e.message).slice(0, 600)}`); }
  }
}
console.log(`${total} lowerings, ${bad} bad`);
