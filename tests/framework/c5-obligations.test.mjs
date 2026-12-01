// IRWB-116-A (IRWB-113 lane 5E-1): obligations as framework `Check`s, beside the paired v6 contracts.
//   - `differentialCheck(invariant, bind, { claim })` decides as its invariant on the same ports: the same tally,
//     on a toy and on Typed's meaning check (against the paired v6 contract `typed.optimization` was before IRWB-117
//     deleted it, rebuilt here, and against `optimizationContract`, which is the check since then);
//   - a check replays the verdicts its invariant memoized on the same ports (IRWB-117, from the 5E-1 review);
//   - `coverage(req)` refuses and accepts as the manager's correspondence requirement does, with the same record;
//   - `onUnavailable`: an executor whose promise rejects leaves its cases undecided, memoizes nothing, and makes the
//     check `unknown` and the application `undecided`; the invariant path still rejects; faults still throw;
//   - `tallyOf` finds a differential's tally at depth;
//   - decision 5E-7: a malformed candidate is refused without a contract's port validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const C = await import('../../dist/framework/contracts/index.js');
const K = await import('../../dist/framework/check/index.js');
const IR = await import('../../dist/framework/ir/index.js');
const T = await import('../../dist/framework/passes/index.js');
const S = await import('../../dist/framework/strategy/index.js');
/**
 * One step of `t` without the chain's certificate: what the deleted `applyOutcome`/`applyOutcomeSync` gave
 * (IRWB-121, 5P-2). The chain's `run` is the one runner.
 */
const without = ({ certificate, ...outcome }) => outcome;
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}) =>
  without(await S.run(S.step(t, { also: ensures, outputId, params }), input, { ...ctx, params }));
const L = await import('../../dist/labs/expressions.js');
const { projectSource, ingestProject } = await import('../../dist/typed/project.js');
const P = await import('../../dist/typed/passes.js');
const { meaningKept } = await import('../../dist/typed/evaluate.js');
const { BlocksIR } = await import('../../dist/typed/ir.js');

// ---- a toy differential: n -> f(n) on both sides; `wrong` makes the subject disagree on multiples of 3 ----
const Num = C.defineType({
  id: 'c5.num',
  version: '1',
  description: 'a number',
  validate(v) {
    if (typeof v !== 'number') throw new Error('number');
  },
});
const toySpec = (id, extra = {}) => ({
  id,
  version: '1',
  description: 'parity of n, against a subject that may be wrong',
  inputs: { a: Num, b: Num },
  baseline: 'a',
  subject: 'b',
  count: 12,
  cases: () => Array.from({ length: 12 }, (_, n) => n),
  run: (side, v, n) => (side === 'subject' && v === 1 && n % 3 === 0 ? 1 - (n % 2) : n % 2),
  compare: (x, y, n) => (x === y ? true : { ok: false, reason: `case ${n}` }),
  inconclusive: o => o === undefined,
  ...extra,
});

test('a differential check decides as its invariant on the same ports (a toy)', async () => {
  for (const wrong of [0, 1]) {
    const inv = C.differential(toySpec(`c5.toy-${wrong}`));
    const check = C.differentialCheck(inv, ctx => ({ a: ctx.a, b: ctx.b }));
    assert.equal(check.id, inv.id, 'the claim defaults to the invariant id');
    assert.equal(check.version, inv.version);
    assert.equal(check.invariant, inv, 'the invariant stays reachable');
    assert.equal(C.differentialSpec(check.invariant).id, inv.id);
    const want = (await inv.check(null, { a: 0, b: wrong })).evidence;
    const got = check.run({ a: 0, b: wrong });
    assert.ok(!(got instanceof Promise), 'no executor: a value, so a synchronous driver can run it');
    assert.deepEqual(got.detail, want, 'the same tally');
    assert.equal(got.claim, inv.id);
    assert.equal(got.verdict, wrong ? 'fails' : 'holds');
    assert.equal(got.strength, 'sampled');
    assert.deepEqual(got.counts, want.counts);
    // a chosen claim (5E-4): the evidence's claim, and the check's id; the tally keeps the invariant's
    const named = C.differentialCheck(inv, ctx => ctx, { claim: 'c5.named' }).run({ a: 0, b: wrong });
    assert.equal(named.claim, 'c5.named');
    assert.equal(named.detail.invariant, inv.id);
  }
});

// ---- Typed: the meaning check, against the paired contract on the same application ----
const project = id => projectSource(id, projectFiles(id));
const meaningCheck = params =>
  C.differentialCheck(meaningKept(params), app => ({ origin: app.origin, candidate: app.candidate }), {
    claim: 'typed.optimization',
  });
