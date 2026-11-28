// IRWB-078-A (BACKLOG T11): the `fma` op and fused sums in Tix, the `contract` pass under
// the tolerance gate, the bound on contracted programs, and the emission of __fmaf_rn exactly at the marks.
// The binary32 fma itself is tested in tests/stdlib/fma.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileTix, cudaSource } from '../../dist/tensor/index.js';
import { cases, runningVerdict, seed } from '../../dist/tensor/contract.js';
import { evaluate, evaluateBounded } from '../../dist/tensor/evaluate.js';
import { fmaF32 } from '../../dist/stdlib/num/fma.js';
import { ETA, fmaBound, fusedSumBound, sumBound, U } from '../../dist/tensor/error-bound.js';
import { contractPass, splitPass } from '../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { seededRandom } from '../../dist/framework/contracts/index.js';
import { TixIR } from '../../dist/tensor/ir.js';
import { visit } from '../../dist/tensor/model.js';

const PROGRAMS = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const corpus = name => compileTix(fs.readFileSync(`corpus/tensor/${name}/main.tix`, 'utf8'));
const same = (a, b) => Object.is(a, b) || (a !== a && b !== b);
const apply = (p, pass, rule, current = p.current) =>
  applyTransformationSync(pass, current, { inputs: { origin: p.origin, toleranceRule: rule } });
const contracted = p => ({ origin: p.origin, current: apply(p, contractPass, 'running').artifact });
const marks = fn => {
  let fma = 0,
    fused = 0;
  for (const s of fn.statements)
    visit(s.expr, e => {
      if (e.kind === 'op' && e.op === 'fma') fma++;
      if (e.kind === 'reduce' && e.fused) fused++;
    });
  return { fma, fused };
};

test('the IR admits fma with three arguments and fused sums of products only', () => {
  const fn = compileTix('fn f(x:f32[N],w:f32[N],z:f32[N]):f32[N]{y[i]=x[i]*w[i]+z[i];return y;}').origin.value
    .functions[0];
  const at = expr => ({ functions: [{ ...fn, statements: [{ ...fn.statements[0], expr }] }] });
  const [prod, z] = fn.statements[0].expr.args;
  TixIR.validate(at({ kind: 'op', op: 'fma', args: [...prod.args, z] }));
  assert.throws(() => TixIR.validate(at({ kind: 'op', op: 'fma', args: prod.args })), /Invalid operation/);
  const sum = compileTix('fn f(a:f32[M,K],b:f32[K]):f32[M]{y[i]=sum(k)a[i,k]*b[k];return y;}').origin.value
    .functions[0];
  const red = sum.statements[0].expr;
  const with_ = expr => ({ functions: [{ ...sum, statements: [{ ...sum.statements[0], expr }] }] });
  TixIR.validate(with_({ ...red, fused: true }));
  assert.throws(() => TixIR.validate(with_({ ...red, op: 'max', fused: true })), /Invalid fused reduction/);
  assert.throws(
    () => TixIR.validate(with_({ ...red, fused: true, body: red.body.args[0] })),
    /Invalid fused reduction/,
  );
});

test('contract marks the corpus multiply-adds and fused accumulations, and is idempotent', () => {
  const expected = {
    attention: { fma: 0, fused: 2 },
    conv2d: { fma: 0, fused: 1 },
    layernorm: { fma: 1, fused: 1 },
    matmul: { fma: 0, fused: 1 },
    mlp: { fma: 1, fused: 2 },
    softmax: { fma: 0, fused: 0 },
  };
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const c = contracted(p);
    assert.deepEqual(marks(c.current.value.functions[0]), expected[name], name);
    assert.equal(c.current.revision === p.current.revision, name === 'softmax', name);
    assert.equal(apply(p, contractPass, 'running', c.current).artifact.revision, c.current.revision, name);
  }
  // after split-sum the lanes' sum is fused; contract leaves no mark for split-sum to drop
  const p = corpus('matmul');
  const split = apply(p, splitPass, 'running').artifact;
  const both = apply(p, contractPass, 'running', split).artifact;
  assert.deepEqual(marks(both.value.functions[0]), { fma: 0, fused: 1 });
  const again = apply(p, splitPass, 'running', contracted(p).current).artifact;
  assert.equal(again.revision, contracted(p).current.revision, 'split-sum does not match a fused sum');
});

