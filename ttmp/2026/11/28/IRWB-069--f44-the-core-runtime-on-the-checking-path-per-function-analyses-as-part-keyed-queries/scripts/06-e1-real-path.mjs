// IRWB-069: E1 on the real path. IRWB-066's benchmark (01-e1-irwb066-original.mjs: its edit stream, its
// controlled chess sizes, its checks) with the arms changed: every arm is the default checking path, the analysis
// manager's `analyseSync` and `checkInvariant(meaningKept)`, in one build of the compiler:
//   base   the base commit's build (out/base/dist; see 05-corpus-compile-time.mjs for how it is made)
//   new    this checkout's build (dist)
// Both builds run in this process, on copies of the same edit stream, in an order that rotates per edit. Per edit
// and arm it prints the wall and CPU milliseconds of: E1's three analyses (cfg, dominators, loops), the three
// dataflow analyses (liveness, reaching, ranges), and the meaning check. E1's cost per edit is a3 + meaning.
// Facts (all six analyses) and verdicts must be equal between the arms on every edit.
//   node 06-e1-real-path.mjs [--seeds=7,1103,1907] [project ...]   projects: chess-controlled chess-search candela ...
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { projectFiles } = await load('tools/corpus.mjs');
const { candelaInputs, candelaSource, MAX_SOURCE } = await load('tools/candela.mjs');
await installVendor();
const build = async dist => {
  const { setVendor } = await load(`${dist}/typed/vendor.js`);
  setVendor({
    typedTape: globalThis.typedTape,
    typedWasm: globalThis.typedWasm,
    typedRv32Interp: globalThis.typedRv32Interp,
  });
  return {
    ...(await load(`${dist}/framework/contracts/index.js`)),
    ...(await load(`${dist}/typed/ir.js`)),
    ANALYSES: (await load(`${dist}/typed/analyses.js`)).ANALYSES,
    meaningKept: (await load(`${dist}/typed/evaluate.js`)).meaningKept,
  };
};
const BUILDS = { base: await build('out/base/dist'), new: await build('dist') };
// the program, its parts and the edits are made with this checkout's build; each arm gets its own copy
const { createArtifact } = BUILDS.new;
const { BlocksIR } = BUILDS.new;
const { Program } = await load('dist/typed/program.js');
const { projectSource } = await load('dist/typed/project.js');
const { ingest } = await load('dist/typed/lift.js');
const { closureOf, hasFrameArrays } = await load('dist/typed/parts.js');

const E1_ANALYSES = ['cfg', 'dominators', 'loops'],
  DATAFLOW = ['liveness', 'reaching', 'ranges'];
const tallies = ['total', 'agree', 'disagree', 'inconclusive'];
const summarize = ({ ok, evidence }) => ({
  ok,
  ...Object.fromEntries(tallies.map(key => [key, evidence[key]])),
});

function swappable(value) {
  return Object.values(value.values).filter(
    x =>
      x.op === 'add' &&
      !x.type &&
      x.args.length === 2 &&
      x.args.every(id => ['get', 'const'].includes(value.values[id].op)) &&
      new Set(
        x.args.map(id => {
          const v = value.values[id];
          return JSON.stringify([v.op, v.imm]);
        }),
      ).size === 2,
  );
}

function editStream(B, origin, count, fn) {
  const edits = swappable(origin.value).filter(x => !fn || x.fn === fn);
  assert(edits.length >= count, `${origin.id}: only ${edits.length} editable sites`);
  let before = origin;
  const candidates = [];
  for (const x of edits.slice(0, count)) {
    const old = before.value;
    const candidate = B.createArtifact(B.BlocksIR, origin.id, {
      ...old,
      rev: old.rev + 1,
      values: { ...old.values, [x.id]: { ...x, args: x.args.toReversed() } },
    });
    // Check function isolation without prewarming the measured part and closure caches.
    assert.deepEqual(
      Object.keys(old.values).filter(id => old.values[id] !== candidate.value.values[id]),
      [x.id],
    );
    candidates.push({ candidate, fn: x.fn });
    before = candidate;
  }
  return candidates;
}

/** One arm: the default checking path of build `B`, with a manager of its own. */
function arm(B, origin, options) {
  const manager = new B.AnalysisManager();
  const check = B.meaningKept(options);
  const timed = async f => {
    const cpu = process.cpuUsage(),
      start = performance.now();
    const value = await f();
    const used = process.cpuUsage(cpu);
    return { value, ms: performance.now() - start, cpu: (used.user + used.system) / 1000 };
  };
  const analyse = (names, candidate) => () =>
    names.map(name => manager.analyseSync(B.ANALYSES[name], candidate).value);
  return async candidate => {
    const a3 = await timed(analyse(E1_ANALYSES, candidate));
    const meaning = await timed(async () =>
      summarize(await manager.checkInvariant(check, { origin, candidate })),
    );
    const df = await timed(analyse(DATAFLOW, candidate));
    return { facts: [...a3.value, ...df.value], verdict: meaning.value, a3, df, meaning };
  };
}

