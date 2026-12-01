// IRWB-100-A (IRWB-099 lane 2A), ported onto IRWB-100-B's chain by IRWB-104: the chain on the runner's phases
// (guide section 4.5, items 1-9), and two statements the review found untested (10, 11).
//   1. a step runs its transformation's `preserves` claims in both modes; a false claim refuses with
//      `refused.phase === 'preserves'`;
//   2. `step(t, { also: [contract] })` runs the added obligation: Typed's meaning contract runs through the chain;
//   3. `attemptStep(coalesce)` with the default tolerance rejects the planted coalescing bug in both modes, and the
//      mode law holds on it;
//   4. `RunContext.pending` owes every step's obligations and publishes nothing (and, as the runner, refuses a
//      store);
//   5. `transformation({ relation: within(...) })` is accepted, keeps `relation === 'tolerance'`, and its
//      application's relation is the object;
//   6. `TransformationOptions.origin` reaches `EnsuresContext.origin` and the default port `origin`, inputs empty;
//   7. an `ensures` returning `Evidence` with premises keeps them in `ObligationEvidence.check` and the certificate;
//   8. `composeCertificate` against `seq` on relation, evidence core, flat parts and pairs, with and without an
//      explicit origin;
//   9. one `Outcome`: the chain's accepted outcome has `result.obligations` equal, field by field, to the
//      application's;
//  10. `attemptStep(..., { refusedBy })` tolerates a rejected or undecided meaning check while a false preservation
//      claim still rejects;
//  11. an `eligible` refusal names its phase in `Outcome.refused`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';
import { plants } from '../typed/backend-steps-plants.mjs';

await installVendor();
const { AnalysisManager, createArtifact, defineAnalysis, FiniteNumber } = await import(
  '../../dist/framework/contracts/index.js'
);
const { applyTransformation, applyTransformationSync, transformation } = await import(
  '../../dist/framework/passes/index.js'
);
// IRWB-121 (5P-2): the backend no longer re-exports `correspondencePairs` (decision 5P-5 (b))
const { IRStore, correspondencePairs } = await import('../../dist/framework/ir/index.js');
const { within } = await import('../../dist/framework/relation.js');
const S = await import('../../dist/framework/strategy/index.js');
const { run, runSync, seq, step, attemptStep } = S;
/**
 * One step of `t` under either driver, without the chain's certificate: what the deleted
 * `applyOutcome`/`applyOutcomeSync` gave (IRWB-121, 5P-2). The chain's `run` is the one runner.
 */
const without = ({ certificate, ...outcome }) => outcome;
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}) =>
  without(await run(step(t, { also: ensures, outputId, params }), input, { ...ctx, params }));
const outcomeOfSync = (t, input, { ensures, outputId, params, ...ctx } = {}) =>
  without(runSync(step(t, { also: ensures, outputId, params }), input, { ...ctx, params }));