/** The paired v6 contract `optimizationContract` built before IRWB-117 (typed/passes.ts at p5w2-base): the reference. */
const pairedContract = params => {
  const check = meaningKept(params);
  return C.defineTransformation({
    id: 'typed.optimization',
    version: check.version,
    description: 'an optimization keeps the meaning of the original program',
    inputs: { input: BlocksIR, origin: BlocksIR },
    outputs: { output: BlocksIR },
    ensures: [
      {
        invariant: check,
        bindings: {
          origin: { from: 'inputs', port: 'origin' },
          candidate: { from: 'outputs', port: 'output' },
        },
      },
    ],
  });
};

test('a differential check decides as its invariant on the same ports (Typed meaning, against the paired contract)', async () => {
  for (const [id, pass] of [
    ['blend', 'cfg'],
    ['wrong-shift', 'div-to-shift'],
  ]) {
    const p = project(id),
      r0 = ingestProject(p),
      params = { inputs: p.meta.inputs };
    const apply = ensures =>
      outcomeOf(P.PASSES[pass], r0, {
        manager: new C.AnalysisManager(),
        inputs: { origin: r0 },
        ensures,
      });
    const viaContract = await apply([pairedContract(params)]);
    const viaCheck = await apply([meaningCheck(params)]);
    // IRWB-117: the factory is that check
    const viaFactory = await apply([P.optimizationContract(params)]);
    assert.equal(viaFactory.status, viaCheck.status, `${id}: the factory decides as the check`);
    assert.deepEqual(
      K.tallyOf(viaFactory.evidence),
      K.tallyOf(viaCheck.evidence),
      `${id}: the factory's tally`,
    );
    assert.equal(viaCheck.status, viaContract.status, `${id}: the same decision`);
    assert.equal(viaCheck.status, pass === 'div-to-shift' ? 'rejected' : 'accepted');
    const want = K.tallyOf(viaContract.evidence),
      got = K.tallyOf(viaCheck.evidence);
    assert.ok(want && typeof want.agree === 'number', `${id}: the contract's tally`);
    assert.deepEqual(got, want, `${id}: the same tally`);
    // the tally is also what the invariant gives on the ports the check bound
    const candidate = viaCheck.status === 'accepted' ? viaCheck.result.artifact : viaCheck.candidate;
    const direct = (await meaningKept(params).check(null, { origin: r0, candidate })).evidence;
    assert.deepEqual(got, direct, `${id}: the invariant on the same ports`);
    const ensures = viaCheck.obligations.find(o => o.phase === 'ensures').check;
    assert.equal(ensures.claim, 'typed.optimization', 'the claim readers key on (5E-4)');
    assert.equal(ensures.verdict, viaContract.obligations.find(o => o.phase === 'ensures').check.verdict);
  }
});

// IRWB-117 (the 5E-1 blind review's test, ported): the check and its invariant share the verdict memo, so a check
// on ports the invariant has already decided replays every case and runs no side again.
test("a check replays its invariant's memoized verdicts on the same ports", async () => {
  C.setDifferentialReuse(true);
  const p = project('blend'),
    r0 = ingestProject(p),
    params = { inputs: p.meta.inputs, count: 13, seed: 101 }; // cases no other test here decides
  const candidate = (await T.applyTransformation(P.PASSES.cfg, r0, { manager: new C.AnalysisManager() }))
    .artifact;
  assert.notEqual(candidate.revision, r0.revision);
  const manager = new C.AnalysisManager();
  const first = await manager.checkInvariant(meaningKept(params), { origin: r0, candidate });
  const total = first.evidence.total;
  assert.ok(first.ok && total > 0);
  C.differentialStats(true);
  const e = await meaningCheck(params).run({ origin: r0, candidate });
  const stats = C.differentialStats(true);
  assert.equal(stats.replayed, total, 'every case replayed from the memo');
  assert.equal(stats.baselineRuns + stats.subjectRuns, 0, 'no side run again');
  assert.deepEqual(e.detail, first.evidence, 'the same tally');
});

