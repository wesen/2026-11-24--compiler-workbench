// IRWB-073-A (BACKLOG F15, T4): the running error bound beside the f64 reference, the tolerance rules it gives the
// meaning gate, and the mutants that calibrate them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compileTix } from '../../dist/tensor/index.js';
import { gateCases, judge, meaningGate } from '../../dist/tensor/contract.js';
import { evaluate, referenceWithBound } from '../../dist/tensor/evaluate.js';
import { inlinePass, splitPass } from '../../dist/tensor/passes.js';
import { applyNativePassSync, applyTransformationSync } from '../../dist/framework/passes/index.js';
import { TixIR } from '../../dist/tensor/ir.js';
import { legalMutants, passMutants, programMutants } from './mutants.mjs';

const corpus = Object.fromEntries(
  readdirSync('corpus/tensor')
    .sort()
    .map(n => [n, compileTix(readFileSync(`corpus/tensor/${n}/main.tix`, 'utf8'))]),
);
const RULES = {
  fixed: {},
  'fixed+origin': { originCheck: true },
  running: { rule: 'running' },
  'running+origin': { rule: 'running', originCheck: true },
};
const inlined = p => applyNativePassSync(inlinePass, p.current, meaningGate(p.origin, 'exact')).artifact;
const split = (p, before, tolerance) =>
  applyTransformationSync(splitPass, before, {
    inputs: { origin: p.origin, ...(tolerance ? { tolerance } : {}) },
  });

test('the running bound holds for the origin and for inline + split-sum on the corpus', () => {
  // conv2d is left out for time: its cases sit near the evaluator's work limit, and split-sum leaves it unchanged
  for (const [name, p] of Object.entries(corpus)) {
    if (name === 'conv2d') continue;
    const candidate = split(p, inlined(p)).artifact.value;
    const groups = gateCases(p.origin.value, p.origin.value, 'tolerance', RULES.running);
    for (const [i, group] of groups.entries())
      for (const s of group) {
        if (s.reference.inconclusive) continue;
        for (const fn of [p.origin.value.functions[i], candidate.functions[i]]) {
          const r = judge(s.reference, evaluate(fn, s.inputs, 'f32'), 'tolerance', RULES.running);
          assert.ok(r.ok, `${name} ${s.stream} ${s.shapeValues}: ${r.reason}`);
        }
      }
  }
});

test('every pass the gate accepts today on the corpus is accepted under every rule', () => {
  for (const [name, p] of Object.entries(corpus)) {
    const inl = inlined(p);
    const today = split(p, inl);
    for (const [rule, tolerance] of Object.entries(RULES)) {
      const r = split(p, inl, tolerance);
      assert.equal(r.artifact.revision, today.artifact.revision, `${name} under ${rule}`);
      if (r.changed) {
        const [ensures] = r.obligations;
        assert.equal(ensures.evidence.status, 'agree', `${name} under ${rule}`);
        assert.equal(ensures.evidence.disagree, 0);
      }
    }
  }
});

test('the default gate is the fixed bound, and the options name their rule in the evidence', () => {
  const p = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
  const ids = Object.values(RULES).map(t => split(p, p.current, t).obligations[0].evidence.invariant);
  assert.deepEqual(ids, [
    'tensor.meaning.tolerance',
    'tensor.meaning.tolerance.fixed+origin',
    'tensor.meaning.tolerance.running',
    'tensor.meaning.tolerance.running+origin',
  ]);
  assert.equal(split(p, p.current).obligations[0].evidence.total, 15);
});

