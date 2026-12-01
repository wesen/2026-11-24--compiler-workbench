// IRWB-084 (IRWB-083 lane 1A): evidence in the framework.
//   - the laws as phase 0 corrected them (design 13.1): `all`'s strength row for `unknown` and for `fails` (the
//     strongest failing part), and `firstDecided` monotone in the graded order under its precondition, with the two
//     counterexamples that show the precondition is needed;
//   - the differential's tally is `Evidence` with `counts` in unit `case`, and its `CheckResult` is the derived view
//     with today's reason texts;
//   - the runner records evidence for every obligation form (a function, a differential behind a function, a v6
//     contract, a differential inside a contract, requires, preservation, owed);
//   - one step on the chain (`run`/`runSync`) gives each of the five statuses on a toy same-IR transformation,
//     under both drivers, and `orThrow` throws the error `applyTransformation` throws (code, message, evidence,
//     cause) on every non-accepted case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evidenceOf } from '../../dist/framework/check/application.js';
import { all, firstDecided } from '../../dist/framework/check/evidence.js';
import {
  AnalysisManager,
  ContractError,
  createArtifact,
  defineAnalysis,
  defineInvariant,
  defineTransformation,
  defineType,
  differential,
  runDifferential,
} from '../../dist/framework/contracts/index.js';
import {
  applyTransformation,
  applyTransformationSync,
  orThrow,
  PassError,
  transformation,
} from '../../dist/framework/passes/index.js';
import { run, runSync, step } from '../../dist/framework/strategy/index.js';
import { ExpressionIR, expressionAdapter, exampleExpression } from '../../dist/labs/expressions.js';
import { expressionContract } from '../../dist/labs/contracts.js';

// ---- the laws ----

const VERDICTS = ['holds', 'fails', 'unknown'];
const STRENGTHS = ['proved', 'sampled', 'declared'];
const RANK = { proved: 2, sampled: 1, declared: 0 };
const ev = (verdict, strength) => ({ claim: 'c', verdict, strength, method: 'test', premises: [] });
const core = e => ({ verdict: e.verdict, strength: e.strength });
const every = () => VERDICTS.flatMap(v => STRENGTHS.map(s => ev(v, s)));
const byRank = f => (a, b) => (f(RANK[a], RANK[b]) === RANK[a] ? a : b);

test('all: the strength of unknown is the weakest unknown part, of fails the strongest failing part', () => {
  for (const a of every())
    for (const b of every()) {
      const r = all('c', a, b);
      const failing = [a, b].filter(e => e.verdict === 'fails'),
        open = [a, b].filter(e => e.verdict === 'unknown');
      if (failing.length) {
        // one proved counterexample refutes the conjunction, whatever the other parts say (correction 2)
        assert.equal(r.verdict, 'fails');
        assert.equal(
          r.strength,
          failing.map(e => e.strength).reduce(byRank(Math.max)),
          `${a.strength} ${b.strength}`,
        );
      } else if (open.length) {
        assert.equal(r.verdict, 'unknown');
        assert.equal(
          r.strength,
          open.map(e => e.strength).reduce(byRank(Math.min)),
          `${a.strength} ${b.strength}`,
        );
      } else {
        assert.equal(r.verdict, 'holds');
        assert.equal(r.strength, [a, b].map(e => e.strength).reduce(byRank(Math.min)));
      }
    }
  // the rows on three parts: a proved failure beside a sampled one and an undecided proof
  assert.deepEqual(core(all('c', ev('fails', 'sampled'), ev('unknown', 'proved'), ev('fails', 'proved'))), {
    verdict: 'fails',
    strength: 'proved',
  });
  assert.deepEqual(
    core(all('c', ev('unknown', 'proved'), ev('holds', 'declared'), ev('unknown', 'sampled'))),
    {
      verdict: 'unknown',
      strength: 'sampled',
    },
  );
});

/** The graded order (evidence.ts, at `firstDecided`): unknown at the bottom, then by strength, equal if equal. */
const below = (e, f) =>
  e.verdict === 'unknown' ||
  (f.verdict !== 'unknown' &&
    (RANK[e.strength] < RANK[f.strength] || (e.strength === f.strength && e.verdict === f.verdict)));
