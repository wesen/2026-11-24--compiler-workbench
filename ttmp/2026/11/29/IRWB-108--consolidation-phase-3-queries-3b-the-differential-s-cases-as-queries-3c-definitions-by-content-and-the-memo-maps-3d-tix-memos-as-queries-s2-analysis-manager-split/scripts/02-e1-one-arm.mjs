// IRWB-108 probe 02: E1 (the cost of checking one edit) at this checkout, one arm only, with IRWB-076's method.
// It copies the edit stream, the controlled chess sizes and the arm of IRWB-076's scripts/01-e1-real-path.mjs (itself
// IRWB-069's harness), and runs only this checkout's dist/ (no out/base/dist, so it writes nothing). E1 per edit is
// the wall time of cfg + dominators + loops plus the meaning check, as in IRWB-076's report. With --profile it
// samples the CPU during the warm edits (node:inspector) and prints the functions with the most self time.
//   node 02-e1-one-arm.mjs [--seeds=7] [--profile] [chess-controlled] [candela]
import assert from 'node:assert/strict';
import { Session } from 'node:inspector/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const load = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await load('tools/corpus.mjs');
const { candelaInputs, candelaSource, MAX_SOURCE } = await load('tools/candela.mjs');
const C = await load('dist/framework/contracts/index.js');
const { BlocksIR } = await load('dist/typed/ir.js');
const { ANALYSES } = await load('dist/typed/analyses.js');
const { meaningKept } = await load('dist/typed/evaluate.js');
const { Program } = await load('dist/typed/program.js');
const { projectSource } = await load('dist/typed/project.js');
const { ingest } = await load('dist/typed/lift.js');
const { closureOf, hasFrameArrays } = await load('dist/typed/parts.js');

const args = process.argv.slice(2);
const seeds = (args.find(a => a.startsWith('--seeds='))?.slice(8) ?? '7').split(',').map(Number);
const profile = args.includes('--profile');
const projects = args.filter(a => !a.startsWith('--'));