function controlledChess(origin) {
  const value = origin.value;
  const closures = new Map(value.fnOrder.map(fn => [fn, closureOf(value, fn)]));
  const sites = swappable(value);
  const byClosureSize = [...value.fnOrder].sort((a, b) => closures.get(a).length - closures.get(b).length);
  const fn = byClosureSize
    .filter(name => sites.filter(x => x.fn === value.fns[name].id).length >= 2)
    .filter(name => [...closures].every(([root, deps]) => root === name || !deps.includes(name)))[0];
  assert(fn, 'chess needs two swappable adds in a function without callers');

  const selected = new Set(closures.get(fn));
  if (hasFrameArrays(value)) {
    const frameFn = byClosureSize.find(name => value.fns[name].arrayBytes);
    for (const name of closures.get(frameFn)) selected.add(name);
  }
  function subset() {
    const fnOrder = value.fnOrder.filter(name => selected.has(name));
    const filter = table =>
      Object.fromEntries(Object.entries(table).filter(([, row]) => selected.has(row.fn.slice(3))));
    const native = {
      ...value,
      fnOrder,
      fns: Object.fromEntries(fnOrder.map(name => [name, value.fns[name]])),
      blocks: filter(value.blocks),
      stmts: filter(value.stmts),
      values: filter(value.values),
      ops: filter(value.ops),
    };
    assert.equal(hasFrameArrays(native), hasFrameArrays(value));
    return createArtifact(BlocksIR, origin.id, native);
  }
  const small = subset();
  const midpoint = (small.value.fnOrder.length + value.fnOrder.length) / 2;
  for (const name of byClosureSize) {
    if (selected.size >= midpoint) break;
    for (const dep of closures.get(name)) selected.add(dep);
  }
  const middle = subset();
  assert(
    middle.value.fnOrder.length > small.value.fnOrder.length &&
      middle.value.fnOrder.length < value.fnOrder.length,
    `expected three distinct chess sizes, got ${small.value.fnOrder.length}/${middle.value.fnOrder.length}/${value.fnOrder.length}`,
  );
  return [small, middle, origin].map(artifact => ({ artifact, fn: value.fns[fn].id }));
}

const args = process.argv.slice(2);
const seeds = (args.find(a => a.startsWith('--seeds='))?.slice(8) ?? '7,1103,1907').split(',').map(Number);
const projects = args.filter(a => !a.startsWith('--'));
for (const project of projects.length ? projects : ['chess-controlled', 'chess-search', 'candela']) {
  const controlled = project === 'chess-controlled';
  const id = controlled ? 'chess-search' : project;
  let origin, inputs;
  if (id === 'candela') {
    const st = ingest(id, candelaSource(), { tape: true, maxSourceLength: MAX_SOURCE });
    origin = createArtifact(BlocksIR, id, st.toNative());
    inputs = candelaInputs(st);
  } else {
    const program = Program.fromProject(projectSource(id, projectFiles(id)));
    origin = program.artifact();
    inputs = program.inputs;
  }
  const variants = controlled ? controlledChess(origin) : [{ artifact: origin }];
  for (const { artifact, fn } of variants) await benchmark(project, artifact, inputs, fn);
}

async function benchmark(id, origin, inputs, fixedFn) {
  const { fnOrder, stmts, values } = origin.value;
  console.log(
    JSON.stringify({
      id,
      functions: fnOrder.length,
      statements: Object.keys(stmts).length,
      values: Object.keys(values).length,
    }),
  );
  const names = Object.keys(BUILDS);
  for (const [s, seed] of seeds.entries()) {
    // Separate lineages preserve object sharing within each arm, and avoid sharing cache state between arms or seeds.
    const arms = names.map(name => {
      const B = BUILDS[name];
      const own = B.createArtifact(B.BlocksIR, origin.id, JSON.parse(JSON.stringify(origin.value)));
      return { name, own, check: arm(B, own, { inputs, seed }), stream: editStream(B, own, 2, fixedFn) };
    });
    const cold = [];
    for (const a of arms) cold.push(await a.check(a.own));
    assert.deepEqual(cold[1].verdict, cold[0].verdict);
    for (let index = 0; index < 2; index++) {
      const order = arms.map((_, i) => arms[(i + index + s) % arms.length]);
      const results = {};
      for (const a of order) results[a.name] = await a.check(a.stream[index].candidate);
      assert.deepEqual(results.new.facts, results.base.facts);
      assert.deepEqual(results.new.verdict, results.base.verdict);
      assert(results.base.verdict.ok);
      const r = x => +x.toFixed(2);
      console.log(
        JSON.stringify({
          seed,
          edit: index + 1,
          fn: arms[0].stream[index].fn,
          first: order[0].name,
          cases: results.base.verdict.total,
          ...Object.fromEntries(
            names.map(name => {
              const { a3, df, meaning } = results[name];
              return [
                name,
                {
                  a3Ms: r(a3.ms),
                  meaningMs: r(meaning.ms),
                  dfMs: r(df.ms),
                  a3Cpu: r(a3.cpu),
                  meaningCpu: r(meaning.cpu),
                  dfCpu: r(df.cpu),
                },
              ];
            }),
          ),
        }),
      );
    }
  }
}