test('contraction keeps the f64 meaning bit for bit, and a fused sum is the in-order fmaF32 fold', () => {
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const origin = p.origin.value.functions[0],
      fused = contracted(p).current.value.functions[0];
    for (const c of cases(origin, origin, 'tolerance', seededRandom(seed), false, 'running'))
      assert.deepEqual(evaluate(fused, c.inputs, 'f64').data, evaluate(origin, c.inputs, 'f64').data, name);
  }
  const p = corpus('matmul');
  const fn = contracted(p).current.value.functions[0];
  const a = Float32Array.from({ length: 12 }, (_, i) => Math.fround(1 / (i + 3)));
  const b = Float32Array.from({ length: 8 }, (_, i) => Math.fround((i + 1) / 7));
  const y = evaluate(fn, { a: { shape: [3, 4], data: a }, b: { shape: [4, 2], data: b } }, 'f32').data;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      let acc = 0;
      for (let k = 0; k < 4; k++) acc = fmaF32(a[i * 4 + k], b[k * 2 + j], acc);
      assert.equal(y[i * 2 + j], acc);
    }
});

test('contract is accepted under the fixed and the running rule on every corpus program', () => {
  for (const name of PROGRAMS)
    for (const rule of ['fixed', 'running']) {
      const p = corpus(name);
      const { artifact } = apply(p, contractPass, rule);
      assert.equal(artifact.revision !== p.current.revision, name !== 'softmax', `${name} ${rule}`);
    }
});

test("the bound question, settled: today's running bound of the origin admits every contracted evaluation", () => {
  // design note section 5: a fused step is the model's product rounding with d = 0, n = 0; its own rounding is
  // covered by the addition's share and, in the subnormal range, by the product's unspent ETA
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const origin = p.origin.value.functions[0],
      fused = contracted(p).current.value.functions[0];
    const split = apply(p, contractPass, 'running', apply(p, splitPass, 'running').artifact).artifact.value
      .functions[0];
    let compared = 0;
    for (const c of cases(origin, origin, 'tolerance', seededRandom(seed), false, 'running')) {
      const tracked = evaluateBounded(origin, c.inputs);
      for (const fn of [fused, split])
        evaluate(fn, c.inputs, 'f32').data.forEach((b, i) => {
          const verdict = runningVerdict(tracked.data[i], tracked.bound[i], b);
          assert.notEqual(verdict, 'differ', `${name} [${c.shapeValues}] ${c.stream} element ${i}`);
          if (verdict === 'agree') compared++;
        });
    }
    assert.ok(compared > 0, name);
  }
  // a fused step that rounds inexactly in the subnormal range: 2^-126 + x1*y1 = 3 * 2^-150 exactly
  const p = compileTix('fn f(a:f32[1,K],b:f32[1,K]):f32[1]{y[i]=sum(k)a[i,k]*b[i,k];return y;}');
  const inputs = {
    a: { shape: [1, 2], data: Float32Array.of(1, -(1 - 3 * 2 ** -24)) },
    b: { shape: [1, 2], data: Float32Array.of(2 ** -126, 2 ** -126) },
  };
  const fused = contracted(p).current.value.functions[0];
  const got = evaluate(fused, inputs, 'f32').data[0];
  assert.equal(got, 2 ** -148);
  const ref = evaluateBounded(p.origin.value.functions[0], inputs);
  assert.equal(Math.abs(got - ref.data[0]), 2 ** -150);
  assert.equal(runningVerdict(ref.data[0], ref.bound[0], got), 'agree');
});

