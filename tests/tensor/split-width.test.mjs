// IRWB-074: a split extent carries its own width (default 4); a tail splits by its block's width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTix } from '../../dist/tensor/index.js';
import { evaluate } from '../../dist/tensor/evaluate.js';
import { TixIR } from '../../dist/tensor/ir.js';
import { add, variable } from '../../dist/stdlib/affine/forms.js';

const source = compileTix('fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}').origin.value;
/** The sum over `k` split by `w` (blocks of lanes), with the tail's width `tw`; `w` undefined is the default. */
function splitBy(w, tw = w) {
  const m = structuredClone(source);
  const s = m.functions[0].statements[0];
  const { dim } = s.expr.axes[0].extent;
  const at = add(variable('k/lane'), variable('k/block'), Number.isInteger(w) ? w : 4);
  s.expr = {
    kind: 'reduce',
    op: 'sum',
    axes: [{ id: 'k/block', extent: { kind: 'blocks', dim, rounding: 'ceil', ...(w && { width: w }) } }],
    body: {
      kind: 'reduce',
      op: 'sum',
      axes: [{ id: 'k/lane', extent: { kind: 'tail', dim, block: 'k/block', ...(tw && { width: tw }) } }],
      body: { ...s.expr.body, indices: [s.expr.body.indices[0], at] },
    },
  };
  return m;
}
const run = (m, k) =>
  evaluate(
    m.functions[0],
    { x: { shape: [1, k], data: Float32Array.from({ length: k }, (_, i) => i + 1) } },
    'f64',
  ).data[0];

test('a split of any width sums every element once', () => {
  for (const w of [undefined, 1, 3, 8, 16])
    for (const k of [0, 1, 7, 8, 9, 33]) {
      const m = splitBy(w);
      TixIR.validate(m);
      assert.equal(run(m, k), (k * (k + 1)) / 2, `width ${w}, K=${k}`);
    }
});

test('the default width and an explicit 4 are the same split, and the default leaves no field', () => {
  assert.equal(JSON.stringify(splitBy(undefined)).includes('width'), false);
  for (const k of [5, 12]) assert.equal(run(splitBy(undefined), k), run(splitBy(4), k));
});

test('a tail whose width differs from its block, or a width that is not a positive integer, is invalid', () => {
  assert.throws(() => TixIR.validate(splitBy(8, 4)), /Invalid split width/);
  assert.throws(() => TixIR.validate(splitBy(0.5, 0.5)), /Invalid split width/);
  assert.throws(() => TixIR.validate(splitBy(-2, -2)), /Invalid split width/);
});
