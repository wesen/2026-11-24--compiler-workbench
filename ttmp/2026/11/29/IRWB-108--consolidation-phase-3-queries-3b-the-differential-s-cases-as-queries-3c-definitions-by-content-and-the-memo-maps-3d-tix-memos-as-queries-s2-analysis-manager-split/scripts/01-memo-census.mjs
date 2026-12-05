// IRWB-108 probe 01: how often each module-level memo map and side table hits, over three workloads, and what a miss
// costs. Read-only: it patches the global Map and WeakMap before importing dist/, so every `new Map()` evaluated at
// module load is a counting map named by its source line; maps made later are counted only if made at load.
//   node 01-memo-census.mjs [typed-project] [tix-program]     (defaults: chess-search, mlp; run after npm run build)
// Workloads: (A) Program.fromProject(p).pipeline('O2') with the meaning check, then lowerToImage and
// lowerImageChecked; (B) one E1 edit on the same project (IRWB-076's arm: three analyses + checkInvariant(meaningKept));
// (C) Tix compileTix, optimizeTix(['inline','split-sum']) twice, cudaSource fused and unfused twice.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const [typedId = 'chess-search', tixName = 'mlp'] = process.argv.slice(2);

// ---- counting maps -------------------------------------------------------------------------------------------
const sites = new Map();
let loading = true;
const lineText = new Map();
function siteOf() {
  for (const frame of new Error().stack.split('\n').slice(3)) {
    const m = frame.match(/file:\/\/(\/[^)]*?\/dist\/[^):]+\.js):(\d+):\d+/);
    if (!m) continue;
    const [, file, ln] = m;
    if (!lineText.has(file)) lineText.set(file, readFileSync(file, 'utf8').split('\n'));
    const text = lineText.get(file)[+ln - 1] ?? '';
    const name = text.match(/(?:const|let|var)\s+(\w+)\s*=\s*new\s+(?:Weak)?Map/)?.[1];
    if (!name) return undefined; // not a module-level declaration (a map inside a function body, a field)
    const src = file.replace(`${root}/dist/`, 'src/').replace(/\.js$/, '.ts');
    let tsLine = '?';
    try {
      const ts = readFileSync(resolve(root, src), 'utf8').split('\n');
      const i = ts.findIndex(l => new RegExp(`(const|let)\\s+${name}\\b[^=]*=\\s*new\\s+(Weak)?Map`).test(l));
      if (i >= 0) tsLine = i + 1;
    } catch {}
    return `${src}:${tsLine} ${name}`;
  }
  return undefined;
}
const record = kind => {
  const where = siteOf();
  if (!where) return undefined;
  const key = `${where} (${kind})`;
  let c = sites.get(key);
  if (!c) sites.set(key, (c = { gets: 0, hits: 0, sets: 0, live: [] }));
  return c;
};
const RealMap = globalThis.Map,
  RealWeakMap = globalThis.WeakMap;
class CountingMap extends RealMap {
  constructor(entries) {
    super(entries);
    if (loading) {
      const c = record('Map');
      if (c) {
        Object.defineProperty(this, '__c', { value: c });
        c.live.push(this);
      }
    }
  }
  get(k) {
    const v = super.get(k);
    if (this.__c) {
      this.__c.gets++;
      if (v !== undefined) this.__c.hits++;
    }
    return v;
  }
  set(k, v) {
    if (this.__c) this.__c.sets++;
    return super.set(k, v);
  }
}
class CountingWeakMap extends RealWeakMap {
  constructor(entries) {
    super(entries);
    if (loading) {
      const c = record('WeakMap');
      if (c) Object.defineProperty(this, '__c', { value: c });
    }
  }
  get(k) {
    const v = super.get(k);
    if (this.__c) {
      this.__c.gets++;
      if (v !== undefined) this.__c.hits++;
    }
    return v;
  }
  set(k, v) {
    if (this.__c) this.__c.sets++;
    return super.set(k, v);
  }
}
globalThis.Map = CountingMap;
globalThis.WeakMap = CountingWeakMap;