const { ExpressionIR, expressionAdapter, exampleExpression } = await import('../../dist/labs/expressions.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const P = await import('../../dist/typed/passes.js');
const { loopsAnalysis } = await import('../../dist/typed/analyses.js');
const B = await import('../../dist/typed/backend/index.js');
const { compileTix } = await import('../../dist/tensor/index.js');
const { inlineStep, splitStep } = await import('../../dist/tensor/chain.js');

const MODES = ['stepwise', 'fused'];
const core = e => ({ verdict: e.verdict, strength: e.strength });
/** An evidence's parts, each by its claim and core. */
const flat = e => e.parts.map(x => ({ claim: x.claim, ...core(x) }));
const source = id => projectSource(id, projectFiles(id));
const program = id => Program.fromProject(source(id));
const claims = e => (e.parts ?? [e]).map(x => x.claim);
const contractFor = p => P.optimizationContract({ inputs: p.inputs, count: 40, seed: 7 });
/** A fresh manager with every analysis `pass` claims to preserve computed on `input` (so its claims run). */
const primed = async (pass, input) => {
  const m = new AnalysisManager();
  for (const def of pass.obligations.preserves) await m.analyse(def, input);
  return m;
};
const pairs = c => [...correspondencePairs(c)].sort();

/** The toy same-IR transformation of c1-evidence: merge `squareCopy` into `square`. */
const cse = extra =>
  transformation({
    id: 'c2.cse',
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

test('1. a step runs its preservation claims in both modes; a false one refuses at preserves', async () => {
  const p = program('first-steps');
  const pass = P.PASSES.fold;
  assert.ok(pass.obligations.preserves.length > 0);
  for (const mode of MODES) {
    const o = await run(step(pass), p.head, {
      manager: await primed(pass, p.head),
      origin: p.origin,
      mode,
    });
    assert.equal(o.status, 'accepted', mode);
    const evidence = o.certificate.steps[0].evidence;
    for (const def of pass.obligations.preserves)
      assert.ok(claims(evidence).includes(`preserves:${def.id}`), `${mode}: preserves:${def.id}`);
  }
  // lvn claiming loops (tests/typed/outcome-consumers.test.mjs): refused by the recomputed claim
  const q = program('value-numbering');
  await q.pipeline(['cfg', 'simplify', 'licm']);
  await q.manager.analyse(loopsAnalysis, q.head);
  const lying = P.typedPass({
    ...P.lvn.typed,
    name: 'irwb-100-lvn-lies',
    preserves: ['cfg', 'dominators', 'loops'],
  });
  for (const mode of MODES) {
    const o = await run(step(lying), q.head, { manager: q.manager, origin: q.origin, mode });
    assert.equal(o.status, 'rejected', mode);
    assert.deepEqual(o.refused, { phase: 'preserves', id: 'typed.loops' }, mode);
    assert.equal(o.error.code, 'preserveViolated', mode);
    assert.deepEqual(
      o.certificate.steps.map(s => [s.id, s.status]),
      [['typed.irwb-100-lvn-lies', 'rejected']],
    );
  }
});

test("2. step(t, { also }) runs the added obligation: Typed's meaning contract through the chain", async () => {
  const p = program('first-steps');
  const contract = contractFor(p);
  for (const name of ['fold', 'constprop', 'dce']) {
    const pass = P.PASSES[name];
    for (const mode of MODES) {
      const o = await run(step(pass, { also: [contract] }), p.head, {
        manager: await primed(pass, p.head),
        origin: p.origin,
        mode,
      });
      if (o.status === 'unchanged') continue;
      assert.equal(o.status, 'accepted', `${name} ${mode}`);
      const parts = o.certificate.steps[0].evidence.parts;
      const meaning = parts.find(x => x.claim === 'typed.optimization');
      assert.ok(meaning, `${name} ${mode}: the meaning contract ran`);
      assert.deepEqual(core(meaning), { verdict: 'holds', strength: 'sampled' });
      assert.ok(meaning.counts.holds > 0);
    }
    await p.apply(pass);
  }
});

test('3. attemptStep(coalesce) with the default tolerance rejects the planted coalescing bug in both modes', async () => {
  const plant = plants(B).find(x => x.step === 'rv32.coalesce');
  let struck = 0;
  for (const id of ['bytecode-vm', 'sha-chacha']) {
    const src = source(id);
    const blocks = Program.fromProject(src).artifact();
    const check = { inputs: src.meta?.inputs };
    const today = plant.fns();
    await assert.rejects(
      B.lowerImageStepped(blocks, plant.options, { manager: new AnalysisManager(), check, fns: today.fns }),
      e => e.name === 'StepRejected' && e.step === 'rv32.coalesce',
      `${id}: today's stepped lowering rejects at coalescing`,
    );
    if (!today.hit.at) continue;
    struck++;
    const outcomes = [];
    for (const mode of MODES) {
      const { fns } = plant.fns();
      const o = await run(B.backendTerm({ options: plant.options, fns, check }), blocks, {
        manager: new AnalysisManager(),
        mode,
      });
      assert.equal(o.status, 'rejected', `${id} ${mode}`);
      assert.deepEqual(
        o.certificate.steps.filter(s => s.status === 'rejected').map(s => s.id),
        ['rv32.coalesce'],
        `${id} ${mode}`,
      );
      assert.deepEqual(o.refused, { phase: 'ensures', id: 'rv32.equations' });
      outcomes.push(o);
    }
    // the mode law on it: the same status, the same refusing step and the same evidence
    assert.deepEqual(core(outcomes[0].evidence), core(outcomes[1].evidence), id);
    assert.deepEqual(
      outcomes[0].certificate.evidence.parts.map(core),
      outcomes[1].certificate.evidence.parts.map(core),
      id,
    );
  }
  assert.ok(struck > 0, 'the plant strikes on at least one project');
});

test('4. RunContext.pending owes every step and publishes nothing', async () => {
  const blocks = program('first-steps').artifact();
  const today = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), validate: false });
  for (const mode of MODES) {
    const manager = new AnalysisManager();
    const o = await run(B.backendTerm({ endToEnd: true }), blocks, {
      manager,
      mode,
      pending: { reason: 'validate is off' },
    });
    assert.equal(o.status, 'undecided', mode);
    assert.equal(o.candidate.revision, today.image.revision, `${mode}: the image of validate: false`);
    assert.equal(o.result.artifact.revision, today.image.revision);
    assert.equal(o.result.pending, 'validate is off');
    const made = o.certificate.steps.filter(s => s.status !== 'ineligible');
    assert.deepEqual(
      made.map(s => s.id),
      ['rv32.select', 'rv32.allocate', 'rv32.encode'],
    );
    for (const s of made) {
      assert.equal(s.status, 'undecided');
      assert.deepEqual(core(s.evidence), { verdict: 'unknown', strength: 'declared' });
      assert.match(s.evidence.reason, /^owed: validate is off/);
    }
    assert.equal(manager.snapshot().executions.length, 0, `${mode}: no contract ran`);
    assert.ok(
      o.result.obligations.every(x => x.phase !== 'ensures' || x.check.reason === 'owed: validate is off'),
    );
  }
  assert.throws(
    () =>
      runSync(B.backendTerm({}), blocks, {
        manager: new AnalysisManager(),
        pending: { reason: 'r' },
        store: {},
      }),
    /publishes nothing/,
  );
});

