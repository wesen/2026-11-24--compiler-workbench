// IRWB-069 probe: where one edit's checking cost goes on the default path (before the change).
// Usage: node 02-where-the-time-goes.mjs [project=chess-search] [dist=dist]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const project = process.argv[2] ?? 'chess-search';
const dist = process.argv[3] ?? 'dist';
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
const { AnalysisManager, createArtifact } = await load(`${dist}/framework/contracts/index.js`);
const { Program } = await load(`${dist}/typed/program.js`);
const { projectSource } = await load(`${dist}/typed/project.js`);
const { BlocksIR } = await load(`${dist}/typed/ir.js`);
const { ANALYSES } = await load(`${dist}/typed/analyses.js`);
const { meaningKept } = await load(`${dist}/typed/evaluate.js`);
await installVendor();
// a second build (the base commit's, in out/base/dist) has its own vendor slot
const { setVendor } = await load(`${dist}/typed/vendor.js`);
setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const program = Program.fromProject(projectSource(project, projectFiles(project)));
const origin = program.artifact();
const sites = Object.values(origin.value.values).filter(
  x =>
    x.op === 'add' && !x.type && x.args.length === 2 &&
    x.args.every(id => ['get', 'const'].includes(origin.value.values[id].op)) &&
    new Set(x.args.map(id => JSON.stringify([origin.value.values[id].op, origin.value.values[id].imm]))).size === 2,
);
const manager = new AnalysisManager();
const check = meaningKept({ inputs: program.inputs, seed: 7 });
const time = async (label, f) => {
  const t = performance.now();
  await f();
  return [label, +(performance.now() - t).toFixed(2)];
};
let before = origin;
const row = async art =>
  Object.fromEntries([
    ...(await Promise.all([])),
    ...(await (async () => {
      const out = [];
      for (const name of Object.keys(ANALYSES))
        out.push(await time(name, () => manager.analyseSync(ANALYSES[name], art)));
      out.push(await time('meaning', () => manager.checkInvariant(check, { origin, candidate: art })));
      return out;
    })()),
  ]);
console.log(JSON.stringify({ project, functions: origin.value.fnOrder.length, cold: await row(origin) }));
for (const x of sites.slice(0, 6)) {
  const old = before.value;
  const t = performance.now();
  const candidate = createArtifact(BlocksIR, origin.id, {
    ...old,
    rev: old.rev + 1,
    values: { ...old.values, [x.id]: { ...old.values[x.id], args: old.values[x.id].args.toReversed() } },
  });
  const create = +(performance.now() - t).toFixed(2);
  console.log(JSON.stringify({ fn: x.fn, create, ...(await row(candidate)) }));
  before = candidate;
}
