// IRWB-071-A probe 4: the stepwise lowering (steps.ts) on the corpus, at r0 and O2, under the default options and
// IRWB-003's: its image equals lowerToImage's (revision), and its composed correspondence relates the same
// typed.blocks entities to the same image instructions as imageCorrespondence. With CHECK=1 every step's ensures
// runs too. Run from the worktree root after `npm run build`: [CHECK=1] node <this> [projects...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds();
const check = !!process.env.CHECK;
/** A correspondence as a relation: source -> sorted targets (pairs), and the targets no source reaches. */
export const relation = c => {
  const to = new Map(c.sourceEntities.map(s => [s, new Set()])), reached = new Set();
  for (const e of c.entries) for (const f of e.from) for (const t of e.to) { to.get(f).add(t); reached.add(t); }
  return JSON.stringify({ pairs: [...to].map(([s, ts]) => [s, [...ts].sort()]), orphans: c.targetEntities.filter(t => !reached.has(t)) });
};
let n = 0, bad = 0;
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  for (const pipe of ['r0', 'O2']) {
    if (pipe === 'O2') await p.pipeline('O2');
    const art = p.artifact();
    for (const options of [{}, { registers: 2 }, { coalesce: true }, { chains: true, coalesce: true, homes: true }]) {
      const want = B.lowerToImage(art, options);
      try {
        const got = await S.lowerImageInSteps(art, options, { manager: new AnalysisManager(), pending: !check });
        n++;
        const same = got.image.revision === want.image.revision;
        const rel = relation(got.correspondence) === relation(want.correspondence);
        if (!same || !rel) { bad++; console.log('DIFF', id, pipe, JSON.stringify(options), { same, rel }); }
      } catch (e) {
        bad++;
        console.log('ERR', id, pipe, JSON.stringify(options), e.message.slice(0, 300));
      }
    }
  }
}
console.log({ lowerings: n, bad, check });
