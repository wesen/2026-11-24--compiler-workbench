// IRWB-089-A (IRWB-083 lane 1B): every Typed check answers the framework's Evidence, and says what it established
// and how strongly.
//   - the rule verifier: the mapping of the recorded tables' five strengths onto proved/sampled (D2), every row on a
//     record; the verifier's own answers (a proof, the width argument as a premise, by construction, a sampled pass,
//     a counterexample); verifyAlgebraRule as firstDecided;
//   - the backend's validators: proved, with their premises, for a pass, a planted fault and an early refusal, and
//     through the runner;
//   - J1 (byParts over blocks of firstDecided(symbolic, sampled)): a proof, a sampled pass, a counterexample and an
//     inconclusive case;
//   - Program.check and compareOn: verdict and counts from the differential, agreeing, disagreeing, inconclusive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';
import { plants } from './backend-steps-plants.mjs';
import { symbolicPlants } from './select-symbolic-plants.mjs';

await installVendor();
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const { casesFrom } = await import('../../dist/typed/evaluate.js');
const { livenessAnalysis, rangesAnalysis, ANALYSES, liveView } = await import('../../dist/typed/analyses.js');
const { showStmt } = await import('../../dist/typed/listing.js');
const B = await import('../../dist/typed/backend/index.js');
const S = await import('../../dist/typed/backend/steps.js');
const Mu = await import('../../dist/typed/mutate.js');
const V = await import('../../dist/typed/rules/verify.js');
const { verifyAlgebraRule, COMPARISON_ARGUMENT } = await import('../../dist/typed/rules/decide.js');
const { RULE_EVIDENCE } = await import('../../dist/typed/rules/evidence.js');
const { ALGEBRA_EVIDENCE } = await import('../../dist/typed/rules/evidence-algebra.js');
const { IDENTITY_EVIDENCE } = await import('../../dist/typed/rules/evidence-identities.js');
const { SIMPLIFY_RULES } = await import('../../dist/typed/rules/simplify.js');
const { FOLD_RULES } = await import('../../dist/typed/rules/fold.js');
const { ALGEBRA_RULES } = await import('../../dist/typed/rules/algebra.js');
const { UNSOUND_CANDIDATES } = await import('../../dist/typed/rules/candidates.js');

const core = e => ({ verdict: e.verdict, strength: e.strength, method: e.method });
const source = id => projectSource(id, projectFiles(id));
const blocksOf = id => Program.fromProject(source(id)).artifact();
const factsOf = blocks => ({
  liveness: livenessAnalysis.solveArtifact(blocks),
  ranges: rangesAnalysis.solveArtifact(blocks),
});
const ruleOf = (set, n) => set.rules.find(r => r.name === n);

// ------------------------------------------------------------------------------------------------- the mapping
test('the mapping: every recorded strength row, read from a real record', () => {
  const read = n => V.fromRuleRecord(RULE_EVIDENCE[n]);
  // proof: the decision procedure that passed
  assert.deepEqual(core(read('add-zero')), {
    verdict: 'holds',
    strength: 'proved',
    method: 'symbolic-linear',
  });
  assert.deepEqual(read('add-zero').premises, []);
  assert.equal(read('and-ones').method, 'bitwise-w1');
  // exhaustive: every 32-bit input
  assert.deepEqual(core(read('not-not')), { verdict: 'holds', strength: 'proved', method: 'exhaustive-32' });
  // reduced-width+argument: proved under the width argument, a premise
  const w8 = read('not-lt');
  assert.deepEqual(core(w8), { verdict: 'holds', strength: 'proved', method: 'exhaustive-w8' });
  assert.deepEqual(w8.premises, [RULE_EVIDENCE['not-lt'].argument]);
  assert.match(w8.premises[0], /total order/);
  // by construction: proved relative to the evaluator
  const fold = V.fromRuleRecord(RULE_EVIDENCE[FOLD_RULES.rules[0].name]);
  assert.deepEqual(core(fold), { verdict: 'holds', strength: 'proved', method: 'by-construction' });
  assert.deepEqual(fold.premises, [V.BY_CONSTRUCTION_PREMISE]);
  // a decision procedure of decide.ts, recorded beside a verifier that only sampled
  assert.equal(V.fromRuleRecord(ALGEBRA_EVIDENCE['shl-amount-32']).method, 'shift-amount-congruence');
  // sampled and unsound: no table holds one, so the rows are read from records of the same format
  const base = { rule: 'r', version: '1', fingerprint: 'f' };
  const sampled = V.fromRuleRecord({
    ...base,
    verdict: 'sound',
    strength: 'sampled',
    methods: [
      { method: 'structural', verdict: 'pass' },
      { method: 'random-32', verdict: 'pass', cases: 10 },
      { method: 'exhaustive-32', verdict: 'n/a' },
    ],
  });
  assert.deepEqual(core(sampled), { verdict: 'holds', strength: 'sampled', method: 'random-32' });
  assert.deepEqual(
    sampled.methods.map(m => m.verdict),
    ['holds', 'holds', 'unknown'],
  );
  const cx = { bindings: { x: -1 }, lhs: 1, rhs: 2, method: 'random-32', width: 32 };
  const unsound = V.fromRuleRecord({ ...base, verdict: 'unsound', methods: [], counterexample: cx });
  assert.deepEqual(core(unsound), { verdict: 'fails', strength: 'proved', method: 'random-32' });
  assert.equal(unsound.witness, cx);
  assert.equal(unsound.claim, 'rule:r');
});

