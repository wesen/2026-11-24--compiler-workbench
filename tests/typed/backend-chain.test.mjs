// IRWB-081-A (IRWB-079 lane 0C): Typed's four backend steps as one term (src/typed/backend/chain.ts), run by the
// core's `run` in both modes (src/framework/strategy/chain.ts); since IRWB-105 the two lowerings are its two modes:
//   - stepwise and fused give the image and pairs of `lowerToImage`, the same evidence (holds, sampled), relation
//     exact on typed.run;
//   - question 3: the outcome records the same differential checks in both modes (selection's, and the end-to-end
//     one; IRWB-117: checks, no longer v6 contracts the manager records); a rejected chain leaves no manager
//     execution at all;
//   - J1's check as byParts(firstDecided(symbolic, sampled)): the block counts and strength agree with
//     `symbolicSelection`, and the image with today's symbolic stepped lowering;
//   - every planted bug is rejected by the step that made it, in both modes (fused names selection by its own
//     check, not by elimination);
//   - with a store, stepwise publishes every stage and fused only the image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';
import { plants } from './backend-steps-plants.mjs';

await installVendor();
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { IRStore } = await import('../../dist/framework/ir/index.js');
const { run } = await import('../../dist/framework/strategy/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../dist/typed/analyses.js');
const B = await import('../../dist/typed/backend/index.js');

const source = id => projectSource(id, projectFiles(id));
const blocksOf = id => Program.fromProject(source(id)).artifact();
const core = e => ({ verdict: e.verdict, strength: e.strength });
const sorted = c => [...B.correspondencePairs(c)].sort();
const SAMPLE = ['first-steps', 'regalloc-lab', 'div-magic', 'f32-dsp', 'strings'];
// projects with a block the symbolic check leaves open (probe 02 of the ticket: lz-roundtrip, regex-nfa, sha-chacha)
const OPEN = ['first-steps', 'regex-nfa'];

/**
 * IRWB-117: the differential checks a run's certificate holds, depth first, as the outcome records them: the claim,
 * verdict and strength of each, and its tally's invariant and counts (the manager recorded these as contract
 * executions before the paired contracts were deleted).
 */
const records = certificate => {
  const out = [];
  const walk = e => {
    const t = e.detail;
    if (t && typeof t.agree === 'number')
      out.push({
        claim: `${e.claim}`,
        verdict: e.verdict,
        strength: e.strength,
        invariant: t.invariant,
        counts: [t.total, t.agree, t.disagree, t.inconclusive],
      });
    else for (const p of e.parts ?? []) walk(p);
  };
  walk(certificate.evidence);
  return out;
};

test("stepwise and fused give lowerToImage's image and pairs, and the same evidence", async () => {
  for (const id of SAMPLE) {
    const blocks = blocksOf(id);
    const chain = B.backendTerm({});
    const direct = B.lowerToImage(blocks);
    const stepwise = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'stepwise' });
    const fused = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'fused' });
    assert.equal(stepwise.status, 'accepted', id);
    assert.equal(fused.status, 'accepted', id);
    assert.equal(stepwise.result.artifact.revision, direct.image.revision, `${id}: stepwise image`);
    assert.equal(fused.result.artifact.revision, direct.image.revision, `${id}: fused image`);
    assert.deepEqual(
      sorted(stepwise.certificate.correspondence),
      sorted(direct.correspondence),
      `${id}: pairs`,
    );
    assert.deepEqual(sorted(fused.certificate.correspondence), sorted(stepwise.certificate.correspondence));
    for (const o of [stepwise, fused]) {
      const c = o.certificate;
      assert.deepEqual(core(c.evidence), { verdict: 'holds', strength: 'sampled' }, `${id}: evidence`);
      assert.deepEqual(c.relation, { kind: 'exact', observe: 'typed.run', anchor: 'input' });
      assert.equal(c.origin.revision, blocks.revision);
      assert.equal(c.result.revision, o.result.artifact.revision);
      assert.deepEqual(
        c.steps.map(s => [s.id, s.status]),
        [
          ['rv32.select', 'accepted'],
          ['rv32.coalesce', 'ineligible'],
          ['rv32.allocate', 'accepted'],
          ['rv32.encode', 'accepted'],
        ],
      );
      // selection is sampled (rv32.mach-agrees), the equations and the decoding are proved
      assert.deepEqual(
        c.evidence.parts.map(p => [p.claim, p.strength]),
        [
          ['rv32.select', 'sampled'],
          ['rv32.allocate', 'proved'],
          ['rv32.encode', 'proved'],
        ],
      );
      assert.equal(c.evidence.parts[0].parts[0].counts.unit, 'case');
    }
    assert.deepEqual(
      stepwise.certificate.evidence.parts.map(core),
      fused.certificate.evidence.parts.map(core),
    );
  }
});