// ---- a cross-IR toy for coverage (expression -> stack code), as cross-transformation.test.mjs builds it ----
const validateStack = value => {
  if (!Array.isArray(value?.code) || value.code.some(i => typeof i.id !== 'string' || !i.op))
    throw new Error('Invalid stack code');
};
const StackIR = C.defineIR({
  id: 'c5.stack',
  version: '1',
  description: 'stack code',
  validate: validateStack,
  // the contract layer's entities: the operations only, fewer than the adapter's
  entities: v => v.code.filter(i => i.op === 'add' || i.op === 'mul').map(i => i.id),
});
const stackEntities = v => v.code.map(({ id, op }) => ({ id, kind: 'insn.' + op, attributes: {} }));
const stackAdapter = IR.defineAdapter({
  id: 'c5.stack.adapter',
  version: '1',
  description: 'instructions in order',
  kind: StackIR.id,
  schemaVersion: StackIR.version,
  validate: validateStack,
  relationKinds: {},
  entities: stackEntities,
  relations: () => [],
  resolve: (v, id) => stackEntities(v).find(e => e.id === id),
  describe: (_, id) => ({ label: id }),
});
const lower = v => {
  const code = [],
    entries = new Map();
  const emit = id => {
    const n = v.nodes[id];
    if ('args' in n) n.args.forEach(emit);
    const insn =
      n.op === 'constant'
        ? { op: 'const', value: n.value }
        : n.op === 'variable'
          ? { op: 'load', name: n.name }
          : { op: n.op };
    const name = `i${code.length}`;
    code.push({ id: name, ...insn });
    entries.set(id, [...(entries.get(id) ?? []), name]);
  };
  emit(v.root);
  return {
    output: { code },
    outputId: 'stack:e',
    correspondence: [...entries].map(([from, to]) => ({ from: [from], to, relation: 'compiled-to' })),
  };
};
const lowering = ({ empty = false, ensures = [], output } = {}) =>
  T.transformation({
    id: 'c5.lower',
    version: '1',
    description: 'expression to stack code',
    from: { ir: L.ExpressionIR, adapter: L.expressionAdapter },
    to: { ir: StackIR, adapter: stackAdapter },
    relation: 'exact',
    prepare: ({ before }) => {
      const out = lower(before.value);
      return { ...out, ...(output ? { output } : {}), ...(empty ? { correspondence: [] } : {}) };
    },
    bind: ({ before, candidate }) => ({ inputs: { program: before }, outputs: { code: candidate } }),
    obligations: { ensures },
  });
const r0 = () => C.createArtifact(L.ExpressionIR, 'e', L.exampleExpression());
const requirement = coverage => ({
  id: 'compiled',
  from: 'program',
  to: 'code',
  relation: 'compiled-to',
  coverage,
});
const coverageContract = coverage =>
  C.defineTransformation({
    id: `c5.coverage-${coverage}`,
    version: '1',
    description: 'only a correspondence requirement',
    inputs: { program: L.ExpressionIR },
    outputs: { code: StackIR },
    correspondence: [requirement(coverage)],
    ensures: [],
  });

// A mapping with no entry at all. The runner completes a producer's correspondence over both entity lists (every
// unmapped entity becomes a removed or inserted entry), so a runner-built record is never empty in `checkCoverage`'s
// sense; an empty one reaches a requirement only through a supplied correspondence (the option both forms take,
// which the spanning check uses).
const emptied = app => ({ ...app.correspondence, entries: [] });

test("a coverage check refuses an empty mapping under nonempty, accepts it under partial, with the manager's record", async () => {
  for (const coverage of ['nonempty', 'partial', 'source', 'target', 'both'])
    for (const mapping of ['full', 'empty', 'empty producer list']) {
      const option = mapping === 'empty' ? { correspondence: emptied } : {};
      const t = ensures => lowering({ empty: mapping === 'empty producer list', ensures });
      const manager = new C.AnalysisManager();
      const viaContract = await outcomeOf(t([K.contractCheck(coverageContract(coverage), option)]), r0(), {
        manager,
      });
      const check = K.coverage({
        id: 'compiled',
        relation: 'compiled-to',
        coverage,
        from: L.ExpressionIR,
        to: StackIR,
        ...option,
      });
      const viaCheck = await outcomeOf(t([check]), r0());
      const label = `${coverage}, ${mapping}`;
      assert.equal(viaCheck.status, viaContract.status, `${label}: the same decision`);
      const contractEvidence = viaContract.obligations[0].check,
        checkEvidence = viaCheck.obligations[0].check;
      assert.equal(checkEvidence.claim, 'compiled');
      assert.equal(checkEvidence.method, 'coverage');
      assert.equal(checkEvidence.strength, 'proved');
      if (viaContract.status === 'accepted') {
        const record = manager
          .snapshot()
          .executions.at(-1)
          .checks.find(c => c.phase === 'correspondence').evidence;
        assert.deepEqual(checkEvidence.detail, record, `${label}: the record the manager validated`);
        assert.equal(checkEvidence.verdict, 'holds');
      } else {
        assert.equal(checkEvidence.verdict, 'fails');
        assert.equal(checkEvidence.reason, contractEvidence.reason, `${label}: the manager's message`);
      }
    }
  // the brief's two cases, by name
  const under = async coverage =>
    (
      await outcomeOf(
        lowering({
          ensures: [
            K.coverage({
              id: 'compiled',
              relation: 'compiled-to',
              coverage,
              from: L.ExpressionIR,
              to: StackIR,
              correspondence: emptied,
            }),
          ],
        }),
        r0(),
      )
    ).status;
  assert.equal(await under('nonempty'), 'rejected');
  assert.equal(await under('partial'), 'accepted');
  // the manager's message is the check's reason
  const o = await outcomeOf(
    lowering({
      ensures: [K.coverage({ id: 'compiled', from: L.ExpressionIR, to: StackIR, correspondence: emptied })],
    }),
    r0(),
  );
  assert.equal(o.obligations[0].check.reason, 'Correspondence mapping is empty', 'nonempty by default');
});

