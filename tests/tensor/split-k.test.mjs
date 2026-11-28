// IRWB-077-A (T10): the split-k and split-max passes, the split-aware schedule strategy and its printing, without
// the GPU (split-k-gpu.test.mjs checks the lowering on the GPU).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { compileTix, cudaSource } from '../../dist/tensor/index.js';
import { evaluate } from '../../dist/tensor/evaluate.js';
import * as S from '../../dist/tensor/schedule.js';
import {
  chooseLoops,
  scheduleFunction,
  scheduleSplitFunction,
  splitSelection,
} from '../../dist/tensor/strategy.js';
import { hasSplit, splitKPass, splitMaxPass } from '../../dist/tensor/split-k.js';
import { visit } from '../../dist/tensor/model.js';
import { contractPass } from '../../dist/tensor/passes.js';
import { lowerSplitCuda } from '../../dist/tensor/split-lowering.js';

const corpusText = name =>
  readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
const corpusNames = ['matmul', 'softmax', 'layernorm', 'attention', 'mlp', 'conv2d'];
const gate = p => ({ origin: p.origin, toleranceRule: 'running' });
function splitProgram(text, width, maxWidth) {
  const p = compileTix(text);
  let current = applyTransformationSync(splitKPass, p.current, {
    params: { width },
    inputs: gate(p),
  }).artifact;
  if (maxWidth)
    current = applyTransformationSync(splitMaxPass, current, {
      params: { width: maxWidth },
      inputs: gate(p),
    }).artifact;
  return { origin: p.origin, current };
}
const matmul = 'fn matmul(a: f32[M,K], b: f32[K,N]): f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }';
// the reduction axis's id, as the parser names it
const k = compileTix(matmul).current.value.functions[0].statements[0].expr.axes[0].id;

test('split-k rewrites a one-axis sum into chunks of the width and sums every term once', () => {
  for (const width of [1, 3, 8]) {
    const { current } = splitProgram(matmul, width);
    const [s] = current.value.functions[0].statements;
    assert.equal(s.expr.axes[0].extent.kind, 'blocks');
    assert.equal(s.expr.axes[0].extent.width, width);
    assert.equal(s.expr.body.axes[0].extent.kind, 'tail');
    for (const k of [0, 1, 7, 9]) {
      // integers sum exactly in f64, so the split and the original agree whatever the order
      const inputs = {
        a: { shape: [1, k], data: Float32Array.from({ length: k }, (_, i) => i + 1) },
        b: { shape: [k, 1], data: Float32Array.from({ length: k }, () => 1) },
      };
      assert.equal(evaluate(current.value.functions[0], inputs, 'f64').data[0], (k * (k + 1)) / 2);
    }
  }
});

test('split-k holds against the origin under the running bound on every corpus program, split-max exactly', () => {
  for (const name of corpusNames)
    for (const width of [2, 32]) {
      const p = compileTix(corpusText(name));
      const k = applyTransformationSync(splitKPass, p.current, { params: { width }, inputs: gate(p) });
      const m = applyTransformationSync(splitMaxPass, k.artifact, { params: { width }, inputs: gate(p) });
      // conv2d's sum has three axes and is left as it is; every other program has a split sum
      assert.equal(hasSplit(m.artifact.value.functions[0]), name !== 'conv2d', name);
    }
  assert.equal(splitMaxPass.relation, 'exact');
  assert.equal(splitKPass.relation, 'tolerance');
});

test('a named statement whose reduction is already split is an error; a width must be a positive integer', () => {
  const once = splitProgram(matmul, 4).current;
  assert.throws(
    () =>
      applyTransformationSync(splitKPass, once, {
        params: { width: 2, statements: ['y'] },
        inputs: gate(compileTix(matmul)),
      }),
    /matmul\/y's sum is already split; a nested split needs/,
  );
  for (const width of [0, 2.5, -1])
    assert.throws(
      () =>
        applyTransformationSync(splitKPass, compileTix(matmul).current, {
          params: { width },
          inputs: gate(compileTix(matmul)),
        }),
      /the width must be a positive integer/,
    );
});

