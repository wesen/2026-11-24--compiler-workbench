// IRWB-108 probe 03: the coordinator's open items, and what the runtime's values can hold. Read-only, against dist/.
//   (1) a fused cross-IR stage under nine operations (the reviewer's P7b, IRWB-099 scripts/review-2a/02-probe.mjs),
//       and the same operations on the proposed replacement, a frozen record with getters;
//   (2) lowerImageValidated's certificate under selection by elimination and by the symbolic check;
//   (3) whether the values 3B and 3D would store are canonical data (`immutable` accepts them): the meaning check's
//       cases and baseline outcomes, a Tix gate's samples, a Scheduled.
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const C = await imp('dist/framework/contracts/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { canonical, immutable } = await imp('dist/framework/core/data.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { meaningKept } = await imp('dist/typed/evaluate.js');
const B = await imp('dist/typed/backend/index.js');
const T = await imp('dist/tensor/index.js');
const { scheduleFunction } = await imp('dist/tensor/strategy.js');
const TC = await imp('dist/tensor/contract.js');

const attempt = f => { try { return f(); } catch (e) { return `THREW ${e.constructor.name}: ${e.message.slice(0, 60)}`; } };
const ops = {
  freeze: c => Object.isFrozen(Object.freeze(c)),
  json: c => JSON.stringify(c).length,
  keys: c => Object.keys(c).join(','),
  spread: c => Object.keys({ ...c }).length,
  canonical: c => canonical(c).length,
  immutable: c => typeof immutable(c),
  structuredClone: c => typeof structuredClone(c),
  hasOwn: c => Object.hasOwn(c, 'revision'),
  revision: c => typeof c.revision,
};

// (1a) the fused stage as it is (a Proxy from define-pass.ts deferredRecord)
const initial = () => C.createArtifact(ExpressionIR, 'expr', exampleExpression());
const pass = id => Pz.transformation({
  id, version: '1', description: 'drop', ir: ExpressionIR, adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact',
  prepare({ before }) {
    const nodes = structuredClone(before.value.nodes);
    if (!('squareCopy' in nodes)) nodes.spare = { op: 'constant', value: 1 };
    delete nodes.squareCopy;
    for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
    return { native: { root: before.value.root, nodes } };
  },
});
for (const [name, op] of Object.entries(ops)) {
  let seen;
  const lower = Pz.transformation({
    id: 'p.cross', version: '1', description: 'x', from: { ir: ExpressionIR, adapter: expressionAdapter }, to: { ir: ExpressionIR, adapter: expressionAdapter }, relation: 'exact',
    prepare: ({ before }) => ({ output: structuredClone(before.value), outputId: 'lowered', correspondence: [] }),
    obligations: { ensures: [{ id: 'p.look', check: ctx => { seen = attempt(() => op(ctx.candidate)); return { ok: true }; } }] },
  });
  const r = S.runSync(S.seq(lower, pass('p.after')), initial(), { mode: 'fused' });
  console.log('(1a) fused stage (Proxy)       ', name.padEnd(16), r.status, '->', seen);
}
// (1b) the proposed replacement: a real frozen record whose expensive fields are getters
for (const [name, op] of Object.entries(ops)) {
  let made;
  const value = immutable({ x: 1 });
  const record = Object.freeze(Object.defineProperties({ id: 'lowered', kind: 'k', schemaVersion: '1', value }, {
    revision: { enumerable: true, get: () => (made ??= 'rev-' + canonical(value).length) },
    contentHash: { enumerable: true, get: () => 'hash' },
  }));
  console.log('(1b) frozen record with getters', name.padEnd(16), '->', attempt(() => op(record)));
}

// (2) the elimination certificate
{
  const src = projectSource('first-steps', projectFiles('first-steps'));
  const blocks = Program.fromProject(src).artifact();
  const claims = e => (e.parts ?? [e]).map(x => `${x.claim}:${x.verdict}/${x.strength}`);
  for (const selection of [undefined, 'symbolic']) {
    const r = await B.lowerImageValidated(blocks, {}, { manager: new C.AnalysisManager(), check: { inputs: src.meta?.inputs }, selection });
    const e = r.certificate.evidence;
    console.log(`(2) validated selection=${selection ?? 'elimination'}: ${e.verdict}/${e.strength} parts=[${claims(e).join(', ')}] relation=${JSON.stringify(r.certificate.relation)}`);
  }
}

// (3) what the stored values are made of
{
  const src = projectSource('first-steps', projectFiles('first-steps'));
  const p = Program.fromProject(src);
  const spec = C.differentialSpec(meaningKept({ inputs: p.inputs }));
  const inputs = { origin: p.origin, candidate: p.origin };
  const cases = spec.cases(inputs, spec.random(spec.seed), spec.count);
  const kinds = new Set();
  const walk = v => {
    if (v && typeof v === 'object') {
      kinds.add(ArrayBuffer.isView(v) ? v.constructor.name : Array.isArray(v) ? 'Array' : Object.getPrototypeOf(v) === Object.prototype ? 'Object' : v.constructor.name);
      if (!ArrayBuffer.isView(v)) Object.values(v).forEach(walk);
    } else if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) kinds.add(`number ${Object.is(v, -0) ? '-0' : v}`);
  };
  cases.forEach(walk);
  console.log(`(3) meaning-check cases (${cases.length}) are made of: ${[...kinds].join(', ')}; immutable ->`, attempt(() => typeof immutable(cases)));
  const outcome = spec.run('baseline', p.origin, cases[0], inputs);
  kinds.clear(); walk(outcome);
  console.log(`(3) a baseline outcome is made of: ${[...kinds].join(', ')}; immutable ->`, attempt(() => typeof immutable(outcome)));
  // f32 inputs: -0 and NaN reach the cases (IRWB-076 distinguishes them in the configuration key)
  const f32 = meaningKept({ inputs: { f: { x: -0 } } });
  console.log('(3) meaningKept versions for x: -0 and x: 0 differ:', f32.version !== meaningKept({ inputs: { f: { x: 0 } } }).version);
}
{
  const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor/mlp/main.tix'), 'utf8'));
  const fn = p.current.value.functions[0];
  const sched = scheduleFunction(fn, true);
  console.log('(3) Scheduled: immutable ->', attempt(() => typeof immutable(sched)), '; schedule artifact canonical ->', attempt(() => canonical(sched.schedule).length));
  const samples = TC.cases(fn, fn, 'tolerance', C.seededRandom(TC.seed), false, 'fixed');
  console.log(`(3) a Tix gate's samples (${samples.length}): reference.data is ${samples[0]?.reference?.data?.constructor?.name}; immutable ->`, attempt(() => typeof immutable(samples)));
}
