// IRWB-069 probe: a stream of one-function edits, the six analyses after each (no meaning check), for --cpu-prof.
// Usage: node [--cpu-prof --cpu-prof-dir=DIR] 03-profile-analyses.mjs [project=chess-search] [edits=40] [dist=dist]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [project = 'chess-search', edits = '40', dist = 'dist'] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
const { AnalysisManager, createArtifact } = await load(`${dist}/framework/contracts/index.js`);
const { Program } = await load(`${dist}/typed/program.js`);
const { projectSource } = await load(`${dist}/typed/project.js`);
const { BlocksIR } = await load(`${dist}/typed/ir.js`);
const { ANALYSES } = await load(`${dist}/typed/analyses.js`);
await installVendor();
// a second build (the base commit's, in out/base/dist) has its own vendor slot
const { setVendor } = await load(`${dist}/typed/vendor.js`);
setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
let origin;
if (project === 'candela') {
  const { candelaSource, MAX_SOURCE } = await load('tools/candela.mjs');
  const { ingest } = await load(`${dist}/typed/lift.js`);
  origin = createArtifact(
    BlocksIR,
    project,
    ingest(project, candelaSource(), { tape: true, maxSourceLength: MAX_SOURCE }).toNative(),
  );
} else origin = Program.fromProject(projectSource(project, projectFiles(project))).artifact();
const sites = Object.values(origin.value.values).filter(
  x => x.op === 'add' && !x.type && x.args.length === 2 && x.args[0] !== x.args[1],
);
const manager = new AnalysisManager();
for (const d of Object.values(ANALYSES)) manager.analyseSync(d, origin);
let before = origin,
  create = 0,
  analyse = 0;
const per = Object.fromEntries(Object.keys(ANALYSES).map(k => [k, 0]));
for (let i = 0; i < +edits; i++) {
  const x = before.value.values[sites[i % sites.length].id];
  let t = performance.now();
  const candidate = createArtifact(BlocksIR, origin.id, {
    ...before.value,
    rev: before.value.rev + 1,
    values: { ...before.value.values, [x.id]: { ...x, args: x.args.toReversed() } },
  });
  create += performance.now() - t;
  for (const [k, d] of Object.entries(ANALYSES)) {
    t = performance.now();
    manager.analyseSync(d, candidate);
    const ms = performance.now() - t;
    per[k] += ms;
    analyse += ms;
  }
  before = candidate;
}
const r = x => +(x / +edits).toFixed(2);
console.log(
  JSON.stringify({
    project,
    dist,
    functions: origin.value.fnOrder.length,
    edits: +edits,
    createMs: r(create),
    analyseMs: r(analyse),
    per: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, r(v)])),
  }),
);
