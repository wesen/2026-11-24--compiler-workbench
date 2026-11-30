// IRWB-071-B: the RV32 backend as checked steps on a machine IR (src/typed/backend/steps.ts).
//   - on every corpus project at r0, and on a sample after O2, `lowerImageStepped` (select, allocate, encode, each
//     with its check on) gives the image of `compileImage`, and its composed correspondence relates the same
//     entities as `imageCorrespondence`;
//   - under the IRWB-003 options the coalescing step runs, is accepted, and the image is still `compileImage`'s;
//   - the machine interpreter agrees with the emulator on the physical stage (it runs the code allocation made);
//   - each planted bug (backend-steps-plants.mjs) is rejected by the check of the step that made it, never by a
//     later one, and the rejection names an instruction that traces to a source statement;
//   - `lowerImageValidated`: the same step functions and validators in one transformation, no stages published;
//   - the equation validator alone, on hand-written code: a removed copy, a clobbered value, a missing reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../tools/corpus.mjs';
import { plants } from './backend-steps-plants.mjs';

await installVendor();
const { canonical } = await import('../../dist/framework/core/data.js');
const { encodingEvidence } = await import('../../dist/typed/backend/steps.js');
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { createIRArtifact, IRStore } = await import('../../dist/framework/ir/index.js');
const { isCross } = await import('../../dist/framework/passes/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const E = await import('../../dist/typed/evaluate.js');
const B = await import('../../dist/typed/backend/index.js');

const source = id => projectSource(id, projectFiles(id));
const direct = (art, options) => {
  const image = createIRArtifact(B.imageAdapter, `img:${art.value.program}`, B.compileImage(art, options));
  return { image, correspondence: B.imageCorrespondence(art, image) };
};
/** The stepped lowering agrees with the direct construction: the image, and the entities its correspondence relates. */
async function sameAsDirect(art, options, check, label) {
  const want = direct(art, options);
  const got = await B.lowerImageStepped(art, options, { manager: new AnalysisManager(), check });
  assert.equal(got.image.revision, want.image.revision, `${label}: image`);
  assert.deepEqual(got.image.value, want.image.value, `${label}: image value`);
  const a = B.correspondencePairs(got.correspondence),
    b = B.correspondencePairs(want.correspondence);
  assert.deepEqual([...a].sort(), [...b].sort(), `${label}: correspondence`);
  return got;
}

test('the four steps are cross-IR transformations, each with its own ensures', () => {
  const s = B.backendSteps();
  assert.deepEqual(
    Object.values(s).map(t => [
      t.id,
      t.from.ir.id,
      t.to.ir.id,
      isCross(t),
      t.obligations.ensures.map(e => e.id),
    ]),
    [
      ['rv32.select', 'typed.blocks', 'rv32.mach', true, ['rv32.select']],
      ['rv32.coalesce', 'rv32.mach', 'rv32.mach', true, ['rv32.equations']],
      ['rv32.allocate', 'rv32.mach', 'rv32.mach', true, ['rv32.equations']],
      ['rv32.encode', 'rv32.mach', 'rv32.image', true, ['rv32.decodes']],
    ],
  );
  assert.deepEqual(Object.keys(s.select.needs), ['liveness', 'ranges']);
  // IRWB-117: selection's obligation is the differential check of `rv32.mach-agrees`, claimed as `rv32.select`
  const selection = B.selectionContract();
  assert.deepEqual([selection.id, selection.invariant.id], ['rv32.select', 'rv32.mach-agrees']);
  assert.equal(selection.version, selection.invariant.version);
});

test('on the whole corpus at r0 the stepped lowering gives the image and the correspondence of the direct one', async () => {
  let n = 0;
  for (const id of projectIds()) {
    const src = source(id);
    const art = Program.fromProject(src).artifact();
    // 6 cases per function keep this corpus-wide test short; the 40-case default runs in the next test
    const got = await sameAsDirect(art, {}, { count: 6, inputs: src.meta?.inputs }, id);
    assert.deepEqual(
      got.steps.map(s => s.id),
      ['rv32.select', 'rv32.allocate', 'rv32.encode'],
    );
    n++;
  }
  assert.ok(n >= 40, `${n} projects`);
});

test('after O2, with the default 40 cases, and published to a store', async () => {
  for (const id of ['first-steps', 'regalloc-lab', 'bytecode-vm', 'f32-dsp']) {
    const src = source(id);
    const p = Program.fromProject(src);
    await p.pipeline('O2');
    await sameAsDirect(p.artifact(), {}, { inputs: src.meta?.inputs }, id);
  }
  const src = source('first-steps'),
    art = Program.fromProject(src).artifact(),
    store = new IRStore();
  const got = await B.lowerImageStepped(art, {}, { manager: new AnalysisManager(), store });
  const prog = art.value.program;
  for (const lineage of [`mach:${prog}:selected`, `mach:${prog}:physical`, `img:${prog}`])
    assert.equal(store.revisions(lineage).length, 1, lineage);
  assert.equal(store.head(`img:${prog}`).revision, got.image.revision);
  // every step recorded its obligation's evidence; allocation's is a proof by the equation validator
  const allocation = got.steps.find(s => s.id === 'rv32.allocate').result;
  assert.equal(allocation.obligations[0].id, 'rv32.equations');
  // the strength each step records: allocation's and encoding's checks decide (exact), selection's samples
  assert.equal(allocation.obligations[0].check.detail.validator, 'equations');
  assert.equal(allocation.obligations[0].check.strength, 'proved');
  assert.equal(got.steps.at(-1).result.obligations[0].check.strength, 'proved');
  // IRWB-117: selection's obligation is a differential check; its record is the tally
  const agreed = got.steps[0].result.obligations[0];
  assert.equal(agreed.id, 'rv32.select');
  assert.equal(agreed.check.detail.invariant, 'rv32.mach-agrees');
  assert.equal(agreed.check.strength, 'sampled');
});

test('under the IRWB-003 options the coalescing step runs and is accepted', async () => {
  const options = { chains: true, coalesce: true, homes: true };
  let coalesced = 0;
  for (const id of ['regalloc-lab', 'bytecode-vm', 'sha-chacha', 'f32-dsp', 'lz-roundtrip']) {
    const src = source(id);
    const got = await sameAsDirect(
      Program.fromProject(src).artifact(),
      options,
      { count: 6, inputs: src.meta?.inputs },
      id,
    );
    if (got.steps.some(s => s.id === 'rv32.coalesce')) coalesced++;
  }
  assert.ok(coalesced > 0, 'no project of the sample chose coalescing');
  // a small register budget: spill code everywhere, the same checks
  for (const id of ['regalloc-lab', 'sha-chacha']) {
    const src = source(id);
    await sameAsDirect(
      Program.fromProject(src).artifact(),
      { registers: 2 },
      { count: 6, inputs: src.meta?.inputs },
      id,
    );
  }
});

test('the machine interpreter runs the physical stage as the emulator runs the image', async () => {
  let n = 0;
  for (const [id, options] of [
    ['bytecode-vm', { registers: 3 }],
    ['regalloc-lab', {}],
    ['f32-dsp', {}],
    ['sha-chacha', { registers: 2 }],
  ]) {
    const src = source(id),
      art = Program.fromProject(src).artifact(),
      st = storeOf(art.value);
    const got = await B.lowerImageStepped(art, options, { manager: new AnalysisManager(), validate: false });
    const physical = got.steps.find(s => s.id === 'rv32.allocate').result.artifact.value;
    assert.equal(physical.stage, 'physical');
    for (const fn of st.fns.keys())
      for (const c of E.casesFrom(st, fn, { count: 10, seed: 7, inputs: src.meta?.inputs?.[fn] ?? {} })) {
        const f = st.fn(fn);
        const sig = { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) };
        const a = B.runMach(physical, fn, c.args, c.memory, sig),
          b = B.runImage(got.image, fn, c.args, c.memory, { counts: false, sig });
        if (a.limit || b.limit) continue;
        // the same instructions: the same outcome after the same number of them
        assert.equal(!!a.trap, !!b.trap, `${id} ${fn}#${c.n}`);
        if (!a.trap) assert.deepEqual([a.result, a.steps], [b.result, b.steps], `${id} ${fn}#${c.n}`);
        n++;
      }
  }
  assert.ok(n > 50, `${n} cases`);
});

