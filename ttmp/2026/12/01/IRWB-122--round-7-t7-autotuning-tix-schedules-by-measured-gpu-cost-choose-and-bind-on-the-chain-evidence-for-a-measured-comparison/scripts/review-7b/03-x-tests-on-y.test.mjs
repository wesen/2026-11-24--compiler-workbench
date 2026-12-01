// IRWB-131-A (T7 lane 7B, guide IRWB-122 sections 6.2, 6.3, 6.6): `choose` and `bind` on the chain, on the CPU,
// with toy transformations on the labs expression IR and scripted costs.
//   L1-L8   the laws of 6.3, one test each;
//   refusals  ineligible, rejected and undecided alternatives are dropped and recorded with their evidence; with none
//             accepted, the incumbent's outcome;
//   pending   the incumbent's owed outcome, reason `pending`, nothing measured;
//   certificate  relation and evidence are the winner's after the prefix; `choices` absent without a choose;
//             composeCertificate concatenates;
//   drivers   exact under runSync, sampled under runSync refused before any alternative runs;
//   store     only the winner is published, in both modes; a nondeterministic winner is a fault;
//   bind      the decided value reaches the step and its report; an ineligible value is the step's `ineligible`;
//   step      a relation `transformation()` would refuse is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/tools/node-vendor.mjs';

await installVendor();
const { createArtifact } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/contracts/index.js');
const { transformation } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/passes/index.js');
const { IRStore, correspondencePairs } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/ir/index.js');
const { within } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/relation.js');
const { exactCost, sampledCost, memoryStore } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/measure/index.js');
const { driveAsync } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/core/steps.js');
const S = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/strategy/index.js');
const { run, runSync, seq, step, attemptStep, choose, bind, decide, composeCertificate } = S;
const YRANK = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/framework/strategy/choose.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y/dist/labs/expressions.js');

const MODES = ['stepwise', 'fused'];
const OBSERVE = ExpressionIR.id;
const r0 = () => createArtifact(ExpressionIR, 'e', exampleExpression());
const core = e => ({ verdict: e.verdict, strength: e.strength });
const flat = e => (e.parts ?? [e]).map(x => ({ claim: x.claim, ...core(x) }));
const plain = x => JSON.parse(JSON.stringify(x));

/** A step that adds the constant node `t_<name>` (its value is the toy's price), with optional overrides. */
const tag = (name, value, extra = {}) =>
  transformation({
    id: `c7.${name}`,
    version: '1',
    description: `add t_${name}`,
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare: ({ before, params }) => ({
      native: {
        ...before.value,
        nodes: { ...before.value.nodes, [`t_${name}`]: { op: 'constant', value: params?.value ?? value } },
      },
    }),
    ...extra,
  });
/** The toy cost of an artifact: the sum of its `t_*` constants. */
const price = a =>
  Object.entries(a.value.nodes).reduce((n, [k, v]) => n + (k.startsWith('t_') ? v.value : 0), 0);
const exact = () => exactCost('c7.price', '1', 'units', price);
const alt = (name, term) => ({ name, term });
const alts = (...pairs) => pairs.map(([name, t]) => alt(name, 'kind' in t ? t : step(t)));

// one jitter pattern for every key (relative, within 0.6 %): probe 01 found a 1 % shift fails and a 20 % shift
// holds at the first look with it, at margin 2 % and confidence 1 - 0.05/3
const JITTER = [
  0, 0.004, -0.003, 0.006, -0.002, 0.001, -0.005, 0.003, 0.002, -0.001, 0.005, -0.004, 0, 0.002, -0.002,
];
/** A scripted sampled cost: sample i of a key is price * (1 + JITTER[i]); counts the sampler's calls. */
function timed({ store = memoryStore(), jitter = JITTER } = {}) {
  const calls = { sample: 0, samples: 0 };
  const seen = new Map();
  const cost = sampledCost({
    id: 'c7.time',
    version: '1',
    unit: 'ms',
    device: 'cpu',
    workload: 'toy',
    protocol: 'scripted',
    store,
    key: a => a.contentHash,
    *sample(candidates) {
      calls.sample++;
      return candidates.map(c => {
        const i = seen.get(c.contentHash) ?? 0;
        seen.set(c.contentHash, i + 1);
        calls.samples++;
        return [price(c) * (1 + jitter[i % jitter.length])];
      });
    },
  });
  return { cost, calls };
}
/** A cost that must not be observed. */
const untouchable = kind => ({
  id: 'c7.never',
  version: '1',
  unit: 'ms',
  kind,
  // eslint-disable-next-line require-yield
  *observe() {
    throw new Error('observed');
  },
});