test('correspondenceFailure answers what the manager throws, as a reason', () => {
  assert.equal(typeof IR.correspondenceFailure, 'function');
  const from = r0(),
    to = C.createArtifact(StackIR, 'stack:e', lower(from.value).output);
  const types = { source: L.ExpressionIR, target: StackIR };
  const record = {
    id: 'compiled',
    relation: 'compiled-to',
    from: { artifact: from.id, revision: from.revision },
    to: { artifact: to.id, revision: to.revision },
    // ExpressionIR declares no entities, so only the target side is compared with its type's
    sourceEntities: ['x', 'y'],
    targetEntities: StackIR.entities(to.value),
    entities: [],
    evidence: null,
  };
  assert.equal(IR.correspondenceFailure(record, from, to, types, 'partial'), undefined);
  assert.equal(
    IR.correspondenceFailure(record, from, to, types, 'nonempty'),
    'Correspondence mapping is empty',
  );
  assert.equal(
    IR.correspondenceFailure({ ...record, to: { ...record.to, revision: 'r?' } }, from, to, types),
    'Correspondence must identify exact input/output artifact revisions',
  );
  assert.match(
    IR.correspondenceFailure({ ...record, targetEntities: [] }, from, to, types),
    /^Correspondence target entity mismatch: /,
  );
});

// ---- an executor that cannot run ----
const keyed = (id, decide, extra = {}) =>
  toySpec(id, { baselineKey: () => 'base', subjectKey: (v, n) => `${v}:${n}`, decide, ...extra });

test('an executor that rejects: the check is unknown, the application undecided, nothing memoized', async () => {
  const noGpu = () => Promise.reject(new Error('no GPU: host unreachable'));
  const inv = C.differential(keyed('c5.unavailable', noGpu));
  const check = C.differentialCheck(inv, ctx => ({ a: ctx.a, b: ctx.b }));
  C.differentialStats(true);
  const e = await check.run({ a: 0, b: 0 });
  assert.equal(e.verdict, 'unknown');
  assert.equal(e.reason, 'no GPU: host unreachable');
  assert.equal(e.detail.undecided, 12);
  assert.equal(e.detail.agree + e.detail.disagree + e.detail.inconclusive, 0);
  assert.deepEqual(e.counts, { unit: 'case', holds: 0, fails: 0, unknown: 12 });
  assert.equal(C.differentialStats(true).delegated, 0, 'nothing delegated');
  // nothing memoized: the next run hands every case to its executor again
  const seen = [];
  const later = C.differential(
    keyed('c5.unavailable', (_inputs, cases, todo) => {
      seen.push(...todo);
      return Promise.resolve(todo.map(() => ({ v: 'agree' })));
    }),
  );
  const again = await C.differentialCheck(later, ctx => ctx).run({ a: 0, b: 0 });
  assert.deepEqual(
    seen,
    Array.from({ length: 12 }, (_, i) => i),
  );
  assert.equal(again.verdict, 'holds');
  assert.equal(again.detail.undecided, undefined, "a tally without undecided cases is today's");
  // the invariant path keeps today's behaviour: the rejection propagates (a fresh spec: the one above now has
  // every verdict memoized)
  const invariant = C.differential(keyed('c5.unavailable-invariant', noGpu));
  await assert.rejects(Promise.resolve(invariant.check(null, { a: 0, b: 0 })), /no GPU/);
  // through the runner: the application is undecided, and the tally is found in its evidence
  const t = lowering({
    ensures: [
      C.differentialCheck(C.differential(keyed('c5.unavailable-app', noGpu)), () => ({ a: 0, b: 0 }), {
        claim: 'c5.gpu',
      }),
    ],
  });
  const o = await outcomeOf(t, r0());
  assert.equal(o.status, 'undecided');
  assert.equal(o.evidence.verdict, 'unknown');
  assert.equal(o.obligations[0].check.reason, 'no GPU: host unreachable');
  assert.equal(K.tallyOf(o.evidence).undecided, 12);
});