/** A check deciding at `strength` only, answering `verdict` when it decides. */
const answering = (i, strength, verdict, decides) => ({
  id: `c${i}`,
  version: '1',
  run: () => (decides ? ev(verdict, strength) : ev('unknown', strength)),
});
const firstOf = checks => firstDecided('claim', ...checks).run({});
const subsets = n =>
  Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, i) => !!(m & (1 << i))));

test('firstDecided is monotone in the graded order when the checks are strongest first and agree at equal strength', () => {
  let cases = 0;
  for (const n of [1, 2, 3])
    for (const pick of Array.from({ length: 3 ** n }, (_, k) => k)) {
      // strengths, non-increasing
      const strengths = Array.from({ length: n }, (_, i) => STRENGTHS[Math.floor(pick / 3 ** i) % 3]);
      if (strengths.some((s, i) => i && RANK[s] > RANK[strengths[i - 1]])) continue;
      // the verdict each check reaches when it decides: equal at equal strength (the precondition)
      const levels = [...new Set(strengths)];
      for (const vs of Array.from({ length: 2 ** levels.length }, (_, k) => k)) {
        const verdictAt = s => (vs & (1 << levels.indexOf(s)) ? 'fails' : 'holds');
        for (const old of subsets(n))
          for (const better of subsets(n)) {
            if (old.some((d, i) => d && !better[i])) continue; // an improvement only decides more
            const make = decides => strengths.map((s, i) => answering(i, s, verdictAt(s), decides[i]));
            const a = firstOf(make(old)),
              b = firstOf(make(better));
            assert.ok(
              below(a, b),
              `${strengths} ${old} -> ${better}: ${a.verdict}/${a.strength} ⋢ ${b.verdict}/${b.strength}`,
            );
            cases++;
          }
      }
    }
  assert.ok(cases > 100, `${cases} improvements checked`);
});

test('firstDecided: the counterexamples of design 13.1, and why the precondition is needed', () => {
  // correction 1: not monotone in the plain information order, monotone in the graded one
  const proof = decides => answering(0, 'proved', 'fails', decides),
    samples = answering(1, 'sampled', 'holds', true);
  const before = firstOf([proof(false), samples]),
    after = firstOf([proof(true), samples]);
  assert.deepEqual(core(before), { verdict: 'holds', strength: 'sampled' });
  assert.deepEqual(core(after), { verdict: 'fails', strength: 'proved' }, 'a decided verdict changed');
  assert.ok(below(before, after));
  // weakest first breaks it: improving the sampled check hides the proof
  const weak = decides => answering(0, 'sampled', 'fails', decides),
    strong = answering(1, 'proved', 'holds', true);
  assert.ok(!below(firstOf([weak(false), strong]), firstOf([weak(true), strong])));
  // two sampled checks that disagree (different case sets) break it too
  const one = decides => answering(0, 'sampled', 'holds', decides),
    other = answering(1, 'sampled', 'fails', true);
  assert.ok(!below(firstOf([one(false), other]), firstOf([one(true), other])));
});

// ---- the differential's tally ----

const Num = defineType({
  id: 'c1.num',
  version: '1',
  description: 'a number',
  validate(v) {
    if (typeof v !== 'number') throw new Error('number');
  },
});
/** Outcomes above 100 are inconclusive (a step limit, say); a case is `k`, and a side's outcome is `value + k`. */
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