test('the mapping over the three tables: every record is proved, premises exactly where a row states one', () => {
  const by = {};
  for (const table of [RULE_EVIDENCE, ALGEBRA_EVIDENCE, IDENTITY_EVIDENCE])
    for (const rec of Object.values(table)) {
      const e = V.fromRuleRecord(rec);
      assert.equal(e.verdict, 'holds', rec.rule);
      assert.equal(e.strength, 'proved', rec.rule);
      const key = `${rec.strength}:${e.method}`;
      by[key] = (by[key] ?? 0) + 1;
      if (rec.strength === 'reduced-width+argument') assert.deepEqual(e.premises, [rec.argument], rec.rule);
      else if (rec.strength === 'by-construction') assert.deepEqual(e.premises, [V.BY_CONSTRUCTION_PREMISE]);
      else if (rec.strength === 'proof') assert.deepEqual(e.premises, [], rec.rule);
    }
  // 110 records (67 + 40 + 3): the deciding method of each row; one exhaustive record states its bool premise
  assert.deepEqual(by, {
    'by-construction:by-construction': 40,
    'proof:symbolic-linear': 17,
    'proof:bitwise-w1': 21,
    'proof:symbolic-polynomial': 7,
    'proof:shift-amount-congruence': 3,
    'exhaustive:exhaustive-32': 6,
    'reduced-width+argument:exhaustive-w8': 16,
  });
});

// ------------------------------------------------------------------------------------------------ the verifier
test('the verifier: a proof, the width argument as a premise, by construction, a sample, a counterexample', () => {
  const proof = V.verifyRule(ruleOf(SIMPLIFY_RULES, 'add-zero'), { random: 2000 });
  assert.deepEqual(core(proof), { verdict: 'holds', strength: 'proved', method: 'symbolic-linear' });
  assert.equal(proof.claim, 'rule:add-zero');
  assert.ok(proof.methods.every(m => ['holds', 'fails', 'unknown'].includes(m.verdict)));
  const w8 = V.verifyRule(ruleOf(SIMPLIFY_RULES, 'not-lt'), { random: 2000 });
  assert.deepEqual(core(w8), { verdict: 'holds', strength: 'proved', method: 'exhaustive-w8' });
  assert.deepEqual(w8.premises, [V.argumentFor(ruleOf(SIMPLIFY_RULES, 'not-lt'))]);
  assert.equal(
    w8.methods.find(m => m.method === 'exhaustive-32').verdict,
    'unknown',
    'not run: n/a is unknown',
  );
  const fold = V.verifyRule(FOLD_RULES.rules[0], { random: 2000 });
  assert.deepEqual(core(fold), { verdict: 'holds', strength: 'proved', method: 'by-construction' });
  // only the 32-bit sample decides this one (decide.ts's procedure proves it; the verifier alone does not)
  const sampled = V.verifyRule(ruleOf(ALGEBRA_RULES, 'shl-amount-32'), { random: 2000 });
  assert.deepEqual(core(sampled), { verdict: 'holds', strength: 'sampled', method: 'random-32' });
  // a counterexample is a proved failure, with the counterexample as witness
  const bad = V.verifyRule(ruleOf(UNSOUND_CANDIDATES, 'div-pow2-shr'), { random: 20000 });
  assert.equal(bad.verdict, 'fails');
  assert.equal(bad.strength, 'proved');
  assert.equal(bad.method, bad.witness.method);
  assert.ok(bad.witness.bindings.x < 0);
  assert.match(bad.reason, /on the left/);
  // a structural reason fails too, without a witness
  const impure = V.verifyRule(ruleOf(UNSOUND_CANDIDATES, 'mul-zero-impure'), { random: 2000 });
  assert.deepEqual(core(impure), { verdict: 'fails', strength: 'proved', method: 'structural' });
  assert.equal(impure.witness, undefined);
});

