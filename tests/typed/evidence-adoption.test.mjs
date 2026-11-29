import assert from 'node:assert/strict';
import test from 'node:test';
import { projectFiles } from '../../tools/corpus.mjs';
import { installVendor } from '../../tools/node-vendor.mjs';

await installVendor();
const { AnalysisManager } = await import('../../dist/framework/contracts/analysis-manager.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../dist/typed/analyses.js');
const { checkEncoding, checkEquations, checkSelectionSymbolic, lowerImageStepped, selectMach } = await import(
  '../../dist/typed/backend/steps.js'
);
const { casesFrom } = await import('../../dist/typed/evaluate.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const { compareOn } = await import('../../dist/typed/mutate.js');
const { createWorkbench, Program } = await import('../../dist/typed/program.js');
const { UNSOUND_CANDIDATES } = await import('../../dist/typed/rules/candidates.js');
const { ALGEBRA_EVIDENCE } = await import('../../dist/typed/rules/evidence-algebra.js');
const { RULE_EVIDENCE } = await import('../../dist/typed/rules/evidence.js');
const { readRuleEvidence, verifyRule } = await import('../../dist/typed/rules/verify.js');

const grade = ({ verdict, strength }) => [verdict, strength];
const program = (name, value) => new Program(name, `function f(): i32 { return ${value}; }`);
const corpus = name => createWorkbench().open(name, projectFiles(name));

test('recorded rule strengths become framework evidence with the width premise', () => {
  const records = Object.values({ ...RULE_EVIDENCE, ...ALGEBRA_EVIDENCE });
  const keys = ['proof', 'exhaustive', 'reduced-width+argument', 'sampled', 'by-construction'];
  // The shipped proof tables contain no sampled-only certification. Use its actual random method to
  // exercise the storage spelling as well.
  const { rule, version, fingerprint, methods } = RULE_EVIDENCE['div-one'];
  records.push({
    rule,
    version,
    fingerprint,
    verdict: 'sound',
    strength: 'sampled',
    methods: methods.filter(m => m.method === 'random-32'),
  });
  for (const key of keys) {
    const selected = records.filter(r => r.strength === key);
    assert.ok(selected.length, key);
    for (const record of selected) {
      const evidence = readRuleEvidence(record);
      assert.deepEqual(grade(evidence), ['holds', key === 'sampled' ? 'sampled' : 'proved'], key);
      assert.equal(evidence.fingerprint, record.fingerprint);
      if (key === 'reduced-width+argument') assert.deepEqual(evidence.premises, [record.argument]);
      assert.deepEqual(
        evidence.methods.map(m => m.verdict),
        record.methods.map(m => ({ pass: 'holds', fail: 'fails', 'n/a': 'unknown' })[m.verdict]),
      );
    }
  }
});

test('the live rule verifier distinguishes sampled disagreement and empty samples', () => {
  const rule = UNSOUND_CANDIDATES.rules.find(r => r.name === 'fadd-pos-zero');
  const failed = verifyRule(rule, { random: 0 });
  assert.deepEqual(grade(failed), ['fails', 'sampled']);
  assert.equal(failed.witness.bindings.x, -0x80000000);
  assert.deepEqual(grade(verifyRule(rule, { random: 0, specials: [] })), ['unknown', 'sampled']);
});

test('ordinary backend function obligations report proved for equations and decoding', async () => {
  const p = program('validators', 9);
  const { steps, image } = await lowerImageStepped(p.artifact(), {}, { manager: new AnalysisManager() });
  for (const id of ['rv32.equations', 'rv32.decodes']) {
    const obligation = steps.flatMap(s => s.result.obligations).find(o => o.id === id);
    assert.deepEqual(grade(obligation.check), ['holds', 'proved'], id);
    assert.deepEqual(grade(obligation.evidence), ['holds', 'proved'], id);
  }
  const selected = steps.find(s => s.id === 'rv32.select').result.artifact.value;
  const physical = steps.find(s => s.id === 'rv32.allocate').result.artifact.value;
  assert.deepEqual(grade(checkEquations(selected, { ...physical, fns: [] }).evidence), ['fails', 'proved']);
  assert.deepEqual(grade(checkEncoding(physical, { ...image.value, fnOrder: [] }).evidence), [
    'fails',
    'proved',
  ]);
});

test('J1 exposes an unknown observation and preserves the ordinary gate’s publication', async () => {
  const p = corpus('sha-chacha');
  const blocks = p.artifact();
  const facts = {
    liveness: livenessAnalysis.solveArtifact(blocks),
    ranges: rangesAnalysis.solveArtifact(blocks),
  };
  const mach = selectMach(blocks, {}, facts).output;
  const check = { count: 2, inputs: p.inputs };
  const decided = checkSelectionSymbolic(blocks, mach, facts, check);
  assert.deepEqual(grade(decided.evidence), ['holds', 'sampled']);
  assert.ok(decided.evidence.parts.some(part => part.parts.length === 2 && part.counts.holds === 2));
  const limited = checkSelectionSymbolic(blocks, mach, facts, { ...check, limit: 0 });
  assert.equal(limited.ok, true);
  assert.deepEqual(grade(limited.evidence), ['holds', 'declared']);
  const { observation } = limited.evidence;
  assert.deepEqual(grade(observation), ['unknown', 'sampled']);
  assert.ok(observation.counts.unknown > 0);
  assert.ok(observation.parts.some(part => part.verdict === 'unknown' && part.parts[1].counts.unknown === 2));

  const lower = check =>
    lowerImageStepped(
      blocks,
      {},
      {
        check,
        manager: new AnalysisManager(),
        selection: 'symbolic',
        endToEnd: false,
      },
    );
  const normal = await lower(check);
  const empty = await lower({ ...check, count: 0 });
  assert.equal(empty.image.revision, normal.image.revision);
  const obligation = empty.steps[0].result.obligations[0];
  assert.deepEqual(grade(obligation.check), ['holds', 'declared']);
  assert.deepEqual(grade(obligation.evidence.observation), ['unknown', 'sampled']);
});

test('Program.check derives rows from differential counts and preserves diagnostic witnesses', () => {
  const p = program('check', 9);
  const { fns, evidence } = p.check({ count: 3 });
  assert.deepEqual(grade(evidence), ['holds', 'sampled']);
  assert.deepEqual(fns[0].evidence.counts, { unit: 'case', holds: 3, fails: 0, unknown: 0 });
  const against = (_fn, c) => ({ ...p.exec('f'), result: 8, limit: c.n === 0 });
  const failed = p.check({ count: 3, against }).fns[0];
  assert.deepEqual(grade(failed.evidence), ['fails', 'sampled']);
  assert.deepEqual(failed.evidence.counts, { unit: 'case', holds: 0, fails: 2, unknown: 1 });
  assert.deepEqual(failed.evidence.witness.case, failed.counterexamples[0]);
  const empty = p.check({ count: 0 });
  assert.deepEqual(grade(empty.evidence), ['unknown', 'sampled']);
  assert.equal(empty.fns[0].status, 'inconclusive');
});

test('compareOn reports only observed cases when stopping at a witness', () => {
  const a = storeOf(program('same', 9).artifact().value);
  const b = storeOf(program('different', 8).artifact().value);
  const cases = casesFrom(a, 'f', { count: 3 });
  const same = compareOn(a, a, cases);
  assert.deepEqual(grade(same.evidence), ['holds', 'sampled']);
  assert.deepEqual(same.evidence.counts, { unit: 'case', holds: 3, fails: 0, unknown: 0 });
  const different = compareOn(a, b, cases, { stopAtWitness: true });
  assert.deepEqual(grade(different.evidence), ['fails', 'sampled']);
  assert.deepEqual(different.evidence.counts, { unit: 'case', holds: 0, fails: 1, unknown: 0 });
  assert.equal(different.total, 3);
  assert.equal(different.witness.n, 0);
  const limited = compareOn(a, b, cases, { limit: 0 });
  assert.deepEqual(grade(limited.evidence), ['unknown', 'sampled']);
  assert.deepEqual(limited.evidence.counts, { unit: 'case', holds: 0, fails: 0, unknown: 3 });

  const loop = new Program(
    'loop',
    'function f(): i32 { let x = 0; while (x < 32) { x = x + 1; } return x; }',
  );
  const slow = storeOf(loop.artifact().value);
  const diverged = compareOn(a, slow, cases, { limit: 3, stopAtWitness: true });
  assert.equal(diverged.diverge, 1);
  assert.match(diverged.witness.reason, /^diverges:/);
  assert.deepEqual(grade(diverged.evidence), ['unknown', 'sampled']);
  assert.deepEqual(diverged.evidence.counts, { unit: 'case', holds: 0, fails: 0, unknown: 1 });
});