test('identical non-finite values agree; an ill-conditioned origin is inconclusive or judged by its own bound', () => {
  // every reference is NaN: today there is no comparable case; with identical non-finite values agreeing, the
  // split is accepted
  const nan = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k) sqrt(-1)*x[i,k];return y;}');
  assert.throws(() => split(nan, nan.current), /No comparable case/);
  for (const rule of ['fixed+origin', 'running', 'running+origin'])
    assert.ok(split(nan, nan.current, RULES[rule]).changed, rule);
  // the origin's own f32 result fails the fixed bound: today that rejects split-sum; with the origin check every
  // such case is inconclusive (none is left to compare); the running bound accepts it, because the body's f32
  // error (about one unit per term) is in its bound
  const ill = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}');
  assert.throws(
    () => split(ill, ill.current),
    e => e.code === 'contractRejected' && e.evidence.disagree > 0,
  );
  assert.throws(() => split(ill, ill.current, RULES['fixed+origin']), /No comparable case/);
  const r = split(ill, ill.current, RULES.running);
  assert.ok(r.changed && r.obligations[0].evidence.disagree === 0);
});

test('the running bound is scale-covariant: it rejects a zero result at small scale (F22)', () => {
  const p = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}');
  const fn = p.origin.value.functions[0];
  // Σ|x| = 25·2⁻²⁴ ≈ 1.5e-6 < 2e-6: the fixed bound's absolute term accepts any result this small
  const x = { shape: [1, 7], data: Float32Array.from([3, -1, 4, 1, -5, 9, 2], v => v * 2 ** -24) };
  const zero = { shape: [1], data: new Float32Array(1) };
  const ref = referenceWithBound(fn, { x });
  assert.ok(judge(ref, zero, 'tolerance', RULES.fixed).ok, 'the fixed bound accepts it');
  assert.ok(!judge(ref, zero, 'tolerance', RULES.running).ok, 'the running bound does not');
  assert.ok(judge(ref, evaluate(fn, { x }, 'f32'), 'tolerance', RULES.running).ok);
});

test('the running bound follows the computation: tight for a short sum, wide where terms cancel', () => {
  const fn = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}').origin.value.functions[0];
  // 1 + 2⁻²⁴ + ... cancels to a small result; the bound scales with Σ|x|, not with |y|
  const x = { shape: [1, 4], data: Float32Array.from([1, 2 ** -23, -1, 2 ** -23]) };
  const ref = referenceWithBound(fn, { x });
  const sumAbs = 2 + 2 ** -22;
  assert.ok(ref.bound[0] >= 3 * 2 ** -24 * sumAbs && ref.bound[0] < 3.01 * 2 ** -24 * sumAbs);
  assert.ok(ref.bound[0] > 1000 * 2 ** -24 * Math.abs(ref.data[0]), 'far wider than a relative bound on |y|');
  // a sqrt of a possibly negative value cannot be judged
  const s = compileTix('fn f(x:f32[1]):f32[1]{y[i]=sqrt(x[i] - x[i] * 1.0000001);return y;}').origin.value
    .functions[0];
  const b = referenceWithBound(s, { x: { shape: [1], data: Float32Array.from([1]) } });
  assert.equal(b.bound[0], Infinity);
});

test('the mutant generator: every class appears on the corpus, every mutant is valid IR', () => {
  const counts = {};
  for (const p of Object.values(corpus)) {
    const inl = inlinePass.prepare({ before: p.origin }).native;
    const sp = splitPass.prepare({ before: { value: inl } }).native;
    for (const m of [...programMutants(inl), ...passMutants(sp), ...legalMutants(inl)]) {
      TixIR.validate(m.module);
      counts[m.cls] = (counts[m.cls] ?? 0) + 1;
    }
  }
  for (const cls of [
    'drop-last-term',
    'drop-first-term',
    'duplicate-term',
    'extent+1',
    'off-by-one-index',
    'transposed-read',
    'wrong-operator',
    'sign-error',
    'swapped-accumulator',
    'dropped-operand',
    'constant+1ulp',
    'scaled-read+8ulp',
    'shape+1',
    'split-floor-blocks',
    'split-short-tail',
    'split-unclamped-tail',
    'split-wrong-stride',
    'split-no-block-offset',
    'split-swapped-address',
    'split-max-accumulator',
    'legal-commuted',
    'legal-permuted-axes',
    'legal-reassociated-op',
  ])
    assert.ok(counts[cls] > 0, cls);
});