test('question 3: the outcome records the same differential checks in both modes', async () => {
  for (const id of ['first-steps', 'regalloc-lab']) {
    const blocks = blocksOf(id);
    for (const endToEnd of [false, true]) {
      const today = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), endToEnd });
      const want = records(today.certificate);
      assert.ok(want.length >= 1 && want.every(r => r.verdict === 'holds' && r.strength === 'sampled'));
      // lowerImageStepped is the term stepwise: selection's check, then the end-to-end one, each claimed as the v6
      // contract it replaced, with its differential's tally
      assert.deepEqual(
        want.map(r => [r.claim, r.invariant]),
        [
          ['rv32.select', 'rv32.mach-agrees'],
          ...(endToEnd ? [['typed.lower-rv32', 'rv32.image-agrees']] : []),
        ],
      );
      for (const mode of ['stepwise', 'fused']) {
        const o = await run(B.backendTerm({ endToEnd }), blocks, { manager: new AnalysisManager(), mode });
        assert.deepEqual(records(o.certificate), want, `${id} ${mode} endToEnd=${endToEnd}`);
      }
    }
    // lowerImageValidated holds only its end-to-end check; fused holds it the same, beside selection's
    const validated = await B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager() });
    const fused = await run(B.backendTerm({ endToEnd: true }), blocks, {
      manager: new AnalysisManager(),
      mode: 'fused',
    });
    assert.deepEqual(records(fused.certificate).at(-1), records(validated.certificate).at(-1));
    assert.deepEqual(
      records(validated.certificate).map(r => r.claim),
      ['typed.lower-rv32'],
    );
  }
});

test("J1's check as byParts over blocks with firstDecided(symbolic, sampled)", async () => {
  let fallbacks = 0;
  for (const id of OPEN) {
    const blocks = blocksOf(id);
    const today = await B.lowerImageStepped(
      blocks,
      {},
      { manager: new AnalysisManager(), selection: 'symbolic' },
    );
    const facts = {
      liveness: livenessAnalysis.solveArtifact(blocks),
      ranges: rangesAnalysis.solveArtifact(blocks),
    };
    const candidate = today.steps[0].result.artifact;
    const v = B.symbolicSelection().run({ before: blocks, candidate, facts }).detail;
    const chain = B.backendTerm({ selection: 'symbolic' });
    const stepwise = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'stepwise' });
    const fused = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'fused' });
    assert.equal(stepwise.result.artifact.revision, today.image.revision, id);
    assert.equal(fused.result.artifact.revision, today.image.revision, id);
    for (const o of [stepwise, fused]) {
      const select = o.certificate.evidence.parts[0].parts[0];
      assert.equal(select.claim, 'rv32.select');
      assert.deepEqual(select.counts, { unit: 'block', holds: v.blocks, fails: 0, unknown: 0 }, id);
      assert.equal(select.strength, v.method === 'exact' ? 'proved' : 'sampled', id);
      // the blocks the decision procedure left open were decided by their function's sampled cases
      const open = select.parts.filter(p => p.parts.length === 2);
      assert.equal(open.length, v.inconclusive.length, id);
      assert.ok(open.every(p => p.strength === 'sampled' && p.counts?.unit === 'case'));
      fallbacks += open.length;
    }
    assert.deepEqual(core(fused.certificate.evidence), core(stepwise.certificate.evidence));
  }
  assert.ok(fallbacks > 0, 'the sample has at least one block the symbolic check leaves open');
});

