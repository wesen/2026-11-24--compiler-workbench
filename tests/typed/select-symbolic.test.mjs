// IRWB-075-A: the symbolic selection check, `rv32.select-symbolic` (src/typed/backend/select-check.ts).
//   - on every corpus project at r0 no block is found different, and every inconclusive block is a loop inside a
//     block (the `zero` loop); the stepped lowering under `selection: 'symbolic'` gives the direct image, with
//     method `exact` where every block is decided and the sampled fallback where one is not;
//   - each plant of select-symbolic-plants.mjs (round 5's two and six more) is rejected by rv32.select-symbolic and
//     blamed on the planted instruction, in lowerImageStepped and in lowerImageValidated;
//   - the parts: the divmagic lemma against the selector's magic numbers, the sign-injection and reinterpretation
//     readings against the f32 operators, a dropped division test accepted only on a range premise, the
//     polynomial normal form at another word width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../tools/corpus.mjs';
import { symbolicPlants } from './select-symbolic-plants.mjs';

await installVendor();
const { AnalysisManager, assuranceOf } = await import('../../dist/framework/contracts/index.js');
const { createIRArtifact } = await import('../../dist/framework/ir/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../dist/typed/analyses.js');
const { f32Op, F32_EDGES } = await import('../../dist/typed/f32.js').then(async m => ({
  ...m,
  F32_EDGES: (await import('../../dist/typed/evaluate.js')).F32_EDGES,
}));
const { divisionMagic } = await import('../../dist/typed/backend/encode.js');
const P = await import('../../dist/stdlib/term/poly.js');
const B = await import('../../dist/typed/backend/index.js');

const source = id => projectSource(id, projectFiles(id));
const factsOf = art => ({
  liveness: livenessAnalysis.solveArtifact(art),
  ranges: rangesAnalysis.solveArtifact(art),
});

test('on the corpus at r0 no block is different, and only loops inside a block are inconclusive', () => {
  let blocks = 0,
    decided = 0;
  for (const id of projectIds()) {
    const art = Program.fromProject(source(id)).artifact(),
      facts = factsOf(art);
    const v = B.validateSelection(art, B.selectMach(art, {}, facts).output, facts);
    for (const o of v.blocks) {
      blocks++;
      assert.notEqual(o.outcome, 'different', `${id} ${o.block}: ${o.message}`);
      if (o.outcome === 'inconclusive') assert.match(o.reason, /backward branch/, `${id} ${o.block}`);
      else decided++;
    }
    // the decided share is a coverage of the blocks: complete exactly when nothing is inconclusive
    assert.equal(
      v.coverage === undefined,
      v.blocks.every(o => o.outcome !== 'inconclusive'),
      id,
    );
    assert.equal(v.derivation.steps.length, v.blocks.filter(o => o.outcome === 'equal').length, id);
  }
  assert.ok(decided / blocks > 0.99, `${decided} of ${blocks} decided`);
});

test('stepped and symbolic: the direct image; exact where all is decided, the sampled fallback elsewhere', async () => {
  for (const [id, method] of [
    ['regalloc-lab', 'exact'],
    ['div-checks', 'exact'],
    ['sha-chacha', 'sampled'],
  ]) {
    const src = source(id),
      art = Program.fromProject(src).artifact();
    const want = B.compileImage(art, {});
    const got = await B.lowerImageStepped(
      art,
      {},
      {
        manager: new AnalysisManager(),
        check: { inputs: src.meta?.inputs },
        selection: 'symbolic',
      },
    );
    assert.deepEqual(got.image.value, createIRArtifact(B.imageAdapter, 'x', want).value, `${id}: image`);
    const sel = got.steps[0].result.obligations.find(o => o.id === 'rv32.select-symbolic');
    assert.ok(sel, `${id}: no rv32.select-symbolic`);
    assert.equal(sel.evidence.method, method, id);
    assert.equal(assuranceOf(sel.evidence), method === 'exact' ? 'checked-exact' : 'checked-sampled');
    if (method === 'sampled')
      assert.ok(sel.evidence.inconclusive.length && sel.evidence.sampled.functions.length);
    if (id === 'div-checks')
      // a division test dropped because ranges exclude 0 or −1: the fact is a premise of the block's derivation step
      assert.ok(sel.evidence.derivation.steps.some(s => s.premises.some(p => p.startsWith('fact:ranges('))));
  }
});