test('the differential tally is Evidence with counts in unit case, and its CheckResult keeps the reason texts', async () => {
  const agree = runDifferential(spec, { origin: 1, candidate: 1 }),
    disagree = runDifferential(spec, { origin: 1, candidate: 2 }),
    none = runDifferential(spec, { origin: 1000, candidate: 1000 });
  assert.deepEqual(
    [agree, disagree, none].map(e => [e.claim, e.verdict, e.strength, e.status]),
    [
      ['c1.adds', 'holds', 'sampled', 'agree'],
      ['c1.adds', 'fails', 'sampled', 'disagree'],
      ['c1.adds', 'unknown', 'sampled', 'inconclusive'],
    ],
  );
  assert.deepEqual(agree.counts, { unit: 'case', holds: 6, fails: 0, unknown: 0 });
  assert.deepEqual(disagree.counts, { unit: 'case', holds: 0, fails: 6, unknown: 0 });
  assert.deepEqual(none.counts, { unit: 'case', holds: 0, fails: 0, unknown: 6 });
  assert.deepEqual(disagree.witness, disagree.counterexamples[0]);
  assert.equal(agree.witness, undefined);
  // the invariant's result: `ok` derived from the verdict, the reason texts of today (a tool matches them)
  const inv = differential(spec);
  const results = [1, 2].map(c => inv.check(undefined, { origin: 1, candidate: c }));
  results.push(inv.check(undefined, { origin: 1000, candidate: 1000 }));
  assert.deepEqual(
    results.map(r => [r.ok, evidenceOf(inv.id, r).verdict, r.reason]),
    [
      [true, 'holds', '6/6 sampled cases agree (0 inconclusive)'],
      [false, 'fails', '6/6 sampled cases disagree'],
      [false, 'unknown', 'no decided case among 6 (all inconclusive)'],
    ],
  );
  for (const r of results) assert.equal('verdict' in r, false);
  assert.equal(evidenceOf('gate', { ok: true }).verdict, 'holds');
  assert.equal(evidenceOf('gate', { ok: false }).verdict, 'fails');
  assert.equal(evidenceOf('gate', { ok: false, evidence: { status: 'inconclusive' } }).verdict, 'unknown');
  const explicit = ev('fails', 'proved');
  assert.deepEqual(evidenceOf('gate', explicit), explicit);
});

// ---- a toy same-IR transformation on the expression lab: merge `squareCopy` into `square` ----

const Count = defineType({
  id: 'c1.count',
  version: '1',
  description: 'a count',
  validate(v) {
    if (!Number.isInteger(v)) throw new Error('int');
  },
});
const analysis = (id, run) =>
  defineAnalysis({ id, version: '1', description: id, input: ExpressionIR, output: Count, run });
const nodeCount = analysis('c1.nodes', (_c, a) => Object.keys(a.value.nodes).length);
const rootCount = analysis('c1.roots', () => 1);
const cse = extra =>
  transformation({
    id: 'c1.cse',
    version: '1',
    description: 'merge squareCopy into square',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare({ before }) {
      const ns = structuredClone(before.value.nodes);
      delete ns.squareCopy;
      for (const n of Object.values(ns))
        if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
      return {
        native: { root: before.value.root, nodes: ns },
        correspondence: [{ from: ['square', 'squareCopy'], to: ['square'], relation: 'cse' }],
      };
    },
    ...extra,
  });
const r0 = () => createArtifact(ExpressionIR, 'e', exampleExpression());
/**
 * One step of `t`, without the chain's certificate: what the deleted `applyOutcome`/`applyOutcomeSync` gave
 * (IRWB-121, 5P-2). `sync` chooses the synchronous driver.
 */
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}, sync = false) => {
  const options = { ...ctx, params };
  const { certificate, ...outcome } = sync
    ? runSync(step(t, { also: ensures, outputId, params }), input, options)
    : await run(step(t, { also: ensures, outputId, params }), input, options);
  return outcome;
};
const fn = (id, result) => ({ id, check: () => result });
/** A differential over the two expression ports whose sides both answer the case (agree) or 1000 (inconclusive). */
const exprSpec = (id, outcome) => ({
  ...spec,
  id,
  inputs: { origin: ExpressionIR, candidate: ExpressionIR },
  run: (_side, _value, k) => outcome(k),
});
const viaFunction = (id, outcome) => ({
  id,
  check: ({ before, candidate }) => {
    const tally = runDifferential(exprSpec(id, outcome), { origin: before, candidate });
    return { ok: tally.status === 'agree', reason: tally.reason, evidence: tally };
  },
});
const contractOf = (id, invariant) =>
  defineTransformation({
    id,
    version: '1',
    description: id,
    inputs: { input: ExpressionIR },
    outputs: { output: ExpressionIR },
    ensures: [
      {
        invariant,
        bindings: {
          origin: { from: 'inputs', port: 'input' },
          candidate: { from: 'outputs', port: 'output' },
        },
      },
    ],
  });