test('the FMA rules: one rounding with its absolute part; a fused sum of n products rounds n times', () => {
  assert.equal(fmaBound(1, 0, 2, 0, 3, 0, 5), U * 5 + ETA);
  assert.equal(fmaBound(1, 0.5, 2, 0.25, 3, 1, 5), 1 * 0.25 + 2 * 0.5 + 0.125 + 1 + U * (5 + 2.375) + ETA);
  // an fma whose result is subnormal: its error is below ETA, and only the absolute part bounds it
  const x = 1.5 * 2 ** -75,
    y = 2 ** -75;
  assert.ok(Math.abs(fmaF32(x, y, 0) - x * y) <= fmaBound(x, 0, y, 0, 0, 0, x * y));
  assert.ok(Math.abs(fmaF32(x, y, 0) - x * y) > U * x * y);
  assert.equal(fusedSumBound(0, 0, 0), 0);
  const g = n => (n * U) / (1 - n * U);
  assert.equal(fusedSumBound(1, 2, 0.5), 0.5 + g(1) * 2 + ETA * (1 + g(1)));
  assert.equal(fusedSumBound(3, 6, 0), g(3) * 6 + 3 * ETA * (1 + g(3)));
  assert.equal(fusedSumBound(2, 4e38, 0), Infinity);
  // against today's rule for n unfused terms of the same magnitudes: the product roundings are gone, one more
  // rounding per sum remains
  assert.ok(fusedSumBound(3, 6, 0) > sumBound(3, 6, 0));
});

test("soundness of the FMA rules: every contracted f32 result is within the contracted program's own bound", () => {
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const origin = p.origin.value.functions[0],
      fused = contracted(p).current.value.functions[0];
    let compared = 0;
    for (const c of cases(origin, origin, 'tolerance', seededRandom(seed), false, 'running')) {
      const own = evaluateBounded(fused, c.inputs);
      assert.deepEqual(own.data, evaluateBounded(origin, c.inputs).data);
      evaluate(fused, c.inputs, 'f32').data.forEach((b, i) => {
        const verdict = runningVerdict(own.data[i], own.bound[i], b);
        assert.notEqual(verdict, 'differ', `${name} [${c.shapeValues}] ${c.stream} element ${i}`);
        if (verdict === 'agree') compared++;
      });
    }
    assert.ok(compared > 0, name);
  }
});

test('the lowering emits __fmaf_rn exactly at the marks, and the unmarked source is unchanged', () => {
  for (const name of PROGRAMS) {
    const p = corpus(name);
    const plain = cudaSource(p, p.origin.value.functions[0].name),
      fused = cudaSource(contracted(p), p.origin.value.functions[0].name);
    assert.ok(!plain.includes('__fmaf_rn'), name);
    assert.equal(fused.includes('__fmaf_rn'), name !== 'softmax', name);
    if (name === 'softmax') assert.equal(fused, plain);
  }
  const p = corpus('matmul');
  const fused = cudaSource(contracted(p), 'matmul');
  assert.ok(fused.includes('acc[i][j] = __fmaf_rn(a[i], b[j], acc[i][j]);'));
  assert.ok(!fused.includes('__fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))'));
  // variant 0 (the scalar fold) and the tiled variants: no separate product rounding is left in the fold
  assert.match(fused, /(v\d+) = __fmaf_rn\([^;]*, \1\);/);
  // an explicit multiply-add: mlp's g, layernorm's y
  for (const name of ['mlp', 'layernorm']) {
    const q = corpus(name);
    const source = cudaSource(contracted(q), name);
    assert.match(source, /= __fmaf_rn\([^;]*\);/, name);
  }
  // an fma op in a program built directly: the emission is the op's three operands
  const f = compileTix('fn f(x:f32[N],w:f32[N],z:f32[N]):f32[N]{y[i]=x[i]*w[i]+z[i];return y;}');
  const source = cudaSource(contracted(f), 'f');
  assert.equal(source.match(/__fmaf_rn/g).length, 1);
  assert.ok(!source.includes('__fmul_rn'));
});
