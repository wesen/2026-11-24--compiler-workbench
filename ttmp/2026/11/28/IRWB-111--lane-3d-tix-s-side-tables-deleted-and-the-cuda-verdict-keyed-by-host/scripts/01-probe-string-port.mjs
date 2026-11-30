#!/usr/bin/env node
// IRWB-111 probe 1: can a scalar input port carry a place (here: a "host" string) into a differential's
// `subjectKey` and `decide`, through the v6 manager, on an existing framework path? And what does `immutable`
// do with the value a port carries when it is a string, and when the caller omits it?
//
// Run after `npm run build`, from the repository root:
//   node ttmp/2026/11/28/IRWB-111--*/scripts/01-probe-string-port.mjs
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const imp = p => import('file://' + resolve(root, p));

const {
  AnalysisManager,
  createArtifact,
  defineTransformation,
  defineType,
  differential,
  runDifferential,
  differentialSpec,
  differentialStats,
  setDifferentialReuse,
} = await imp('dist/framework/contracts/index.js');
const { ExpressionIR, exampleExpression, evaluateExpression } = await imp('dist/labs/expressions.js');

const Host = defineType({
  id: 'probe.host',
  version: '1',
  description: 'the place the sampled evaluation is sent to (empty: the default)',
  validate(h) {
    if (typeof h !== 'string') throw Error('Invalid host');
  },
});

const seen = { subjectKeys: [], decided: [], ports: [] };
const sameMeaning = differential({
  id: 'probe.expression-agrees',
  version: '1',
  description: 'candidate evaluates like origin, on the sample sent to one host',
  inputs: { origin: ExpressionIR, candidate: ExpressionIR, host: Host },
  baseline: 'origin',
  subject: 'candidate',
  count: 3,
  seed: 7,
  cases: ({ origin }, random, count) =>
    Array.from({ length: count }, () => ({ x: Math.floor(random() * 100), y: Math.floor(random() * 100) })),
  run: (side, art, env) => (side === 'baseline' ? evaluateExpression(art.value, env) : 0),
  compare: (a, b) => (a === b ? true : { ok: false, reason: `${a} != ${b}` }),
  baselineKey: ({ origin }) => origin.revision,
  subjectKey: (_subject, _case, { candidate, host }) => {
    seen.subjectKeys.push([candidate.revision, host]);
    return JSON.stringify([candidate.revision, host]);
  },
  async decide(inputs, cases, todo) {
    seen.decided.push({ host: inputs.host, ports: Object.keys(inputs).sort() });
    return todo.map(() => ({ v: 'agree' }));
  },
});

const transformed = {
  root: 'sum',
  nodes: {
    x: { op: 'variable', name: 'x' },
    two: { op: 'constant', value: 2 },
    a: { op: 'mul', args: ['x', 'two'] },
    sum: { op: 'add', args: ['a', 'x'] },
  },
};

const contractFor = () =>
  defineTransformation({
    id: 'probe.rewrite',
    version: '1',
    description: 'a rewrite keeps sampled meaning, on one host',
    inputs: { input: ExpressionIR, host: Host },
    outputs: { output: ExpressionIR },
    ensures: [
      {
        invariant: sameMeaning,
        bindings: {
          origin: { from: 'inputs', port: 'input' },
          candidate: { from: 'outputs', port: 'output' },
          host: { from: 'inputs', port: 'host' },
        },
      },
    ],
  });

const origin = createArtifact(ExpressionIR, 'e', exampleExpression());
const candidate = createArtifact(ExpressionIR, 'e', transformed);

const report = (label, ok, detail = '') => console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ': ' + detail : ''}`);

// 1. The manager path: the port value reaches `decide` and `subjectKey`, and the same subject on two hosts gets
//    two verdict keys (the property IRWB-111 needs).
const manager = new AnalysisManager();
const contract = contractFor();
const verdict = async host =>
  manager.verifyTransformation({ input: origin, host }, { output: candidate }, contract);
const a = await verdict('gpu-a');
const b = await verdict('gpu-b');
report('the manager accepts a string input port bound to an invariant port', !!a && !!b);
const keys = seen.subjectKeys.filter(([rev]) => rev === candidate.revision);
report(
  'subjectKey sees the host',
  new Set(keys.map(([, h]) => h)).size === 2,
  JSON.stringify(keys.map(([, h]) => h)),
);
const decidedHosts = new Set(seen.decided.map(d => d.host));
report('decide sees the host in its inputs', decidedHosts.has('gpu-a') && decidedHosts.has('gpu-b'), JSON.stringify([...decidedHosts]));
report('decide sees exactly the declared ports', JSON.stringify(seen.decided[0].ports) === '["candidate","host","origin"]', JSON.stringify(seen.decided[0].ports));
// a third check on gpu-a replays (same verdict key) - the engine is not asked again
const before = seen.decided.length;
await verdict('gpu-a');
report('a third check on a known host replays instead of deciding again', seen.decided.length === before, `${seen.decided.length - before} new decides`);

// 2. runDifferential directly (no manager): the same port reaches the spec.
setDifferentialReuse(true);
const seenBefore = seen.subjectKeys.length;
runDifferential(differentialSpec(sameMeaning), { origin, candidate, host: 'gpu-c' });
report(
  'runDifferential (the direct path) hands the port to subjectKey too',
  seen.subjectKeys.slice(seenBefore).every(([, h]) => h === 'gpu-c'),
  JSON.stringify(seen.subjectKeys.slice(seenBefore)),
);

// 3. What `immutable` does with the port value: a string is fine; `undefined` is not, and the manager refuses the
//    ports before the invariant runs.
const undefinedPort = await manager
  .verifyTransformation({ input: origin, host: undefined }, { output: candidate }, contract)
  .then(() => 'accepted')
  .catch(e => 'refused: ' + String(e.message).slice(0, 120));
report('an undefined port value is refused before the check', undefinedPort.startsWith('refused'), undefinedPort);
const emptyPort = await manager
  .verifyTransformation({ input: origin, host: '' }, { output: candidate }, contract)
  .then(v => (v ? 'accepted' : 'refused by the check'))
  .catch(e => 'refused: ' + String(e.message).slice(0, 120));
report('an empty string port value is accepted', emptyPort === 'accepted', emptyPort);
// and omitting the port entirely
const missing = await manager
  .verifyTransformation({ input: origin }, { output: candidate }, contract)
  .then(() => 'accepted')
  .catch(e => 'refused: ' + String(e.message).slice(0, 120));
report('a missing port is refused', missing.startsWith('refused'), missing);
console.log('stats', differentialStats());
