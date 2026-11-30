// IRWB-061 (IRWB-039 phase 4, item 4.2): the Typed lowering as a transformation, `typed.lower-rv32`.
//   - on every corpus project, at r0 and after O2, the transformation's image and correspondence are those of the
//     direct construction (`compileImage`, `createIRArtifact`, `imageCorrespondence`), and `lowerToImage` is that
//     transformation applied with its check pending;
//   - the correspondence composes with the passes' (r0 -> rN -> image) and traces a source entity to instructions;
//   - a planted backend bug (one spill reload dropped) is rejected by `ensures` (`rv32.image-agrees`), with the
//     failing function in the evidence, and nothing is published; the unplanted image is accepted and published;
//   - each IR type's entities are in its adapter's projection, for the lowering and for selection (IRWB-117: what
//     the dropped `covers` requirements still checked).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { canonical } = await import('../../dist/framework/core/data.js');
const { AnalysisManager, describeDefinition } = await import(
  '../../dist/framework/contracts/index.js'
);
const { composeCorrespondence, createIRArtifact, IRStore, openIR, traceEntity } = await import(
  '../../dist/framework/ir/index.js'
);
const { tallyOf } = await import('../../dist/framework/check/index.js');
const { applyTransformation, applyTransformationSync, isCross, PassError } = await import(
  '../../dist/framework/passes/index.js'
);
const { projectSource } = await import('../../dist/typed/project.js');
const { BlocksIR, blocksAdapter } = await import('../../dist/typed/ir.js');
const { Program } = await import('../../dist/typed/program.js');
const B = await import('../../dist/typed/backend/index.js');

const program = id => Program.fromProject(projectSource(id, projectFiles(id)));
/** Today's lowering, built directly: the oracle the transformation's output is compared with. */
const direct = (art, options) => {
  const image = createIRArtifact(B.imageAdapter, `img:${art.value.program}`, B.compileImage(art, options));
  return { image, correspondence: B.imageCorrespondence(art, image) };
};
const PENDING = { pending: { reason: 'test' } };

test('typed.lower-rv32 is a cross-IR transformation with rv32.image-agrees as its ensures', () => {
  const t = B.imageLowering();
  assert.equal(isCross(t), true);
  assert.equal(t.id, 'typed.lower-rv32');
  assert.equal(t.relation, 'exact');
  assert.deepEqual([t.from.ir.id, t.to.ir.id], ['typed.blocks', 'rv32.image']);
  // IRWB-117: the one obligation is the differential check of `rv32.image-agrees`, claimed as `typed.lower-rv32`
  // (the id of the v6 contract it replaced)
  const [contract] = t.obligations.ensures;
  assert.equal(t.obligations.ensures.length, 1);
  assert.deepEqual([contract.id, contract.invariant.id], ['typed.lower-rv32', 'rv32.image-agrees']);
  // IRWB-112-B deleted the definition memo maps, so a factory builds its definition on every call. What a memo
  // used to witness (old object, equal parameters) is now the definition's content: an equal version and an equal
  // descriptor of the differential, which is what the registry compares before it accepts a second construction.
  const again = B.loweringContract();
  assert.notEqual(contract, again, 'each call builds its own check');
  assert.equal(contract.version, again.version);
  assert.equal(
    canonical(describeDefinition(contract.invariant)),
    canonical(describeDefinition(again.invariant)),
  );
  const check = contract.invariant;
  assert.notEqual(check, B.imageAgrees());
  assert.equal(check.version, B.imageAgrees().version);
  assert.deepEqual(Object.keys(B.imageLowering(undefined, 'needs').needs), ['liveness', 'ranges']);
  assert.deepEqual(Object.keys(t.needs), []);
  assert.equal(B.imageLowering().version, t.version); // both are '1'; the facts mode is in `needs`
  assert.equal(canonical(describeDefinition(B.imageLowering())), canonical(describeDefinition(t)));
  assert.notEqual(B.loweringContract({ count: 3 }).version, contract.version);
  assert.notEqual(
    canonical(describeDefinition(B.imageLowering(undefined, 'needs'))),
    canonical(describeDefinition(t)),
  );
});

test('on the whole corpus, at r0 and after O2, the image and the correspondence equal the direct construction', async () => {
  let n = 0;
  for (const id of projectIds()) {
    const p = program(id);
    const arts = [p.artifact()];
    await p.pipeline('O2');
    arts.push(p.artifact());
    for (const art of arts) {
      const want = direct(art);
      const result = applyTransformationSync(B.imageLowering(), art, PENDING);
      assert.equal(result.artifact.revision, want.image.revision, id);
      assert.equal(result.artifact.id, want.image.id, id);
      assert.equal(canonical(result.correspondence), canonical(want.correspondence), id);
      // lowerToImage is that application
      const lowered = B.lowerToImage(art);
      assert.equal(lowered.image.revision, want.image.revision, id);
      assert.equal(canonical(lowered.correspondence), canonical(want.correspondence), id);
      assert.equal(result.pending, 'test');
      assert.deepEqual(
        result.obligations.map(o => [o.id, o.check.reason]),
        [['typed.lower-rv32', 'owed: test']],
      );
      n++;
    }
  }
  assert.ok(n >= 100, `${n} lowerings compared`);
});

