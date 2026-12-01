// IRWB-140 (round 7 wave 5, lane C1): the framework follow-ups to `choose` from the round 7 census.
//   F1   a decider declares `needs`; the chain computes them on the decider's input through the run's manager
//        (cached there), and a decider with needs and no manager is an error, as for a transformation;
//        the decided step (`bind(decider, body)`) records its decision and runs in both modes;
//   F3   `replayChoice` recomputes a record's comparisons and winner from its observations alone: exact and sampled
//        costs, several looks, `earlierLooks` (fresh sessions), and records with no look;
//   F4   `composeCertificate` concatenates choices in order; `identityCertificate` is its unit;
//   F5   a cost's provenance is copied into each `ChoiceRecord`, and a cost without one leaves records unchanged;
//   F6   the differential's verdict reuse keeps four baseline keys by default and as many as reserved;
//   F11  one `median`, in the standard library, used by the comparison and the choice;
//   F2   `decision()` reports a `conforms` that returns a bare `CheckResult` as `proved` (method `conforms`).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  AnalysisManager,
  createArtifact,
  defineAnalysis,
  defineType,
} from '../../dist/framework/contracts/index.js';
import {
  differentialStats,
  reserveDifferentialReuse,
  runDifferential,
} from '../../dist/framework/contracts/differential.js';
import { all } from '../../dist/framework/check/evidence.js';
import { compareSampled } from '../../dist/framework/check/compare.js';
import { fingerprint } from '../../dist/framework/core/data.js';
import { exactCost, memoryStore, sampledCost } from '../../dist/framework/measure/index.js';
import { decision, transformation } from '../../dist/framework/passes/index.js';
import {
  bind,
  choose,
  composeCertificate,
  identityCertificate,
  replayChoice,
  run,
  runSync,
  seq,
  step,
} from '../../dist/framework/strategy/index.js';
import { ExpressionIR, expressionAdapter, exampleExpression } from '../../dist/labs/expressions.js';
import { median } from '../../dist/stdlib/num/median.js';

const input = createArtifact(ExpressionIR, 'expr', exampleExpression());
const label = artifact => artifact.value.nodes.x.name;
const rename = transformation({
  id: 'rename',
  version: '1',
  relation: 'exact',
  ir: ExpressionIR,
  adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: [] },
  eligible: ({ params }) => ({ ok: params !== 'illegal', reason: 'illegal' }),
  prepare({ before, params }) {
    const nodes = { ...before.value.nodes, x: { ...before.value.nodes.x, name: params } };
    return { native: { ...before.value, nodes }, correspondence: [] };
  },
});
const alt = name => ({ name, term: step(rename, { params: name }) });
const Count = defineType({
  id: 'c8.count',
  version: '1',
  description: 'a count',
  validate(v) {
    if (!Number.isInteger(v)) throw new Error('int');
  },
});
let computed = 0;
const nodes = defineAnalysis({
  id: 'c8.nodes',
  version: '1',
  description: 'the number of nodes',
  input: ExpressionIR,
  output: Count,
  run: (_c, a) => {
    computed++;
    return Object.keys(a.value.nodes).length;
  },
});
const counting = {
  id: 'c8.name-by-count',
  version: '1',
  needs: { nodes },
  decide: (a, { nodes }) => `n${nodes}`,
};

test('F1: a decider’s needs are computed through the run’s manager, once per revision, before decide', () => {
  const manager = new AnalysisManager();
  computed = 0;
  const first = runSync(bind(counting, rename), input, { manager });
  const n = Object.keys(input.value.nodes).length;
  assert.equal(first.status, 'accepted');
  assert.equal(label(first.result.artifact), `n${n}`);
  assert.deepEqual(first.certificate.steps[0].decided, {
    by: 'c8.name-by-count@1',
    params: fingerprint(`n${n}`),
    value: `n${n}`,
  });
  assert.ok(manager.hasAnalysis(nodes, input), 'the need is the manager’s record');
  runSync(bind(counting, rename), input, { manager });
  assert.equal(computed, 1, 'the second run reads the cached record');
  // as for a transformation's needs, a missing manager is an error, not a silent recomputation
  assert.throws(
    () => runSync(bind(counting, rename), input),
    /Decider c8\.name-by-count needs an analysis manager/,
  );
  // a decider without needs runs without a manager, as before
  const plain = { id: 'plain', version: '1', decide: () => 'p' };
  assert.equal(runSync(bind(plain, rename), input).status, 'accepted');
});

