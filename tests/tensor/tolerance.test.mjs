// IRWB-073-B (BACKLOG T4, F15, F22): the `running` tolerance rule of the Tix meaning gate, its error bound, and
// the mutant generator. The default rule (`fixed`) is covered by passes.test.mjs and is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileTix, optimizeTix } from '../../dist/tensor/index.js';
import { cases, meaningGate, runningVerdict, seed } from '../../dist/tensor/contract.js';
import { evaluate, evaluateBounded } from '../../dist/tensor/evaluate.js';
import { constantBound, opBound, sumBound, U } from '../../dist/tensor/error-bound.js';
import { inlinePass, splitPass } from '../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { runSync, step } from '../../dist/framework/strategy/index.js';
import { createIRArtifact } from '../../dist/framework/ir/index.js';
import { seededRandom } from '../../dist/framework/contracts/index.js';
import { adapter, TixIR } from '../../dist/tensor/ir.js';
import { CLASSES, legal, mutants } from './mutants.mjs';

/**
 * One step of `t` under the synchronous driver, without the chain's certificate: what the deleted
 * `applyOutcomeSync` gave (IRWB-121, 5P-2).
 */
const outcomeOf = (t, input, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = runSync(step(t, { also: ensures, outputId, params }), input, {
    ...ctx,
    params,
  });
  return outcome;
};

const PROGRAMS = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const corpus = name => compileTix(fs.readFileSync(`corpus/tensor/${name}/main.tix`, 'utf8'));
const checked = (p, pass, relation, rule) => {
  const gate = meaningGate(p.origin, relation, { rule });
  return applyTransformationSync(
    {
      ...pass,
      obligations: {
        ...pass.obligations,
        ensures: [{ id: 'gate', check: ({ before, candidate }) => gate(before, candidate) }],
      },
    },
    p.current,
  );
};
const rejected = e => e.code === 'contractRejected' && e.evidence.disagree > 0;
const mutate = (pass, change) => ({
  ...pass,
  prepare(ctx) {
    const native = structuredClone(pass.prepare(ctx).native);
    change(native.functions[0].statements.at(-1).expr);
    return { native };
  },
});

test('the operator rules: exact propagated error plus one rounding; no claim where the result may not be finite', () => {
  assert.equal(constantBound(1), 0);
  assert.equal(constantBound(0.1), Math.abs(Math.fround(0.1) - 0.1));
  // exact operands: one rounding of the result
  assert.equal(opBound('+', 1, 0, 2, 0, 3), U * 3);
  assert.equal(opBound('neg', 1, 0.5, 0, 0, -1), 0.5);
  assert.equal(opBound('max', 1, 0.25, 2, 0.5, 2), 0.5);
  // a divisor that may be zero, a log or sqrt argument that may be negative, an overflow
  assert.equal(opBound('/', 1, 0, 1e-3, 1e-3, 1e3), Infinity);
  assert.equal(opBound('log', 1e-3, 1e-3, 0, 0, Math.log(1e-3)), Infinity);
  assert.equal(opBound('sqrt', 1e-3, 2e-3, 0, 0, Math.sqrt(1e-3)), Infinity);
  assert.equal(opBound('*', 1e30, 0, 1e30, 0, 1e60), Infinity);
  assert.equal(opBound('tanh', 0, Infinity, 0, 0, 0), Infinity);
  // a sum in any order: no additions for one term, gamma(n-1) of the magnitudes otherwise
  assert.equal(sumBound(0, 0, 0), 0);
  assert.equal(sumBound(1, 5, 0.25), 0.25);
  assert.equal(sumBound(3, 6, 0), ((2 * U) / (1 - 2 * U)) * 6);
  assert.equal(sumBound(2, 4e38, 0), Infinity);
});

test('the verdict: identical non-finite values agree; no claim is inconclusive; otherwise the bound decides', () => {
  assert.equal(runningVerdict(NaN, Infinity, NaN), 'agree');
  assert.equal(runningVerdict(-Infinity, Infinity, -Infinity), 'agree');
  assert.equal(runningVerdict(Infinity, Infinity, -Infinity), 'inconclusive');
  assert.equal(runningVerdict(Infinity, Infinity, 5), 'inconclusive');
  assert.equal(runningVerdict(1, Infinity, 7), 'inconclusive');
  assert.equal(runningVerdict(1, 1e-7, 1 + 5e-8), 'agree');
  assert.equal(runningVerdict(1, 1e-7, 1.000001), 'differ');
  assert.equal(runningVerdict(1, 1e-7, NaN), 'differ');
});

test("soundness on the corpus: the origin's f32 result and every pass's stay within the bound on the gate's cases", () => {
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const origin = p.origin.value.functions[0];
    const forms = [['split-sum'], ['inline'], ['inline', 'split-sum']].map(
      passes => optimizeTix(p, passes).program.current.value.functions[0],
    );
    let compared = 0;
    for (const c of cases(origin, origin, 'tolerance', seededRandom(seed), false, 'running')) {
      const tracked = evaluateBounded(origin, c.inputs);
      // tracking does not change the f64 value
      assert.deepEqual(tracked.data, evaluate(origin, c.inputs, 'f64').data);
      for (const fn of [origin, ...forms]) {
        const got = evaluate(fn, c.inputs, 'f32');
        got.data.forEach((b, i) => {
          const verdict = runningVerdict(tracked.data[i], tracked.bound[i], b);
          assert.notEqual(verdict, 'differ', `${name} [${c.shapeValues}] ${c.stream} element ${i}`);
          if (verdict === 'agree') compared++;
        });
      }
    }
    assert.ok(compared > 0, name);
  }
});