test('each planted bug is rejected by the step that made it, in both modes', async () => {
  const src = source('regalloc-lab'),
    blocks = Program.fromProject(src).artifact();
  for (const plant of plants(B)) {
    if (plant.step === 'rv32.coalesce') continue; // regalloc-lab does not coalesce: the IRWB-105 test below
    for (const mode of ['stepwise', 'fused']) {
      const { hit, fns } = plant.fns();
      const manager = new AnalysisManager();
      const o = await run(
        B.backendTerm({ options: plant.options, fns, check: { inputs: src.meta?.inputs } }),
        blocks,
        {
          manager,
          mode,
        },
      );
      assert.ok(hit.at, plant.id);
      assert.equal(o.status, 'rejected', `${plant.id} ${mode}`);
      const rejected = o.certificate.steps.filter(s => s.status === 'rejected');
      assert.deepEqual(
        rejected.map(s => s.id),
        [plant.step],
        `${plant.id} ${mode}`,
      );
      assert.ok(rejected[0].evidence.reason, `${plant.id}: a reason`);
      assert.equal(o.evidence.verdict, 'fails');
      // IRWB-117: no step's check is a v6 contract any more, so the manager holds no execution to leave prepared
      // or accepted (the publication test below shows what each mode publishes)
      assert.deepEqual(manager.snapshot().executions, [], `${plant.id} ${mode}: no manager execution`);
    }
  }
});

test('with a store, stepwise publishes every stage and fused only the image', async () => {
  const blocks = blocksOf('first-steps');
  const program = blocks.value.program;
  const a = new IRStore(),
    b = new IRStore();
  const stepwise = await run(B.backendTerm({}), blocks, { manager: new AnalysisManager(), store: a });
  const fused = await run(B.backendTerm({}), blocks, {
    manager: new AnalysisManager(),
    store: b,
    mode: 'fused',
  });
  assert.equal(a.head(`img:${program}`).revision, stepwise.result.artifact.revision);
  assert.equal(b.head(`img:${program}`).revision, fused.result.artifact.revision);
  assert.equal(a.revisions(`mach:${program}:selected`).length, 1);
  assert.equal(a.revisions(`mach:${program}:physical`).length, 1);
  assert.equal(b.revisions(`mach:${program}:selected`).length, 0);
  assert.equal(b.revisions(`mach:${program}:physical`).length, 0);
});

// ------------------------------------------------------------------- IRWB-105 (lane 2B): the lowerings are the term
/** A project the plant strikes on: regalloc-lab does not coalesce, bytecode-vm does. */
const strikes = plant => (plant.step === 'rv32.coalesce' ? 'bytecode-vm' : 'regalloc-lab');
const refusal = (lower, blocks, options, opts) =>
  lower(blocks, options, { manager: new AnalysisManager(), ...opts }).then(
    () => null,
    e => e,
  );

test('IRWB-105: the coalescing plant is rejected in both modes', async () => {
  const plant = plants(B).find(p => p.step === 'rv32.coalesce');
  const src = source(strikes(plant)),
    blocks = Program.fromProject(src).artifact(),
    check = { inputs: src.meta?.inputs };
  for (const mode of ['stepwise', 'fused']) {
    const { hit, fns } = plant.fns();
    const o = await run(B.backendTerm({ options: plant.options, fns, check }), blocks, {
      manager: new AnalysisManager(),
      mode,
    });
    assert.ok(hit.at, 'the plant struck');
    assert.equal(o.status, 'rejected', mode);
    assert.deepEqual(
      o.certificate.steps.filter(s => s.status === 'rejected').map(s => s.id),
      ['rv32.coalesce'],
      mode,
    );
    assert.deepEqual(o.refused, { phase: 'ensures', id: 'rv32.equations' }, mode);
  }
  for (const lower of [B.lowerImageStepped, B.lowerImageValidated]) {
    const e = await refusal(lower, blocks, plant.options, { check, fns: plant.fns().fns });
    assert.ok(e instanceof B.StepRejected, `${lower.name}: ${e ? e.message : 'accepted'}`);
    assert.deepEqual([e.step, e.check], ['rv32.coalesce', 'rv32.equations'], lower.name);
  }
});

