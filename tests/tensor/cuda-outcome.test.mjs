// IRWB-092-B (lane 1D): the CUDA check (tensor/cuda-contract.ts) reads its application's Outcome. The rejected
// and undecided answers are 1C's (tests/tensor/evidence.test.mjs); this pins the part 1D changed: the rejected
// reason is the counterexample read from the outcome's own evidence (the ensures obligation's check), not from a
// dig through the manager's snapshot — the reason names the case, which the manager's own message does not.
// `ineligible` is not exercised here: the lowering's only `eligible` is the schedule plan's fusion grouping
// (IRWB-127), which `schedule-plan.test.mjs` covers. No GPU: the engine is planted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';

await installVendor();
const { compileTix } = await import('../../dist/tensor/index.js');
const { createCudaLowering } = await import('../../dist/tensor/cuda-contract.js');
const { evaluate } = await import('../../dist/tensor/evaluate.js');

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

test('the CUDA check: a counterexample names its case, read from the outcome’s evidence', async () => {
  const p = compileTix('fn f(x:f32[N]):f32[N]{y[i]=x[i]+1;return y;}');
  const rejected = await createCudaLowering('irwb-092-ulp', engine('ulp'))(p.current, 'f');
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.status, 'rejected');
  assert.match(rejected.reason, /^\{"fn":"f"/); // the case, not the manager's own message
  assert.match(rejected.reason, /: At \[0\], expected /);
  const undecided = await createCudaLowering('irwb-092-fail', engine('fail'))(p.current, 'f');
  assert.equal(undecided.status, 'undecided');
  assert.match(undecided.reason, /CUDA evidence unavailable: no engine on this machine/);
});