test('backend options, facts and the image id pass through lowerToImage unchanged', () => {
  const art = program('pressure').artifact();
  for (const options of [{ registers: 1 }, { coalesce: true }, { useRanges: false }]) {
    const want = direct(art, options);
    const got = B.lowerToImage(art, options);
    assert.equal(got.image.revision, want.image.revision);
    assert.equal(canonical(got.correspondence), canonical(want.correspondence));
  }
  assert.equal(B.lowerToImage(art, {}, { id: 'img:elsewhere' }).image.id, 'img:elsewhere');
  assert.throws(() => B.lowerToImage(art, { registers: 0 }), /registers/);
});

test('the correspondence composes with the passes: r0 through O2 into the image', async () => {
  const p = program('pressure');
  await p.pipeline('O2');
  const passes = p.revisions.slice(1).map(r => r.correspondence);
  assert.ok(passes.length > 0 && passes.every(Boolean));
  const { image, correspondence } = B.lowerToImage(p.head);
  const whole = [...passes, correspondence].reduce((a, b) => composeCorrespondence(a, b));
  assert.deepEqual(whole.from, { artifact: p.origin.id, revision: p.origin.revision });
  assert.deepEqual(whole.to, { artifact: image.id, revision: image.revision });
  // the same chain with today's image correspondence is the same relation
  const today = [...passes, B.imageCorrespondence(p.head, image)].reduce((a, b) =>
    composeCorrespondence(a, b),
  );
  assert.equal(canonical(whole), canonical(today));
  // some r0 entity is traced through every revision to instructions of the image
  const insns = new Set(image.value.insns.map(m => m.id));
  const source = whole.entries.find(e => e.from.length && e.to.some(id => insns.has(id))).from[0];
  const trace = traceEntity({ artifact: p.origin.id, revision: p.origin.revision, entity: source }, [
    ...passes,
    correspondence,
  ]);
  const reached = trace.steps.at(-1).after.map(r => r.entity);
  assert.ok(reached.length > 0 && reached.every(id => insns.has(id) || id.startsWith('fn:')));
});

/** A copy of the image with one instruction replaced by a nop: the record stays self-consistent (validateImage). */
const nopAt = (image, index) => {
  const code = B.fromBase64(image.code),
    NOP = 0x00000013,
    m = image.insns[index];
  new DataView(code.buffer, code.byteOffset, code.byteLength).setUint32(m.offset, NOP, true);
  const text = B.decode(NOP, m.offset).text;
  const insns = image.insns.map((x, i) =>
    i === index ? { ...x, op: 'addi', word: NOP, text, sym: text, why: 'planted' } : x,
  );
  return { ...image, code: B.toBase64(code), insns };
};

test('a planted wrong image (one spill reload dropped) is rejected by the lowering through its ensures', async () => {
  const art = program('pressure').artifact();
  const options = { registers: 1 }; // a small register budget spills
  const t = B.imageLowering({ count: 20 }, 'needs');
  // the unplanted lowering is accepted, published in the image's own lineage, with sampled evidence
  const manager = new AnalysisManager(),
    store = new IRStore();
  store.retain(art);
  const good = await B.lowerImageChecked(art, options, { manager, store, check: { count: 20 } });
  assert.equal(good.image.revision, direct(art, options).image.revision);
  assert.equal(store.head(good.image.id).revision, good.image.revision);
  assert.equal(store.head(art.id).revision, art.revision);
  // IRWB-117: the outcome records the check (the manager keeps no execution of it any more)
  const agreed = good.result.obligations.find(o => o.phase === 'ensures');
  assert.equal(agreed.id, 'typed.lower-rv32');
  assert.equal(agreed.check.verdict, 'holds');
  assert.equal(tallyOf(agreed.check).invariant, 'rv32.image-agrees');
  assert.equal(tallyOf(good.result.evidence).strength, 'sampled');
  assert.deepEqual(manager.snapshot().executions, []);
  assert.equal(good.result.pending, undefined);
  // the facts were computed through the manager (declared needs)
  assert.ok(manager.snapshot().analyses.some(a => /liveness/.test(a.analysis.id)));

  // the planted bug: the first spill reload of the image becomes a nop
  const index = good.image.value.insns.findIndex(m => m.why === 'spill reload');
  assert.ok(index >= 0);
  const fn = good.image.value.insns[index].fn;
  const planted = {
    ...t,
    prepare: ctx => {
      const r = t.prepare(ctx);
      return { ...r, output: nopAt(r.output, index) };
    },
  };
  const m2 = new AnalysisManager(),
    s2 = new IRStore();
  s2.retain(art);
  let error;
  await applyTransformation(planted, art, { manager: m2, store: s2, params: { options } }).catch(
    e => (error = e),
  );
  assert.ok(error instanceof PassError, String(error));
  assert.equal(error.code, 'contractRejected');
  // IRWB-117: the refusal's message is the check's reason (a disagreeing case), not the manager's; its evidence is
  // the tally, and there is no `ContractError` cause
  assert.match(error.message, /sampled cases disagree/);
  // nothing was published
  assert.deepEqual(s2.revisions(good.image.id), []);
  const evidence = error.evidence;
  assert.equal(evidence.invariant, 'rv32.image-agrees');
  assert.ok(evidence.disagree > 0);
  // the failing function is in the evidence
  assert.ok(
    evidence.counterexamples.some(c => c.case.fn === fn),
    `${fn} among ${evidence.counterexamples.map(c => c.case.fn)}`,
  );
  assert.match(evidence.counterexamples[0].reason, /expected .*, got /);
  // the same planted image passes when its check is left pending: the record says so
  const owed = applyTransformationSync(planted, art, { manager: m2, params: { options }, ...PENDING });
  assert.equal(owed.obligations[0].check.reason, 'owed: ' + PENDING.pending.reason);
});

