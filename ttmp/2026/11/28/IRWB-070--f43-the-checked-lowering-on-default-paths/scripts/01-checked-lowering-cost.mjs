// IRWB-070 step 1: the cost of the checked lowering (lowerImageChecked, rv32.image-agrees, 40 cases per function,
// seed 7, the project's check inputs) against the pending one (lowerToImage), per corpus project at r0, O2 and
// `speed`. Read-only. Per (project, pipeline): one untimed warm-up of each path, then REPS interleaved pairs
// (plain, checked, plain, checked, ...), each checked call with a fresh AnalysisManager (the cost a default path
// with no cached facts pays). Prints one JSON line per row and writes the rows to OUT (JSON) if given.
// Run from the repository root after `npm run build`:
//   node <ticket>/scripts/01-checked-lowering-cost.mjs [--reps N] [--out file.json] [ids...]
import { writeFileSync } from 'node:fs';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const REPS = +flag('--reps', 5),
  OUT = flag('--out', null);
const ids = args.length ? args : projectIds();
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
/** The differential evidence of the application's ensures (rv32.image-agrees), from the manager's record. */
const ensures = manager =>
  manager.snapshot().executions.at(-1)?.checks.find(c => c.phase === 'ensures')?.evidence ?? null;
const rows = [];
for (const id of ids) {
  for (const pipe of ['r0', 'O2', 'speed']) {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    if (pipe !== 'r0') await p.pipeline(pipe);
    const art = p.artifact(),
      check = { inputs: p.inputs };
    const checked = async () => {
      const manager = new AnalysisManager();
      try {
        const r = await B.lowerImageChecked(art, {}, { manager, check });
        return { ok: true, image: r.image.revision, ev: ensures(manager) };
      } catch (e) {
        return { ok: false, error: String(e.message).slice(0, 160), ev: ensures(manager) };
      }
    };
    // warm-up (JIT, the caches of the definitions), untimed
    const plainImage = B.lowerToImage(art).image.revision;
    const first = await checked();
    const plain = [],
      check_ = [];
    for (let i = 0; i < REPS; i++) {
      let t = performance.now();
      B.lowerToImage(art);
      plain.push(performance.now() - t);
      t = performance.now();
      await checked();
      check_.push(performance.now() - t);
    }
    const ev = first.ev && {
      total: first.ev.total,
      agree: first.ev.agree,
      disagree: first.ev.disagree,
      inconclusive: first.ev.inconclusive,
    };
    const row = {
      id,
      pipe,
      fns: art.value.fnOrder?.length ?? Object.keys(art.value.fns ?? {}).length,
      plainMs: +median(plain).toFixed(1),
      plainRange: [+Math.min(...plain).toFixed(1), +Math.max(...plain).toFixed(1)],
      checkedMs: +median(check_).toFixed(1),
      checkedRange: [+Math.min(...check_).toFixed(1), +Math.max(...check_).toFixed(1)],
      ratio: +(median(check_) / median(plain)).toFixed(2),
      accepted: first.ok,
      sameImage: first.ok ? first.image === plainImage : null,
      ...(first.ok ? {} : { error: first.error }),
      evidence: ev,
    };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
}
if (OUT) writeFileSync(OUT, JSON.stringify(rows, null, 1));