test("5. a relation object is accepted, the spelling kept, and the application's relation is the object", async () => {
  const relation = within('tix.f32-words', 'b');
  let seen;
  const t = cse({
    relation,
    obligations: { ensures: [{ id: 'c2.sees', check: ctx => ((seen = ctx), { ok: true }) }] },
  });
  assert.equal(t.relation, 'tolerance');
  assert.deepEqual(t.claimed, relation);
  const o = await outcomeOf(t, r0(), {});
  assert.equal(o.status, 'accepted');
  assert.equal(o.result.relation, 'tolerance');
  assert.equal(seen.relation, 'tolerance');
  assert.deepEqual(seen.claimed, relation);
  const c = runSync(step(t), r0(), {});
  assert.deepEqual(c.certificate.relation, relation);
  // the string spelling is normalized as before
  assert.deepEqual(cse({}).claimed, { kind: 'exact', observe: ExpressionIR.id, anchor: 'input' });
  assert.throws(() => cse({ relation: 'approximately' }), /must declare its relation/);
});

test('6. TransformationOptions.origin reaches EnsuresContext.origin and the default port origin', async () => {
  const p = program('first-steps');
  const contract = contractFor(p);
  let seen;
  const sees = { id: 'c2.origin', check: ctx => ((seen = ctx), { ok: true }) };
  const o = await outcomeOf(P.PASSES.fold, p.head, {
    manager: new AnalysisManager(),
    origin: p.origin,
    ensures: [sees, contract],
  });
  assert.equal(o.status, 'accepted', 'the contract bound its port origin without inputs');
  assert.equal(seen.origin, p.origin);
  assert.deepEqual(seen.inputs, {});
  assert.ok(seen.facts && typeof seen.facts === 'object');
  assert.equal(seen.correspondence.from.revision, p.head.revision);
  assert.ok(o.evidence.parts.some(x => x.claim === 'typed.optimization' && x.verdict === 'holds'));
});