test('each planted bug is rejected by the check of the step that made it, and traced to a statement', async () => {
  const projects = ['regalloc-lab', 'bytecode-vm', 'sha-chacha', 'lz-roundtrip'];
  for (const plant of plants(B)) {
    let struck = false;
    for (const id of projects) {
      const src = source(id),
        art = Program.fromProject(src).artifact(),
        store = new IRStore();
      const { hit, fns } = plant.fns();
      const outcome = await B.lowerImageStepped(art, plant.options, {
        manager: new AnalysisManager(),
        store,
        check: { inputs: src.meta?.inputs },
        fns,
      }).then(
        () => null,
        e => e,
      );
      if (!hit.at) continue;
      struck = true;
      assert.ok(
        outcome instanceof B.StepRejected,
        `${plant.id} on ${id}: ${outcome ? outcome.message : 'accepted'}`,
      );
      assert.equal(outcome.step, plant.step, `${plant.id} on ${id}: ${outcome.message}`);
      // nothing of the rejected step or of a later one was published
      assert.equal(store.revisions(`img:${art.value.program}`).length, 0);
      // the validator blames an instruction, and it traces to the program
      const [first] = outcome.traces;
      assert.ok(first, `${plant.id}: no problem reported`);
      assert.ok(first.entities.length > 0, `${plant.id}: ${first.problem.message} traces to nothing`);
      if (plant.id !== 'finish-no-restore')
        assert.ok(
          first.statements.length > 0,
          `${plant.id}: ${first.problem.message} traces to no statement`,
        );
      else assert.deepEqual(first.entities, [`fn:${first.problem.fn}`]); // frame code belongs to the function
      break;
    }
    assert.ok(struck, `${plant.id} found no place in ${projects.join(', ')}`);
  }
});