/** `a ≡ b` of guide 6.3: status, result revision, relation, meaning evidence, certificates except `choices`. */
function equivalent(x, y, what) {
  assert.equal(x.status, y.status, what);
  assert.equal(x.result?.artifact.revision, y.result?.artifact.revision, what);
  assert.deepEqual(x.certificate.result, y.certificate.result, what);
  assert.deepEqual(x.certificate.relation, y.certificate.relation, what);
  assert.deepEqual(core(x.certificate.evidence), core(y.certificate.evidence), what);
  assert.deepEqual(flat(x.certificate.evidence), flat(y.certificate.evidence), what);
  assert.deepEqual(
    x.certificate.steps.map(s => [s.id, s.status]),
    y.certificate.steps.map(s => [s.id, s.status]),
    what,
  );
  assert.equal(x.certificate.chain.length, y.certificate.chain.length, what);
  if (x.certificate.correspondence)
    assert.deepEqual(
      [...correspondencePairs(x.certificate.correspondence)].sort(),
      [...correspondencePairs(y.certificate.correspondence)].sort(),
      what,
    );
  assert.deepEqual(x.refused, y.refused, what);
}

const A = tag('a', 100);
const B = tag('b', 99);
const C = tag('c', 80);
const P = tag('p', 1);
const Q = tag('q', 2);
const ineligible = tag('inel', 1, { eligible: () => ({ ok: false, reason: 'not here' }) });
const rejected = tag('rej', 1, {
  obligations: { ensures: [{ id: 'c7.meaning', check: () => ({ ok: false, reason: 'the values differ' }) }] },
});
const undecided = tag('und', 1, {
  obligations: {
    ensures: [
      {
        id: 'c7.meaning',
        check: () => ({
          claim: 'c7.meaning',
          verdict: 'unknown',
          strength: 'sampled',
          method: 'test',
          premises: [],
          reason: 'no decided case',
        }),
      },
    ],
  },
});

test('L1, unit: choose of one alternative is that alternative, accepted or refused, with nothing measured', async () => {
  for (const mode of MODES) {
    for (const term of [step(A), seq(P, A)]) {
      const o = await run(choose('one', [alt('a', term)], untouchable('sampled')), r0(), { mode });
      equivalent(o, await run(term, r0(), { mode }), `${mode} accepted`);
      const [record] = o.certificate.choices;
      assert.deepEqual(
        [record.reason, record.chosen, record.incumbent, record.looks],
        ['only-one-accepted', 'a', 'a', 0],
      );
      assert.equal(record.alternatives.length, 1);
      assert.equal(record.alternatives[0].observation, undefined);
      assert.deepEqual(record.comparisons, []);
    }
    for (const term of [step(ineligible), step(rejected), seq(P, rejected)]) {
      const o = await run(choose('one', [alt('x', term)], untouchable('sampled')), r0(), { mode });
      equivalent(o, await run(term, r0(), { mode }), `${mode} refused`);
      assert.equal(o.certificate.choices[0].reason, 'none-accepted');
      assert.equal(o.error.message, (await run(term, r0(), { mode })).error.message);
    }
  }
});