test('7. an ensures answering Evidence keeps its premises, in the record and in the certificate', async () => {
  const evidence = {
    claim: 'c2.evidence',
    verdict: 'holds',
    strength: 'proved',
    method: 'exact',
    premises: ['c2: the nodes are pure'],
    detail: { checked: 2 },
  };
  const t = cse({ obligations: { ensures: [{ id: 'c2.evidence', check: () => evidence }] } });
  const o = await outcomeOf(t, r0(), {});
  assert.equal(o.status, 'accepted');
  const record = o.obligations.find(x => x.id === 'c2.evidence');
  assert.deepEqual(Object.keys(record).sort(), ['check', 'id', 'phase']);
  assert.deepEqual(record.check.premises, ['c2: the nodes are pure']);
  assert.equal(record.check.strength, 'proved');
  assert.deepEqual(record.check.detail, { checked: 2 });
  for (const mode of MODES) {
    const c = runSync(step(t), r0(), { mode });
    assert.ok(c.certificate.evidence.premises.includes('c2: the nodes are pure'), mode);
  }
});

test('8. composeCertificate(run(a), run(b)) is run(seq(a, b)) on relation, evidence and pairs', () => {
  // with an explicit origin: Tix's mlp, inline then split-sum, both anchored at the program's origin
  const mlp = compileTix(readFileSync(new URL('../../corpus/tensor/mlp/main.tix', import.meta.url), 'utf8'));
  const ctx = { origin: mlp.origin };
  const a = runSync(seq(attemptStep(inlineStep)), mlp.origin, ctx);
  const b = runSync(seq(attemptStep(splitStep)), a.result.artifact, ctx);
  const ab = runSync(seq(attemptStep(inlineStep), attemptStep(splitStep)), mlp.origin, ctx);
  const composed = S.composeCertificate(a.certificate, b.certificate);
  assert.ok(composed);
  assert.deepEqual(composed.relation, ab.certificate.relation);
  assert.equal(composed.relation.kind, 'within');
  assert.deepEqual(core(composed.evidence), core(ab.certificate.evidence));
  assert.deepEqual(new Set(composed.evidence.premises), new Set(ab.certificate.evidence.premises));
  // the composed evidence is flat, part for part seq's
  assert.deepEqual(flat(composed.evidence), flat(ab.certificate.evidence));
  assert.ok(composed.evidence.parts.length >= 2);
  assert.deepEqual(pairs(composed.correspondence), pairs(ab.certificate.correspondence));
  assert.deepEqual(composed.origin, ab.certificate.origin);
  assert.deepEqual(composed.input, ab.certificate.input);
  assert.deepEqual(composed.result, ab.certificate.result);
  assert.equal(composed.chain.length, ab.certificate.chain.length);
  assert.deepEqual(
    composed.steps.map(s => [s.id, s.status]),
    ab.certificate.steps.map(s => [s.id, s.status]),
  );
  // b must start where a ended; a within claim of b must be anchored at a's origin
  assert.equal(S.composeCertificate(b.certificate, a.certificate), undefined);
  const elsewhere = runSync(seq(attemptStep(splitStep)), a.result.artifact, {});
  assert.equal(S.composeCertificate(a.certificate, elsewhere.certificate), undefined);

  // without an explicit origin: two exact steps, each run anchored at its own input
  const drop = cse();
  const spare = cse({
    id: 'c2.spare',
    prepare: ({ before }) => ({
      native: { ...before.value, nodes: { ...before.value.nodes, spare: { op: 'constant', value: 0 } } },
    }),
  });
  const x = runSync(drop, r0());
  const y = runSync(spare, x.result.artifact);
  const xy = runSync(seq(drop, spare), r0()).certificate;
  assert.notDeepEqual(y.certificate.origin, x.certificate.origin);
  const exact = S.composeCertificate(x.certificate, y.certificate);
  assert.ok(exact);
  assert.deepEqual(exact.relation, xy.relation);
  assert.equal(exact.relation.kind, 'exact');
  assert.deepEqual(core(exact.evidence), core(xy.evidence));
  assert.deepEqual(flat(exact.evidence), flat(xy.evidence));
  assert.deepEqual(exact.correspondence, xy.correspondence);
  assert.deepEqual(pairs(exact.correspondence), pairs(xy.correspondence));
  assert.deepEqual(exact.chain, xy.chain);
  assert.deepEqual([exact.origin, exact.input, exact.result], [xy.origin, xy.input, xy.result]);
  assert.equal(S.composeCertificate(y.certificate, x.certificate), undefined);
  // b refuses: seq has no result, and neither has the composition
  const refuses = cse({
    id: 'c2.refuses',
    prepare: spare.prepare,
    obligations: { ensures: [{ id: 'c2.no', check: () => ({ ok: false, reason: 'no' }) }] },
  });
  const failed = S.composeCertificate(x.certificate, runSync(refuses, x.result.artifact).certificate);
  const failedSeq = runSync(seq(drop, refuses), r0()).certificate;
  assert.equal(failedSeq.result, undefined);
  assert.equal(failed.result, undefined);
  assert.deepEqual(core(failed.evidence), core(failedSeq.evidence));
  assert.deepEqual(flat(failed.evidence), flat(failedSeq.evidence));
});