test('with endToEnd the finished image also passes rv32.image-agrees, recorded as a check spanning the chain', async () => {
  const src = source('regalloc-lab'),
    art = Program.fromProject(src).artifact(),
    check = { inputs: src.meta?.inputs };
  const got = await B.lowerImageStepped(art, {}, { manager: new AnalysisManager(), check, endToEnd: true });
  assert.deepEqual(
    got.steps.map(s => s.id),
    ['rv32.select', 'rv32.allocate', 'rv32.encode'],
  );
  // IRWB-105: the end-to-end check spans the chain (blocks to image), after the steps' own evidence
  const cert = got.certificate;
  assert.equal(cert.result.revision, got.image.revision);
  const spanned = cert.evidence.parts.at(-1);
  assert.equal(spanned.claim, 'spanning');
  assert.deepEqual(
    spanned.parts.map(p => [p.claim, p.verdict]),
    [['typed.lower-rv32', 'holds']], // the lowering's own contract: rv32.image-agrees
  );
});

test('lowerImageValidated: the same image and checks in one transformation; plants named by step', async () => {
  for (const id of ['first-steps', 'regalloc-lab', 'f32-dsp']) {
    const src = source(id),
      art = Program.fromProject(src).artifact(),
      store = new IRStore();
    const want = direct(art, {});
    const got = await B.lowerImageValidated(
      art,
      {},
      {
        manager: new AnalysisManager(),
        store,
        check: { inputs: src.meta?.inputs },
      },
    );
    assert.equal(got.image.revision, want.image.revision, id);
    assert.equal(canonical(got.correspondence), canonical(want.correspondence), id);
    assert.equal(store.head(`img:${art.value.program}`).revision, got.image.revision);
    assert.deepEqual(
      got.result.obligations.map(o => o.id),
      ['rv32.equations', 'rv32.decodes', 'typed.lower-rv32'],
    );
  }
  // every plant is named by the step that made it; a selection plant by elimination, located to its statement
  const src = source('regalloc-lab'),
    art = Program.fromProject(src).artifact();
  for (const plant of plants(B)) {
    if (plant.step === 'rv32.coalesce') continue; // regalloc-lab does not coalesce; the stepped test covers it
    const { hit, fns } = plant.fns();
    const outcome = await B.lowerImageValidated(art, plant.options, {
      manager: new AnalysisManager(),
      check: { inputs: src.meta?.inputs },
      fns,
    }).then(
      () => null,
      e => e,
    );
    assert.ok(hit.at, plant.id);
    assert.ok(outcome instanceof B.StepRejected, `${plant.id}: ${outcome ? outcome.message : 'accepted'}`);
    assert.equal(outcome.step, plant.step, `${plant.id}: ${outcome.message}`);
    assert.ok(outcome.traces[0]?.entities.length > 0, `${plant.id}: traces to nothing`);
    if (plant.step === 'rv32.select') assert.equal(outcome.check, 'rv32.image-agrees');
  }
});