test('L2: the incumbent stays unless a comparison holds (1 % faster stays, 20 % faster wins)', async () => {
  const near = timed();
  const o = await run(choose('l2', alts(['a', A], ['b', B]), near.cost), r0());
  const [kept] = o.certificate.choices;
  assert.deepEqual([kept.chosen, kept.reason, kept.looks], ['a', 'incumbent-not-beaten', 1]);
  assert.equal(kept.comparisons.length, 1);
  assert.deepEqual(core(kept.comparisons[0]), { verdict: 'fails', strength: 'sampled' });
  assert.equal(o.result.artifact.revision, (await run(A, r0())).result.artifact.revision);

  const far = timed();
  const p = await run(choose('l2', alts(['a', A], ['b', B], ['c', C]), far.cost), r0());
  const [won] = p.certificate.choices;
  assert.deepEqual([won.chosen, won.reason, won.looks], ['c', 'faster', 1]);
  assert.deepEqual(core(won.comparisons[0]), { verdict: 'holds', strength: 'sampled' });
  assert.equal(won.comparisons[0].method, 'hodges-lehmann/moses');
  assert.ok(won.comparisons[0].detail.speedup.lower >= 1.02);
  assert.deepEqual(won.comparisons[0].premises, ['cost c7.time@1']);
  // the comparison is the challenger's observation against the incumbent's, five samples each
  assert.deepEqual(won.comparisons[0].detail.keys, [
    won.alternatives[2].observation.key,
    won.alternatives[0].observation.key,
  ]);
  assert.deepEqual(won.comparisons[0].detail.n, [5, 5]);
  assert.equal(p.result.artifact.revision, (await run(C, r0())).result.artifact.revision);

  // an undecided look asks for more samples: a 4 % gap under a 10 % spread is not decided by five samples
  const WIDE = [0, 0.1, -0.08, 0.06, -0.1, 0.09, -0.05, 0.03, -0.09, 0.08, -0.02, 0.07, -0.07, 0.05, -0.04];
  const wide = timed({ jitter: WIDE });
  const q = await run(choose('l2', alts(['a', A], ['d', tag('d', 96)]), wide.cost), r0());
  const [looked] = q.certificate.choices;
  assert.ok(looked.looks >= 2, `looks ${looked.looks}`);
  assert.equal(looked.comparisons[0].verdict, 'unknown');
  assert.deepEqual(
    looked.comparisons.map(e => e.detail.n[0]),
    [5, 10, 15].slice(0, looked.looks),
  );
});

test('L3, idempotence: choose([a, a]) ≡ choose([a]), measured once', async () => {
  for (const cost of [() => timed(), () => ({ cost: exact() })]) {
    const twice = cost();
    const o = await run(choose('l3', alts(['a', A], ['a2', A]), twice.cost), r0());
    const once = await run(choose('l3', alts(['a', A]), cost().cost), r0());
    equivalent(o, once, twice.cost.kind);
    const [record] = o.certificate.choices;
    assert.deepEqual([record.chosen, record.reason], ['a', 'incumbent-not-beaten']);
    assert.equal(record.alternatives[0].observation.key, record.alternatives[1].observation.key);
    if (twice.calls) {
      // one key: five rounds of one sample, and no comparison of an observation with itself
      assert.deepEqual(twice.calls, { sample: 5, samples: 5 });
      assert.deepEqual(record.comparisons, []);
    } else assert.deepEqual(core(record.comparisons[0]), { verdict: 'fails', strength: 'proved' });
  }
  // a copy of the incumbent does not hide a faster challenger behind it
  const third = await run(choose('l3', alts(['a', A], ['a2', A], ['c', C]), timed().cost), r0());
  assert.equal(third.certificate.choices[0].chosen, 'c');
});

test('L4, order matters: swapping the incumbent changes the winner of a tie', () => {
  const twin = tag('twin', 100);
  const ab = runSync(choose('l4', alts(['a', A], ['twin', twin]), exact()), r0());
  const ba = runSync(choose('l4', alts(['twin', twin], ['a', A]), exact()), r0());
  assert.equal(ab.certificate.choices[0].chosen, 'a');
  assert.equal(ba.certificate.choices[0].chosen, 'twin');
  assert.notEqual(ab.result.artifact.revision, ba.result.artifact.revision);
  for (const o of [ab, ba]) {
    assert.equal(o.certificate.choices[0].reason, 'incumbent-not-beaten');
    assert.deepEqual(core(o.certificate.choices[0].comparisons[0]), { verdict: 'fails', strength: 'proved' });
  }
});