const inContract = (id, outcome) => contractOf(id, differential(exprSpec(`${id}.cases`, outcome)));
const rejecting = defineTransformation({
  id: 'c1.rejecting',
  version: '1',
  description: 'rejects every candidate',
  inputs: { input: ExpressionIR },
  outputs: { output: ExpressionIR },
  ensures: [
    {
      invariant: defineInvariant({
        id: 'c1.rejecting.condition',
        version: '1',
        description: 'rejects',
        inputs: { output: ExpressionIR },
        check: () => ({ ok: false, reason: 'rejects every candidate' }),
      }),
      bindings: { output: { from: 'outputs', port: 'output' } },
    },
  ],
});
const agreeing = k => k,
  undecidable = () => 1000;

test('the runner records evidence for every obligation form', async () => {
  const manager = new AnalysisManager();
  // a function, a differential behind a function, requires; and a preservation claim, recomputed
  const r = await applyTransformation(
    cse({
      obligations: {
        requires: [fn('c1.requires', { ok: true })],
        ensures: [fn('c1.function', { ok: true }), viaFunction('c1.via-function', agreeing)],
        preserves: [rootCount],
      },
    }),
    r0(),
    { manager, auditPreservation: true },
  );
  assert.deepEqual(
    r.obligations.map(o => [o.phase, o.id, o.check.claim, o.check.verdict, o.check.strength, o.check.method]),
    [
      ['requires', 'c1.requires', 'c1.requires', 'holds', 'sampled', 'function'],
      ['ensures', 'c1.function', 'c1.function', 'holds', 'sampled', 'function'],
      ['ensures', 'c1.via-function', 'c1.via-function', 'holds', 'sampled', 'sampled'],
    ],
  );
  assert.deepEqual(r.obligations[2].check.counts, { unit: 'case', holds: 6, fails: 0, unknown: 0 });
  assert.equal(r.obligations[2].check.detail.status, 'agree', 'the obligation keeps its own record');
  // the application's evidence: `all` over ensures and preservation (requires is a condition on the input)
  assert.deepEqual(core(r.evidence), { verdict: 'holds', strength: 'sampled' });
  assert.deepEqual(
    r.evidence.parts.map(p => [p.claim, p.verdict, p.strength, p.method]),
    [
      ['c1.function', 'holds', 'sampled', 'function'],
      ['c1.via-function', 'holds', 'sampled', 'sampled'],
      ['preserves:c1.roots', 'holds', 'proved', 'recompute'],
    ],
  );

  // a v6 contract, and a differential inside one; the manager records what it records today
  for (const [contract, counted] of [
    [expressionContract, false],
    [inContract('c1.in-contract', agreeing), true],
  ]) {
    const m = new AnalysisManager();
    const c = await applyTransformation(cse({}), r0(), { manager: m, ensures: [contract] });
    const [o] = c.obligations;
    assert.equal(o.id, contract.id);
    assert.deepEqual([o.check.claim, o.check.verdict, o.check.method], [contract.id, 'holds', 'contract']);
    assert.deepEqual(
      o.check.parts.map(p => p.claim),
      m.snapshot().executions[0].checks.map(c => c.definition.id),
    );
    assert.equal('contract' in c, false);
    assert.deepEqual(core(c.evidence), core(o.check));
    if (counted) assert.deepEqual(o.check.counts, { unit: 'case', holds: 6, fails: 0, unknown: 0 });
    // the one record that changes: the runner's executions carry an invocation id, numbered per manager
    assert.deepEqual(
      m.snapshot().executions.map(x => [x.id, x.status, x.invocationId]),
      [['contract-1', 'accepted', `check:${contract.id}:1`]],
    );
  }

  // owed: every ensures is unknown, `owed: <reason>`, and the application is undecided
  const owed = await applyTransformation(
    cse({ obligations: { ensures: [fn('c1.function', { ok: true }), expressionContract] } }),
    r0(),
    { pending: { reason: 'checked later' } },
  );
  assert.deepEqual(
    owed.obligations.map(o => [o.id, o.check.verdict, o.check.strength, o.check.reason]),
    [
      ['c1.function', 'unknown', 'declared', 'owed: checked later'],
      [expressionContract.id, 'unknown', 'declared', 'owed: checked later'],
    ],
  );
  assert.equal(owed.evidence.verdict, 'unknown');

  // no obligation: declared by the producer, not a proof
  const bare = await applyTransformation(cse({}), r0());
  assert.deepEqual([bare.evidence.verdict, bare.evidence.strength], ['holds', 'declared']);
});

