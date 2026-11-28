// IRWB-074 probe 1: does the tiled fused GEMM keep a −0 result when the reduction length pads the tile?
//   node <ticket>/scripts/01-fused-negative-zero.mjs   (needs the GPU machine; run after npm run build)
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix, runTix, runTixCuda } from '../../../../../../dist/tensor/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
const mm = compileTix('fn mm(a:f32[M,K], b:f32[K,N]):f32[M,N] { y[i,j] = sum(k) a[i,k] * b[k,j]; return y; }');
const program = {
  origin: mm.origin,
  current: applyTransformationSync(contractPass, mm.current, { inputs: { origin: mm.origin, toleranceRule: 'running' } }).artifact,
};
const sign = x => (Object.is(x, -0) ? '-0' : Object.is(x, 0) ? '+0' : String(x));
for (const [m, n, k] of [[300, 200, 77], [257, 129, 1], [200, 130, 300]]) {
  const inputs = {
    a: { shape: [m, k], data: new Float32Array(m * k).fill(-(2 ** -80)) },
    b: { shape: [k, n], data: new Float32Array(k * n).fill(2 ** -80) },
  };
  const want = runTix(program, 'mm', inputs);
  try {
    const got = await runTixCuda(program, 'mm', inputs);
    let differ = 0;
    for (let i = 0; i < want.data.length; i++) if (!Object.is(got.data[i], want.data[i])) differ++;
    console.log(`${m}x${n}x${k}: meaning ${sign(want.data[0])}, GPU ${sign(got.data[0])}; ${differ} of ${want.data.length} differ; lowering ${got.lowering.status}`);
  } catch (e) {
    console.log(`${m}x${n}x${k}: threw ${String(e.message).slice(0, 300)}`);
  }
}