test('L5: a deterministic shared prefix factors out', async () => {
  for (const mode of MODES)
    for (const cost of [exact, () => timed().cost]) {
      const factored = await run(seq(P, choose('l5', alts(['a', A], ['c', C]), cost())), r0(), { mode });
      const inside = await run(choose('l5', alts(['a', seq(P, A)], ['c', seq(P, C)]), cost()), r0(), {
        mode,
      });
      equivalent(factored, inside, mode);
      assert.equal(factored.certificate.choices[0].chosen, 'c');
      assert.equal(inside.certificate.choices[0].chosen, 'c');
      assert.deepEqual(
        factored.certificate.steps.map(s => s.id),
        ['c7.p', 'c7.c'],
      );
    }
});

test('L6, flattening for an exact cost at margin 0', () => {
  for (const [a, b, c] of [
    [100, 90, 80],
    [80, 90, 100],
    [100, 100, 100],
    [100, 80, 80],
  ]) {
    const [x, y, z] = [tag('x', a), tag('y', b), tag('z', c)];
    const nested = runSync(
      choose('o', alts(['x', x], ['inner', choose('i', alts(['y', y], ['z', z]), exact())]), exact()),
      r0(),
    );
    const flatChoice = runSync(choose('f', alts(['x', x], ['y', y], ['z', z]), exact()), r0());
    equivalent(nested, flatChoice, `${a} ${b} ${c}`);
    // the inner choice's record comes first in the certificate when its alternative wins
    assert.deepEqual(
      nested.certificate.choices.map(c => c.id),
      nested.certificate.choices.at(-1).chosen === 'inner' ? ['i', 'o'] : ['o'],
    );
  }
});

test('L7, modes: stepwise and fused choose the same alternative and give the same artifact', async () => {
  for (const cost of [exact, () => timed().cost]) {
    const term = () => seq(P, choose('l7', alts(['a', A], ['b', B], ['c', C]), cost()), Q);
    const [s, f] = [
      await run(term(), r0(), { mode: 'stepwise' }),
      await run(term(), r0(), { mode: 'fused' }),
    ];
    equivalent(s, f, cost().kind);
    assert.equal(s.certificate.choices[0].chosen, f.certificate.choices[0].chosen);
    assert.deepEqual(plain(s.certificate.choices), plain(f.certificate.choices));
    assert.deepEqual(
      s.certificate.steps.map(x => x.id),
      ['c7.p', 'c7.c', 'c7.q'],
    );
  }
  // fused: a refused prefix is found before any alternative is measured (a choose is a discharge point)
  const o = await run(seq(rejected, choose('l7', alts(['a', A], ['c', C]), untouchable('sampled'))), r0(), {
    mode: 'fused',
  });
  assert.equal(o.status, 'rejected');
  assert.equal(o.certificate.choices, undefined);
});

test('L8, replay: a store holding the session takes no sample and gives the same record; decide replays it', async () => {
  const store = memoryStore();
  const term = () => choose('l8', alts(['a', A], ['b', B], ['c', C]), first.cost);
  let first = timed({ store });
  const o = await run(term(), r0());
  assert.ok(first.calls.sample > 0);
  first = timed({ store });
  const again = await run(term(), r0());
  assert.equal(first.calls.sample, 0, 'no new sample');
  assert.deepEqual(plain(again.certificate.choices), plain(o.certificate.choices));
  equivalent(again, o, 'replayed');

  // the decision is a function of the recorded observations: decide over a cost that serves them
  const [record] = o.certificate.choices;
  const measured = record.alternatives.filter(a => a.observation);
  const served = {
    ...first.cost,
    *observe(_, n) {
      return measured.map(a => ({ ...a.observation, values: a.observation.values.slice(0, Math.max(n, 0)) }));
    },
  };
  const replay0 = await driveAsync(
    YRANK.rank(
      served,
      measured.map(() => r0()),
      {},
    ),
  );
  const replay = { ...replay0, reason: replay0.winner ? 'faster' : 'incumbent-not-beaten' };
  assert.equal(measured[replay.winner].name, record.chosen);
  assert.equal(replay.reason, record.reason);
  assert.deepEqual(plain(replay.comparisons), plain(record.comparisons));
});

