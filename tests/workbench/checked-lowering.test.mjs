// IRWB-070 (F43): the checked lowering on the default paths that produce RV32 images for use.
//   - `checkedImage` (src/workbench/checked.ts) is `lowerImageChecked` with its verdict: accepted, with the
//     sampled evidence of rv32.image-agrees and the very image `lowerToImage` makes;
//   - on each path switched to it, a planted wrong image (one spill reload dropped, as in IRWB-061's
//     tests/typed/lowering.test.mjs) is rejected and reported to the caller: the workbench's images
//     (`p.compile()`), `tools/reference-check.mjs --o2` and `tools/candela-render.mjs --engine image`;
//   - the Candela project's images stay pending in the workbench, and say why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { W, makeWb } from './helpers.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

const { run, step } = await import('../../dist/framework/strategy/index.js');
/**
 * One step of `t` without the chain's certificate: what the deleted `applyOutcome` gave (IRWB-121, 5P-2).
 */
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = await run(step(t, { also: ensures, outputId, params }), input, {
    ...ctx,
    params,
  });
  return outcome;
};
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const B = await import('../../dist/typed/backend/index.js');
const { checkedImage, verdictFor } = await import('../../dist/workbench/checked.js');

const program = id => Program.fromProject(projectSource(id, projectFiles(id)));

/** A copy of the image with one instruction replaced by a nop (lowering.test.mjs's `nopAt`). */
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
/**
 * `lowerImageChecked` with a backend bug planted: the first instruction `pick` chooses (by default the first
 * spill reload) becomes a nop. Same signature (IRWB-092-B: the checked lowering answers the application's
 * `Outcome`), same transformation and check (`imageLowering(check, 'needs')`), only `prepare`'s output changed.
 */
let plantedFn = null; // the function whose instruction was dropped last
const plantedAt =
  (pick = m => m.why === 'spill reload') =>
  async (blocks, options, { manager, check, id }) => {
    const t = B.imageLowering(check, 'needs');
    const bad = {
      ...t,
      prepare: ctx => {
        const r = t.prepare(ctx);
        const index = r.output.insns.findIndex(pick);
        assert.ok(index >= 0, 'the image has an instruction to drop');
        plantedFn = r.output.insns[index].fn;
        return { ...r, output: nopAt(r.output, index) };
      },
    };
    return outcomeOf(bad, blocks, { manager, params: { options }, outputId: id });
  };
const planted = plantedAt();
const SPILLS = { registers: 1 }; // pressure spills with one register (lowering.test.mjs)

test("checkedImage: the accepted image is lowerToImage's, with sampled evidence of rv32.image-agrees", async () => {
  const p = program('pressure');
  await p.pipeline('O2');
  const { lowered, verdict } = await checkedImage(p.head, {}, { check: { inputs: p.inputs } });
  assert.equal(verdict.status, 'accepted');
  assert.equal(verdict.check, 'rv32.image-agrees');
  assert.equal(verdict.strength, 'sampled');
  assert.equal(verdict.total, 40 * p.head.value.fnOrder.length);
  assert.equal(verdict.agree + verdict.inconclusive, verdict.total);
  assert.equal(lowered.image.revision, B.lowerToImage(p.head).image.revision);
  assert.equal(verdict.image, lowered.image.revision);
  // a wrong image is rejected with its counterexamples, and no lowering is returned
  const bad = await checkedImage(p.head, SPILLS, { check: { inputs: p.inputs }, lower: planted });
  assert.equal(bad.lowered, null);
  assert.equal(bad.verdict.status, 'rejected');
  assert.ok(bad.verdict.disagree > 0);
  assert.match(bad.verdict.counterexamples[0].reason, /expected .*, got /);
  // bad options are an error of the lowering, thrown as lowerToImage throws it
  await assert.rejects(checkedImage(p.head, { registers: 0 }), /registers/);
});

test('verdictFor: an image the caller holds is accepted only if the checked lowering makes that very image', async () => {
  const art = program('pressure').artifact();
  const image = B.lowerToImage(art, SPILLS, { id: 'img:held' }).image;
  const ok = await verdictFor(art, image, SPILLS);
  assert.equal(ok.status, 'accepted');
  assert.equal(ok.image, image.revision);
  // the held image is not what the (correct) checked lowering makes
  const other = await verdictFor(art, B.lowerToImage(art).image, SPILLS);
  assert.equal(other.status, 'rejected');
  assert.match(other.reason, /the checked lowering produced image/);
  // the check cannot run: an error, not a throw
  const broken = await verdictFor(art, image, { registers: 0 });
  assert.equal(broken.status, 'error');
  assert.equal(broken.strength, 'declared');
  assert.match(broken.reason, /registers/);
});

