import assert from 'node:assert/strict';
import test from 'node:test';
import { createArtifact } from '../../dist/framework/contracts/index.js';
import { fingerprint } from '../../dist/framework/core/data.js';
import { IRStore, correspondencePairs } from '../../dist/framework/ir/index.js';
import { exactCost, sampledCost, memoryStore } from '../../dist/framework/measure/index.js';
import { transformation } from '../../dist/framework/passes/index.js';
import { within } from '../../dist/framework/relation.js';
import {
  bind,
  choose,
  composeCertificate,
  run,
  runSync,
  seq,
  spanning,
  step,
} from '../../dist/framework/strategy/index.js';
import { decide } from '../../dist/framework/strategy/choose.js';
import { ExpressionIR, expressionAdapter, exampleExpression } from '../../dist/labs/expressions.js';

const input = createArtifact(ExpressionIR, 'expr', exampleExpression());
const label = artifact => artifact.value.nodes.x.name;
const evidence = (claim, verdict = 'holds') => ({
  claim,
  verdict,
  strength: 'proved',
  method: 'fixture',
  premises: [],
  reason: claim,
});
const check = (id, verdict) => ({ id, version: '1', run: () => evidence(id, verdict) });
const rename = transformation({
  id: 'rename',
  version: '1',
  relation: 'exact',
  ir: ExpressionIR,
  adapter: expressionAdapter,
  writes: { entities: ['expression.*'], relations: [] },
  eligible: ({ params }) => evidence('eligible', params === 'illegal' ? 'fails' : 'holds'),
  prepare({ before, params }) {
    const nodes = { ...before.value.nodes, x: { ...before.value.nodes.x, name: params } };
    return { native: { ...before.value, nodes }, correspondence: [] };
  },
});
const alt = (name, options = {}) => ({ name, term: step(rename, { params: name, ...options }) });
const cost = exactCost('count', '1', 'ops', a => Number(label(a)));
const noCost = exactCost('never', '1', 'ops', () => assert.fail('unexpected observation'));
const choice = outcome => outcome.certificate.choices.at(-1);
function equivalent(a, b) {
  assert.equal(a.status, b.status);
  assert.equal(a.result?.artifact.revision, b.result?.artifact.revision);
  assert.deepEqual(a.evidence, b.evidence);
  const { choices: ac, steps: as, ...left } = a.certificate;
  const { choices: bc, steps: bs, ...right } = b.certificate;
  assert.deepEqual(left, right);
  assert.deepEqual(
    as.map(s => [s.id, s.status, s.evidence, s.outcome.result?.artifact.revision]),
    bs.map(s => [s.id, s.status, s.evidence, s.outcome.result?.artifact.revision]),
  );
}
function timing(sample, store = memoryStore()) {
  return sampledCost({
    id: 'timer',
    version: '1',
    unit: 'ms',
    device: 'cpu',
    workload: 'test',
    protocol: 'script',
    key: label,
    store,
    *sample(candidates) {
      return candidates.map(a => sample(label(a)));
    },
  });
}

test('L1 singleton preserves the complete selected claim or refusal without observing', () => {
  for (const a of [
    alt('1'),
    alt('illegal'),
    alt('2', { obligations: [check('wrong', 'fails')] }),
    alt('x'),
  ]) {
    const direct = runSync(a.term, input);
    const selected = runSync(choose('one', [a], noCost), input);
    equivalent(selected, direct);
    assert.equal(choice(selected).reason, 'result' in direct ? 'only-one-accepted' : 'none-accepted');
    assert.equal(choice(selected).looks, 0);
  }
});

test('L2 sampled challenger needs a holds beyond the margin', async () => {
  for (const [name, winner] of [
    ['99', '100'],
    ['80', '80'],
  ]) {
    const selected = await run(
      choose(
        'margin',
        [alt('100'), alt(name)],
        timing(k => [Number(k)]),
      ),
      input,
    );
    const r = choice(selected);
    assert.equal(r.chosen, winner);
    assert.equal(r.comparisons.at(-1).verdict, winner === name ? 'holds' : 'fails');
    assert.equal(r.comparisons[0].detail.margin, 0.02);
    assert.equal(r.comparisons[0].strength, 'sampled');
    assert.equal(selected.certificate.evidence.verdict, 'holds');
  }
});

