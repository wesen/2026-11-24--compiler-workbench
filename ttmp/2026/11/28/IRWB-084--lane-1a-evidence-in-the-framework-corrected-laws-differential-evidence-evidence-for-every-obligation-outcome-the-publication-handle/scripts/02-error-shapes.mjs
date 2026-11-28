#!/usr/bin/env node
// IRWB-084 probe 02: what applyTransformation and applyTransformationSync throw, and what the manager records, on
// each non-accepted case of tests/framework/c1-evidence.test.mjs, against a given build. Run it against the base
// build and against this lane's, and diff the two outputs: "orThrow equal to today's behaviour" measured on the
// code of today, not only on the code that now calls orThrow itself.
//   node 02-error-shapes.mjs <dist dir> > out.txt
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve(process.argv[2] ?? 'dist');
const imp = p => import(pathToFileURL(resolve(dist, p)).href);
const C = await imp('framework/contracts/index.js');
const P = await imp('framework/passes/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('labs/expressions.js');

const Num = C.defineType({ id: 'c1.num', version: '1', description: 'n', validate() {} });
const spec = {
  id: 'c1.adds',
  version: '1',
  description: 'value + case',
  inputs: { origin: Num, candidate: Num },
  baseline: 'origin',
  subject: 'candidate',
  count: 6,
  cases: (_inputs, random, count) => Array.from({ length: count }, () => Math.floor(random() * 10)),
  run: (_side, value, k) => value + k,
  compare: (a, b) => (a === b ? true : { ok: false, reason: `${a} != ${b}` }),
  inconclusive: o => o > 100,
};
const Count = C.defineType({ id: 'c1.count', version: '1', description: 'a count', validate() {} });
const nodeCount = C.defineAnalysis({
  id: 'c1.nodes', version: '1', description: 'nodes', input: ExpressionIR, output: Count,
  run: (_c, a) => Object.keys(a.value.nodes).length,
});
const cse = extra =>
  P.transformation({
    id: 'c1.cse', version: '1', description: 'merge squareCopy into square', ir: ExpressionIR,
    adapter: expressionAdapter, writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare({ before }) {
      const ns = structuredClone(before.value.nodes);
      delete ns.squareCopy;
      for (const n of Object.values(ns)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
      return {
        native: { root: before.value.root, nodes: ns },
        correspondence: [{ from: ['square', 'squareCopy'], to: ['square'], relation: 'cse' }],
      };
    },
    ...extra,
  });
const r0 = () => C.createArtifact(ExpressionIR, 'e', exampleExpression());
const fn = (id, result) => ({ id, check: () => result });
const exprSpec = (id, outcome) => ({ ...spec, id, inputs: { origin: ExpressionIR, candidate: ExpressionIR }, run: (_s, _v, k) => outcome(k) });
const viaFunction = (id, outcome) => ({
  id,
  check: ({ before, candidate }) => {
    const tally = C.runDifferential(exprSpec(id, outcome), { origin: before, candidate });
    return { ok: tally.status === 'agree', reason: 'no decided case among 6 (all inconclusive)', evidence: { status: tally.status } };
  },
});
const contractOf = (id, invariant, bindings) =>
  C.defineTransformation({
    id, version: '1', description: id, inputs: { input: ExpressionIR }, outputs: { output: ExpressionIR },
    ensures: [{ invariant, bindings }],
  });
const inContract = (id, outcome) =>
  contractOf(id, C.differential(exprSpec(`${id}.cases`, outcome)), {
    origin: { from: 'inputs', port: 'input' },
    candidate: { from: 'outputs', port: 'output' },
  });
const rejecting = contractOf(
  'c1.rejecting',
  C.defineInvariant({
    id: 'c1.rejecting.condition', version: '1', description: 'rejects', inputs: { output: ExpressionIR },
    check: () => ({ ok: false, reason: 'rejects every candidate' }),
  }),
  { output: { from: 'outputs', port: 'output' } },
);
const cases = [
  ['eligible refuses', cse({ eligible: () => ({ ok: false, reason: 'not here', evidence: { why: 'test' } }) })],
  ['requires refuses', cse({ obligations: { requires: [fn('c1.requires', { ok: false, reason: 'no' })] } })],
  ['a function check fails', cse({ obligations: { ensures: [fn('c1.function', { ok: false, reason: 'wrong', evidence: { n: 1 } })] } })],
  ['a function check answers nothing', cse({ obligations: { ensures: [fn('c1.function', undefined)] } })],
  ['a differential behind a function decides no case', cse({ obligations: { ensures: [viaFunction('c1.via', () => 1000)] } })],
  ['a contract rejects', cse({}), { ensures: [rejecting] }],
  ['a differential inside a contract decides no case', cse({}), { ensures: [inContract('c1.undecided', () => 1000)] }],
  ['a preservation claim is false', cse({ obligations: { preserves: [nodeCount] } }), { auditPreservation: true }],
];
const shape = e => ({
  type: e.constructor.name, code: e.code, message: e.message, evidence: e.evidence,
  cause: e.cause && { type: e.cause.constructor.name, code: e.cause.code, message: e.cause.message },
});
for (const [name, t, extra = {}] of cases)
  for (const [driver, apply] of [['async', P.applyTransformation], ['sync', P.applyTransformationSync]]) {
    const manager = new C.AnalysisManager();
    let error;
    try {
      await apply(t, r0(), { manager, ...extra });
    } catch (e) {
      error = e;
    }
    const snapshot = JSON.parse(JSON.stringify(manager.snapshot()));
    // without the invocation id this lane adds (design note 2.5), so the two builds compare on everything else
    for (const x of snapshot.executions) delete x.invocationId;
    console.log(JSON.stringify({ name, driver, error: shape(error), executions: snapshot.executions, facts: snapshot.facts }));
  }
