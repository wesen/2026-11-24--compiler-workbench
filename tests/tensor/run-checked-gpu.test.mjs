// IRWB-070 (F43): `runTixCuda` checks the unit it runs. The unit is the pending lowering (`lowerTixCuda`); before
// it runs, `runCudaUnit` applies `tensor.lower-cuda` with that unit as its candidate, so `tensor.cuda-meaning`
// answers on the GPU, and a unit the check rejects is never run. `pending: { reason }` skips the check and says so.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileTix,
  cudaSource,
  lowerTixCuda,
  optimizeTix,
  runCudaUnit,
  runTix,
  runTixCuda,
} from '../../dist/tensor/index.js';
import { cudaArtifact } from '../../dist/tensor/cuda-contract.js';

const buf = (shape, data) => ({ shape, data: Float32Array.from(data) });
const words = ({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.length);

test('GB10: runTixCuda runs a checked unit, and a planted wrong kernel is rejected before it runs', async () => {
  const p = compileTix('fn f(x:f32[N,N]):f32[N,N] { z[i,j]=x[i,j]*2; y[i,j]=z[j,i]+1; return y; }');
  const { program } = optimizeTix(p, ['inline']);
  const x = { x: buf([2, 2], [1, 2, 3, 4]) };
  const run = await runTixCuda(program, 'f', x);
  assert.deepEqual(run.lowering, { status: 'accepted', check: 'tensor.cuda-meaning', relation: 'exact' });
  assert.deepEqual(run.certificate.origin, { artifact: p.origin.id, revision: p.origin.revision });
  assert.deepEqual(
    run.certificate.steps.map(step => step.id),
    ['tensor.inline', 'tensor.lower-cuda'],
  );
  assert.equal(run.certificate.evidence.verdict, 'holds');
  assert.deepEqual(words(run), words(runTix(program, 'f', x)));

  // the planted bug (cuda-gpu.test.mjs's index mutant): the transpose read the wrong way round, in the unit's
  // own source with its own manifest
  const unit = lowerTixCuda(program, 'f').artifact;
  const source = cudaSource(program, 'f');
  const mutant = source.replace('t0[((i0) * (d0) + (i1))]', 't0[((i1) * (d0) + (i0))]');
  assert.notEqual(mutant, source);
  const wrong = cudaArtifact('f', mutant, unit.value.kernels);
  await assert.rejects(
    runCudaUnit(program, 'f', wrong, x),
    /tensor\.lower-cuda rejected the CUDA unit of f: .*At \[.*\], expected/,
  );
  // left pending by name, the same unit runs, and its result says the check is owed
  const owed = await runCudaUnit(program, 'f', wrong, x, { pending: { reason: 'the planted mutant' } });
  assert.deepEqual(owed.lowering, {
    status: 'pending',
    check: 'tensor.cuda-meaning',
    reason: 'the planted mutant',
  });
  assert.notDeepEqual(words(owed), words(run), 'the mutant computes something else');
});