function swappable(value) {
  return Object.values(value.values).filter(
    x => x.op === 'add' && !x.type && x.args.length === 2 &&
      x.args.every(id => ['get', 'const'].includes(value.values[id].op)) &&
      new Set(x.args.map(id => JSON.stringify([value.values[id].op, value.values[id].imm]))).size === 2,
  );
}
function editStream(origin, count, fn) {
  const edits = swappable(origin.value).filter(x => !fn || x.fn === fn);
  assert(edits.length >= count);
  let before = origin;
  const out = [];
  for (const x of edits.slice(0, count)) {
    const old = before.value;
    const candidate = C.createArtifact(BlocksIR, origin.id, { ...old, rev: old.rev + 1, values: { ...old.values, [x.id]: { ...x, args: x.args.toReversed() } } });
    out.push({ candidate, fn: x.fn });
    before = candidate;
  }
  return out;
}
function controlledChess(origin) {
  const value = origin.value;
  const closures = new Map(value.fnOrder.map(fn => [fn, closureOf(value, fn)]));
  const sites = swappable(value);
  const byClosureSize = [...value.fnOrder].sort((a, b) => closures.get(a).length - closures.get(b).length);
  const fn = byClosureSize
    .filter(name => sites.filter(x => x.fn === value.fns[name].id).length >= 2)
    .filter(name => [...closures].every(([r, deps]) => r === name || !deps.includes(name)))[0];
  const selected = new Set(closures.get(fn));
  if (hasFrameArrays(value)) for (const name of closures.get(byClosureSize.find(n => value.fns[n].arrayBytes))) selected.add(name);
  const subset = () => {
    const fnOrder = value.fnOrder.filter(n => selected.has(n));
    const filter = t => Object.fromEntries(Object.entries(t).filter(([, row]) => selected.has(row.fn.slice(3))));
    return C.createArtifact(BlocksIR, origin.id, { ...value, fnOrder, fns: Object.fromEntries(fnOrder.map(n => [n, value.fns[n]])), blocks: filter(value.blocks), stmts: filter(value.stmts), values: filter(value.values), ops: filter(value.ops) });
  };
  const small = subset();
  const midpoint = (small.value.fnOrder.length + value.fnOrder.length) / 2;
  for (const name of byClosureSize) {
    if (selected.size >= midpoint) break;
    for (const d of closures.get(name)) selected.add(d);
  }
  return [small, subset(), origin].map(artifact => ({ artifact, fn: value.fns[fn].id }));
}
const timed = async f => {
  const cpu = process.cpuUsage(), t = performance.now();
  const value = await f();
  const used = process.cpuUsage(cpu);
  return { value, ms: performance.now() - t, cpu: (used.user + used.system) / 1000 };
};
async function benchmark(id, origin, inputs, fixedFn, session) {
  console.log(JSON.stringify({ id, functions: origin.value.fnOrder.length, statements: Object.keys(origin.value.stmts).length }));
  for (const seed of seeds) {
    const own = C.createArtifact(BlocksIR, origin.id, JSON.parse(JSON.stringify(origin.value)));
    const manager = new C.AnalysisManager();
    const check = meaningKept({ inputs, seed });
    const step = async candidate => {
      const a3 = await timed(() => ['cfg', 'dominators', 'loops'].map(n => manager.analyseSync(ANALYSES[n], candidate).value));
      C.differentialStats(true);
      const meaning = await timed(() => manager.checkInvariant(check, { origin: own, candidate }));
      return { a3, meaning, stats: C.differentialStats(true) };
    };
    const cold = await step(own);
    console.log(JSON.stringify({ seed, cold: true, a3Ms: +cold.a3.ms.toFixed(1), meaningMs: +cold.meaning.ms.toFixed(1), cases: cold.meaning.value.evidence.total, stats: cold.stats }));
    const stream = editStream(own, 2, fixedFn);
    if (session) await session.post('Profiler.start');
    let sum = 0;
    for (const [i, { candidate, fn }] of stream.entries()) {
      const r = await step(candidate);
      assert(r.meaning.value.ok);
      sum += r.a3.ms + r.meaning.ms;
      console.log(JSON.stringify({ seed, edit: i + 1, fn, a3Ms: +r.a3.ms.toFixed(1), meaningMs: +r.meaning.ms.toFixed(1), a3Cpu: +r.a3.cpu.toFixed(1), meaningCpu: +r.meaning.cpu.toFixed(1), stats: r.stats }));
    }
    console.log(`E1 ${id}/${origin.value.fnOrder.length} seed ${seed}: ${(sum / stream.length).toFixed(1)} ms per edit (mean of ${stream.length})`);
    if (session) {
      const { profile: p } = await session.post('Profiler.stop');
      const self = new Map();
      const dt = p.timeDeltas;
      const byId = new Map(p.nodes.map(n => [n.id, n]));
      p.samples.forEach((s, i) => {
        const n = byId.get(s), f = n.callFrame;
        const key = `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*\/dist\//, 'dist/')}:${f.lineNumber + 1}`;
        self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0));
      });
      const total = [...self.values()].reduce((a, b) => a + b, 0);
      console.log(`profile of the warm edits (${(total / 1000).toFixed(0)} ms sampled), top self time:`);
      for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(`  ${(v / 1000).toFixed(1).padStart(8)} ms ${((100 * v) / total).toFixed(1).padStart(5)}%  ${k}`);
    }
  }
}
const session = profile ? new Session() : undefined;
if (session) {
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 200 });
}
for (const project of projects.length ? projects : ['chess-controlled', 'candela']) {
  let origin, inputs;
  if (project === 'candela') {
    const st = ingest('candela', candelaSource(), { tape: true, maxSourceLength: MAX_SOURCE });
    origin = C.createArtifact(BlocksIR, 'candela', st.toNative());
    inputs = candelaInputs(st);
  } else {
    const program = Program.fromProject(projectSource('chess-search', projectFiles('chess-search')));
    origin = program.artifact();
    inputs = program.inputs;
  }
  const variants = project === 'chess-controlled' ? controlledChess(origin) : [{ artifact: origin }];
  for (const { artifact, fn } of variants) await benchmark(project, artifact, inputs, fn, session);
}
session?.disconnect();