test("9. one Outcome: the chain's accepted outcome records the application's obligations field by field", async () => {
  const p = program('first-steps');
  const contract = contractFor(p);
  const pass = P.PASSES.fold;
  const today = await outcomeOf(pass, p.head, {
    manager: await primed(pass, p.head),
    ensures: [contract],
    origin: p.origin,
  });
  assert.equal(today.status, 'accepted');
  for (const mode of MODES) {
    const o = await run(step(pass, { also: [contract] }), p.head, {
      manager: await primed(pass, p.head),
      origin: p.origin,
      mode,
    });
    assert.equal(o.status, 'accepted', mode);
    assert.deepEqual(o.result.obligations, today.result.obligations, mode);
    assert.deepEqual(o.obligations, today.obligations, mode);
    assert.equal(o.result.artifact.revision, today.result.artifact.revision);
    assert.deepEqual(o.certificate.steps[0].outcome.result.obligations, today.result.obligations);
    assert.deepEqual(core(o.evidence), core(today.evidence));
  }
});

/** The toy transformation that also claims the node count is preserved: false, since it drops a node. */
const countAnalysis = defineAnalysis({
  id: 'c2.count',
  version: '1',
  description: 'Count expression nodes',
  input: ExpressionIR,
  output: FiniteNumber,
  run: (_ctx, a) => Object.keys(a.value.nodes).length,
});
const counted = before => {
  const m = new AnalysisManager();
  m.analyseSync(countAnalysis, before);
  return m;
};

test('10. attemptStep refusedBy: a tolerated meaning check is skipped, a false preservation claim still rejects', () => {
  const meaning = (id, answer) =>
    cse({ id, obligations: { ensures: [{ id: 'c2.meaning', check: () => answer }] } });
  const rejects = meaning('c2.rejects', { ok: false, reason: 'the values differ' });
  const undecided = meaning('c2.undecided', {
    claim: 'c2.meaning',
    verdict: 'unknown',
    strength: 'sampled',
    method: 'test',
    premises: [],
    reason: 'no decided case',
  });
  const lies = cse({ id: 'c2.lies', obligations: { preserves: [countAnalysis] } });
  const before = r0();
  // alone, each refuses, and says where
  const alone = [rejects, undecided, lies].map(t => outcomeOfSync(t, before, { manager: counted(before) }));
  assert.deepEqual(
    alone.map(o => [o.status, o.refused]),
    [
      ['rejected', { phase: 'ensures', id: 'c2.meaning' }],
      ['undecided', { phase: 'ensures', id: 'c2.meaning' }],
      ['rejected', { phase: 'preserves', id: 'c2.count' }],
    ],
  );
  const tolerant = t => attemptStep(t, { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] });

  // stepwise: both meaning refusals are skipped, and the chain goes on to the last step
  const o = runSync(seq(tolerant(rejects), tolerant(undecided), cse()), before, {
    manager: counted(before),
    mode: 'stepwise',
  });
  assert.equal(o.status, 'accepted');
  assert.deepEqual(
    o.certificate.steps.map(s => [s.id, s.status, s.outcome.refused?.phase]),
    [
      ['c2.rejects', 'rejected', 'ensures'],
      ['c2.undecided', 'undecided', 'ensures'],
      ['c2.cse', 'accepted', undefined],
    ],
  );
  assert.equal(o.certificate.chain.length, 1);

  // a false preservation claim is not an `ensures` refusal: it rejects the chain, in both modes
  for (const mode of MODES) {
    const lying = runSync(seq(tolerant(lies), cse()), before, { manager: counted(before), mode });
    assert.equal(lying.status, 'rejected', mode);
    assert.deepEqual(lying.refused, { phase: 'preserves', id: 'c2.count' }, mode);
    assert.equal(lying.certificate.result, undefined, mode);
  }
  // without refusedBy the same claim is tolerated (stepwise): the filter is what stops it
  const loose = runSync(attemptStep(lies, { tolerate: ['rejected'] }), before, {
    manager: counted(before),
    mode: 'stepwise',
  });
  assert.equal(loose.status, 'unchanged');
  // fused tolerates only `ineligible`: the later steps were prepared on the refused step's output
  const fused = runSync(seq(tolerant(rejects), cse()), before, { manager: counted(before), mode: 'fused' });
  assert.equal(fused.status, 'rejected');
  assert.deepEqual(fused.refused, { phase: 'ensures', id: 'c2.meaning' });
});