test('F1: the needs are computed on the decider’s own input (after a prefix, inside an alternative, fused)', async () => {
  const seen = [];
  const decider = {
    id: 'c8.reads-input',
    version: '1',
    needs: { nodes },
    decide: (a, analyses) => {
      seen.push([label(a), analyses.nodes]);
      return 'bound';
    },
  };
  for (const mode of ['stepwise', 'fused']) {
    seen.length = 0;
    const o = await run(
      seq(
        alt('prefix').term,
        choose(
          'c',
          [alt('a-longer-name'), { name: 'b', term: bind(decider, rename) }],
          exactCost('n', '1', 'x', a => label(a).length),
        ),
      ),
      input,
      { manager: new AnalysisManager(), mode },
    );
    assert.deepEqual(seen, [['prefix', Object.keys(input.value.nodes).length]], mode);
    assert.equal(label(o.result.artifact), 'bound', mode);
  }
});

test('F1/W3: a decided step: the decider’s value selects the step; its report records the decision', () => {
  const other = transformation({
    ...rename,
    id: 'rename-twice',
    prepare: ({ before, params }) => rename.prepare({ before, params: params + params }),
  });
  const decider = {
    id: 'pick',
    version: '1',
    needs: { nodes },
    decide: (_a, { nodes }) => (nodes > 2 ? 'twice' : 'once'),
  };
  const body = (value, at) => {
    assert.equal(label(at), 'prefix');
    return value === 'twice' ? step(other, { params: 'y' }) : step(rename, { params: 'y' });
  };
  for (const mode of ['stepwise', 'fused']) {
    const o = runSync(seq(alt('prefix').term, bind(decider, body)), input, {
      manager: new AnalysisManager(),
      mode,
    });
    const value = Object.keys(input.value.nodes).length > 2 ? 'twice' : 'once';
    assert.equal(o.status, 'accepted', mode);
    assert.equal(label(o.result.artifact), value === 'twice' ? 'yy' : 'y', mode);
    const report = o.certificate.steps.at(-1);
    assert.equal(report.id, value === 'twice' ? 'rename-twice' : 'rename', mode);
    assert.deepEqual(report.decided, { by: 'pick@1', params: fingerprint(value), value }, mode);
    assert.equal(o.certificate.choices, undefined, 'a decided step is not a choice');
  }
  // alone, it answers as the step it decided (as a step term does)
  const prefixed = runSync(alt('prefix').term, input).result.artifact;
  const alone = runSync(bind(decider, body), prefixed, { manager: new AnalysisManager() });
  assert.equal(alone.result.pass.id, alone.certificate.steps[0].id);
  // the body must return a plain step
  assert.throws(
    () =>
      runSync(
        bind(decider, () => bind(decider, rename)),
        input,
        { manager: new AnalysisManager() },
      ),
    /a decided step's body must return a step without a decider/,
  );
});

// ---- F3 ----
function timing(sample, options = {}) {
  return sampledCost({
    id: 'timer',
    version: '1',
    unit: 'ms',
    device: 'cpu',
    workload: 'test',
    protocol: 'script',
    key: label,
    store: memoryStore(),
    *sample(candidates) {
      return candidates.map(a => sample(label(a)));
    },
    ...options,
  });
}
const same = (record, replayed) => {
  assert.equal(replayed.chosen, record.chosen, record.id);
  assert.deepEqual(replayed.comparisons, record.comparisons, record.id);
};

test('F3: replayChoice recomputes an exact choice and a choice with no look', () => {
  const cost = exactCost('count', '1', 'ops', a => Number(label(a)));
  const exact = runSync(choose('e', [alt('5'), alt('3'), alt('4')], cost), input).certificate.choices[0];
  assert.equal(exact.chosen, '3');
  same(exact, replayChoice(exact));
  const single = runSync(choose('one', [alt('5')], cost), input).certificate.choices[0];
  assert.equal(single.looks, 0);
  assert.deepEqual(replayChoice(single), { chosen: '5', comparisons: [] });
  const none = runSync(choose('none', [alt('illegal')], cost), input).certificate.choices[0];
  assert.deepEqual(replayChoice(none), { chosen: 'illegal', comparisons: [] });
});

