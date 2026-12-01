// IRWB-111: the CUDA check is told which host it decides for, and a verdict is keyed by it. Before this lane
// `checkerFor(host)` kept one checked lowering per host, all with the same profile string, and
// `tensor.cuda-meaning`'s verdict key was `[subject.revision, profile]`: a verdict decided on one host was replayed
// for another. No GPU here: the batch executor is a stand-in that answers from the CPU evaluator.
import assert from 'node:assert/strict';
import test from 'node:test';
import { compileTix, cudaSource, lowerTixCuda } from '../../dist/tensor/index.js';
import { checkCudaLowering, createCudaLowering } from '../../dist/tensor/cuda-contract.js';
import { differentialSpec } from '../../dist/framework/index.js';
import { setDifferentialReuse } from '../../dist/framework/contracts/differential.js';
import { evaluate } from '../../dist/tensor/evaluate.js';

const p = compileTix('fn f(x:f32[N]):f32[N] { y[i] = x[i] * 2; return y; }');
// `tensor.lower-cuda`'s ensures is the differential check of `tensor.cuda-meaning` (IRWB-117: no longer a contract)
const [check] = checkCudaLowering.lowering.obligations.ensures;
const invariant = check.invariant;

test('a CUDA verdict key names the host it was decided on', () => {
  setDifferentialReuse(true);
  const spec = differentialSpec(invariant);
  const subject = lowerTixCuda(p, 'f').artifact;
  const key = host => spec.subjectKey(subject, {}, { baseline: p.current, fn: 'f', subject, host });
  // one subject, two hosts, two keys: neither host replays the other's verdict
  assert.notEqual(key('gpu-a'), key('gpu-b'));
  assert.equal(key('gpu-a'), key('gpu-a'));
  const parts = JSON.parse(key('gpu-a'));
  assert.equal(parts.length, 3);
  assert.equal(parts[0], subject.revision);
  assert.ok(parts[1], 'the profile is still part of the key');
  assert.equal(parts[2], 'gpu-a');
  // the absent host is a value of its own, not a wildcard
  assert.notEqual(key(''), key('gpu-a'));
});

test('one checker serves every host, and a verdict of one host is not replayed for another', async () => {
  setDifferentialReuse(true);
  const batches = [];
  const engine = async (source, f, cases, options) => {
    batches.push({ host: options.host, kernels: options.kernels?.length });
    return cases.map(inputs => {
      const result = evaluate(f, inputs, 'f32');
      // the second host answers one word differently: a verdict of the first must not hide it
      if (options.host === 'gpu-b' && result.data.length) result.data[0] += 1;
      return { ...result, gpuMs: 0 };
    });
  };
  const check = createCudaLowering('tensor-test-host', engine);
  assert.equal(batches.length, 0);
  assert.deepEqual(await check(p.current, 'f', undefined, { host: 'gpu-a' }), {
    accepted: true,
    relation: 'exact',
  });
  // the manifest travels with each batch (it is required, not looked up from the source)
  assert.ok(batches.every(b => b.kernels > 0));
  const other = await check(p.current, 'f', undefined, { host: 'gpu-b' });
  assert.equal(other.accepted, false, 'the second host was asked and disagreed');
  assert.match(other.reason, /At \[0\], expected/);
  assert.deepEqual([...new Set(batches.map(b => b.host))], ['gpu-a', 'gpu-b']);
  // a host whose verdict is known replays: the engine is not asked again
  const decided = batches.length;
  assert.deepEqual(await check(p.current, 'f', undefined, { host: 'gpu-a' }), {
    accepted: true,
    relation: 'exact',
  });
  assert.equal(batches.length, decided);
  // and the default host is a host of its own
  assert.deepEqual(await check(p.current, 'f'), { accepted: true, relation: 'exact' });
  assert.deepEqual(batches.at(-1).host, undefined);
  assert.equal(batches.length, decided + 1);
});

test('certify — the path runCudaUnit takes — is told the host and decides for it', async () => {
  setDifferentialReuse(true);
  const hosts = [];
  const engine = async (_source, f, cases, options) => {
    hosts.push(options.host);
    return cases.map(inputs => ({ ...evaluate(f, inputs, 'f32'), gpuMs: 0 }));
  };
  const check = createCudaLowering('tensor-test-host-certify', engine);
  const unit = lowerTixCuda(p, 'f').artifact;
  assert.equal(unit.value.source, cudaSource(p, 'f'));
  const certified = await check.certify(p, 'f', unit, { host: 'gpu-c' });
  assert.deepEqual(certified.lowering, {
    status: 'accepted',
    check: 'tensor.cuda-meaning',
    relation: 'exact',
  });
  assert.deepEqual(hosts, ['gpu-c']);
  await check.certify(p, 'f', unit, { host: 'gpu-d' });
  assert.deepEqual(hosts, ['gpu-c', 'gpu-d']);
});
