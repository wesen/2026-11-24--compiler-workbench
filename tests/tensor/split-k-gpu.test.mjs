// IRWB-077-A (T10): the split strategy's CUDA units checked exactly on the GB10 against the split program, and
// plants in the fold rejected. Needs the GPU machine (tools/cuda-remote.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyTransformationSync } from '../../dist/framework/index.js';
import { checkLowering, compileTix } from '../../dist/tensor/index.js';
import { checkCudaLowering, cudaArtifact } from '../../dist/tensor/cuda-contract.js';
import { splitKPass, splitMaxPass } from '../../dist/tensor/split-k.js';
import { checkSplitLowering, lowerSplitCuda } from '../../dist/tensor/split-lowering.js';

function split(text, width) {
  const p = compileTix(text);
  const inputs = { toleranceRule: 'running' },
    origin = p.origin;
  const k = applyTransformationSync(splitKPass, p.current, { params: { width }, origin, inputs }).artifact;
  return {
    origin: p.origin,
    current: applyTransformationSync(splitMaxPass, k, { params: { width }, origin, inputs }).artifact,
  };
}
const corpus = name => readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');

test('split units are exact against the split program (width 3: several chunks and short tails per case)', async () => {
  const features = readFileSync(new URL('./fixtures/schedule-features.tix', import.meta.url), 'utf8');
  const programs = [...['matmul', 'softmax', 'attention', 'mlp'].map(corpus), features];
  for (const text of programs) {
    const q = split(text, 3);
    // one function at a time: the GPU machine's sshd drops connections past ten pending
    for (const f of q.current.value.functions)
      assert.deepEqual(await checkSplitLowering(q, f.name), { accepted: true, relation: 'exact' }, f.name);
  }
});

test('checkLowering with split checks the split unit, as checkSplitLowering does', async () => {
  const q = split(corpus('matmul'), 3);
  assert.deepEqual(await checkLowering(q, 'matmul', { split: true }), await checkSplitLowering(q, 'matmul'));
  assert.deepEqual(await checkLowering(q, 'matmul', { split: true }), { accepted: true, relation: 'exact' });
});

test('a fold in another chunk order is rejected; swapping the first two chunks is the same sum and is not', async () => {
  const q = split(corpus('matmul'), 3);
  const unit = lowerSplitCuda(q, 'matmul').value;
  const index = '(fb * chunks + s)';
  assert.ok(unit.source.includes(index));
  const planted = order =>
    cudaArtifact('matmul', unit.source.replace(index, `(fb * chunks + (${order}))`), unit.kernels);
  // chunks 1 and 2 exchanged: ((p0 + p2) + p1) rounds differently from ((p0 + p1) + p2)
  const swapped = await checkCudaLowering(
    q.current,
    'matmul',
    planted('(s == 1 || s == 2) && chunks >= 3 ? 3 - s : s'),
  );
  assert.equal(swapped.accepted, false);
  assert.match(swapped.reason, /expected .* got /);
  // chunks 0 and 1 exchanged: (0 + p1) + p0 = p1 + p0 = p0 + p1, the same words
  const same = await checkCudaLowering(q.current, 'matmul', planted('s < 2 && chunks >= 2 ? 1 - s : s'));
  assert.equal(same.accepted, true);
});

test('warp-lane split reductions (one-statement kernels) are exact against the split program', async () => {
  for (const text of [
    'fn r(x: f32[N,C]): f32[N] { s[i] = sum(j) x[i,j]; return s; }',
    'fn r(x: f32[N,C]): f32[N] { s[i] = max(j) x[i,j]; return s; }',
    'fn r(x: f32[N,C]): f32[N,C] { y[i,j] = x[i,j] / (sum(k) x[i,k] * x[i,k] + 1); return y; }',
  ])
    for (const width of [1, 3]) {
      const q = split(text, width);
      assert.match(lowerSplitCuda(q, 'r').value.source, /__shfl_sync/);
      assert.deepEqual(
        await checkSplitLowering(q, 'r'),
        { accepted: true, relation: 'exact' },
        `${text} ${width}`,
      );
    }
});