test('the split-aware contraction form: the chunk is a batch dim, the lane the reduction; today the form is refused', () => {
  const s = splitProgram(matmul, 8).current.value.functions[0].statements[0];
  assert.equal(S.contractionForm(s), 'it does not have exactly one reduction');
  const form = S.contractionForm(s, new Set(['y']), { split: true });
  const [i, j] = s.axes.map(a => a.id);
  assert.deepEqual(form.dims, { b: [`${k}/chunk`], m: [i], n: [j], r: [`${k}/lane`] });
  assert.deepEqual(form.split, { chunk: `${k}/chunk` });
  // a split max is not a contraction, nor is a split whose inner sum is over another axis
  const max = splitProgram(
    'fn f(a: f32[M,K], b: f32[K,N]): f32[M,N] { y[i,j] = max(k) a[i,k] * b[k,j]; return y; }',
    2,
    2,
  ).current.value.functions[0].statements[0];
  assert.equal(typeof S.contractionForm(max, new Set(['y']), { split: true }), 'string');
});

test('the split strategy changes nothing for a program without a split, and today lowers a split program as before', () => {
  for (const name of corpusNames) {
    const p = compileTix(corpusText(name));
    const fn = p.current.value.functions[0];
    assert.equal(lowerSplitCuda(p, fn.name).value.source, cudaSource(p, fn.name), name);
  }
  const split = splitProgram(matmul, 8);
  const fn = split.current.value.functions[0];
  assert.deepEqual(
    scheduleFunction(fn, true).schedule.value.kernels.map(k => k.kind),
    ['pointwise'],
  );
  const kernels = scheduleSplitFunction(fn, true).schedule.value.kernels;
  assert.deepEqual(JSON.parse(JSON.stringify(kernels.map(k => [k.kind, k.split]))), [
    ['contraction', { chunk: `${k}/chunk`, fold: 'serial' }],
  ]);
});

test('a split loop plan is checked by the same legality: binding the lane to a block index is a reassociation', () => {
  const fn = splitProgram(matmul, 8).current.value.functions[0];
  const initial = S.initialSchedule(fn).value;
  const plan = chooseLoops(initial, { split: true });
  assert.equal(plan.kernels[0].split, true);
  // a split kernel's launch rule counts lanes per chunk (strategy.ts splitSelection)
  assert.deepEqual(plan.kernels[0].select, splitSelection);
  assert.deepEqual(S.loopsEligible(initial, plan), { ok: true });
  const bad = structuredClone(plan);
  bad.kernels[0].variants[2].loops.find(l => l.id === 'r.0').bind = 'block.x';
  bad.kernels[0].variants[2].loops.find(l => l.id === 'n.0').bind = 'serial';
  const verdict = S.loopsEligible(initial, bad);
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /reduction loop r\.0 is bound to block\.x/);
  // the same plan without the split flag names a kernel today's form refuses
  const unflagged = structuredClone(plan);
  delete unflagged.kernels[0].split;
  assert.match(S.loopsEligible(initial, unflagged).reason, /y: it does not have exactly one reduction/);
});