test('refusals: ineligible, rejected and undecided alternatives are dropped and recorded with their evidence', () => {
  for (const mode of MODES) {
    const o = runSync(
      choose(
        'r',
        alts(['inel', ineligible], ['rej', rejected], ['und', undecided], ['a', A], ['c', C]),
        exact(),
      ),
      r0(),
      { mode },
    );
    assert.equal(o.status, 'accepted', mode);
    const [record] = o.certificate.choices;
    assert.deepEqual([record.incumbent, record.chosen, record.reason], ['a', 'c', 'faster']);
    assert.deepEqual(
      record.alternatives.map(a => [
        a.name,
        a.status,
        a.refused?.phase,
        a.result === undefined,
        a.observation === undefined,
      ]),
      [
        ['inel', 'ineligible', 'eligible', true, true],
        ['rej', 'rejected', 'ensures', true, true],
        ['und', 'undecided', 'ensures', true, true],
        ['a', 'accepted', undefined, false, false],
        ['c', 'accepted', undefined, false, false],
      ],
      mode,
    );
    const [inel, rej, und] = record.alternatives;
    assert.equal(inel.evidence.verdict, 'unknown');
    assert.match(inel.refusal, /not here/);
    assert.equal(rej.evidence.verdict, 'fails');
    assert.ok(flat(rej.evidence).some(p => p.claim === 'c7.meaning' && p.verdict === 'fails'));
    assert.match(rej.refusal, /the values differ/);
    assert.equal(und.evidence.verdict, 'unknown');
    assert.ok(flat(und.evidence).some(p => p.claim === 'c7.meaning' && p.verdict === 'unknown'));
    // each accepted alternative's relation is in the record; none is accepted that refused
    assert.deepEqual(record.alternatives[3].relation, A.claimed);
    assert.deepEqual(record.comparisons.length, 1);

    // none accepted: the incumbent's own outcome, and every refusal recorded
    for (const order of [
      [
        ['inel', ineligible],
        ['rej', rejected],
        ['und', undecided],
      ],
      [
        ['rej', rejected],
        ['inel', ineligible],
      ],
      [
        ['und', undecided],
        ['rej', rejected],
      ],
    ]) {
      const none = runSync(choose('r', alts(...order), untouchable('exact')), r0(), { mode });
      const incumbent = runSync(step(order[0][1]), r0(), { mode });
      equivalent(none, incumbent, `${mode} ${order[0][0]}`);
      const [r] = none.certificate.choices;
      assert.deepEqual([r.reason, r.chosen, r.incumbent], ['none-accepted', order[0][0], order[0][0]]);
      assert.deepEqual(
        r.alternatives.map(a => a.status),
        order.map(([, t]) => runSync(step(t), r0()).status),
      );
      assert.ok(r.alternatives.every(a => a.evidence && a.refusal));
    }
  }
});

test('pending: the incumbent goes on owed, reason pending, nothing measured', async () => {
  for (const mode of MODES) {
    const o = await run(
      seq(P, choose('p', alts(['inel', ineligible], ['a', A], ['c', C]), untouchable('sampled')), Q),
      r0(),
      { mode, pending: { reason: 'validate is off' } },
    );
    assert.equal(o.status, 'undecided', mode);
    assert.equal(o.result.pending, 'validate is off');
    const [record] = o.certificate.choices;
    assert.deepEqual(
      [record.reason, record.chosen, record.incumbent, record.looks],
      ['pending', 'a', 'a', 0],
    );
    assert.ok(record.alternatives.every(a => a.observation === undefined));
    assert.deepEqual(
      record.alternatives.map(a => a.status),
      ['ineligible', 'undecided', 'undecided'],
    );
    const plainRun = await run(seq(P, A, Q), r0(), { mode, pending: { reason: 'validate is off' } });
    equivalent(o, plainRun, mode);
  }
  // an exact cost under pending is not observed either, and runs under runSync
  const s = runSync(choose('p', alts(['a', A], ['c', C]), untouchable('exact')), r0(), {
    pending: { reason: 'r' },
  });
  assert.deepEqual(
    [s.status, s.certificate.choices[0].reason, s.certificate.choices[0].chosen],
    ['undecided', 'pending', 'a'],
  );
});