test('verifyAlgebraRule is firstDecided: the verifier proved, a procedure proved, or a failure', () => {
  const opts = { random: 2000, maxW8: 65536 };
  // the verifier's own proof decides: the procedures do not run
  const own = verifyAlgebraRule(ruleOf(ALGEBRA_RULES, 'add-comm'), opts);
  assert.equal(own.strength, 'proved');
  assert.deepEqual(
    own.parts.map(p => [p.verdict, p.strength]),
    [['holds', 'proved']],
  );
  assert.ok(!own.methods.some(m => m.method === 'symbolic-polynomial'));
  // the verifier only sampled: unknown at proved strength, then the procedures in order; the second decides
  const shift = verifyAlgebraRule(ruleOf(ALGEBRA_RULES, 'shl-amount-32'), opts);
  assert.deepEqual(core(shift), { verdict: 'holds', strength: 'proved', method: 'shift-amount-congruence' });
  assert.deepEqual(
    shift.parts.map(p => [p.method, p.verdict]),
    [
      ['random-32', 'unknown'],
      ['symbolic-polynomial', 'unknown'],
      ['shift-amount-congruence', 'holds'],
    ],
  );
  assert.deepEqual(
    shift.methods.slice(-2).map(m => [m.method, m.verdict]),
    [
      ['symbolic-polynomial', 'unknown'],
      ['shift-amount-congruence', 'holds'],
    ],
  );
  // a comparison law proved at 8 bits rests on this table's width argument
  const gt = verifyAlgebraRule(ruleOf(ALGEBRA_RULES, 'gt-swap'), opts);
  assert.deepEqual(gt.premises, [COMPARISON_ARGUMENT]);
  // a counterexample decides first, whatever the procedures would say
  const bad = verifyAlgebraRule(ruleOf(UNSOUND_CANDIDATES, 'div-pow2-shr'), { random: 20000 });
  assert.deepEqual(core(bad).verdict, 'fails');
  assert.equal(bad.parts.length, 1);
});

// --------------------------------------------------------------------------------------------- the validators
test('the validators are proofs: a pass, a planted fault, an early refusal, and through the runner', async () => {
  const blocks = blocksOf('regalloc-lab');
  const sel = S.selectMach(blocks, {}, factsOf(blocks)).output;
  const physical = S.allocateMach(sel).output;
  const image = S.encodeMach(physical).output;
  const eq = S.equationsEvidence(sel, physical);
  assert.deepEqual(core(eq), { verdict: 'holds', strength: 'proved', method: 'exact' });
  assert.deepEqual(eq.premises, S.EQUATIONS_PREMISES);
  assert.equal(eq.detail.validator, 'equations');
  const dec = S.encodingEvidence(physical, image);
  assert.deepEqual(core(dec), { verdict: 'holds', strength: 'proved', method: 'exhaustive' });
  assert.deepEqual(dec.premises, S.DECODES_PREMISES);
  // the CheckResult is the view: today's record, and the verdict
  const r = S.checkEquations(sel, physical);
  assert.deepEqual([r.ok, r.verdict, r.evidence.validator], [true, 'holds', 'equations']);
  // a planted allocation fault and a planted encoding fault: proved failures, the first problem the witness
  const byId = id => plants(B).find(p => p.id === id);
  const alloc = byId('allocate-two-in-one').fns();
  const bad = S.equationsEvidence(sel, S.allocateMach(sel, { ...S.stepFunctions, ...alloc.fns }).output);
  assert.ok(alloc.hit.at, 'the plant struck');
  assert.deepEqual(core(bad), { verdict: 'fails', strength: 'proved', method: 'exact' });
  assert.equal(bad.witness, bad.detail.problems[0]);
  const enc = byId('encode-wrong-word').fns();
  const badImage = S.encodeMach(physical, { ...S.stepFunctions, ...enc.fns }).output;
  assert.deepEqual(core(S.encodingEvidence(physical, badImage)), {
    verdict: 'fails',
    strength: 'proved',
    method: 'exhaustive',
  });
  // refused before comparing: still a proved failure (the stages do not line up), with its reason
  const refused = S.equationsEvidence(sel, { ...physical, fns: physical.fns.slice(1) });
  assert.deepEqual(core(refused), { verdict: 'fails', strength: 'proved', method: 'exact' });
  assert.equal(refused.reason, 'the functions differ');
  assert.equal(S.checkEncoding(physical, { ...image, program: 'other' }).verdict, 'fails');
  // through the runner: each step's obligation evidence
  const low = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
  const checks = Object.fromEntries(low.steps.map(s => [s.id, s.result.obligations[0].check]));
  assert.deepEqual(core(checks['rv32.allocate']), { verdict: 'holds', strength: 'proved', method: 'exact' });
  assert.deepEqual(core(checks['rv32.encode']), {
    verdict: 'holds',
    strength: 'proved',
    method: 'exhaustive',
  });
  // IRWB-117: selection's obligation is a differential check (the tally's method), no longer a v6 contract
  assert.deepEqual(core(checks['rv32.select']), {
    verdict: 'holds',
    strength: 'sampled',
    method: 'sampled',
  });
});