test('each plant is rejected by rv32.select-symbolic and blamed on the planted instruction', async () => {
  const projects = ['regalloc-lab', 'bytecode-vm', 'div-checks', 'bounds-lab', 'sort'];
  for (const plant of symbolicPlants(B)) {
    let struck = false;
    for (const id of projects) {
      const src = source(id),
        art = Program.fromProject(src).artifact();
      for (const lower of [B.lowerImageStepped, B.lowerImageValidated]) {
        const { hit, fns } = plant.fns();
        const outcome = await lower(
          art,
          {},
          {
            manager: new AnalysisManager(),
            check: { inputs: src.meta?.inputs },
            selection: 'symbolic',
            fns,
            endToEnd: false,
          },
        ).then(
          () => null,
          e => e,
        );
        if (!hit.fn) break;
        struck = true;
        assert.ok(
          outcome instanceof B.StepRejected,
          `${plant.id} on ${id}: ${outcome ? outcome.message : 'accepted'}`,
        );
        assert.equal(outcome.step, 'rv32.select', `${plant.id}: ${outcome.message}`);
        assert.equal(outcome.check, 'rv32.select-symbolic', `${plant.id}: ${outcome.message}`);
        const [first] = outcome.traces;
        assert.equal(
          first.problem.output,
          B.machId('selected', hit.fn, hit.at),
          `${plant.id}: ${first.problem.message}`,
        );
        assert.ok(first.statements.length > 0, `${plant.id}: traces to no statement`);
      }
      if (struck) break;
    }
    assert.ok(struck, `${plant.id} found no place`);
  }
});

test('the default path is unchanged: rv32.mach-agrees, sampled', async () => {
  const src = source('regalloc-lab'),
    art = Program.fromProject(src).artifact();
  const got = await B.lowerImageStepped(
    art,
    {},
    { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs } },
  );
  assert.deepEqual(
    got.steps[0].result.obligations.map(o => o.id),
    ['rv32.select'],
  );
});

test('divmagic: the lemma finds the divisor of every magic number the selector makes', () => {
  for (let d = 3; d < 5000; d++) {
    if ((d & (d - 1)) === 0) continue;
    const { magic, shift } = divisionMagic(d);
    assert.equal(B.magicDivisor(magic, shift), d, `d = ${d}`);
  }
  assert.equal(B.magicDivisor(divisionMagic(7).magic + 1, divisionMagic(7).shift), undefined);
});

test('the f32 readings: sign injections and reinterpretations are the f32 operators', () => {
  const terms = new B.Terms();
  const vals = [...F32_EDGES, 0x3fc00000, -0x3fc00000, 0x12345678, 0x7f800001];
  for (const x of vals) {
    const X = terms.c(x);
    const at = (op, ...a) => B.evaluateRaw(terms.make(op, a), B.valuation(0));
    assert.equal(at('fsgnjn', X, X), f32Op('fneg', x), `fneg ${x}`);
    assert.equal(at('fsgnjx', X, X), f32Op('fabs', x), `fabs ${x}`);
    for (const y of vals)
      assert.equal(at('fsgnj', X, terms.c(y)), f32Op('fcopysign', x, y), `copysign ${x} ${y}`);
  }
});

test('a guard the code lacks is accepted only on a range premise', () => {
  // the normal forms of lt and eqz: x > c is ¬(x < c + 1), eq(x ^ y, 0) is eq(x − y, 0)
  const t = new B.Terms(),
    n = new B.Normalizer();
  const x = t.sym('x'),
    y = t.sym('y');
  assert.equal(n.norm(t.make('gt', [x, t.c(5)])), n.norm(t.make('eqz', [t.make('lt', [x, t.c(6)])])));
  assert.equal(n.norm(t.make('eq', [x, y])), n.norm(t.make('ltu', [t.make('xor', [x, y]), t.c(1)])));
  // divm(x, 8) is x >> 3 only under the fact x ≥ 0, which is then recorded as used
  const div = t.make('divm', [x, t.c(8)]),
    sra = t.make('shr', [x, t.c(3)]);
  assert.notEqual(n.norm(div), n.norm(sra));
  const f = new B.Normalizer([{ term: x, lo: 0, hi: 100, premise: 'fact:ranges(f)@r: x in [0, 100]' }]);
  assert.equal(f.norm(div), f.norm(sra));
  assert.deepEqual([...f.used], ['fact:ranges(f)@r: x in [0, 100]']);
});

test('polynomials at another word width (Z/2^8) and the shift congruence', () => {
  const x = P.polySymbol('x');
  const big = P.polyTimes(x, P.polyConstant(256, 8), undefined, 8);
  assert.equal(big.size, 0); // 256·x is 0 modulo 2^8
  assert.equal(P.polyText(P.polyPlus(x, P.polyConstant(255, 8), 1, 8)), '1·x + -1');
  assert.equal(P.polyModulo(P.polyPlus(P.polyConstant(33), x), 32).get(''), 1);
});
