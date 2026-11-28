import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fmaF32, evaluate, evaluateBounded } from '../../dist/tensor/evaluate.js';
import { compileTix, cudaSource } from '../../dist/tensor/index.js';
import { contractPass } from '../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../dist/framework/passes/index.js';
import { TixIR } from '../../dist/tensor/ir.js';
import { cases, seed, runningVerdict } from '../../dist/tensor/contract.js';
import { seededRandom } from '../../dist/framework/contracts/index.js';

const buf = new DataView(new ArrayBuffer(4));
function fromBits(bits) {
  buf.setUint32(0, bits);
  return buf.getFloat32(0);
}
// Express each finite binary32 in units of 2^-149. The exact result is an integer
// in units of 2^-298. Round that integer directly at the binary32 spacing.
function units(x) {
  buf.setFloat32(0, x);
  const w = buf.getUint32(0),
    exponent = (w >>> 23) & 255;
  const significand = BigInt((w & 0x7fffff) + (exponent ? 0x800000 : 0));
  return (w >>> 31 ? -significand : significand) << BigInt(Math.max(0, exponent - 1));
}
function oracle(a, b, c) {
  const n = units(a) * units(b) + (units(c) << 149n);
  if (!n) return Object.is(a * b, -0) && Object.is(c, -0) ? -0 : 0;
  const mag = n < 0n ? -n : n;
  const shift = Math.max(149, mag.toString(2).length - 24);
  const spacing = 1n << BigInt(shift);
  let q = mag / spacing;
  const twice = 2n * (mag % spacing);
  if (twice > spacing || (twice === spacing && q % 2n)) q++;
  return Math.fround((n < 0n ? -1 : 1) * Number(q) * 2 ** (shift - 298));
}
test('exact dyadic oracle on binary32 midpoints perturbed from either side', () => {
  let wrong = 0;
  // Odd low significand times 1.5 leaves precisely half an ulp. Sweep all
  // odd low 16-bit suffixes, both product signs and both residual signs.
  for (let suffix = 1; suffix < 2 ** 16; suffix += 2)
    for (const sign of [-1, 1])
      for (const c of [-(2 ** -149), 2 ** -149]) {
        const a = sign * (1 + suffix * 2 ** -23),
          b = 1.5,
          expected = oracle(a, b, c);
        assert.equal(fmaF32(a, b, c), expected);
        if (Math.fround(a * b + c) !== expected) wrong++;
      }
  assert.equal(wrong, 65536);
});
test('exact dyadic oracle at cancellation, subnormal and overflow boundaries', () => {
  const edge = [0, 1, 2, 0x007fffff, 0x00800000, 0x3f000000, 0x3f800000, 0x3f800001, 0x7f7fffff].flatMap(
    w => [fromBits(w), fromBits(w + 0x80000000)],
  );
  for (const a of edge)
    for (const b of edge) for (const c of edge) assert.equal(fmaF32(a, b, c), oracle(a, b, c));
  assert.ok(Number.isNaN(fmaF32(0, Infinity, 1)));
  assert.ok(Number.isNaN(fmaF32(1, -Infinity, Infinity)));
  assert.ok(Number.isNaN(fmaF32(1, 2, NaN)));
  assert.equal(fmaF32(-Infinity, -1, 0), Infinity);
});
const contract = p => ({
  ...p,
  current: applyTransformationSync(contractPass, p.current, { inputs: { origin: p.origin } }).artifact,
});
test('the uncontracted origin rule admits contraction on the corpus; contracted bounds cover own f32 values', () => {
  for (const name of fs.readdirSync('corpus/tensor')) {
    const p = compileTix(fs.readFileSync('corpus/tensor/' + name + '/main.tix', 'utf8'));
    const q = contract(p),
      orig = p.origin.value.functions[0],
      fused = q.current.value.functions[0];
    for (const c of cases(orig, orig, 'tolerance', seededRandom(seed), false, 'running')) {
      const got = evaluate(fused, c.inputs, 'f32');
      for (const fn of [orig, fused]) {
        const ref = evaluateBounded(fn, c.inputs);
        got.data.forEach((x, i) =>
          assert.notEqual(runningVerdict(ref.data[i], ref.bound[i], x), 'differ', name),
        );
      }
    }
  }
});
test('both addition operands and the implicit fold are distinct contraction sites', () => {
  const p = compileTix('fn f(x:f32[N],y:f32[N]):f32[N]{z[i]=(x[i]*y[i]+1)+(2+x[i]*y[i]);return z;}');
  const q = contract(p),
    expr = q.current.value.functions[0].statements[0].expr;
  assert.deepEqual(
    expr.args.map(e => e.op),
    ['fma', 'fma'],
  );
  assert.equal(cudaSource(q, 'f').match(/__fmaf_rn/g).length, 2);
  const bad = structuredClone(q.current.value);
  bad.functions[0].statements[0].expr.args[0].args.pop();
  assert.throws(() => TixIR.validate(bad), /Invalid operation/);
  const gemm = contract(compileTix(fs.readFileSync('corpus/tensor/matmul/main.tix', 'utf8')));
  const fn = gemm.current.value.functions[0],
    red = fn.statements[0].expr;
  assert.equal(red.fused, true);
  const inputs = {
    a: { shape: [1, 1], data: Float32Array.of(-(2 ** -149)) },
    b: { shape: [1, 1], data: Float32Array.of(0.5) },
  };
  assert.equal(evaluate(fn, inputs, 'f32').data[0], -0);
  assert.match(cudaSource(gemm, fn.name), /__fmaf_rn\(a\[i\], b\[j\], acc\[i\]\[j\]\)/);
});

test('cancellation exposes a reference binary64 product rounding in the contracted bound', () => {
  const p = compileTix('fn f(x:f32[N]):f32[N]{y[i]=1.5000000000000002*x[i]+(-2.25);return y;}');
  const fn = contract(p).current.value.functions[0],
    inputs = { x: { shape: [1], data: Float32Array.of(1.5) } };
  const ref = evaluateBounded(fn, inputs),
    fused = evaluate(fn, inputs, 'f32');
  assert.equal(fused.data[0], 0);
  assert.equal(ref.data[0], 2 ** -51);
  assert.ok(ref.bound[0] >= Math.abs(ref.data[0] - fused.data[0]));
});