test('IRWB-105: StepRejected from both lowerings names the same step and traces to the same statements', async () => {
  for (const plant of plants(B)) {
    const src = source(strikes(plant)),
      blocks = Program.fromProject(src).artifact(),
      check = { inputs: src.meta?.inputs };
    const got = [];
    for (const lower of [B.lowerImageStepped, B.lowerImageValidated]) {
      const { hit, fns } = plant.fns();
      const e = await refusal(lower, blocks, plant.options, { check, fns });
      assert.ok(hit.at, `${plant.id}: the plant struck`);
      assert.ok(e instanceof B.StepRejected, `${plant.id} ${lower.name}: ${e ? e.message : 'accepted'}`);
      got.push(e);
    }
    const [a, b] = got;
    assert.deepEqual([a.step, b.step], [plant.step, plant.step], plant.id);
    assert.ok(a.traces.length > 0 && a.traces[0].entities.length > 0, `${plant.id}: traces to nothing`);
    assert.deepEqual(
      b.traces.map(t => t.statements),
      a.traces.map(t => t.statements),
      `${plant.id}: the same statements`,
    );
    assert.deepEqual(
      b.traces.map(t => t.entities),
      a.traces.map(t => t.entities),
      `${plant.id}: the same entities`,
    );
  }
});

test("IRWB-105: lowerImageValidated's certificate lists J1's range-fact premises and the validators'", async () => {
  const S = await import('../../dist/typed/backend/steps.js');
  const src = source('div-checks'),
    blocks = Program.fromProject(src).artifact(),
    check = { inputs: src.meta?.inputs };
  const validated = await B.lowerImageValidated(
    blocks,
    {},
    { manager: new AnalysisManager(), check, selection: 'symbolic' },
  );
  const premises = validated.certificate.evidence.premises;
  assert.ok(
    premises.some(p => p.startsWith('fact:ranges(')),
    'a range fact selection used',
  );
  for (const p of [...S.EQUATIONS_PREMISES, ...S.DECODES_PREMISES]) assert.ok(premises.includes(p), p);
  // the stepped lowering, with the same checks, certifies the same premises
  const stepped = await B.lowerImageStepped(
    blocks,
    {},
    { manager: new AnalysisManager(), check, selection: 'symbolic', endToEnd: true },
  );
  assert.deepEqual([...stepped.certificate.evidence.premises].sort(), [...premises].sort());
});

test('validated backend uses the stronger evidence for exact typed.run on first-steps', async () => {
  const src = source('first-steps');
  const blocks = Program.fromProject(src).artifact();
  for (const [selection, stepStrength, strength] of [
    [undefined, 'declared', 'sampled'],
    ['symbolic', 'proved', 'proved'],
  ]) {
    const validated = await B.lowerImageValidated(
      blocks,
      {},
      {
        manager: new AnalysisManager(),
        check: { inputs: src.meta?.inputs },
        selection,
      },
    );
    const { evidence, relation } = validated.certificate;
    assert.deepEqual(core(evidence), { verdict: 'holds', strength });
    assert.deepEqual(relation, { kind: 'exact', observe: 'typed.run', anchor: 'input' });
    assert.deepEqual(
      evidence.parts.map(p => [p.claim, p.verdict, p.strength]),
      [
        ['steps', 'holds', stepStrength],
        ['spanning', 'holds', 'sampled'],
      ],
    );
  }
});
