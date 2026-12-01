// IRWB-078-A (BACKLOG T11): the contracted corpus lowered to CUDA with __fmaf_rn is exact against the contracted
// program on the GB10, and __fmaf_rn agrees with the exact binary32 fma word for word. Needs the GPU machine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyTransformationSync } from '../../dist/framework/index.js';
import { checkLowering, compileTix, runTix, runTixCuda } from '../../dist/tensor/index.js';
import { contractPass, splitPass } from '../../dist/tensor/passes.js';
import { fmaF32 } from '../../dist/stdlib/num/fma.js';
import { adversarialCases } from '../stdlib/fma-oracle.mjs';

const corpus = name =>
  compileTix(readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'));
const contract = (p, current = p.current) => ({
  origin: p.origin,
  current: applyTransformationSync(contractPass, current, {
    origin: p.origin,
    inputs: { toleranceRule: 'running' },
  }).artifact,
});

test('the contracted corpus lowers exactly (fused kernels and one kernel per statement), and after split-sum', async () => {
  for (const name of ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp']) {
    const p = corpus(name);
    const split = applyTransformationSync(splitPass, p.current, {
      origin: p.origin,
      inputs: { toleranceRule: 'running' },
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

// IRWB-074 (coordinator, after the round 6 merge): a fused accumulation can round to −0 (a tiny negative product
// on +0), which an unfused sum from +0 never does; a padded tile step `fma(0, 0, −0)` would then give +0. At
// reductions that are not a multiple of the tile depth, the tiled kernel must keep the −0 the program means.
test('a fused GEMM keeps a −0 result at reduction lengths that pad the tile', async () => {
  const mm = compileTix(
    'fn mm(a:f32[M,K], b:f32[K,N]):f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }',
  );
  const program = contract(mm);
  const words = v => Array.from(new Uint32Array(v.data.buffer, v.data.byteOffset, v.data.length));
  for (const [m, n, k] of [
    [300, 200, 77],
    [257, 129, 1],
    [200, 130, 300],
  ]) {
    const inputs = {
      a: { shape: [m, k], data: new Float32Array(m * k).fill(-(2 ** -80)) },
      b: { shape: [k, n], data: new Float32Array(k * n).fill(2 ** -80) },
    };
    const want = runTix(program, 'mm', inputs);
    assert.ok(Object.is(want.data[0], -0), 'the meaning is −0');
    assert.deepEqual(words(await runTixCuda(program, 'mm', inputs)), words(want), `${m}x${n}x${k}`);
  }
});