test('the machine interpreter on hand-written code: undefined values and a lost return address are faults', () => {
  const L = name => ({ op: 'label', name, covers: [] });
  const fn = (name, code, more = {}) => ({
    name,
    id: `fn:${name}`,
    code,
    localReg: [],
    hints: [],
    vregs: 2,
    fregs: [],
    outgoing: 0,
    arrays: 0,
    ...more,
  });
  const mach = (stage, fns) => ({
    formatVersion: 1,
    program: 'hand',
    source: { artifact: 'a', revision: 'r' },
    options: {},
    stage,
    fns,
  });
  const sig = { params: ['i32'], result: 'i32' },
    mem = new Uint8Array(16);
  const li = (rd, imm) => ({ op: 'addi', rd, rs1: 0, imm, covers: [] });
  const jexit = { op: 'jexit', uses: [10], covers: [] },
    ret = { op: 'ret', covers: [] };
  const call = callee => ({ op: 'call', callee, uses: [10], defs: [10], covers: [] });
  // virtual: twice(x) = id(x) + id(x), the first result kept in v0 across the second call
  const id = fn('id', [L('entry'), jexit]);
  const add = (rd, rs1, rs2) => ({ op: 'add', rd, rs1, rs2, covers: [] });
  const mv = (rd, rs1) => ({ op: 'addi', rd, rs1, imm: 0, covers: [] });
  const twice = body =>
    fn('twice', [L('entry'), mv(65, 10), call('id'), mv(64, 10), mv(10, 65), call('id'), ...body, jexit]);
  assert.equal(
    B.runMach(mach('selected', [twice([add(10, 64, 10)]), id]), 'twice', [21], mem, sig).result,
    42,
  );
  // reading a register the call does not define, and a virtual register never written
  const lost = B.runMach(mach('selected', [twice([add(10, 64, 11)]), id]), 'twice', [21], mem, sig);
  assert.equal(lost.fault, true);
  assert.match(lost.trap, /reads register 11, which holds no defined value/);
  const unwritten = B.runMach(
    mach('selected', [fn('f', [L('entry'), mv(10, 64), jexit])]),
    'f',
    [1],
    mem,
    sig,
  );
  assert.match(unwritten.trap, /reads v0 before it is written/);
  // physical: after a call ra holds nothing defined; a function that returns through it without restoring it faults
  const leafId = fn('id', [L('entry'), ret], { frame: 0, origin: [0, -1] });
  const noRestore = fn('main', [L('entry'), call('id'), ret], { frame: 0, origin: [0, 1, -1] });
  const bad = B.runMach(mach('physical', [noRestore, leafId]), 'main', [5], mem, sig);
  assert.equal(bad.fault, true);
  assert.match(bad.trap, /ret reads register 1, which holds no defined value/);
  // restoring ra from a slot it was never saved to returns to another address than the caller's
  const sp = imm => ({ op: 'addi', rd: 2, rs1: 2, imm, covers: [] });
  const save = { op: 'sw', rs1: 2, rs2: 1, imm: 12, covers: [] },
    restore = { op: 'lw', rd: 1, rs1: 2, imm: 12, covers: [] };
  const main = (...body) => fn('main', [L('entry'), sp(-16), ...body, restore, sp(16), ret], { frame: 16 });
  const noSave = B.runMach(mach('physical', [main(call('id')), leafId]), 'main', [5], mem, sig);
  assert.equal(noSave.fault, true);
  assert.match(noSave.trap, /returns to another address/);
  assert.equal(
    B.runMach(mach('physical', [main(save, call('id')), leafId]), 'main', [5], mem, sig).result,
    5,
  );
});