test('F3: replayChoice recomputes every look of a sampled choice, with default and explicit options', async () => {
  // interleaved samples keep the first looks unknown, so all three looks are taken
  const noisy = name => (name === '100' ? [100, 90, 110, 95, 105] : [99, 89, 111, 94, 104]);
  for (const options of [undefined, { margin: 0.01, looks: [5, 10] }]) {
    const record = (await run(choose('s', [alt('100'), alt('99')], timing(noisy), options), input))
      .certificate.choices[0];
    assert.ok(record.looks >= 2, `several looks (${record.looks})`);
    same(record, replayChoice(record));
  }
  const fast = (
    await run(
      choose(
        'f',
        [alt('100'), alt('50')],
        timing(k => [Number(k)]),
      ),
      input,
    )
  ).certificate.choices[0];
  assert.equal(fast.chosen, '50');
  same(fast, replayChoice(fast));
  // a tampered observation replays to a different answer: the function reads the record, not a cache
  const tampered = {
    ...fast,
    alternatives: fast.alternatives.map(a =>
      a.name === '50'
        ? { ...a, observation: { ...a.observation, values: a.observation.values.map(() => 100) } }
        : a,
    ),
  };
  assert.equal(replayChoice(tampered).chosen, '100');
});

test('F3: replayChoice uses earlierLooks when a fresh cost replaced the samples between looks', async () => {
  let call = 0;
  const cost = timing(
    name => {
      call++;
      return name === '100'
        ? [100, 90, 110, 95, 105].map(v => v + call)
        : [99, 89, 111, 94, 104].map(v => v + call);
    },
    { fresh: true },
  );
  const record = (await run(choose('fresh', [alt('100'), alt('99')], cost), input)).certificate.choices[0];
  assert.ok(record.earlierLooks, 'the cost replaced samples');
  same(record, replayChoice(record));
});

// ---- F4 ----
test('F4: composeCertificate concatenates choices in order, and identityCertificate is its unit', () => {
  const cost = exactCost('count', '1', 'ops', a => Number(label(a)));
  const a = runSync(choose('a', [alt('2'), alt('1')], cost), input);
  const b = runSync(choose('b', [alt('4'), alt('3')], cost), a.result.artifact);
  const ab = composeCertificate(a.certificate, b.certificate);
  assert.deepEqual(
    ab.choices.map(c => c.id),
    ['a', 'b'],
  );
  const elsewhere = runSync(choose('elsewhere', [alt('9'), alt('8')], cost), input).certificate.choices;
  const at = identityCertificate(a.result.artifact, { origin: input, choices: elsewhere });
  assert.deepEqual(at.steps, []);
  assert.equal(at.relation, undefined);
  assert.deepEqual([at.evidence.verdict, at.evidence.strength], ['holds', 'proved']);
  const left = composeCertificate(at, b.certificate);
  const right = composeCertificate(b.certificate, identityCertificate(b.result.artifact, { origin: input }));
  for (const [composed, other] of [
    [left, b.certificate],
    [right, b.certificate],
  ]) {
    assert.deepEqual(composed.relation, other.relation);
    assert.deepEqual(composed.evidence, other.evidence, 'the unit keeps the evidence as it is');
    assert.deepEqual(composed.steps, other.steps);
    assert.deepEqual(composed.result, other.result);
  }
  assert.deepEqual(
    left.choices.map(c => c.id),
    ['elsewhere', 'b'],
  );
  // a non-conjunction evidence is kept, not rewrapped
  const odd = {
    ...b.certificate,
    evidence: { ...all('x'), claim: 'odd', method: 'fixture', parts: undefined },
  };
  assert.equal(composeCertificate(identityCertificate(a.result.artifact), odd).evidence, odd.evidence);
  // and it composes only where it stands
  assert.equal(composeCertificate(identityCertificate(input), b.certificate), undefined);
});