test('an executor that rejects after a replayed disagreement: the check fails on the decided case', async () => {
  // first run: case 0 disagrees, decided by the executor and memoized under a subject key shared by both runs
  const subjectKey = (v, n) => (n === 0 ? 'shared' : `${v}:${n}`);
  const first = C.differential(
    keyed(
      'c5.replayed',
      (_i, _c, todo) =>
        Promise.resolve(todo.map(i => (i === 0 ? { v: 'disagree', reason: 'case 0' } : { v: 'agree' }))),
      { subjectKey },
    ),
  );
  assert.equal((await C.differentialCheck(first, ctx => ctx).run({ a: 0, b: 0 })).verdict, 'fails');
  const second = C.differential(
    keyed('c5.replayed', () => Promise.reject(new Error('gone')), { subjectKey }),
  );
  const e = await C.differentialCheck(second, ctx => ctx).run({ a: 0, b: 2 });
  assert.equal(e.verdict, 'fails', 'a counterexample decided before is a proof of failure');
  assert.equal(e.detail.disagree, 1);
  assert.equal(e.detail.undecided, 11);
});

test('a fault in cases, run or compare still throws under the check', async () => {
  const boom = what => () => {
    throw new Error(`${what} fault`);
  };
  for (const what of ['cases', 'run', 'compare']) {
    const check = C.differentialCheck(
      C.differential(toySpec(`c5.fault-${what}`, { [what]: boom(what) })),
      ctx => ctx,
    );
    assert.throws(() => check.run({ a: 0, b: 0 }), new RegExp(`${what} fault`));
  }
  // with an executor that answers: a fault in its answer (the wrong length) still throws
  const short = C.differentialCheck(
    C.differential(keyed('c5.fault-length', () => Promise.resolve([{ v: 'agree' }]))),
    ctx => ctx,
  );
  await assert.rejects(Promise.resolve(short.run({ a: 0, b: 0 })), /decide returned 1 of 12/);
});

test('tallyOf finds a tally at depth', () => {
  const tally = C.runDifferential(toySpec('c5.tally'), { a: 0, b: 0 });
  const leaf = {
    claim: 'x',
    verdict: 'holds',
    strength: 'sampled',
    method: 'sampled',
    premises: [],
    detail: tally,
  };
  const plain = {
    claim: 'y',
    verdict: 'holds',
    strength: 'proved',
    method: 'p',
    premises: [],
    detail: { other: 1 },
  };
  assert.equal(K.tallyOf(leaf), tally, 'its detail');
  assert.equal(K.tallyOf(K.all('one', plain, leaf)), tally, "a part's");
  assert.equal(K.tallyOf(K.all('two', plain, K.all('one', plain, leaf))), tally, "a part's part");
  const other = C.runDifferential(toySpec('c5.tally-2'), { a: 0, b: 1 });
  const second = { ...leaf, detail: other };
  assert.equal(K.tallyOf(K.all('order', K.all('deep', second), leaf)), other, 'depth first, in order');
  assert.equal(K.tallyOf(K.all('none', plain)), undefined);
  assert.equal(K.tallyOf(undefined), undefined);
});

test("5E-7: a malformed candidate is refused without a contract's port validation", async () => {
  let ran = 0;
  const counting = { id: 'c5.counting', check: () => (ran++, { ok: true }) };
  const bad = () => lowering({ output: { code: [{ id: 7, op: 'add' }] }, ensures: [counting] });
  // IRWB-121 (5P-2): the outcome drivers `applyOutcome`/`applyOutcomeSync` are gone; the two chain modes are the
  // remaining paths through the runner.
  for (const [label, go, obligationsRun] of [
    ['a stepwise chain', () => S.run(S.step(bad()), r0(), { mode: 'stepwise' }), 0],
    // fused prepares lazily: the obligation sees the value, and the publication refuses it
    ['a fused chain', () => S.run(S.step(bad()), r0(), { mode: 'fused' }), 1],
  ]) {
    ran = 0;
    await assert.rejects(go(), /Invalid stack code/, label);
    assert.equal(ran, obligationsRun, `${label}: obligations run`);
  }
});