test('the certificate: the winner after the prefix, its relation and evidence; choices absent without a choose', () => {
  const loose = within(OBSERVE, 'c7.bound');
  const term = cost =>
    seq(P, choose('cert', [alt('a', step(A)), alt('c', step(C, { relation: loose }))], cost));
  const proposer = {
    id: 'c7.proposer',
    version: '2',
    // what it proposes depends on the current artifact: after P, both alternatives
    alternatives: current =>
      current.value.nodes.t_p
        ? [alt('a', step(A)), alt('c', step(C, { relation: loose }))]
        : [alt('a', step(A))],
  };
  for (const mode of MODES) {
    const o = runSync(term(exact()), r0(), { mode, origin: r0() });
    const written = runSync(seq(P, step(C, { relation: loose })), r0(), { mode, origin: r0() });
    equivalent(o, written, mode);
    assert.deepEqual(o.certificate.relation, loose, 'the chosen alternative claims within');
    const [record] = o.certificate.choices;
    assert.deepEqual(
      record.alternatives.map(a => a.relation),
      [A.claimed, loose],
    );
    assert.deepEqual(record.cost, { id: 'c7.price', version: '1', unit: 'units', kind: 'exact' });
    assert.equal(record.proposer, undefined);
    // the speed claim is not in the meaning evidence
    assert.ok(!flat(o.certificate.evidence).some(p => p.claim.startsWith('faster:')));
    // proposed alternatives: the record names the proposer
    const proposed = runSync(seq(P, choose('cert', proposer, exact())), r0(), { mode });
    assert.equal(proposed.certificate.choices[0].proposer, 'c7.proposer@2');
    assert.equal(proposed.certificate.choices[0].chosen, 'c');
  }
  // no choose: no choices field, so no existing certificate changes
  const none = runSync(seq(P, A), r0());
  assert.ok(!('choices' in none.certificate));
  const x = runSync(P, r0());
  const y = runSync(A, x.result.artifact);
  assert.ok(!('choices' in composeCertificate(x.certificate, y.certificate)));
  // composeCertificate concatenates choices in order
  const first = runSync(choose('one', alts(['a', A], ['c', C]), exact()), r0());
  const second = runSync(choose('two', alts(['p', P], ['q', Q]), exact()), first.result.artifact);
  const both = composeCertificate(first.certificate, second.certificate);
  assert.deepEqual(
    both.choices.map(c => [c.id, c.chosen]),
    [
      ['one', 'c'],
      ['two', 'p'],
    ],
  );
  const together = runSync(
    seq(choose('one', alts(['a', A], ['c', C]), exact()), choose('two', alts(['p', P], ['q', Q]), exact())),
    r0(),
  );
  assert.deepEqual(plain(together.certificate.choices), plain(both.choices));
  assert.equal(together.result.artifact.revision, second.result.artifact.revision);
});

test('drivers: an exact choose runs under runSync; a sampled one is refused there before any alternative runs', async () => {
  let prepared = 0;
  const counting = tag('n', 5, {
    prepare: ({ before }) => {
      prepared++;
      return {
        native: { ...before.value, nodes: { ...before.value.nodes, t_n: { op: 'constant', value: 5 } } },
      };
    },
  });
  const o = runSync(choose('d', alts(['a', A], ['n', counting]), exact()), r0());
  assert.equal(o.certificate.choices[0].chosen, 'n');
  prepared = 0;
  assert.throws(
    () => runSync(seq(P, choose('d', alts(['a', A], ['n', counting]), timed().cost)), r0()),
    /Sampled cost c7\.time requires the asynchronous driver/,
  );
  assert.equal(prepared, 0);
  // the same term runs under the asynchronous driver
  const a = await run(seq(P, choose('d', alts(['a', A], ['n', counting]), timed().cost)), r0());
  assert.equal(a.certificate.choices[0].chosen, 'n');
  // names are distinct and there is at least one alternative
  assert.throws(
    () => choose('d', alts(['a', A], ['a', C]), exact()),
    /choose d needs alternatives with distinct names/,
  );
  assert.throws(() => choose('d', [], exact()), /distinct names/);
});

