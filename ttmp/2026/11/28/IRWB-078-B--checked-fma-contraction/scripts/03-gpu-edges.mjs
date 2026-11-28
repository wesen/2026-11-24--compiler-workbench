// Direct bit checks beyond the generated lowering contract, including padded lanes.
import assert from 'node:assert/strict';
import { compileTix, cudaSource } from '../../../../../../dist/tensor/index.js';
import { evaluate } from '../../../../../../dist/tensor/evaluate.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';
import { emittedKernels } from '../../../../../../dist/tensor/cuda-source.js';
const tiny = 2 ** -149;
const matrix = data => ({ shape: [1, data.length], data: Float32Array.from(data) });
for (const [source, inputs] of [
  [
    'fn f(x:f32[M,K],y:f32[K,N]):f32[M,N]{z[i,j]=sum(k)x[i,k]*y[k,j];return z;}',
    { x: matrix([-tiny]), y: matrix([0.5]) },
  ],
  [
    'fn f(x:f32[M,K],y:f32[M,K],z:f32[M,K]):f32[M,K]{v[i,j]=x[i,j]*y[i,j]+z[i,j];return v;}',
    {
      x: matrix([1 + 2 ** -23, 1 + 2 ** -23, -tiny, -0]),
      y: matrix([1.5, 1.5, 0.5, 1]),
      z: matrix([tiny, -tiny, 0, -0]),
    },
  ],
]) {
  const p = compileTix(source);
  const current = applyTransformationSync(contractPass, p.current, { inputs: { origin: p.origin } }).artifact;
  const fn = current.value.functions[0],
    code = cudaSource({ ...p, current }, fn.name);
  const expected = evaluate(fn, inputs, 'f32').data;
  const modes = Math.max(1, ...emittedKernels(code).map(k => k.variants ?? 1));
  for (let v = 0; v < modes; v++) {
    const [got] = await runCudaBatch(code, fn, [inputs], modes > 1 ? { variant: v } : {});
    assert.deepEqual(got.data, expected);
  }
  console.log({ modes, words: [...new Uint32Array(expected.buffer)].map(w => w.toString(16)) });
}