test('11. an eligible refusal names its phase and the transformation in Outcome.refused', () => {
  const t = cse({ eligible: () => ({ ok: false, reason: 'not here' }) });
  const o = outcomeOfSync(t, r0());
  assert.equal(o.status, 'ineligible');
  assert.deepEqual(o.refused, { phase: 'eligible', id: 'c2.cse' });
  assert.equal(o.reason, 'Pass c2.cse: not here');
  for (const mode of MODES) {
    const c = runSync(step(t), r0(), { mode });
    assert.equal(c.status, 'ineligible', mode);
    assert.deepEqual(c.refused, { phase: 'eligible', id: 'c2.cse' }, mode);
    const tried = runSync(attemptStep(t), r0(), { mode });
    assert.equal(tried.status, 'unchanged', mode);
    assert.deepEqual(tried.certificate.steps[0].outcome.refused, { phase: 'eligible', id: 'c2.cse' }, mode);
  }
});

const spanCheck = (establishes, verdict = 'holds') => ({
  id: 'c2.direct',
  version: '1',
  establishes,
  run: () => ({
    claim: 'c2.direct',
    verdict,
    strength: 'sampled',
    method: 'test',
    premises: ['direct check premise'],
  }),
});

test('spanning evidence is an alternative only when every check establishes the composed input relation', () => {
  const t = cse({});
  const exact = t.claimed;
  const bounded = within(exact.observe, 'bound');
  const distinctOrigin = createArtifact(ExpressionIR, 'different-origin', exampleExpression());
  const variants = [
    [exact, [spanCheck({ ...exact })], undefined, 'either'],
    [exact, [spanCheck()], undefined, 'all'],
    [exact, [spanCheck(exact), spanCheck({ ...exact, observe: 'other' })], undefined, 'all'],
    [exact, [spanCheck({ ...exact, anchor: 'origin' })], undefined, 'all'],
    [exact, [spanCheck(exact)], distinctOrigin, 'either'],
    [exact, [spanCheck(bounded)], undefined, 'all'],
    [bounded, [spanCheck({ ...bounded })], undefined, 'either'],
    [bounded, [spanCheck(bounded)], distinctOrigin, 'all'],
    [bounded, [spanCheck(within(exact.observe, 'other-bound'))], undefined, 'all'],
  ];
  for (const mode of MODES)
    for (const [relation, checks, origin, method] of variants) {
      const o = runSync(S.spanning(seq(step(t, { relation })), ...checks), r0(), { mode, origin });
      assert.equal(o.status, 'accepted', mode);
      const e = o.certificate.evidence;
      assert.equal(e.method, method, JSON.stringify({ relation, checks, origin }));
      assert.deepEqual(core(e), {
        verdict: 'holds',
        strength: method === 'either' ? 'sampled' : 'declared',
      });
      assert.deepEqual(claims(e), [method === 'either' ? 'steps' : t.id, 'spanning']);
      assert.deepEqual(
        claims(e.parts[1]),
        checks.map(c => c.id),
      );
      if (method === 'either') assert.deepEqual(claims(e.parts[0]), [t.id]);
      assert.ok(e.premises.includes('direct check premise'));
    }
});