// ------------------------------------------------------------------------------------------------------------ J1
const j1 = (blocks, mach, check = {}) =>
  S.symbolicSelection(check).run({ before: blocks, candidate: { value: mach }, facts: factsOf(blocks) });

test('J1: a proof where every block is decided, a sampled pass where one is open', () => {
  const proved = blocksOf('regalloc-lab');
  const e = j1(proved, S.selectMach(proved, {}, factsOf(proved)).output);
  assert.deepEqual(core(e), { verdict: 'holds', strength: 'proved', method: 'by-block' });
  assert.equal(e.counts.unit, 'block');
  assert.equal(e.counts.holds, e.parts.length);
  assert.ok(e.parts.every(p => p.strength === 'proved' && p.parts.length === 1));
  assert.equal(e.detail.method, 'exact');
  const open = blocksOf('sha-chacha');
  const s = j1(open, S.selectMach(open, {}, factsOf(open)).output);
  assert.deepEqual(core(s), { verdict: 'holds', strength: 'sampled', method: 'by-block' });
  const fallback = s.parts.filter(p => p.parts.length === 2);
  assert.ok(fallback.length > 0);
  assert.ok(
    fallback.every(p => p.strength === 'sampled' && p.counts.unit === 'case' && p.counts.fails === 0),
  );
  assert.equal(s.detail.inconclusive.length, fallback.length);
  assert.deepEqual(s.detail.sampled.functions, [...new Set(s.detail.inconclusive.map(o => o.fn))]);
});

test('J1: a counterexample is a proved failure blamed on the planted instruction', () => {
  const blocks = blocksOf('regalloc-lab');
  const plant = symbolicPlants(B).find(p => p.id === 'select-wrong-opcode');
  const { hit, fns } = plant.fns();
  const mach = S.selectMach(blocks, {}, factsOf(blocks), { ...S.stepFunctions, ...fns }).output;
  assert.ok(hit.fn, 'the plant struck');
  const e = j1(blocks, mach);
  assert.deepEqual([e.verdict, e.strength], ['fails', 'proved']);
  assert.equal(e.counts.fails, 1);
  assert.equal(e.detail.problems[0].output, B.machId('selected', hit.fn, hit.at));
  const r = S.checkSelectionSymbolic(blocks, mach, factsOf(blocks));
  assert.deepEqual([r.ok, r.verdict], [false, 'fails']);
  assert.equal(r.reason, `${e.detail.problems[0].fn}: ${e.detail.problems[0].message}`);
});

test('J1: an open block whose every sampled case hits the step limit is inconclusive, not accepted', () => {
  const blocks = blocksOf('sha-chacha');
  const mach = S.selectMach(blocks, {}, factsOf(blocks)).output;
  const e = j1(blocks, mach, { limit: 1, imageLimit: 1 });
  assert.equal(e.verdict, 'unknown');
  assert.ok(e.counts.unknown > 0 && e.counts.fails === 0);
  assert.match(e.reason, /no decided case/);
  const r = S.checkSelectionSymbolic(blocks, mach, factsOf(blocks), { limit: 1, imageLimit: 1 });
  assert.deepEqual([r.ok, r.verdict], [false, 'unknown']);
});