/** Each non-accepted case: the transformation, its options, and the outcome it must give. */
const cases = () => [
  {
    name: 'eligible refuses',
    t: cse({ eligible: () => ({ ok: false, reason: 'not here', evidence: { why: 'test' } }) }),
    status: 'ineligible',
    code: 'illegal',
    message: '[illegal] Pass c1.cse: not here',
  },
  {
    name: 'requires refuses',
    t: cse({ obligations: { requires: [fn('c1.requires', { ok: false, reason: 'no' })] } }),
    status: 'ineligible',
    code: 'illegal',
    message: '[illegal] Pass c1.cse: requires c1.requires: no',
  },
  {
    name: 'a function check fails',
    t: cse({
      obligations: { ensures: [fn('c1.function', { ok: false, reason: 'wrong', evidence: { n: 1 } })] },
    }),
    status: 'rejected',
    code: 'contractRejected',
    message: '[contractRejected] wrong',
  },
  {
    name: 'a function check answers nothing',
    t: cse({ obligations: { ensures: [fn('c1.function', undefined)] } }),
    status: 'rejected',
    code: 'contractRejected',
    message: '[contractRejected] Candidate rejected',
  },
  {
    name: 'a differential behind a function decides no case',
    t: cse({ obligations: { ensures: [viaFunction('c1.via-function', undecidable)] } }),
    status: 'undecided',
    code: 'contractRejected',
    message: '[contractRejected] no decided case among 6 (all inconclusive)',
  },
  {
    name: 'a contract rejects',
    t: cse({}),
    ensures: [rejecting],
    status: 'rejected',
    code: 'contractRejected',
    message: /^\[contractRejected\] Pass c1\.cse output rejected: /,
    cause: true,
  },
  {
    name: 'a differential inside a contract decides no case',
    t: cse({}),
    ensures: [inContract('c1.undecided', undecidable)],
    status: 'undecided',
    code: 'contractRejected',
    message: /^\[contractRejected\] Pass c1\.cse output rejected: /,
    cause: true,
  },
  {
    name: 'a preservation claim is false',
    t: cse({ obligations: { preserves: [nodeCount] } }),
    options: { auditPreservation: true },
    status: 'rejected',
    code: 'preserveViolated',
    message: '[preserveViolated] Pass c1.cse claims to preserve c1.nodes, but it changed',
  },
];
const thrown = f => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a throw');
};
const thrownAsync = async p => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  assert.fail('expected a rejection');
};
/** What a caller can read of a thrown error. */
const shape = e => ({
  type: e.constructor.name,
  code: e.code,
  message: e.message,
  evidence: JSON.stringify(e.evidence),
  cause: e.cause && { type: e.cause.constructor.name, code: e.cause.code, message: e.cause.message },
});
const executions = m => m.snapshot().executions.map(x => [x.status, x.error?.code ?? null]);