test('matching spanning evidence does not bypass a refusal', () => {
  const t = cse({});
  for (const mode of MODES)
    for (const [verdict, status] of [
      ['fails', 'rejected'],
      ['unknown', 'undecided'],
    ]) {
      const o = runSync(S.spanning(seq(t), spanCheck(t.claimed, verdict)), r0(), { mode });
      assert.equal(o.status, status);
      assert.deepEqual(o.refused, { phase: 'ensures', id: 'c2.direct' });
      assert.equal(o.evidence.verdict, verdict);
      assert.equal(o.certificate.result, undefined);
      const e = o.certificate.evidence;
      assert.equal(e.method, 'either');
      assert.deepEqual(
        core(e),
        verdict === 'fails'
          ? { verdict: 'fails', strength: 'sampled' }
          : { verdict: 'holds', strength: 'declared' },
      );
      assert.equal(e.parts[1].verdict, verdict);
    }
});

const { inlinePass } = await import('../../dist/tensor/passes.js');
const attention = () =>
  compileTix(readFileSync(new URL('../../corpus/tensor/attention/main.tix', import.meta.url), 'utf8'));
const inlineWith = check => ({
  ...inlinePass,
  obligations: { ...inlinePass.obligations, ensures: [{ id: 'c2.gate', check }] },
});
const blendOptimization = (pass, count) => {
  const p = program('blend');
  return {
    pass,
    input: p.head,
    options: { origin: p.origin },
    also: [P.optimizationContract({ inputs: p.inputs, count, seed: 7 })],
  };
};

// The nine applications in IRWB-113 probe 03. The two sample counts and seed reproduce its fixtures.
const unitCases = [
  ['Typed cfg with the optimization contract', 'accepted', () => blendOptimization(P.PASSES.cfg, 8)],
  [
    'Typed cfg on its own output',
    'unchanged',
    () => {
      const pass = P.PASSES.cfg;
      const first = outcomeOfSync(pass, program('blend').head, { manager: new AnalysisManager() });
      assert.equal(first.status, 'accepted');
      return { pass, input: first.result.artifact };
    },
  ],
  [
    'Typed div-to-shift with the optimization contract',
    'rejected',
    () => blendOptimization(P.PASSES['div-to-shift'], 40),
  ],
  [
    'pending Typed image lowering',
    'undecided',
    () => ({
      pass: B.imageLowering(),
      input: program('blend').artifact(),
      options: { pending: { reason: 'probe' } },
      params: { options: {}, facts: {} },
    }),
  ],
  [
    'checked Typed image lowering',
    'accepted',
    () => ({
      pass: B.imageLowering({ count: 8 }, 'needs'),
      input: program('blend').artifact(),
      params: { options: {} },
    }),
  ],
  [
    'Tix inline with the meaning gate',
    'accepted',
    () => {
      const p = attention();
      return { pass: inlinePass, input: p.current, options: { origin: p.origin } };
    },
  ],
  [
    'an ineligible application',
    'ineligible',
    () => ({
      pass: { ...P.PASSES.cfg, eligible: () => ({ ok: false, reason: 'probe: never' }) },
      input: program('blend').head,
    }),
  ],
  [
    'a check returning a promise',
    'accepted',
    () => ({ pass: inlineWith(async () => ({ ok: true })), input: attention().current }),
  ],
  [
    'the baselines timing gate returning CheckResult',
    'accepted',
    () => ({ pass: inlineWith(() => ({ ok: true })), input: attention().current }),
  ],
];

const errorFields = ({ code, message }) => ({ code, message });
const thrownFields = invoke => {
  try {
    invoke();
  } catch (error) {
    return errorFields(error);
  }
  assert.fail('expected the synchronous driver to refuse the promise');
};

