import assert from 'node:assert/strict';
import test from 'node:test';
import { compileTix, runTix } from '../../dist/tensor/index.js';
import { lowerParallelSums, splitTix } from '../../dist/tensor/cuda-split.js';
import { warpForm } from '../../dist/tensor/split-reduction.js';

test('split-K carries arbitrary chunk widths and schedules an ordered finish', () => {
  const original = compileTix('fn f(a:f32[M,K], b:f32[K,N]):f32[M,N]{ y[i,j]=sum(k) a[i,k]*b[k,j];return y;}');
  for (const width of [1, 3, 16]) {
    const { program, split } = splitTix(original, width);
    const { scheduled, unit, correspondence } = lowerParallelSums(program, 'f');
    assert.equal(split.relation, 'tolerance');
    assert.equal(split.obligations[0].id, 'tix.meaning-gate');
    assert.equal(scheduled.schedule.value.kernels[0].split.width, width);
    assert.equal(scheduled.results[0].changed, true);
    assert.deepEqual(correspondence.entities, [{ from: ['f/y'], to: ['k0'] }]);
    assert.match(unit.value.source, /const I chunk = blockIdx.z/);
    assert.match(unit.value.source, /chunk < chunks; \+\+chunk\) folded = __fadd_rn/);
    for (const k of [0, width + 1]) {
      const inputs = {
        a: { shape: [1, k], data: new Float32Array(k).fill(2) },
        b: { shape: [k, 1], data: new Float32Array(k).fill(3) },
      };
      assert.equal(runTix(program, 'f', inputs).data[0], 6 * k);
    }
  }
});

test('the warp program keeps the specified tree, handles ragged rows, and normalizes signed zero', () => {
  const original = compileTix('fn f(x:f32[1,K]):f32[1]{ y[i]=sum(k) x[i,k];return y;}');
  const { program } = splitTix(original, 3);
  const tree = program.current.value.functions[0].statements[0].expr;
  assert.ok(warpForm(tree));
  const changed = structuredClone(tree);
  changed.args.reverse();
  assert.equal(warpForm(changed), undefined);
  const { unit } = lowerParallelSums(program, 'f');
  assert.match(unit.value.source, /__shfl_down_sync\(0xffffffffu, warp_sum, 16\)/);
  const run = (p, data) => runTix(p, 'f', { x: { shape: [1, data.length], data } }).data[0];
  assert.equal(run(program, new Float32Array(0)), 0);
  assert.equal(run(program, Float32Array.of(-0, -0)), 0);
  const data = new Float32Array(33);
  data[0] = 1e8;
  data[1] = -1e8;
  data[32] = 1;
  assert.equal(run(original, data), 1);
  assert.equal(run(program, data), 0);
});
