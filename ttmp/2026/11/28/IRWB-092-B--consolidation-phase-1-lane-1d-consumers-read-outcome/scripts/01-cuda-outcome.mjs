// Probe: what applyOutcome returns for the three CUDA check paths (accepted, GPU counterexample, engine failure),
// compared with what today's catch in tensor/cuda-contract.ts reports. Run: node ttmp/.../scripts/01-cuda-outcome.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
await installVendor();
const { compileTix } = await import('../../../../../../dist/tensor/index.js');
const { createCudaLowering } = await import('../../../../../../dist/tensor/cuda-contract.js');
const { applyOutcome } = await import('../../../../../../dist/framework/passes/index.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { evaluate } = await import('../../../../../../dist/tensor/evaluate.js');

const p = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]+1;return y;}');
const engine = mode => async (_source, f, cases) => {
  if (mode === 'fail') throw Error('no engine on this machine');
  return cases.map(inputs => {
    const out = evaluate(f, inputs, 'f32');
    if (mode === 'ulp') {
      const w = new Uint32Array(out.data.buffer, out.data.byteOffset, out.data.length);
      for (let i = 0; i < w.length; i++)
        if (Number.isFinite(out.data[i]) && out.data[i] !== 0) {
          w[i] += 1;
          break;
        }
    }
    return { ...out, gpuMs: 0 };
  });
};

for (const mode of ['exact', 'ulp', 'fail']) {
  const check = createCudaLowering('probe-' + mode, engine(mode));
  const today = await check(p.current, 'f');
  // the same application, read as an outcome
  const o = await applyOutcome(check.lowering, p.current, { manager: new AnalysisManager(), params: { fn: 'f', fuse: true } });
  console.log(JSON.stringify({ mode, today, outcome: { status: o.status, error: o.error ? { code: o.error.code, message: o.error.message, causeName: o.error.cause?.constructor?.name, causeCode: o.error.cause?.code, causeMessage: o.error.cause?.message } : null, evidence: o.evidence } }, null, 1).slice(0, 3000));
}