// ---- F5 ----
test('F5: a cost’s provenance is copied into each ChoiceRecord; without one the record has none', async () => {
  const provenance = { device: 'cpu', workload: 'x:[4]', protocol: 'script, one sample per call' };
  const exact = runSync(
    choose(
      'p',
      [alt('2'), alt('1')],
      exactCost('count', '1', 'ops', a => Number(label(a)), { provenance }),
    ),
    input,
  ).certificate.choices[0];
  assert.deepEqual(exact.provenance, provenance);
  const sampled = (
    await run(
      choose(
        's',
        [alt('100'), alt('50')],
        timing(k => [Number(k)], { provenance }),
      ),
      input,
    )
  ).certificate.choices[0];
  assert.deepEqual(sampled.provenance, provenance);
  const none = runSync(
    choose(
      'n',
      [alt('2'), alt('1')],
      exactCost('count', '1', 'ops', a => Number(label(a))),
    ),
    input,
  ).certificate.choices[0];
  assert.equal('provenance' in none, false);
});

// ---- F6 ----
test('F6: the verdict reuse keeps four baseline keys by default, and as many as reserved', () => {
  const spec = {
    id: 'c8.reuse',
    version: '1',
    description: 'a toy differential: the subject equals the baseline',
    inputs: {},
    baseline: 'baseline',
    subject: 'subject',
    count: 3,
    cases: () => [1, 2, 3],
    run: (_side, value, k) => value * k,
    compare: (a, b) => a === b,
    baselineKey: ({ baseline }) => String(baseline),
    subjectKey: subject => String(subject),
  };
  const sweep = keys => {
    differentialStats(true);
    for (const k of keys) runDifferential(spec, { baseline: k, subject: k });
    return differentialStats(true);
  };
  const six = [1, 2, 3, 4, 5, 6];
  sweep(six);
  // the default bound: six keys, so the first two were evicted and run again
  assert.equal(sweep(six).replayed, 0, 'every key evicted by the next ones (least recently used out)');
  assert.equal(reserveDifferentialReuse(6), 6);
  assert.equal(reserveDifferentialReuse(2), 6, 'the bound only grows');
  sweep(six);
  const again = sweep(six);
  assert.equal(again.replayed, 18, 'every case of every key replayed');
  assert.equal(again.baselineRuns + again.subjectRuns, 0);
});

// ---- F11 ----
test('F11: one median, in the standard library, used by the comparison and the choice', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([Number.MAX_VALUE, Number.MAX_VALUE]), Number.MAX_VALUE, 'no overflow');
  const values = [3, 1, 2];
  median(values);
  assert.deepEqual(values, [3, 1, 2], 'the input is not modified');
  const e = compareSampled(
    { key: 'a', values: [1, 3, 2] },
    { key: 'b', values: [4, 6, 5, 7] },
    { margin: 0, confidence: 0.9 },
  );
  assert.deepEqual(e.detail.median, [2, 5.5]);
  for (const file of ['check/compare.ts', 'strategy/choose.ts']) {
    const source = readFileSync(new URL(`../../src/framework/${file}`, import.meta.url), 'utf8');
    assert.match(source, /import \{ median \} from '\.\.\/\.\.\/stdlib\/num\/median\.js';/, file);
    assert.doesNotMatch(source, /function median|const median =/, file);
  }
});

// ---- F2 ----
test('F2: a decision’s bare CheckResult from conforms is proved (method conforms); a sampled answer is kept', () => {
  const spec = {
    id: 'c8.decision',
    description: 'rename by plan',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: [] },
    eligible: () => ({ ok: true }),
    prepare: (s, plan) => ({ native: { ...s, nodes: { ...s.nodes, x: { ...s.nodes.x, name: plan } } } }),
    conforms: (candidate, plan) => ({ ok: candidate.nodes.x.name === plan }),
  };
  const conformsOf = outcome => outcome.obligations.find(o => o.id === 'c8.decision.conforms').check;
  const bare = conformsOf(runSync(step(decision(spec), { params: 'p' }), input));
  assert.deepEqual([bare.verdict, bare.strength, bare.method], ['holds', 'proved', 'conforms']);
  const refused = runSync(
    step(decision({ ...spec, prepare: s => spec.prepare(s, 'not-the-plan') }), { params: 'p' }),
    input,
  );
  assert.deepEqual([refused.status, conformsOf(refused).strength], ['rejected', 'proved']);
  const tally = { method: 'sampled', status: 'agree', agree: 3, disagree: 0, inconclusive: 0 };
  const sampled = conformsOf(
    runSync(
      step(decision({ ...spec, conforms: () => ({ ok: true, evidence: tally }) }), { params: 'p' }),
      input,
    ),
  );
  assert.deepEqual([sampled.strength, sampled.method], ['sampled', 'sampled']);
});
