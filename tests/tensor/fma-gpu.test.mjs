// IRWB-078-A (BACKLOG T11): the contracted corpus lowered to CUDA with __fmaf_rn is exact against the contracted
// program on the GB10, and __fmaf_rn agrees with the exact binary32 fma word for word. Needs the GPU machine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { checkLowering, compileTix, runTixCuda } from '../../dist/tensor/index.js';
import { contractPass, splitPass } from '../../dist/tensor/passes.js';
import { fmaF32 } from '../../dist/stdlib/num/fma.js';
import { adversarialCases } from '../stdlib/fma-oracle.mjs';

const corpus = name =>
  compileTix(readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'));
const contract = (p, current = p.current) => ({
  origin: p.origin,
  current: applyTransformationSync(contractPass, current, {
    inputs: { origin: p.origin, toleranceRule: 'running' },
  }).artifact,
});

test('the contracted corpus lowers exactly (fused kernels and one kernel per statement), and after split-sum', async () => {
  for (const name of ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp']) {
    const p = corpus(name);
    const split = applyTransformationSync(splitPass, p.current, {
      inputs: { origin: p.origin, toleranceRule: 'running' },
    }).artifact;
    for (const program of [contract(p), contract(p, split)])
      for (const fuse of [true, false])
        assert.deepEqual(
          await checkLowering(program, name, { fuse }),
          { accepted: true, relation: 'exact' },
          name,
        );
  }
});

test('__fmaf_rn on the GB10 is fmaF32 on every adversarial case', async () => {
  const p = compileTix(
    'fn f(x: f32[N], w: f32[N], z: f32[N]): f32[N] { y[i] = x[i] * w[i] + z[i]; return y; }',
  );
  const all = Object.values(adversarialCases(1024)).flat();
  const n = all.length;
  const inputs = Object.fromEntries(
    ['x', 'w', 'z'].map((name, k) => [name, { shape: [n], data: Float32Array.from(all, c => c[k]) }]),
  );
  const { data } = await runTixCuda(contract(p), 'f', inputs);
  let wrong = 0;
  all.forEach(([x, w, z], i) => {
    const want = fmaF32(x, w, z);
    if (!(Object.is(data[i], want) || (want !== want && data[i] !== data[i]))) wrong++;
  });
  assert.equal(wrong, 0);
});