test('store: only the winner is published, in both modes; a winner that is not reproducible is a fault', () => {
  for (const mode of MODES) {
    const store = new IRStore();
    const input = store.retain(r0());
    const o = runSync(seq(P, choose('s', alts(['a', A], ['b', B], ['c', C]), exact()), Q), input, {
      mode,
      store,
    });
    assert.equal(o.status, 'accepted', mode);
    assert.equal(store.head(input.id).revision, o.result.artifact.revision, mode);
    const published = new Set(store.revisions(input.id).map(a => a.revision));
    const loser = (t, from) => runSync(t, from).result.artifact.revision;
    const afterP = runSync(P, r0()).result.artifact;
    for (const t of [A, B]) assert.ok(!published.has(loser(t, afterP)), `${mode}: a loser is not published`);
    assert.ok(published.has(loser(C, afterP)), `${mode}: the winner is published`);
  }
  let n = 0;
  const drifting = tag('drift', 1, {
    prepare: ({ before }) => ({
      native: {
        ...before.value,
        nodes: { ...before.value.nodes, t_drift: { op: 'constant', value: 1 + n++ } },
      },
    }),
  });
  const store = new IRStore();
  assert.throws(
    () => runSync(choose('s', alts(['a', A], ['drift', drifting]), exact()), store.retain(r0()), { store }),
    /choose s: alternative drift gave another outcome when run again to publish it/,
  );
});

test('bind: the decided value reaches the step and its report; an ineligible value is the step ineligible', async () => {
  const param = tag('param', 0, {
    eligible: ({ params }) =>
      params.value > 0 ? { ok: true } : { ok: false, reason: `no value ${params.value}` },
  });
  const decider = {
    id: 'c7.decider',
    version: '3',
    decide: a => ({ value: Object.keys(a.value.nodes).length }),
  };
  for (const mode of MODES) {
    const o = runSync(seq(P, bind(decider, param)), r0(), { mode });
    assert.equal(o.status, 'accepted', mode);
    const count = Object.keys(runSync(P, r0()).result.artifact.value.nodes).length;
    assert.equal(o.result.artifact.value.nodes.t_param.value, count, `${mode}: decided on the step's input`);
    { const { by, value } = o.certificate.steps[1].decided; assert.deepEqual({ by, value }, { by: 'c7.decider@3', value: { value: count } }); }
    assert.equal(o.certificate.steps[0].decided, undefined);
  }
  const refusing = { ...decider, decide: () => ({ value: -1 }) };
  const no = runSync(bind(refusing, param), r0());
  assert.equal(no.status, 'ineligible');
  assert.match(no.reason, /no value -1/);
  { const { by, value } = no.certificate.steps[0].decided; assert.deepEqual({ by, value }, { by: 'c7.decider@3', value: { value: -1 } }); }
  // an asynchronous decider needs the asynchronous driver
  const later = { ...decider, decide: async a => decider.decide(a) };
  assert.throws(() => runSync(bind(later, param), r0()), /asynchronous/);
  assert.equal((await run(bind(later, param), r0())).status, 'accepted');
  // bind inside an alternative
  const c = runSync(choose('b', [alt('bound', bind(decider, param)), alt('a', step(A))], exact()), r0());
  assert.equal(c.certificate.choices[0].chosen, 'bound');
  assert.ok(c.certificate.steps[0].decided);
});

test('step refuses a relation transformation() would refuse', () => {
  for (const relation of [{ kind: 'bag', observe: OBSERVE, anchor: 'input' }, 'exact', {}, null])
    assert.throws(
      () => step(A, { relation }),
      /must declare its relation/,
      JSON.stringify(relation),
    );
  assert.equal(step(A, { relation: within(OBSERVE, 'b') }).relation.kind, 'within');
  assert.equal(step(A, { relation: A.claimed }).relation.kind, 'exact');
  assert.equal(step(A).relation, A.claimed);
  assert.throws(
    () => bind({ id: 'd', version: '1', decide: () => 1 }, A, { relation: { kind: 'bag' } }),
    /must declare/,
  );
  // and an attempt of a tolerated refusal still composes around a choose
  const o = runSync(seq(attemptStep(ineligible), choose('t', alts(['a', A]), exact())), r0());
  assert.equal(o.status, 'accepted');
});