test('every corpus pass accepted under the fixed rule is accepted under the running rule', () => {
  for (const name of PROGRAMS) {
    const p = corpus(name);
    for (const passes of [['split-sum'], ['inline'], ['inline', 'split-sum'], ['split-sum', 'inline']]) {
      assert.ok(
        optimizeTix(p, passes).steps.every(s => s.accepted),
        `${name} ${passes} (fixed)`,
      );
      // the same sequence through the passes' own obligation, with the rule as an application input
      let current = p.current;
      for (const pass of passes)
        current = applyTransformationSync(pass === 'inline' ? inlinePass : splitPass, current, {
          inputs: { origin: p.origin, toleranceRule: 'running' },
        }).artifact;
      assert.equal(current.revision, optimizeTix(p, passes).program.current.revision, `${name} ${passes}`);
    }
  }
});

test('F15: an ill-conditioned origin is a false rejection under the fixed rule and accepted under the running rule', () => {
  // every term (2^24 + x) - 2^24 loses x's low bits in f32, so the origin's own f32 result is far from its f64
  // result: no f32 evaluation can meet a bound relative to the f64 sum. The split is a legal reassociation.
  const p = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}');
  assert.throws(() => checked(p, splitPass, 'tolerance', 'fixed'), rejected);
  assert.equal(checked(p, splitPass, 'tolerance', 'running').changed, true);
  // The price: each term carries an f32 error of up to 1, so a bug that changes the result by less than that per
  // term is inside the origin's own rounding error. The split that drops the tail (terms in [-1, 1]) is accepted;
  // a bug that adds 4 to every term is rejected.
  const dropsTail = mutate(splitPass, e => {
    e.axes[0].extent.rounding = 'floor';
  });
  assert.equal(checked(p, dropsTail, 'tolerance', 'running').changed, true);
  const addsFour = mutate(splitPass, e => {
    e.body.body = { kind: 'op', op: '+', args: [e.body.body, { kind: 'literal', text: '4' }] };
  });
  assert.throws(() => checked(p, addsFour, 'tolerance', 'running'), rejected);
});

test('F22: a dropped tail at small scale hides under the fixed absolute term and is rejected under the running rule', () => {
  const p = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k]*0.0000001;return y;}');
  const bad = mutate(splitPass, e => {
    e.axes[0].extent.rounding = 'floor';
  });
  assert.equal(checked(p, bad, 'tolerance', 'fixed').changed, true);
  assert.throws(() => checked(p, bad, 'tolerance', 'running'), rejected);
  assert.equal(checked(p, splitPass, 'tolerance', 'running').changed, true);
});

test('non-finite references: a case the fixed rule does not sample is compared, and identical values agree', () => {
  // the signed stream makes some sums negative: log is NaN there in f64 and in f32
  const p = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=log(sum(k)x[i,k]);return y;}');
  assert.equal(checked(p, splitPass, 'tolerance', 'running').changed, true);
  // D5 (IRWB-090-A): a function with no conclusive case does not reject the transformation; the check is
  // `unknown`, the application is undecided, and the candidate is not published (a rejection publishes nothing
  // either, so the published revisions are the same)
  const never = compileTix('fn f(x:f32[N,K]):f32[N]{y[i]=(sum(k)x[i,k])/(x[i,0]-x[i,0]);return y;}');
  const outcome = outcomeOf(splitPass, never.current, {
    inputs: { origin: never.origin, toleranceRule: 'running' },
  });
  assert.equal(outcome.status, 'undecided');
  assert.equal(outcome.evidence.verdict, 'unknown');
  assert.match(outcome.evidence.reason, /No conclusive case for f/);
  // today's driver still throws the same error, now carrying the unknown verdict on its evidence
  assert.throws(
    () => checked(never, splitPass, 'tolerance', 'running'),
    e =>
      /No conclusive case for f/.test(e.message + JSON.stringify(e.evidence ?? '')) &&
      e.evidence?.verdict === 'unknown',
  );
});

test('mutants: every class has members on the corpus, sites are stable, and each mutant differs from its base', () => {
  const count = {};
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const base = optimizeTix(p, ['split-sum']).program.current.value.functions[0];
    const list = mutants(base);
    assert.deepEqual(
      list.map(m => m.site + m.op),
      mutants(base).map(m => m.site + m.op),
    );
    for (const m of list) {
      count[m.cls] = (count[m.cls] ?? 0) + 1;
      assert.notDeepEqual(m.fn, base, `${name} ${m.op} ${m.site}`);
    }
  }
  assert.deepEqual(Object.keys(count).sort(), [...CLASSES].sort());
  assert.equal(
    Object.values(count).reduce((a, b) => a + b),
    903,
  );
});
