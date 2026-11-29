// IRWB-100-A (IRWB-099 lane 2A): the chain on the runner's phases (guide section 4.5, items 1-9).
//   1. a step runs its transformation's `preserves` claims in both modes; a false claim refuses with
//      `refused.phase === 'preserves'`;
//   2. `step(t, { also: [contract] })` runs the added obligation: Typed's meaning contract runs through the chain;
//   3. `attemptStep(coalesce)` with the default tolerance rejects the planted coalescing bug in both modes, and the
//      mode law holds on it;
//   4. `RunContext.pending` owes every step's obligations and publishes nothing;
//   5. `transformation({ relation: within(...) })` is accepted, keeps `relation === 'tolerance'`, and its
//      application's relation is the object;
//   6. `TransformationOptions.origin` reaches `EnsuresContext.origin` and the default port `origin`, inputs empty;
//   7. an `ensures` returning `Evidence` with premises keeps them in `ObligationEvidence.check` and the certificate;
//   8. `composeCertificate` against `seq` on relation, evidence core and pairs;
//   9. one `Outcome`: the chain's accepted outcome has `result.obligations` equal, field by field, to the
//      application's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installVendor } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/tools/node-vendor.mjs';
import { projectFiles } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/tools/corpus.mjs';
import { plants } from '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/tests/typed/backend-steps-plants.mjs';

await installVendor();
const { AnalysisManager, createArtifact } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/framework/contracts/index.js');
const { applyOutcome, transformation } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/framework/passes/index.js');
const { within } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/framework/relation.js');
const S = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/framework/strategy/index.js');
const { run, runSync, seq, step, attemptStep } = S;
const { ExpressionIR, expressionAdapter, exampleExpression } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/labs/expressions.js');
const { projectSource } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/typed/project.js');
const { Program } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/typed/program.js');
const P = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/typed/passes.js');
const { loopsAnalysis } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/typed/analyses.js');
const B = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/typed/backend/index.js');
const { compileTix } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/tensor/index.js');
const { inlineStep, splitStep } = await import('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/dist/tensor/chain.js');

const MODES = ['stepwise', 'fused'];
const core = e => ({ verdict: e.verdict, strength: e.strength });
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
const pairs = c => [...B.correspondencePairs(c)].sort();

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
      const o = await run(B.backendChain({ options: plant.options, fns, check }), blocks, {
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
    const o = await run(B.backendChain({ endToEnd: true }), blocks, {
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
    assert.ok(o.result.obligations.every(x => x.phase !== 'ensures' || x.status === 'pending'));
  }
  assert.throws(
    () =>
      runSync(B.backendChain({}), blocks, {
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
  const o = await applyOutcome(t, r0(), {});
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
  const o = await applyOutcome(P.PASSES.fold, p.head, {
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
  const o = await applyOutcome(t, r0(), {});
  assert.equal(o.status, 'accepted');
  const record = o.obligations.find(x => x.id === 'c2.evidence');
  assert.deepEqual(record.check.premises, ['c2: the nodes are pure']);
  assert.equal(record.check.strength, 'proved');
  assert.deepEqual(record.evidence, { checked: 2 }, "the legacy record is the evidence's detail");
  for (const mode of MODES) {
    const c = runSync(step(t), r0(), { mode });
    assert.ok(c.certificate.evidence.premises.includes('c2: the nodes are pure'), mode);
  }
});

test('8. composeCertificate(run(a), run(b)) is run(seq(a, b)) on relation, evidence and pairs', () => {
  const mlp = compileTix(readFileSync(new URL('/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-port-irwb-103/corpus/tensor/mlp/main.tix', import.meta.url), 'utf8'));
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
});

test("9. one Outcome: the chain's accepted outcome records the application's obligations field by field", async () => {
  const p = program('first-steps');
  const contract = contractFor(p);
  const pass = P.PASSES.fold;
  const today = await applyOutcome(pass, p.head, {
    manager: await primed(pass, p.head),
    ensures: [contract],
    inputs: { origin: p.origin },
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