test('L3 identical results share observations and keep the first name', async () => {
  let observations = 0;
  const a = alt('2');
  const sampled = timing(() => {
    observations++;
    return [2, 2, 2, 2, 2];
  });
  const first = await run(choose('one', [a], sampled), input);
  const twice = await run(choose('two', [a, { ...a, name: 'copy' }], sampled), input);
  equivalent(twice, first);
  assert.equal(observations, 1);
  const r = choice(twice);
  assert.equal(r.chosen, '2');
  assert.deepEqual(r.alternatives[0].observation, r.alternatives[1].observation);
  assert.equal(r.comparisons[0].verdict, 'fails');
});

test('L4 swapping tied alternatives swaps the winner', () => {
  const tie = exactCost('tie', '1', 'ops', () => 0);
  for (const names of [
    ['2', '3'],
    ['3', '2'],
  ]) {
    const r = choice(
      runSync(
        choose(
          'tie',
          names.map(name => alt(name)),
          tie,
        ),
        input,
      ),
    );
    assert.equal(r.chosen, names[0]);
  }
});

test('L5 deterministic prefix factors with its reports, relation and correspondence', () => {
  const p = alt('9').term;
  const alternatives = [alt('2'), alt('1', { relation: within(ExpressionIR.id, 'origin bound') })];
  const inside = alternatives.map(a => ({ ...a, term: seq(p, a.term) }));
  for (const mode of ['stepwise', 'fused']) {
    const ctx = { mode };
    const factored = runSync(seq(p, choose('inner', alternatives, cost)), input, ctx);
    const expanded = runSync(choose('outer', inside, cost), input, ctx);
    equivalent(factored, expanded);
    assert.deepEqual(factored.certificate.relation, alternatives[1].term.relation);
    assert.deepEqual(
      choice(factored).alternatives.map(a => a.relation),
      alternatives.map(a => a.term.relation),
    );
  }
});

test('L6 nested exact minima flatten with stable ties and postorder choice records', () => {
  const [a, b, c] = [alt('4'), alt('1'), alt('01')];
  const inner = { name: 'inner', term: choose('sub', [b, c], cost) };
  const nested = runSync(choose('outer', [a, inner], cost, { margin: 100 }), input);
  const flat = runSync(choose('flat', [a, b, c], cost), input);
  equivalent(nested, flat);
  assert.deepEqual(
    nested.certificate.choices.map(r => r.chosen),
    ['1', 'inner'],
  );
  assert.equal(choice(flat).chosen, '1');
  for (const e of choice(flat).comparisons) {
    assert.equal(e.strength, 'proved');
    assert.deepEqual(e.premises, ['cost count@1']);
    assert.equal(e.detail.margin, 0);
  }
});

test('L7 both modes check alternatives before costing and publish only the selected path', () => {
  const outcomes = [];
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    store.retain(input);
    const checked = [];
    const candidate = n => ({
      name: n,
      term: seq(
        alt('intermediate').term,
        alt(n, {
          obligations: [
            {
              id: 'checked',
              version: '1',
              run: app => {
                checked.push(label(app.candidate));
                return evidence('checked');
              },
            },
          ],
        }).term,
      ),
    });
    const k = exactCost('order', '1', 'ops', a => {
      assert.deepEqual(checked, ['2', '1']);
      assert.ok(!store.revisions(input.id).some(a => ['intermediate', '1', '2'].includes(label(a))));
      return Number(label(a));
    });
    const o = runSync(
      seq(alt('prefix').term, choose('pick', [candidate('2'), candidate('1')], k), alt('suffix').term),
      input,
      { mode, store },
    );
    assert.equal(choice(o).chosen, '1');
    assert.deepEqual(
      store.revisions(input.id).map(label),
      mode === 'fused' ? ['x', 'suffix'] : ['x', 'prefix', '1', 'suffix'],
    );
    outcomes.push(o);
  }
  equivalent(...outcomes);
});

test('L8 replay from a populated session preserves every look and needs no sampler', async () => {
  const store = memoryStore();
  const alternatives = [alt('2'), alt('1')];
  const build = sample => choose('replay', alternatives, timing(sample, store), { looks: [1, 5, 10] });
  const first = await run(
    build(k => Array(12).fill(Number(k))),
    input,
  );
  const replay = await run(
    build(() => assert.fail('sampled on replay')),
    input,
  );
  assert.deepEqual(choice(replay), choice(first));
  const r = choice(first);
  assert.equal(r.looks, 2);
  assert.deepEqual(
    r.comparisons.map(e => e.detail.n),
    [
      [1, 1],
      [5, 5],
    ],
  );
  const observed = r.alternatives.map(a => a.observation);
  for (const [i, n] of [1, 5].entries()) {
    const look = decide(
      r.cost,
      observed.map(o => ({ ...o, values: o.values.slice(0, n) })),
      { looks: [1, 5, 10] },
    );
    assert.deepEqual(look.comparisons, [r.comparisons[i]]);
  }
});

