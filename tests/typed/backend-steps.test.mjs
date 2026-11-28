// IRWB-071-A: the RV32 backend as four checked steps on the machine IR rv32.mach (src/typed/backend/steps.ts).
//   - the steps are cross-IR transformations; selection reads liveness and ranges only through its needs;
//   - on the whole corpus, at r0 and after O2, the stepwise image is lowerToImage's (same revision) and the composed
//     correspondence relates the same typed.blocks entities to the same instructions as imageCorrespondence;
//   - with every check, the steps accept the backend's own output and record their assurance;
//   - the equation validator (validate.ts) rejects each planted allocation and coalescing bug at its step and names
//     the instruction, traced to its statement; a planted selection bug is rejected by the select step's sampled check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { IRStore } = await import('../../dist/framework/ir/index.js');
const { isCross } = await import('../../dist/framework/passes/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const B = await import('../../dist/typed/backend/index.js');
const S = await import('../../dist/typed/backend/steps.js');
const { validateAssignment } = await import('../../dist/typed/backend/validate.js');
const { PLANTS } = await import('./backend-steps-plants.mjs');

const program = id => Program.fromProject(projectSource(id, projectFiles(id)));
/** A correspondence as a relation: each source entity's targets, and the targets no source reaches. */
const relation = c => {
  const to = new Map(c.sourceEntities.map(s => [s, new Set()])),
    reached = new Set();
  for (const e of c.entries)
    for (const f of e.from)
      for (const t of e.to) {
        to.get(f).add(t);
        reached.add(t);
      }
  return JSON.stringify({
    pairs: [...to].map(([s, ts]) => [s, [...ts].sort()]),
    orphans: c.targetEntities.filter(t => !reached.has(t)),
  });
};

test('the four steps are cross-IR transformations; selection needs liveness and ranges', () => {
  const steps = [
    S.selectTransformation(),
    S.coalesceTransformation(),
    S.allocateTransformation(),
    S.encodeTransformation(),
  ];
  assert.deepEqual(
    steps.map(t => [t.id, isCross(t), t.from.ir.id, t.to.ir.id]),
    [
      ['typed.select', true, 'typed.blocks', 'rv32.mach'],
      ['typed.coalesce', true, 'rv32.mach', 'rv32.mach'],
      ['typed.allocate', true, 'rv32.mach', 'rv32.mach'],
      ['typed.encode', true, 'rv32.mach', 'rv32.image'],
    ],
  );
  assert.deepEqual(Object.keys(steps[0].needs), ['liveness', 'ranges']);
  assert.ok(steps.slice(1).every(t => Object.keys(t.needs).length === 0));
  assert.deepEqual(
    steps.map(t => t.obligations.ensures.map(e => e.id)),
    [
      ['rv32.mach-agrees'],
      ['rv32.assignment-valid'],
      ['rv32.assignment-valid'],
      ['rv32.encoding-faithful', 'rv32.image-agrees'],
    ],
  );
});

test("on the whole corpus, at r0 and after O2, the stepwise image and correspondence are lowerToImage's", async () => {
  let n = 0;
  for (const id of projectIds()) {
    const p = program(id);
    const arts = [p.artifact()];
    await p.pipeline('O2');
    arts.push(p.artifact());
    for (const art of arts) {
      const want = B.lowerToImage(art);
      const got = await S.lowerImageInSteps(art, {}, { manager: new AnalysisManager(), pending: true });
      assert.equal(got.image.revision, want.image.revision, id);
      assert.equal(got.image.id, want.image.id, id);
      assert.equal(relation(got.correspondence), relation(want.correspondence), id);
      assert.deepEqual(
        got.steps.map(s => s.step),
        ['typed.select', 'typed.allocate', 'typed.encode'],
      );
      n++;
    }
  }
  assert.ok(n >= 100, `${n} lowerings compared`);
});

test('under the IRWB-003 options and small register budgets the stepwise image is the same', async () => {
  for (const id of ['gcd', 'pressure', 'sha-chacha', 'f32-dsp', 'calls'])
    for (const options of [
      { registers: 1 },
      { coalesce: true },
      { chains: true, coalesce: true, homes: true },
    ]) {
      const art = program(id).artifact();
      const got = await S.lowerImageInSteps(art, options, { manager: new AnalysisManager(), pending: true });
      assert.equal(
        got.image.revision,
        B.lowerToImage(art, options).image.revision,
        `${id} ${JSON.stringify(options)}`,
      );
    }
});

test("with every check, the steps accept the backend's output, publish it and record their assurance", async () => {
  const art = program('pressure').artifact();
  const manager = new AnalysisManager(),
    store = new IRStore();
  store.retain(art);
  const got = await S.lowerImageInSteps(art, { registers: 2 }, { manager, store, check: { count: 20 } });
  assert.equal(got.image.revision, B.lowerToImage(art, { registers: 2 }).image.revision);
  assert.equal(store.head(got.image.id).revision, got.image.revision);
  const ensures = Object.fromEntries(
    got.steps.map(s => [s.step, s.result.obligations.find(o => o.phase === 'ensures')]),
  );
  assert.equal(ensures['typed.select'].evidence.assurance, 'checked-sampled');
  assert.equal(ensures['typed.allocate'].evidence.method, 'exact');
  assert.equal(ensures['typed.allocate'].evidence.validator, 'rideau-leroy');
  const encodeChecks = got.steps.at(-1).result.obligations.filter(o => o.phase === 'ensures');
  assert.deepEqual(
    encodeChecks.map(o => o.id),
    ['rv32.encoding-faithful', 'rv32.image-agrees'],
  );
  assert.equal(encodeChecks[0].evidence.method, 'exact');
  assert.equal(encodeChecks[1].evidence.assurance, 'checked-sampled');
  // the coalesce step runs when a function's variant choice coalesces
  const co = await S.lowerImageInSteps(
    program('gcd').artifact(),
    { coalesce: true },
    { manager, check: { count: 10 } },
  );
  assert.deepEqual(
    co.steps.map(s => s.step),
    ['typed.select', 'typed.coalesce', 'typed.allocate', 'typed.encode'],
  );
});

test('the equation validator accepts every function of the corpus at O2 under several allocations', async () => {
  for (const id of ['bytecode-vm', 'f32-dsp', 'lz-roundtrip', 'records', 'regex-nfa']) {
    const p = program(id);
    await p.pipeline('O2');
    for (const options of [{}, { registers: 1 }, { registers: 3, order: 'callee' }, { coalesce: true }]) {
      const r = await S.lowerImageInSteps(p.artifact(), options, {
        manager: new AnalysisManager(),
        pending: true,
      });
      r.steps.forEach((s, k) => {
        if (s.step !== 'typed.coalesce' && s.step !== 'typed.allocate') return;
        const before = r.steps[k - 1].result.artifact.value,
          after = s.result.artifact.value;
        for (const name of after.fnOrder) {
          const a = before.fns[name];
          const v = validateAssignment(a.code, after.fns[name].code, after.stage, {
            slotBase: 4 * a.outgoing + a.arrays,
          });
          assert.ok(v.ok, `${id} ${JSON.stringify(options)} ${s.step} ${name}: ${v.failure?.why}`);
        }
      });
    }
  }
});

test('the reference allocation of the select step is itself a valid assignment', async () => {
  const art = program('sha-chacha').artifact();
  const r = await S.lowerImageInSteps(art, {}, { manager: new AnalysisManager(), pending: true });
  const { verdicts } = S.referenceImage(r.steps[0].result.artifact.value);
  assert.ok(Object.values(verdicts).every(v => v.ok));
});

for (const p of PLANTS)
  test(`planted: ${p.bug} -> rejected by ${p.step}`, async () => {
    const art = program(p.project).artifact(),
      st = storeOf(art.value);
    const manager = new AnalysisManager(),
      store = new IRStore();
    store.retain(art);
    // the bug is real: today's end-to-end check on the image the planted steps make rejects it
    const pending = await S.lowerImageInSteps(art, p.options, { manager, plant: p.plant, pending: true });
    const endToEnd = await manager.checkInvariant(B.imageAgrees(), { program: art, image: pending.image });
    assert.equal(endToEnd.ok, false, 'the planted image disagrees with the evaluator');
    // and the step that made it rejects it, before anything later runs
    const rejected = await S.lowerImageInSteps(art, p.options, { manager, store, plant: p.plant }).then(
      () => null,
      e => e,
    );
    assert.ok(rejected instanceof S.StepRejected, String(rejected));
    assert.equal(rejected.step, p.step);
    assert.equal(store.revisions(`img:${art.value.program}`).length, 0, 'no image published');
    if (p.step === 'typed.select') {
      assert.match(rejected.reason, /rv32\.mach-agrees: \d+\/\d+ sampled cases disagree/);
      return;
    }
    // the exact validators (equations, decoding) name the instruction that needs the lost value, or the word that
    // reads wrong, and it traces to a statement
    assert.equal(rejected.evidence.method, 'exact');
    const point = rejected.trace.neededBy ?? rejected.trace.at;
    assert.match(point.entity, p.step === 'typed.encode' ? /^insn:/ : /^mi:/);
    assert.ok(
      point.statements.length > 0 && point.statements.every(s => st.has(s) && s.startsWith('s:')),
      JSON.stringify(point),
    );
    // the trace through the correspondences agrees with the instruction's own covers
    const { rejection } = rejected.evidence;
    const covers = (rejection.neededBy ?? rejection.at).covers.filter(c => c.startsWith('s:'));
    assert.deepEqual([...point.statements].sort(), [...new Set(covers)].sort());
  });