test('the decode validator accepts a relaxed far branch and rejects another target', () => {
  const L = name => ({ op: 'label', name, covers: [] });
  const far = target => ({ op: 'beq', rs1: 10, rs2: 0, target, covers: [] });
  const body = Array.from({ length: 1100 }, () => ({ op: 'addi', rd: 10, rs1: 10, imm: 1, covers: [] }));
  const code = target => [
    L('entry'),
    far(target),
    ...body,
    L('near'),
    ...body.slice(0, 4),
    L('end'),
    { op: 'ret', covers: [] },
  ];
  const mach = target => ({
    formatVersion: 1,
    program: 'hand',
    source: { artifact: 'a', revision: 'r' },
    options: B.checkBackendOptions({}),
    stage: 'physical',
    fns: [
      {
        name: 'f',
        id: 'fn:f',
        code: code(target),
        localReg: [],
        hints: [],
        vregs: 0,
        fregs: [],
        outgoing: 0,
        arrays: 0,
        leaf: true,
        frame: 0,
        saved: [],
        spills: 0,
        regs: [],
        origin: code(target).map(() => -1),
      },
    ],
  });
  const { output: image, correspondence } = B.encodeMach(mach('end'));
  // 4416 bytes ahead: beyond a conditional branch's reach, so the inverse over a jump
  assert.match(image.insns[0].text, /^bne a0, zero, 0x8$/);
  assert.match(image.insns[1].text, /^jal zero, 0x/);
  assert.deepEqual(correspondence[0], {
    from: ['phy:f#1'],
    to: [image.insns[0].id, image.insns[1].id],
    relation: 'encoded',
  });
  assert.equal(encodingEvidence(mach('end'), image).verdict, 'holds');
  // the same words against code that branches elsewhere
  const other = encodingEvidence(mach('near'), image);
  assert.equal(other.verdict, 'fails');
  assert.match(other.reason, /reads `jal zero, 0x[0-9a-f]+`, not `jal zero, 0x[0-9a-f]+`/);
});

test('the equation validator on hand-written code', () => {
  const V = n => 64 + n,
    A0 = 10,
    A1 = 11,
    T0 = 5;
  const L = name => ({ op: 'label', name, covers: [] });
  const mv = (rd, rs1) => ({ op: 'addi', rd, rs1, imm: 0, covers: [] });
  const add = (rd, rs1, rs2) => ({ op: 'add', rd, rs1, rs2, covers: [] });
  const jexit = { op: 'jexit', uses: [A0], covers: [] };
  // v0 <- a0; v1 <- a1; v2 <- v0 + v1; v3 <- v0; a0 <- v2 + v3
  const source = [
    L('entry'),
    mv(V(0), A0),
    mv(V(1), A1),
    add(V(2), V(0), V(1)),
    mv(V(3), V(0)),
    add(A0, V(2), V(3)),
    jexit,
  ];
  const check = (target, origin) => B.validateEquations({ source, target, origin });
  // a renaming that merges v3 into v0 and removes the copy
  const good = [L('entry'), mv(V(0), A0), mv(V(1), A1), add(V(2), V(0), V(1)), add(A0, V(2), V(0)), jexit];
  assert.equal(check(good, [0, 1, 2, 3, 5, 6]).ok, true);
  // merging v2 into v0: the sum overwrites v0 while the copy to v3 still reads it
  const bad = [
    L('entry'),
    mv(V(0), A0),
    mv(V(1), A1),
    add(V(0), V(0), V(1)),
    mv(V(3), V(0)),
    add(A0, V(0), V(3)),
    jexit,
  ];
  const r = check(bad, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(r.ok, false);
  assert.deepEqual([r.problems[0].kind, r.problems[0].target], ['overwritten', 3]);
  assert.match(r.problems[0].message, /writes v0, which still holds v0/);
  // a wrong witness is a rejection, never an acceptance
  assert.equal(check(good, [0, 1, 2, 3, 4, 6]).ok, false);
  assert.equal(check(good, [0, 1, 2, 5, 3, 6]).ok, false);
  // physical: v0 spilled to 0(sp) in a 16-byte frame, reloaded through t0; without the reload t0 holds nothing of v0
  const frame = { size: 16, privateFrom: 0 };
  const src2 = [L('entry'), mv(V(0), A0), add(A0, V(0), A1), jexit];
  const sp = (imm, more) => ({ op: 'addi', rd: 2, rs1: 2, imm, covers: [], ...more });
  const store = { op: 'sw', rs1: 2, rs2: A0, imm: 0, covers: [] },
    reload = { op: 'lw', rd: T0, rs1: 2, imm: 0, covers: [] };
  const tail = [{ op: 'j', target: 'exit', covers: [] }, L('exit'), sp(16), { op: 'ret', covers: [] }];
  const phys = [L('entry'), sp(-16), store, reload, add(A0, T0, A1), ...tail];
  assert.equal(
    B.validateEquations({ source: src2, target: phys, origin: [0, 0, 1, 2, 2, 3, -1, -1, -1], frame }).ok,
    true,
  );
  const dropped = phys.filter(m => m !== reload);
  const r2 = B.validateEquations({
    source: src2,
    target: dropped,
    origin: [0, 0, 1, 2, 3, -1, -1, -1],
    frame,
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.problems[0].kind, 'unestablished');
  assert.equal(r2.problems[0].target, 3); // the add that reads t0
});