const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const C = await imp('dist/framework/contracts/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { ANALYSES } = await imp('dist/typed/analyses.js');
const { meaningKept } = await imp('dist/typed/evaluate.js');
const { optimizationContract } = await imp('dist/typed/passes.js');
const B = await imp('dist/typed/backend/index.js');
const { imageAgrees, loweringContract } = await imp('dist/typed/backend/run.js');
const { selectionContract } = await imp('dist/typed/backend/steps.js');
const { imageLowering } = await imp('dist/typed/backend/compile.js');
const T = await imp('dist/tensor/index.js');
const { scheduleFunction } = await imp('dist/tensor/strategy.js');
loading = false;

const snapshot = () => new RealMap([...sites].map(([k, c]) => [k, { gets: c.gets, hits: c.hits, sets: c.sets }]));
function report(label, before) {
  console.log(`\n== ${label}`);
  console.log('site'.padEnd(66), 'gets'.padStart(8), 'hits'.padStart(8), 'misses'.padStart(7), 'sets'.padStart(6), 'size'.padStart(6));
  for (const [k, c] of [...sites].sort()) {
    const b = before.get(k) ?? { gets: 0, hits: 0, sets: 0 };
    const gets = c.gets - b.gets, hits = c.hits - b.hits, sets = c.sets - b.sets;
    if (!gets && !sets) continue;
    const size = c.live.length ? c.live.reduce((n, m) => n + m.size, 0) : '';
    console.log(k.padEnd(66), String(gets).padStart(8), String(hits).padStart(8), String(gets - hits).padStart(7), String(sets).padStart(6), String(size).padStart(6));
  }
}
const ms = t0 => (performance.now() - t0).toFixed(1);

// ---- (A) a Typed corpus project at O2 with the meaning check, then the image --------------------------------
const src = projectSource(typedId, projectFiles(typedId));
let before = snapshot();
let t0 = performance.now();
const program = Program.fromProject(src);
const run = await program.pipeline('O2');
const changed = run.steps.filter(s => s.changed).length;
console.log(`(A) ${typedId}: O2 ${run.steps.length} steps, ${changed} changed, ${ms(t0)} ms; stats`, C.differentialStats(true));
t0 = performance.now();
const image = B.lowerToImage(program.artifact());
console.log(`(A) lowerToImage insns=${image.image.value.insns.length} ${ms(t0)} ms`);
t0 = performance.now();
await B.lowerImageChecked(program.artifact(), {}, { manager: program.manager, check: { inputs: src.meta?.inputs } }).catch(e => console.log('(A) lowerImageChecked threw', e.message.slice(0, 120)));
console.log(`(A) lowerImageChecked ${ms(t0)} ms`);
report(`(A) ${typedId} O2 + image`, before);

// ---- (B) one E1 edit (IRWB-076's arm) --------------------------------------------------------------------------
{
  before = snapshot();
  const origin = program.origin;
  const manager = new C.AnalysisManager();
  const check = meaningKept({ inputs: program.inputs, seed: 7 });
  const sites2 = Object.values(origin.value.values).filter(
    x => x.op === 'add' && !x.type && x.args.length === 2 && x.args.every(id => ['get', 'const'].includes(origin.value.values[id].op)) &&
      new Set(x.args.map(id => JSON.stringify([origin.value.values[id].op, origin.value.values[id].imm]))).size === 2,
  );
  const x = sites2[0];
  const candidate = C.createArtifact(origin.kind === 'typed.blocks' ? (await imp('dist/typed/ir.js')).BlocksIR : null, origin.id, {
    ...origin.value, rev: origin.value.rev + 1, values: { ...origin.value.values, [x.id]: { ...x, args: x.args.toReversed() } },
  });
  const timed = async (label, f) => { const t = performance.now(); const v = await f(); console.log(`(B) ${label} ${ms(t)} ms`); return v; };
  C.differentialStats(true);
  await timed('cold: three analyses on the origin', () => ['cfg', 'dominators', 'loops'].map(n => manager.analyseSync(ANALYSES[n], origin)));
  const cold = await timed('cold: meaning check of the origin', () => manager.checkInvariant(check, { origin, candidate: origin }));
  console.log('(B) cold stats', C.differentialStats(true), 'cases', cold.evidence.total);
  await timed(`edit in ${x.fn}: three analyses`, () => ['cfg', 'dominators', 'loops'].map(n => manager.analyseSync(ANALYSES[n], candidate)));
  const parts = manager.snapshot().events.filter(e => e.type === 'analysis.computed' && e.data.parts).slice(-3).map(e => `${e.definition.id}:${e.data.parts.computed.length}/${e.data.parts.total}`);
  console.log('(B) parts recomputed', parts.join(' '));
  const warm = await timed('edit: meaning check', () => manager.checkInvariant(check, { origin, candidate }));
  console.log('(B) warm stats', C.differentialStats(true), 'cases', warm.evidence.total, 'ok', warm.ok);
  report('(B) one E1 edit', before);
}

// ---- (C) Tix ---------------------------------------------------------------------------------------------------
{
  before = snapshot();
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor', tixName, 'main.tix'), 'utf8'));
  for (let i = 0; i < 2; i++) {
    t0 = performance.now();
    T.optimizeTix(p, ['inline', 'split-sum']);
    console.log(`(C) optimizeTix round ${i + 1}: ${ms(t0)} ms`);
  }
  for (let i = 0; i < 2; i++)
    for (const f of p.current.value.functions) {
      t0 = performance.now();
      T.cudaSource(p, f.name);
      T.cudaSource(p, f.name, { fuse: false });
      console.log(`(C) cudaSource ${f.name} fused+unfused round ${i + 1}: ${ms(t0)} ms`);
    }
  report(`(C) Tix ${tixName}`, before);
}

// ---- miss and hit costs of the definition memos and the schedule memo --------------------------------------------
console.log('\n== miss and hit costs (ms per call, median of 50; a miss uses a fresh seed)');
const median = xs => xs.sort((a, b) => a - b)[xs.length >> 1];
const cost = (label, make) => {
  const miss = [], hit = [];
  for (let i = 0; i < 50; i++) {
    let t = performance.now(); make(1000 + i); miss.push(performance.now() - t);
    t = performance.now(); make(1000 + i); hit.push(performance.now() - t);
  }
  console.log(label.padEnd(44), 'miss', median(miss).toFixed(4), 'hit', median(hit).toFixed(4));
};
const inputs = program.inputs;
cost('meaningKept', seed => meaningKept({ inputs, seed }));
cost('optimizationContract (with its meaningKept)', seed => optimizationContract({ inputs, seed }));
cost('imageAgrees', seed => imageAgrees({ inputs, seed }));
cost('loweringContract (with its imageAgrees)', seed => loweringContract({ inputs, seed }));
cost('selectionContract', seed => selectionContract({ inputs, seed }));
cost('imageLowering (with its contract)', seed => imageLowering({ inputs, seed }));
{
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor', tixName, 'main.tix'), 'utf8'));
  const fns = p.current.value.functions;
  const t = performance.now();
  for (const f of fns) scheduleFunction(structuredClone(f), true);
  const hitT = performance.now();
  for (const f of fns) scheduleFunction(f, true);
  console.log(`scheduleFunction ${tixName} (${fns.length} fns, fused): first ${(hitT - t).toFixed(2)} ms (memo hit after (C)), again ${(performance.now() - hitT).toFixed(2)} ms`);
  const key = JSON.stringify([fns[0], true]);
  console.log(`scheduleFunction memo key for ${fns[0].name}: ${key.length} characters (the whole function, stringified, per call)`);
}
{
  // the differential's cold path on this project: generating the cases alone
  const spec = C.differentialSpec(meaningKept({ inputs }));
  const t = performance.now();
  const cases = spec.cases({ origin: program.origin, candidate: program.origin }, spec.random(spec.seed), spec.count);
  console.log(`meaning-check cases for ${typedId}: ${cases.length} cases generated in ${ms(t)} ms (paid once per origin revision)`);
}