// ------------------------------------------------------------------------------------------------- the tallies
test('Program.check: the rows are the differential counts; evidence agrees, fails and is inconclusive', async () => {
  const p = Program.fromProject(source('blend'));
  await p.pipeline('O2');
  const ok = p.check({ count: 20 });
  assert.deepEqual(core(ok.evidence), { verdict: 'holds', strength: 'sampled', method: 'all' });
  for (const [row, part] of ok.fns.map((r, i) => [r, ok.evidence.parts[i]])) {
    assert.deepEqual(part.counts, {
      unit: 'case',
      holds: row.agree,
      fails: row.total - row.agree,
      unknown: row.inconclusive,
    });
    assert.equal(row.agree + row.inconclusive, 20);
  }
  // a wrong head: the mutant the meaning contract rejects (i >= n -> i > n), applied unchecked
  const sites = Mu.mutationSites(storeOf(p.head.value));
  const wrong = sites.find(s => s.operator === 'cmp-weaken' && s.variant === 'gt' && /i >= n/.test(s.text));
  await p.apply(Mu.mutantPass, { params: { site: wrong }, check: false });
  const bad = p.check({ count: 20 });
  assert.equal(bad.status, 'disagree');
  assert.deepEqual([bad.evidence.verdict, bad.evidence.strength], ['fails', 'sampled']);
  const row = bad.fns.find(r => r.status === 'disagree');
  assert.ok(row.counterexamples.length > 0);
  assert.deepEqual(Object.keys(row.counterexamples[0]), ['n', 'args', 'expected', 'got']);
  // an engine that never finishes: nothing decided
  const none = p.check({ count: 5, against: () => ({ limit: true }) });
  assert.ok(none.fns.every(r => r.status === 'inconclusive' && r.inconclusive === 5 && r.total === 0));
  assert.equal(none.evidence.verdict, 'unknown');
});

test('compareOn: evidence with counts; agreeing, disagreeing, and a divergence the gate cannot see', async () => {
  const p = Program.fromProject(source('licm-traps'));
  await p.pipeline('O2');
  const st0 = storeOf(p.origin.value);
  const cases = casesFrom(st0, 'ratio', { count: 40, seed: 7, inputs: p.inputs.ratio });
  const same = Mu.compareOn(st0, storeOf(p.head.value), cases, { limit: 2e5 });
  assert.deepEqual(core(same), { verdict: 'holds', strength: 'sampled', method: 'sampled' });
  assert.deepEqual(same.counts, { unit: 'case', holds: same.agree, fails: 0, unknown: same.inconclusive });
  assert.equal(same.agree + same.inconclusive, 40);
  const hst = storeOf(p.head.value),
    live = (await p.manager.analyse(ANALYSES.liveness, p.head)).value;
  const sites = Mu.mutationSites(hst, { live: fn => liveView(live, hst, fn) });
  // i = i + 1 -> i = i + 0: never terminates for n > 0 (the divergence of mutate.test.mjs)
  const inc = sites.find(
    s => s.operator === 'const' && s.variant === '-1' && /^i = \(i \+ 1\)$/.test(showStmt(hst, s.stmt)),
  );
  assert.ok(inc, 'the increment site');
  await p.apply(Mu.mutantPass, { params: { site: inc }, check: false });
  const loop = Mu.compareOn(st0, storeOf(p.head.value), cases, { limit: 2e5 });
  assert.ok(loop.diverge > 0 && loop.disagree === 0 && loop.witness);
  assert.equal(loop.counts.fails, 0, 'the gate sees no disagreement');
  p.undo();
  // a mutant that disagrees, stopping at the witness: the counts are the cases decided until then
  let found;
  for (const s of sites) {
    await p.apply(Mu.mutantPass, { params: { site: s }, check: false });
    const c = Mu.compareOn(st0, storeOf(p.head.value), cases, { limit: 2e5, stopAtWitness: true });
    p.undo();
    if (c.disagree) {
      found = c;
      break;
    }
  }
  assert.ok(found, 'some mutant disagrees');
  assert.deepEqual([found.verdict, found.strength, found.counts.fails], ['fails', 'sampled', 1]);
  assert.ok(found.counts.holds + found.counts.unknown + found.counts.fails <= 40);
  assert.match(found.witness.reason, /^expected .*, got /);
});
