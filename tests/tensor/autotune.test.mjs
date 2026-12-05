// IRWB-137 (T7 lane 7T): the Tix autotuner on the CPU. The lowering's GPU check is `createCudaLowering`'s injectable
// engine fed by the reference interpreter (so every unit is exact unless the engine corrupts it), and the cost is a
// framework `sampledCost` with scripted samples. What is checked: the search proposes guide 6.10's alternatives,
// a refused alternative is recorded and never measured, equal times keep every incumbent, a scripted faster split
// is chosen, and every record replays from its observations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayChoice, sampledCost } from '../../dist/framework/index.js';
import { autotuneTix, compileTix, cudaSource } from '../../dist/tensor/index.js';
import { createCudaLowering } from '../../dist/tensor/cuda-contract.js';
import { evaluate } from '../../dist/tensor/evaluate.js';

const corpus = name =>
  compileTix(readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'));
const shapes = { softmax: { x: [1024, 256] }, attention: { q: [256, 64], k: [256, 64], v: [256, 64] } };

/** The reference interpreter as the GPU; `refuse(kernels)` flips one output word, so the check rejects that unit. */
const lowering = (profile, refuse = () => false) =>
  createCudaLowering(profile, async (_source, f, cases, { kernels }) =>
    cases.map(inputs => {
      const out = evaluate(f, inputs, 'f32');
      if (refuse(kernels)) new Uint32Array(out.data.buffer)[0] ^= 1;
      return { ...out, gpuMs: 0 };
    }),
  ).lowering;

/** A sampled cost whose five samples per call are `time(unit)`; `seen` lists every unit it was asked to time. */
function scripted(time) {
  const seen = [];
  const cost = sampledCost({
    id: 'test.scripted-time',
    version: '1',
    unit: 'ms',
    device: 'cpu',
    workload: 'scripted',
    protocol: 'five equal samples per call',
    key: unit => unit.contentHash,
    *sample(units) {
      seen.push(...units);
      return units.map(unit => Array(5).fill(time(unit)));
    },
  });
  return { cost, seen };
}

/** Recompute every look's comparison and the winner from the record's own observations (law L8, guide 9 item 5). */
function replay(record) {
  const replayed = replayChoice(record);
  assert.deepEqual(replayed.comparisons, record.comparisons, record.id);
  return replayed.chosen;
}

const names = record => record.alternatives.map(a => a.name);

test('equal times: stage S and W propose guide 6.10’s alternatives, and every incumbent stays (softmax)', async () => {
  const program = corpus('softmax');
  const { cost, seen } = scripted(() => 1);
  const result = await autotuneTix(program, 'softmax', {
    shapes: shapes.softmax,
    cost,
    lowering: lowering('irwb-137-equal-softmax'),
  });
  const [s, m, sum, final, ...rest] = result.choices;
  assert.equal(rest.length, 0);
  assert.equal(s.id, 'tix.autotune.softmax.schedule');
  // the default first (the incumbent), then fusion off with tiling, then the other contiguous partitions, fewest
  // kernels first; the rule's own grouping (m,e,s,y in one kernel) and the all-singletons one are not repeated
  assert.deepEqual(names(s), [
    'default',
    'unfused+tiled',
    'p:m|e,s,y',
    'p:m,e|s,y',
    'p:m,e,s|y',
    'p:m|e|s,y',
    'p:m|e,s|y',
    'p:m,e|s|y',
  ]);
  // stage W: the two reductions in statement order, widths strictly below the extent C = 256 (`^` a max, `=` a sum)
  assert.equal(m.id, 'tix.autotune.softmax.width.m');
  assert.deepEqual(names(m), ['none', 'm^8', 'm^32', 'm^64']);
  assert.equal(sum.id, 'tix.autotune.softmax.width.s');
  assert.deepEqual(names(sum), ['none', 's=8', 's=32', 's=64']);
  for (const record of [s, m, sum]) {
    assert.equal(record.reason, 'incumbent-not-beaten');
    assert.equal(record.chosen, record.alternatives[0].name);
    assert.deepEqual(record.options, { margin: 0.02, looks: [5, 10, 15], alpha: 0.05 });
    assert.ok(record.alternatives.every(a => a.status === 'accepted' && a.observation));
    assert.equal(record.comparisons.at(-1).verdict, 'fails');
  }
  // nothing chosen in stage W: the final choice has the one alternative and measures nothing (law L1)
  assert.deepEqual(names(final), ['default']);
  assert.equal(final.reason, 'only-one-accepted');
  assert.equal(result.unit.value.source, cudaSource(program, 'softmax'));
  assert.equal(result.plan, undefined);
  assert.equal(result.program.current, program.current);
  assert.deepEqual(result.certificate.relation, { kind: 'exact', observe: 'tix.f32-words', anchor: 'input' });
  assert.equal(result.certificate.evidence.verdict, 'holds');
  assert.deepEqual(result.certificate.choices, result.choices);
  // one look each (every comparison fails at five samples), one call per distinct unit: identical units are one
  // observation (law L3), and the final choice measured nothing
  const distinct = r => new Set(r.alternatives.map(a => a.observation.key)).size;
  assert.equal(seen.length, distinct(s) + distinct(m) + distinct(sum));
  for (const record of result.choices) assert.equal(replay(record), record.chosen);
});

test('attention: stage S caps the partitions at the space, stage W tries each reduction below its extent', async () => {
  const program = corpus('attention');
  const { cost } = scripted(() => 1);
  const result = await autotuneTix(program, 'attention', {
    shapes: shapes.attention,
    cost,
    lowering: lowering('irwb-137-equal-attention'),
    space: { partitions: 3 },
  });
  const byId = Object.fromEntries(result.choices.map(r => [r.id.replace('tix.autotune.attention.', ''), r]));
  assert.deepEqual(Object.keys(byId), [
    'schedule',
    'width.score',
    'width.shift',
    'width.z',
    'width.out',
    'final',
  ]);
  const s = names(byId.schedule);
  assert.deepEqual(s.slice(0, 2), ['default', 'unfused+tiled']);
  assert.equal(s.length, 2 + 3);
  // fewest kernels first: three two-kernel partitions
  assert.ok(
    s.slice(2).every(n => n.startsWith('p:') && n.split('|').length === 2),
    s.join(' '),
  );
  // score sums over D = 64, the others over K = 256
  assert.deepEqual(names(byId['width.score']), ['none', 'score=8', 'score=32']);
  assert.deepEqual(names(byId['width.shift']), ['none', 'shift^8', 'shift^32', 'shift^64']);
  assert.deepEqual(names(byId['width.z']), ['none', 'z=8', 'z=32', 'z=64']);
  assert.deepEqual(names(byId['width.out']), ['none', 'out=8', 'out=32', 'out=64']);
  assert.equal(result.unit.value.source, cudaSource(program, 'attention'));
  for (const record of result.choices) assert.equal(replay(record), record.chosen);
});

test('a refused alternative is recorded with its evidence and never measured', async () => {
  const program = corpus('softmax');
  const { cost, seen } = scripted(() => 1);
  // every two-kernel unit gives a wrong word: its tensor.cuda-meaning check rejects it
  const twoKernels = kernels => kernels.length === 2;
  const result = await autotuneTix(program, 'softmax', {
    shapes: shapes.softmax,
    cost,
    lowering: lowering('irwb-137-refuse', twoKernels),
  });
  const s = result.choices[0];
  const refused = s.alternatives.filter(a => a.status !== 'accepted');
  assert.deepEqual(
    refused.map(a => a.name),
    ['p:m|e,s,y', 'p:m,e|s,y', 'p:m,e,s|y'],
  );
  for (const a of refused) {
    assert.equal(a.status, 'rejected');
    assert.equal(a.observation, undefined);
    assert.equal(a.evidence.verdict, 'fails');
    assert.match(a.refusal, /sampled cases disagree/);
  }
  assert.ok(seen.length > 0);
  assert.ok(
    seen.every(unit => !twoKernels(unit.value.kernels)),
    'a refused unit was timed',
  );
  assert.equal(replay(s), 'default');
});

test('a scripted faster split is chosen by a holds comparison; the certificate is within the origin', async () => {
  const program = corpus('attention');
  // a unit whose reduction is split at width 32 takes 0.8 of the time of any other
  const { cost } = scripted(unit => (unit.value.source.includes('/ 32 + ((') ? 0.8 : 1));
  const result = await autotuneTix(program, 'attention', {
    shapes: shapes.attention,
    cost,
    lowering: lowering('irwb-137-faster'),
    space: { partitions: 0 },
  });
  const byId = Object.fromEntries(result.choices.map(r => [r.id.replace('tix.autotune.attention.', ''), r]));
  assert.equal(byId.schedule.chosen, 'default');
  // the first statement with a width-32 split wins; later ones have nothing more to gain
  assert.equal(byId['width.score'].chosen, 'score=32');
  assert.equal(byId['width.score'].reason, 'faster');
  assert.equal(byId['width.score'].comparisons.at(-1).verdict, 'holds');
  assert.equal(byId['width.score'].comparisons.at(-1).strength, 'sampled');
  for (const id of ['width.shift', 'width.z', 'width.out']) assert.equal(byId[id].chosen, 'none');
  // the final choice keeps the stage W result against stage S's winner
  assert.deepEqual(names(byId.final), ['default+score=32', 'default']);
  assert.equal(byId.final.chosen, 'default+score=32');
  assert.equal(byId.final.reason, 'incumbent-not-beaten');
  assert.deepEqual(result.plan, { fusion: 'rule', loops: 'rule', warps: 'rule', split: true });
  assert.notEqual(result.program.current.revision, program.current.revision);
  assert.equal(result.program.origin, program.origin);
  assert.ok(result.unit.value.source.includes('/ 32 + (('));
  assert.equal(result.unit.value.source, cudaSource(result.program, 'attention', { schedule: result.plan }));
  assert.deepEqual(result.certificate.relation, {
    kind: 'within',
    observe: 'tix.f32-words',
    anchor: 'origin',
    bound: 'tix.running/binary32',
  });
  assert.deepEqual(
    result.certificate.steps.map(r => r.id),
    ['tensor.split-k', 'tensor.lower-cuda'],
  );
  assert.equal(result.certificate.evidence.verdict, 'holds');
  for (const record of result.choices) assert.equal(replay(record), record.chosen);
});

// IRWB-140 (census F6): the autotuner reserves verdict reuse for every alternative it proposes, so a second run on the
// same observation store re-runs no GPU check (the engine is not called) and takes no sample; and each record carries
// the cost's provenance (census F5).
test('a second autotuneTix on the same store re-runs no check and takes no sample (softmax)', async () => {
  const program = corpus('softmax');
  let calls = 0;
  const engine = createCudaLowering('irwb-140-rerun', async (_source, f, cases) => {
    calls++;
    return cases.map(inputs => ({ ...evaluate(f, inputs, 'f32'), gpuMs: 0 }));
  }).lowering;
  const { cost, seen } = scripted(() => 1);
  const options = { shapes: shapes.softmax, cost, lowering: engine };
  const first = await autotuneTix(program, 'softmax', options);
  const alternatives = first.choices.reduce((n, r) => n + r.alternatives.length, 0);
  assert.ok(alternatives > 4, `more alternatives (${alternatives}) than today's default reuse of four keys`);
  assert.ok(calls > 0);
  const firstSamples = seen.length;
  calls = 0;
  const second = await autotuneTix(program, 'softmax', options);
  assert.equal(calls, 0, 'no GPU check ran again');
  assert.equal(seen.length, firstSamples, 'no sample taken again');
  assert.deepEqual(
    second.choices.map(r => [r.id, r.chosen, r.comparisons]),
    first.choices.map(r => [r.id, r.chosen, r.comparisons]),
  );
});

test('gpuTime records its device, workload, data and protocol in every choice (census F5)', async () => {
  const { gpuTime } = await import('../../dist/tensor/autotune.js');
  const cost = gpuTime(corpus('softmax'), 'softmax', {
    shapes: shapes.softmax,
    device: 'test-device',
    casesPerCall: 3,
  });
  assert.deepEqual(Object.keys(cost.provenance).sort(), ['data', 'device', 'protocol', 'workload']);
  assert.equal(cost.provenance.device, 'test-device');
  assert.equal(cost.provenance.workload, 'softmax x:[1024,256]');
  assert.match(cost.provenance.data, /^seededRandom\(20\) in \[-0\.1, 0\.1\]; sha256 [0-9a-f]{64}$/);
  assert.match(cost.provenance.protocol, /3 cases per call; one call per alternative per round/);
});
