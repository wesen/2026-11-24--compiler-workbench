// IRWB-069 probe: the meaning check alone after one-function edits of a function without callers (E1's
// controlled edit), for --cpu-prof: what does `checkInvariant(meaningKept)` do per edit besides the edited
// function's cases?   node --cpu-prof --cpu-prof-dir=DIR 09-profile-meaning.mjs [project=chess-search] [edits=12]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [project = 'chess-search', edits = '12', dist = 'dist'] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
const { AnalysisManager, createArtifact } = await load(`${dist}/framework/contracts/index.js`);
const { Program } = await load(`${dist}/typed/program.js`);
const { projectSource } = await load(`${dist}/typed/project.js`);
const { BlocksIR } = await load(`${dist}/typed/ir.js`);
const { meaningKept } = await load(`${dist}/typed/evaluate.js`);
const { closureOf } = await load(`${dist}/typed/parts.js`);
await installVendor();
const program = Program.fromProject(projectSource(project, projectFiles(project)));
const origin = program.artifact();
const v = origin.value;
const uncalled = v.fnOrder.filter(f => v.fnOrder.every(g => g === f || !closureOf(v, g).includes(f)));
const sites = Object.values(v.values).filter(
  x => x.op === 'add' && !x.type && x.args.length === 2 && x.args[0] !== x.args[1] && uncalled.includes(x.fn.slice(3)),
);
const manager = new AnalysisManager();
const check = meaningKept({ inputs: program.inputs, seed: 7 });
await manager.checkInvariant(check, { origin, candidate: origin });
let before = origin,
  ms = 0,
  cpu = 0;
for (let i = 0; i < +edits; i++) {
  const x = before.value.values[sites[i % sites.length].id];
  const candidate = createArtifact(BlocksIR, origin.id, {
    ...before.value,
    rev: before.value.rev + 1,
    values: { ...before.value.values, [x.id]: { ...x, args: x.args.toReversed() } },
  });
  const c = process.cpuUsage(),
    t = performance.now();
  const r = await manager.checkInvariant(check, { origin, candidate });
  ms += performance.now() - t;
  const u = process.cpuUsage(c);
  cpu += (u.user + u.system) / 1000;
  if (!r.ok) throw new Error('rejected');
  before = candidate;
}
console.log(JSON.stringify({ project, functions: v.fnOrder.length, edits: +edits, msPerEdit: +(ms / +edits).toFixed(1), cpuPerEdit: +(cpu / +edits).toFixed(1) }));