test('one step on the chain gives each status, and orThrow throws what applyTransformation throws', async () => {
  for (const c of cases()) {
    const options = () => ({
      manager: new AnalysisManager(),
      ensures: c.ensures ?? [],
      ...(c.options ?? {}),
    });
    const o1 = options(),
      o2 = options(),
      o3 = options(),
      o4 = options();
    const outcome = await outcomeOf(c.t, r0(), o1);
    const outcomeSync = await outcomeOf(c.t, r0(), o3, true);
    assert.equal(outcome.status, c.status, c.name);
    assert.equal(outcomeSync.status, c.status, c.name);
    assert.ok(outcome.error instanceof PassError, c.name);
    const today = await thrownAsync(applyTransformation(c.t, r0(), o2)),
      todaySync = thrown(() => applyTransformationSync(c.t, r0(), o4)),
      fromOutcome = thrown(() => orThrow(outcome));
    assert.equal(today.code, c.code, c.name);
    if (typeof c.message === 'string') assert.equal(today.message, c.message, c.name);
    else assert.match(today.message, c.message, c.name);
    if (c.cause) {
      assert.ok(today.cause instanceof ContractError, c.name);
      assert.deepEqual(today.evidence, { cause: String(today.cause) }, c.name);
    }
    assert.deepEqual(shape(fromOutcome), shape(today), c.name);
    assert.deepEqual(shape(todaySync), shape(today), c.name);
    // the manager is left as applyTransformation leaves it
    assert.deepEqual(executions(o1.manager), executions(o2.manager), c.name);
    // the outcome's evidence says why; the obligation that refused is recorded
    const expected = { ineligible: 'unknown', rejected: 'fails', undecided: 'unknown' }[c.status];
    assert.equal(outcome.evidence.verdict, expected, c.name);
    if (c.status === 'ineligible') assert.equal(outcome.reason, c.message.replace('[illegal] ', ''), c.name);
    else {
      assert.equal(outcome.candidate.kind, ExpressionIR.id, c.name);
      if (c.code !== 'preserveViolated')
        assert.equal(outcome.obligations.at(-1).check.verdict, expected, c.name);
    }
  }
  // the contract cases: the rejected execution's checks are the evidence; undecided when its cases decided nothing
  const undecided = await outcomeOf(cse({}), r0(), {
    manager: new AnalysisManager(),
    ensures: [inContract('c1.undecided', undecidable)],
  });
  assert.deepEqual(undecided.obligations[0].check.counts, { unit: 'case', holds: 0, fails: 0, unknown: 6 });
  const preserve = await outcomeOf(cse({ obligations: { preserves: [nodeCount] } }), r0(), {
    manager: new AnalysisManager(),
    auditPreservation: true,
  });
  assert.deepEqual(
    [preserve.evidence.parts.at(-1).claim, preserve.evidence.strength],
    ['preserves:c1.nodes', 'proved'],
  );
});

test('one step on the chain: accepted, unchanged and owed give the result applyTransformation gives', async () => {
  const same = cse({ prepare: ({ before }) => ({ native: before.value, correspondence: [] }) });
  for (const [name, t, options, status] of [
    [
      'accepted',
      cse({}),
      () => ({ manager: new AnalysisManager(), ensures: [expressionContract] }),
      'accepted',
    ],
    ['unchanged', same, () => ({}), 'unchanged'],
    ['owed', cse({}), () => ({ pending: { reason: 'later' }, ensures: [expressionContract] }), 'undecided'],
  ]) {
    const outcome = await outcomeOf(t, r0(), options()),
      sync = await outcomeOf(t, r0(), options(), true),
      today = await applyTransformation(t, r0(), options());
    assert.equal(outcome.status, status, name);
    assert.equal(sync.status, status, name);
    const result = orThrow(outcome);
    assert.equal(result, outcome.result, name);
    assert.equal(result.artifact.revision, today.artifact.revision, name);
    assert.equal(result.changed, today.changed, name);
    assert.equal(result.pending, today.pending, name);
    assert.deepEqual(result.obligations, today.obligations, name);
    assert.deepEqual(outcome.evidence, result.evidence, name);
    if (status === 'undecided') assert.equal(outcome.candidate, result.artifact, name);
  }
});

test('requires, eligible and ensures accept equivalent shorthand and evidence answers', async () => {
  const id = 'c1.cse';
  const sites = {
    requires: check => ({ obligations: { requires: [{ id, check }] } }),
    eligible: check => ({ eligible: check }),
    ensures: check => ({ obligations: { ensures: [{ id, check }] } }),
  };
  for (const [site, configure] of Object.entries(sites)) {
    for (const ok of [true, false]) {
      const answer = { ok };
      const evidence = {
        claim: id,
        verdict: ok ? 'holds' : 'fails',
        strength: 'sampled',
        method: 'function',
        premises: [],
      };
      const apply = value => outcomeOf(cse(configure(() => value)), r0());
      const shorthand = await apply(answer);
      const explicit = await apply(evidence);
      assert.equal(shorthand.status, ok ? 'accepted' : site === 'ensures' ? 'rejected' : 'ineligible', site);
      assert.deepEqual(explicit, shorthand, site);
    }
  }
});
