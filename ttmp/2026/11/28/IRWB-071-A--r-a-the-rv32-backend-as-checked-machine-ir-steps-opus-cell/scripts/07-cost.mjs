// IRWB-071-A probe 7: the cost of the validators against the compile and against the steps they check.
// Per corpus project at O2 (default backend options; coalescing measured under { coalesce: true }), REPS
// repetitions, the measurements interleaved per repetition in a rotating order (the machine is shared):
//   compile        compileImage (today's whole backend, liveness and ranges solved by it)
//   select         select() per function (the step's algorithm; facts precomputed)
//   allocate       allocate() + finishCode() per function
//   coalesce       coalesceCopies() per coalescing function, under { coalesce: true }
//   v.allocate     validateAssignment(virtual, physical) per function       (exact; the allocate step's ensures)
//   v.coalesce     validateAssignment(selected, coalesced) per coalescing function (exact)
//   v.select       rv32.mach-agrees through a fresh manager: reference image (+ its validation) and 40 cases/fn
//   e2e            rv32.image-agrees through a fresh manager (today's checked lowering's ensures), 40 cases/fn
//   steps.pending  lowerImageInSteps with every check pending (the steps as transformations, runner included)
// Prints a JSON row per project (medians, ms) and the totals. Run from the worktree root after `npm run build`:
//   REPS=5 node <this> [projects...] > out.json
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const { liveView, rangeView } = await import('../../../../../../dist/typed/analyses.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const C = await import('../../../../../../dist/typed/backend/compile.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const S = await import('../../../../../../dist/typed/backend/steps.js');
const { select } = await import('../../../../../../dist/typed/backend/select.js');
const { allocate } = await import('../../../../../../dist/typed/backend/regalloc.js');
const { coalesceCopies } = await import('../../../../../../dist/typed/backend/coalesce.js');
const { checkBackendOptions } = await import('../../../../../../dist/typed/backend/options.js');
const { validateAssignment } = await import('../../../../../../dist/typed/backend/validate.js');
const REPS = +(process.env.REPS ?? 5);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : projectIds();

const now = () => performance.now();
const prepared = [];
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  await p.pipeline('O2');
  const art = p.artifact(), st = storeOf(art.value), o = checkBackendOptions({});
  const { liveness, ranges } = C.factsFor(art, o, {});
  const plain = await S.lowerImageInSteps(art, {}, { manager: new AnalysisManager(), pending: true });
  const virt = plain.steps[0].result.artifact, phys = plain.steps[1].result.artifact;
  const co = await S.lowerImageInSteps(art, { coalesce: true }, { manager: new AnalysisManager(), pending: true });
  const coStep = co.steps.find(s => s.step === 'typed.coalesce');
  prepared.push({ id, art, st, o, liveness, ranges, virt, phys, coIn: co.steps[0].result.artifact.value, coOut: coStep?.result.artifact.value,
    fns: Object.keys(virt.value.fns).length, insns: plain.image.value.insns.length });
}
const M = {
  compile: x => C.compileImage(x.art),
  select: x => { for (const f of x.st.fns.values()) select({ st: x.st, f, o: x.o, live: liveView(x.liveness, x.st, f.name), ranges: rangeView(x.ranges, x.st, f.name) }); },
  allocate: x => {
    for (const name of x.virt.value.fnOrder) {
      const f = x.virt.value.fns[name];
      const a = allocate(f.code, new Map(f.hints), x.o, f.leaf, new Set(f.fregs));
      C.finishCode({ name, id: `fn:${name}` }, f.code, a, f.leaf, { fregs: new Set(f.fregs), outgoing: f.outgoing, arrays: f.arrays });
    }
  },
  coalesce: x => {
    if (!x.coOut) return;
    for (const f of Object.values(x.coIn.fns)) if (f.coalesceBy)
      coalesceCopies({ code: f.code, localReg: f.localReg, hints: new Map(f.hints), vregs: f.vregs, fregs: new Set(f.fregs), outgoing: f.outgoing, arrays: f.arrays }, { block: new Map(f.coalesceBy), edges: [] });
  },
  'v.allocate': x => {
    for (const name of x.virt.value.fnOrder) {
      const a = x.virt.value.fns[name];
      const v = validateAssignment(a.code, x.phys.value.fns[name].code, 'physical', { slotBase: 4 * a.outgoing + a.arrays });
      if (!v.ok) throw new Error(`${x.id} ${name} rejected`);
    }
  },
  'v.coalesce': x => {
    if (!x.coOut) return;
    for (const f of Object.values(x.coIn.fns)) if (f.coalesceBy)
      if (!validateAssignment(f.code, x.coOut.fns[f.name].code, 'virtual').ok) throw new Error(`${x.id} ${f.name} coalesce rejected`);
  },
  'v.select': async x => {
    // a fresh artifact value each time, so the reference image is rebuilt (it is cached per value)
    const mach = { ...x.virt, value: { ...x.virt.value } };
    const ev = await new AnalysisManager().checkInvariant(S.machAgrees(), { program: x.art, mach });
    if (!ev.ok) throw new Error(`${x.id} select check rejected`);
  },
  e2e: async x => {
    const ev = await new AnalysisManager().checkInvariant(B.imageAgrees(), { program: x.art, image: x.phys && (await imageOf(x)) });
    if (!ev.ok) throw new Error(`${x.id} e2e rejected`);
  },
  'steps.pending': x => S.lowerImageInSteps(x.art, {}, { manager: new AnalysisManager(), pending: true }),
};
const images = new Map();
const imageOf = async x => images.get(x.id) ?? (images.set(x.id, B.lowerToImage(x.art).image), images.get(x.id));
for (const x of prepared) await imageOf(x);
const names = Object.keys(M);
const times = new Map(prepared.map(x => [x.id, Object.fromEntries(names.map(n => [n, []]))]));
for (let r = 0; r < REPS; r++)
  for (const x of prepared) {
    const order = names.map((_, k) => names[(k + r) % names.length]);
    for (const n of order) {
      const t0 = now();
      await M[n](x);
      times.get(x.id)[n].push(now() - t0);
    }
  }
const med = a => { const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
const rows = prepared.map(x => {
  const t = times.get(x.id);
  return { id: x.id, fns: x.fns, insns: x.insns, ...Object.fromEntries(names.map(n => [n, +med(t[n]).toFixed(2)])),
    spread: Object.fromEntries(names.map(n => [n, [+Math.min(...t[n]).toFixed(2), +Math.max(...t[n]).toFixed(2)]])) };
});
const total = Object.fromEntries(names.map(n => [n, +rows.reduce((s, r) => s + r[n], 0).toFixed(1)]));
console.log(JSON.stringify({ reps: REPS, rows, total }, null, 1));
