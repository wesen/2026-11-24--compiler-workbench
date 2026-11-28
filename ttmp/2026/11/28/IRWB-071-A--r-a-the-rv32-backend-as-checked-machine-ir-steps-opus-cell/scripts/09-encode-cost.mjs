// IRWB-071-A probe 9: the encode step against its exact check, per corpus project at O2 (default options), REPS
// repetitions interleaved: `encode` = relaxBranches + encodeImage over the physical code (the step's algorithm),
// `v.encode` = checkEncoding (rv32.encoding-faithful). Prints medians per project and totals (ms).
// Run from the worktree root after `npm run build`: REPS=5 node <this> [projects...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const C = await import('../../../../../../dist/typed/backend/compile.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
const { checkEncoding } = await import('../../../../../../dist/typed/backend/encode-check.js');
const REPS = +(process.env.REPS ?? 5);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds();
const xs = [];
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  await p.pipeline('O2');
  const r = await S.lowerImageInSteps(p.artifact(), {}, { manager: new AnalysisManager(), pending: true });
  xs.push({ id, phys: r.steps.at(-2).result.artifact.value, image: r.image.value });
}
const M = {
  encode: x => {
    const v = x.phys;
    C.encodeImage({ program: v.program, source: v.source, options: v.options }, v.fnOrder.map(n => {
      const f = v.fns[n];
      return { name: n, code: C.relaxBranches(f.code), frame: f.frame, saved: f.saved, spills: f.spills, regs: f.regs, vregs: f.vregs, leaf: f.leaf, sig: f.sig };
    }));
  },
  'v.encode': x => {
    if (checkEncoding(x.phys.fnOrder, Object.fromEntries(x.phys.fnOrder.map(n => [n, x.phys.fns[n].code])), x.image)) throw new Error(x.id);
  },
};
const t = new Map(xs.map(x => [x.id, { encode: [], 'v.encode': [] }]));
for (let r = 0; r < REPS; r++)
  for (const x of xs)
    for (const n of r % 2 ? ['v.encode', 'encode'] : ['encode', 'v.encode']) {
      const t0 = performance.now();
      M[n](x);
      t.get(x.id)[n].push(performance.now() - t0);
    }
const med = a => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
const rows = xs.map(x => ({ id: x.id, encode: +med(t.get(x.id).encode).toFixed(2), 'v.encode': +med(t.get(x.id)['v.encode']).toFixed(2) }));
console.log(JSON.stringify({ reps: REPS, total: { encode: +rows.reduce((s, r) => s + r.encode, 0).toFixed(1), 'v.encode': +rows.reduce((s, r) => s + r['v.encode'], 0).toFixed(1) },
  top: rows.sort((a, b) => b.encode - a.encode).slice(0, 5) }));