test("the workbench checks every image it makes, once, off the caller's turn; a planted wrong image is rejected", async () => {
  const good = new W.WbProgram(program('pressure'));
  const img = good.compile(SPILLS);
  assert.equal(img.verdict, null, 'the check has not run when compile returns');
  const v = await img.checked;
  assert.equal(v.status, 'accepted');
  assert.equal(v.image, img.artifact.revision);
  assert.equal(img.verdict, v);
  assert.equal(good.compile(SPILLS), img, 'a cached image is checked once');

  const bad = new W.WbProgram(program('pressure'), { lower: planted });
  const wrong = bad.compile(SPILLS);
  const r = await wrong.checked;
  assert.equal(r.status, 'rejected');
  assert.ok(r.disagree > 0);
  assert.ok(
    r.counterexamples.some(c => c.case.fn === plantedFn),
    `${plantedFn}: ${JSON.stringify(r)}`,
  );
  assert.match(r.reason, /expected .*, got /);
});

test('through the wb layer: the image handle reports its verdict, and the imageCheck event announces it', async () => {
  const { wb } = makeWb();
  wb.projects.open('blend');
  const seen = [];
  wb.on('imageCheck', e => seen.push(e));
  const p = wb.current;
  const img = p.compile();
  assert.equal(img.verdict.status, 'checking');
  const v = await img.checked();
  assert.equal(v.status, 'accepted');
  assert.equal(img.verdict.status, 'accepted');
  assert.equal(p.images().find(x => x.id === img.id).check, 'accepted');
  assert.deepEqual(
    seen.map(e => [e.program, e.image, e.check.status]),
    [['blend', img.id, 'accepted']],
  );
  // in a script's context the verdict is a value (the check is an async operation that replays)
  const inCtx = await wb.sync(({ p }) => p.compile().checked().status);
  assert.equal(inCtx, 'accepted');
});

test('tools/reference-check.mjs --o2 reports a planted wrong image as a disagreeing function', async () => {
  const { referenceCheck } = await import('../../tools/reference-check.mjs');
  const ok = await referenceCheck({ ids: ['lz-roundtrip'], o2: true });
  assert.deepEqual(ok.bad, []);
  assert.equal(ok.totals.functions, 4);
  assert.equal(ok.totals.decided + ok.totals.inconclusive, 400);
  assert.equal(ok.totals.agree, ok.totals.decided);
  const bad = await referenceCheck({ ids: ['lz-roundtrip'], o2: true, lower: planted });
  assert.ok(bad.bad.length > 0);
  assert.ok(bad.totals.agree < bad.totals.decided);
  assert.match(bad.bad[0], /^lz-roundtrip\.\w+: .*expected .*, got /);
});

test('tools/candela-render.mjs --engine image checks the image before rendering, and refuses a wrong one', async () => {
  const { engineFor } = await import('../../tools/candela-render.mjs');
  // a small program saved as candela-o2.mjs --save writes a head (the tool's --head). The tool checks with
  // candelaInputs, which leave pressure's scalar parameters to the default generation; its first mul is dropped.
  const dir = mkdtempSync(join(tmpdir(), 'irwb-070-')),
    head = join(dir, 'head.json');
  try {
    writeFileSync(head, JSON.stringify(program('pressure').artifact().value));
    const engine = await engineFor('image', { head });
    assert.equal(engine.check.status, 'accepted');
    assert.equal(engine.check.strength, 'sampled');
    const unchecked = await engineFor('image', { head, unchecked: true });
    assert.equal(unchecked.check.status, 'pending');
    await assert.rejects(
      engineFor('image', { head, lower: plantedAt(m => m.op === 'mul') }),
      // IRWB-117: the case is the check's own record, in `describeCase`'s key order; the manager's record of the
      // v6 contract had it in canonical (sorted) order
      e =>
        /rv32\.image-agrees rejected the image: \{.*"fn":"mixer".*expected .*, got /.test(e.message) &&
        /rejected the image: \{[^}]*"args":/.test(e.message),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the Candela project leaves its images' check pending in the workbench, and says why", async () => {
  const candela = W.candelaProject({ commit: '0'.repeat(40), sources: [], files: {}, scenes: '' });
  const meta = JSON.parse(candela.files['project.json']);
  assert.equal(meta.imageCheck.pending.join(' '), W.CANDELA_CHECK_PENDING);
  assert.match(W.CANDELA_CHECK_PENDING, /about a minute/);
  // a project that declares it (Candela itself takes a minute to ingest): its images' check is pending, with
  // the project's reason, and no check runs
  const { wb } = makeWb();
  const files = projectFiles('first-steps');
  const own = JSON.parse(files['project.json']);
  wb._projects.addBuiltin({
    id: 'slow-steps',
    files: {
      ...files,
      'project.json': JSON.stringify({ ...own, imageCheck: { pending: ['too slow', 'to check here'] } }),
    },
  });
  wb.projects.open('slow-steps');
  const img = wb.current.compile();
  assert.deepEqual(await img.checked(), {
    status: 'pending',
    check: 'rv32.image-agrees',
    reason: 'too slow to check here',
  });
  // the engine Candela's view runs says the same of this compiler's own image
  const engine = W.imageEngine(program('first-steps').artifact(), 'own');
  assert.deepEqual(engine.check, {
    status: 'pending',
    check: 'rv32.image-agrees',
    reason: W.CANDELA_CHECK_PENDING,
  });
});