test('the split unit: phase 1 stores chunk partials, phase 2 folds them in chunk order from +0', () => {
  const unit = lowerSplitCuda(splitProgram(matmul, 256), 'matmul').value;
  const { source } = unit;
  assert.match(
    source,
    /partial\[\(static_cast<U>\(blockIdx\.z\) \* extent_m \+ m\) \* extent_n \+ n\] = acc\[i\]\[j\];/,
  );
  assert.match(source, /__global__ void __launch_bounds__\(256\) k0_fold\(/);
  assert.match(
    source,
    /float acc = 0\.0f;\n\s+for \(U s = 0; s < chunks; \+\+s\)\n\s+acc = __fadd_rn\(acc, partial\[/,
  );
  assert.match(source, /if \(extent_b_k0\) k0<1><<</);
  assert.equal(unit.kernels[0].variants, 4);
  // the accumulation of each chunk is today's line (T11's), unchanged
  assert.match(source, /acc\[i\]\[j\] = __fadd_rn\(acc\[i\]\[j\], __fmul_rn\(a\[i\], b\[j\]\)\);/);
});

test('a one-statement kernel with a split reduction runs on warp lanes; others are refused with the reason', () => {
  const rowSum = 'fn r(x: f32[N,C]): f32[N] { s[i] = sum(j) x[i,j]; return s; }';
  const split = splitProgram(rowSum, 32);
  const fn = split.current.value.functions[0];
  const { schedule } = scheduleSplitFunction(fn, true);
  assert.deepEqual(
    schedule.value.kernels.map(k => k.warp),
    [true],
  );
  const { source } = lowerSplitCuda(split, 'r').value;
  assert.match(
    source,
    /const U thread = \(static_cast<U>\(blockIdx\.x\) \* blockDim\.x \+ threadIdx\.x\) \/ 32;/,
  );
  assert.match(source, /__shfl_sync\(0xffffffffu, v1, static_cast<int>\(t\)\);\n\s+v0 = __fadd_rn\(v0, q\);/);
  assert.match(source, /if \(lane == 0\) result\[thread\] = v0;/);
  assert.match(source, /k0<<<\(t1\.size \* 32 - 1\) \/ 256 \+ 1, 256>>>/);
  // today's lowering of the same program: one thread per row, as before
  assert.doesNotMatch(cudaSource(split, 'r'), /__shfl_sync/);
  // an unsplit row sum, and a fused kernel, are not warp kernels
  const plain = compileTix(rowSum).current.value.functions[0];
  assert.match(S.warpViolation(S.initialSchedule(plain).value, 'k0'), /has no outermost split reduction/);
  const softmax = splitProgram(corpusText('softmax'), 32).current.value.functions[0];
  const fused = scheduleSplitFunction(softmax, true).schedule.value;
  assert.match(S.warpViolation(fused, 'k0'), /has 4 statements, not one/);
  assert.equal(S.warpPass.eligible({ before: { value: fused }, params: { kernels: ['k0'] } }).ok, false);
});

test('IRWB-085-B: split-k after contract still splits the fused sums and drops the mark (pinned)', () => {
  // What the shared signature would change: split-k matches a fused sum as `reduce:sum` (its own matching
  // signature, splitSig), and the rule builds a fresh unfused reduction, so the `contract` mark is dropped rather
  // than carried or refused. IRWB-083's probe 02 recorded these counts at the round start; keeping them is
  // IRWB-085-B's decision 4A-1(a), and deciding what split-k *should* do with a fused sum is lane 2C's.
  const counts = fn => {
    let sums = 0,
      fused = 0,
      split = 0;
    for (const s of fn.statements)
      visit(s.expr, e => {
        if (e.kind !== 'reduce' || e.op !== 'sum') return;
        sums++;
        if (e.fused) fused++;
        if (e.axes.some(a => a.extent.kind !== 'dim')) split++;
      });
    return { sums, fused, split };
  };
  const expected = {
    matmul: { contracted: { sums: 1, fused: 1, split: 0 }, after: { sums: 2, fused: 0, split: 2 } },
    mlp: { contracted: { sums: 2, fused: 2, split: 0 }, after: { sums: 4, fused: 0, split: 4 } },
    attention: { contracted: { sums: 3, fused: 2, split: 0 }, after: { sums: 6, fused: 0, split: 6 } },
  };
  for (const [name, e] of Object.entries(expected)) {
    const p = compileTix(corpusText(name));
    const contracted = applyTransformationSync(contractPass, p.current, { inputs: gate(p) });
    assert.deepEqual(counts(contracted.artifact.value.functions[0]), e.contracted, `${name}: after contract`);
    const split = applyTransformationSync(splitKPass, contracted.artifact, {
      params: { width: 4 },
      inputs: gate(p),
    });
    assert.equal(split.changed, true, `${name}: contract leaves a sum for split-k`);
    assert.deepEqual(counts(split.artifact.value.functions[0]), e.after, `${name}: after split-k`);
  }
});