test('all refusal kinds carry evidence and stay out of the observed set', () => {
  const refused = [
    alt('illegal'),
    alt('rejected', { obligations: [check('wrong', 'fails')] }),
    alt('undecided', { obligations: [check('unsure', 'unknown')] }),
  ];
  const proposer = {
    id: 'plans',
    version: '3',
    alternatives(a) {
      assert.equal(label(a), 'x');
      return [...refused, alt('3'), alt('1')];
    },
  };
  const r = choice(runSync(choose('pick', proposer, cost), input));
  assert.equal(r.proposer, 'plans@3');
  assert.equal(r.chosen, '1');
  assert.deepEqual(
    r.alternatives.slice(0, 3).map(a => [a.status, a.evidence.verdict, a.observation]),
    [
      ['ineligible', 'unknown', undefined],
      ['rejected', 'fails', undefined],
      ['undecided', 'unknown', undefined],
    ],
  );
  assert.deepEqual(r.alternatives[1].evidence, evidence('wrong', 'fails'));
  assert.ok(r.alternatives.slice(0, 3).every(a => a.refusal && a.relation.kind === 'exact'));
  const none = runSync(choose('none', refused, noCost), input);
  equivalent(none, runSync(refused[0].term, input));
  assert.equal(choice(none).reason, 'none-accepted');
  assert.equal(choice(none).alternatives.length, 3);
});

test('pending and owed return the incumbent pending outcome without observation', async () => {
  const a = alt('2', { external: 'gpu' });
  for (const ctx of [{ pending: { reason: 'inspect' } }, { owed: 'inspect' }]) {
    for (const mode of ['fused', 'stepwise']) {
      const term = choose(
        'defer',
        [a, alt('1')],
        timing(() => assert.fail()),
      );
      const o = await run(term, input, { ...ctx, mode });
      equivalent(o, await run(a.term, input, { ...ctx, mode }));
      assert.equal(choice(o).reason, 'pending');
      assert.equal(o.result.pending, 'inspect');
    }
  }
});

test('certificates omit unused choices and concatenate adjacent choices', () => {
  const a = runSync(alt('3').term, input);
  assert.ok(!('choices' in a.certificate));
  const one = choose('left', [alt('2')], noCost),
    two = choose('right', [alt('1')], noCost);
  const b = runSync(one, input),
    c = runSync(two, b.result.artifact);
  const composed = composeCertificate(b.certificate, c.certificate);
  assert.deepEqual(composed.choices, runSync(seq(one, two), input).certificate.choices);
});

test('bind snapshots the decided plan from the current artifact and keeps eligibility', async () => {
  for (const value of ['plan', 'illegal']) {
    const decider = {
      id: 'planner',
      version: '2',
      decide(a) {
        assert.equal(label(a), 'prefix');
        return value;
      },
    };
    const bound = bind(decider, rename);
    const result = runSync(seq(alt('prefix').term, bound), input);
    const report = result.certificate.steps.at(-1);
    assert.deepEqual(report.decided, { by: 'planner@2', params: fingerprint(value), value });
    assert.equal(result.status, value === 'illegal' ? 'ineligible' : 'accepted');
    if (value === 'plan') assert.equal(label(result.result.artifact), value);
    const asyncTerm = bind(
      {
        ...decider,
        async decide() {
          return value;
        },
      },
      rename,
    );
    assert.equal((await run(asyncTerm, input)).status, result.status);
  }
});

test('step rejects unknown relation kinds just as transformation does', () => {
  const relation = { kind: 'anything', anchor: 'input', observe: 'whatever' };
  assert.throws(() => step(rename, { relation }), /must declare its relation/);
  assert.throws(() => transformation({ ...rename, relation }), /must declare its relation/);
});

test('runSync rejects a sampled cost even when the sampler is synchronous or unnecessary', () => {
  const k = timing(() => assert.fail('sampler ran'));
  assert.throws(
    () => runSync(seq(choose('sample', [alt('1')], k)), input),
    /Sampled cost timer requires the asynchronous driver/,
  );
});