test('IRWB-112-B: definitions built twice with equal parameters are accepted by one manager', async () => {
  // Before this lane each factory kept a module-level Map so that a second call returned the first object, which is
  // the only thing the registry's old identity rule accepted. The maps are gone: the second call builds a new
  // definition, and the registry accepts it because its descriptor equals the first's. A redefinition error here
  // means a memo came back, or a factory's version stopped naming the values its closures capture.
  const P = await import('../../dist/typed/passes.js');
  const p = program('blend'),
    art = p.artifact(),
    manager = new AnalysisManager();
  const params = { inputs: p.inputs, count: 4 },
    ports = { input: art, origin: art },
    outputs = { output: art };

  // IRWB-117: the factories build checks now; the definitions the registry sees are their differentials
  const contracts = [P.optimizationContract(params), P.optimizationContract(params)];
  assert.notEqual(contracts[0], contracts[1], 'each call builds its own check');
  assert.notEqual(contracts[0].invariant, contracts[1].invariant, 'and its own differential');
  for (const contract of contracts) {
    assert.equal(contract.id, 'typed.optimization');
    const r = await manager.checkInvariant(contract.invariant, { origin: art, candidate: art });
    assert.ok(r.ok, 'both differentials checked on the one manager');
  }

  const check = { count: 4 };
  const lowering = B.loweringContract(check);
  const a = await B.lowerImageChecked(art, {}, { manager, check }),
    b = await B.lowerImageChecked(art, {}, { manager, check });
  assert.equal(a.image.revision, b.image.revision);
  assert.equal(a.image.revision, direct(art).image.revision);
  for (const r of [a, b]) assert.equal(r.result.obligations[0].check.verdict, 'holds');
  for (const r of [
    await manager.checkInvariant(lowering.invariant, { program: art, image: a.image }),
    await manager.checkInvariant(B.loweringContract(check).invariant, { program: art, image: b.image }),
  ])
    assert.ok(r.ok, "both lowerings' differentials checked on the one manager");
});

// IRWB-117: what the dropped `covers` requirements (`typed.lower-rv32`: program -> image; `rv32.select`: program ->
// mach) could still check with substance in the manager's correspondence validation: every entity an IR type
// declares is one its adapter projects. None of the three Typed IR types declares an entity list, and the
// validation skips a type without one (`correspondenceFailure`, ir/correspondence.ts), so on Typed the requirement
// checked no entity at all. The test pins that, and checks the projection for any type that declares entities, so
// it becomes a real check when one does.
test("each IR type's entities are in its adapter's projection: typed.blocks -> rv32.image and -> rv32.mach", async () => {
  const types = [BlocksIR, B.MachIR, B.ImageIR];
  assert.deepEqual(
    types.map(t => [t.id, typeof t.entities]),
    [
      ['typed.blocks', 'undefined'],
      ['rv32.mach', 'undefined'],
      ['rv32.image', 'undefined'],
    ],
  );
  const projected = (artifact, adapter) =>
    new Set(
      openIR(artifact, adapter)
        .graph()
        .entities.map(e => e.id),
    );
  for (const id of ['first-steps', 'regalloc-lab', 'f32-dsp']) {
    const art = program(id).artifact();
    // the stages of the stepped lowering, every step pending: the mach code selection made, and the image
    const stepped = await B.lowerImageStepped(art, {}, { manager: new AnalysisManager(), validate: false });
    const mach = stepped.steps.find(s => s.id === 'rv32.select').result.artifact;
    for (const [type, artifact, adapter] of [
      [BlocksIR, art, blocksAdapter],
      [B.MachIR, mach, B.machAdapter],
      [B.ImageIR, stepped.image, B.imageAdapter],
    ]) {
      const projection = projected(artifact, adapter);
      assert.ok(projection.size > 0, `${id}: ${type.id}'s adapter projects entities`);
      const missing = (type.entities?.(artifact.value) ?? []).filter(e => !projection.has(e));
      assert.deepEqual(missing, [], `${id}: ${type.id} entities outside the adapter's projection`);
    }
  }
});