const comparableResult = result => {
  if (!result) return result;
  return Object.fromEntries(
    Object.entries(result).map(([key, value]) => {
      if (key === 'correspondence' && value) return [key, pairs(value)];
      return [key, value];
    }),
  );
};

// Inspect complete outcomes, including repeated objects in certificates and errors.
function assertNoCheckResult(value, path = 'outcome', seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  assert.notEqual(typeof value.ok, 'boolean', path + ' holds a CheckResult');
  for (const [key, field] of Object.entries(value)) assertNoCheckResult(field, path + '.' + key, seen);
}

// IRWB-121 (5P-2): the outcome drivers `applyOutcome`/`applyOutcomeSync` are gone, so this table no longer
// compares the chain against them; it keeps the cases as the chain's own law (one step: its status and its one
// report) and the throwing alias's agreement with the chain's result or error.
for (const [name, status, fixture] of unitCases) {
  for (const [driver, applyThrowing, runStep] of [
    ['async', applyTransformation, run],
    ['sync', applyTransformationSync, runSync],
  ]) {
    test(`bare-step unit law (${driver}): ${name}`, async () => {
      const { pass, input, options, also, params } = fixture();
      const applicationOptions = () => ({
        ...options,
        params,
        ensures: also,
        manager: new AnalysisManager(),
      });
      const throwOne = () => applyThrowing(pass, input, applicationOptions());
      const runOne = () =>
        runStep(step(pass, { also, params }), input, { ...options, manager: new AnalysisManager() });
      if (driver === 'sync' && name === 'a check returning a promise') {
        const expected = {
          code: undefined,
          message: 'Pass tensor.inline: a step answered asynchronously; use the asynchronous driver',
        };
        assert.deepEqual(thrownFields(runOne), expected);
        assert.deepEqual(thrownFields(throwOne), expected);
        return;
      }
      const chain = await runOne();
      assertNoCheckResult(chain);
      const { certificate, ...actual } = chain;
      assert.equal(actual.status, status);
      assert.equal(certificate.steps.length, 1);
      assert.equal(certificate.steps[0].status, status);
      if ('result' in actual) {
        assert.deepEqual(comparableResult(await throwOne()), comparableResult(actual.result));
      } else {
        await assert.rejects(async () => throwOne(), errorFields(actual.error));
      }
    });
  }
}

test('application drivers pass null parameters to ensures', () => {
  const pass = cse({
    obligations: {
      ensures: [{ id: 'c2.null-params', check: ({ params }) => ({ ok: params === null }) }],
    },
  });
  const outcome = outcomeOfSync(pass, r0(), { params: null });
  assert.equal(outcome.status, 'accepted');
});

test('the throwing drivers identify the transformation when pending is combined with a store', async () => {
  const pass = cse();
  const options = { pending: { reason: 'owed' }, store: new IRStore() };
  const expected = {
    code: 'badResult',
    message: `[badResult] Pass ${pass.id}: a pending application publishes nothing; give it no store`,
  };
  await assert.rejects(() => applyTransformation(pass, r0(), options), expected);
  assert.throws(() => applyTransformationSync(pass, r0(), options), expected);
});

test('a chain step reads its origin from the origin option only, and receives the supplied inputs as given', () => {
  const input = r0();
  const origin = createArtifact(ExpressionIR, 'origin', exampleExpression());
  let seen;
  const pass = cse({
    obligations: { ensures: [{ id: 'c2.sees-origin', check: ctx => ((seen = ctx), { ok: true }) }] },
  });
  // IRWB-113 cleanup: an `origin` inside `inputs` is an input like any other, not the chain's origin; without the
  // option the origin is the chain's input
  for (const [options, inputs, expected] of [
    [{ origin }, {}, origin],
    [{ inputs: { origin } }, { origin }, input],
  ]) {
    // Exercise both bare and composed terms, since both prepare applications in the chain.
    for (const term of [step(pass), seq(attemptStep(pass))]) {
      const outcome = runSync(term, input, options);
      assert.equal(outcome.status, 'accepted');
      assert.equal(seen.origin, expected);
      assert.deepEqual(seen.inputs, inputs);
      assert.deepEqual(outcome.certificate.origin, { artifact: expected.id, revision: expected.revision });
    }
  }
});
