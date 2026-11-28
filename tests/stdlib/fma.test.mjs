// IRWB-078-A (BACKLOG T11): the exact binary32 fused multiply-add of the standard library (`src/stdlib/num/fma.ts`),
// against an independent BigInt oracle on adversarial cases (./fma-oracle.mjs). The same cases agree with the GB10's
// __fmaf_rn word for word (IRWB-078-A script 02).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmaF32 } from '../../dist/stdlib/num/fma.js';
import { fmaF32 as exported } from '../../dist/stdlib/index.js';
import { adversarialCases, fmaOracle } from './fma-oracle.mjs';

const same = (a, b) => Object.is(a, b) || (a !== a && b !== b);

test('the library index exports fmaF32', () => assert.equal(exported, fmaF32));

test('fmaF32 is the correctly rounded binary32 fma on every adversarial family (BigInt oracle)', () => {
  const families = adversarialCases();
  for (const [family, cs] of Object.entries(families)) {
    let wrong = 0;
    for (const [x, y, z] of cs) if (!same(fmaF32(x, y, z), fmaOracle(x, y, z))) wrong++;
    assert.equal(wrong, 0, family);
  }
  // the midpoint family is adversarial: rounding twice gets about half of it wrong
  const naive = families.midpoint.filter(([x, y, z]) => !same(Math.fround(x * y + z), fmaOracle(x, y, z)));
  assert.ok(naive.length > families.midpoint.length / 3, `${naive.length} of ${families.midpoint.length}`);
});

test("fmaF32's IEEE cases: signed zeros, cancellation, ties, overflow, NaN", () => {
  assert.ok(Object.is(fmaF32(0, -1, 0), 0));
  assert.ok(Object.is(fmaF32(-0, 1, -0), -0));
  assert.ok(Object.is(fmaF32(3, 5, -15), 0));
  // the double rounding: (1 + 2^-12)^2 = 1 + 2^-11 + 2^-24 is a binary32 midpoint; a tiny z decides the tie
  const a = 1 + 2 ** -12;
  assert.equal(fmaF32(a, a, 2 ** -70), 1 + 2 ** -11 + 2 ** -23);
  assert.equal(Math.fround(a * a + 2 ** -70), 1 + 2 ** -11);
  assert.equal(fmaF32(a, a, -(2 ** -70)), 1 + 2 ** -11);
  // the product's exact rounding error, the classic use of an fma
  const x = Math.fround(1 / 3);
  assert.equal(fmaF32(x, 3, -Math.fround(x * 3)), Math.fround(x * 3 - Math.fround(x * 3)));
  const MAX = (2 - 2 ** -23) * 2 ** 127;
  assert.equal(fmaF32(MAX, 2, -MAX), MAX);
  assert.equal(fmaF32(MAX, 1, 2 ** 103), Infinity);
  assert.ok(Number.isNaN(fmaF32(Infinity, 0, 1)));
  assert.ok(Number.isNaN(fmaF32(Infinity, 1, -Infinity)));
  assert.equal(fmaF32(2 ** -149, 0.5, 0), 0);
  assert.equal(fmaF32(2 ** -149, 0.75, 0), 2 ** -149);
});
