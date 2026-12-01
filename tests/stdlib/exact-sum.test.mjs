// IRWB-130 (Q1 lane Q-B): the exactly rounded sum checked against an exact rational sum (BigInt multiples of 2^-1074);
// moved here with exactSum (src/stdlib/num/exact-sum.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom } from '../../dist/framework/contracts/differential.js';
import { exactSum } from '../../dist/stdlib/index.js';

// ---- exactSum against exact arithmetic ----
const view = new DataView(new ArrayBuffer(8));
const bits = x => (view.setFloat64(0, x), view.getBigUint64(0));
const fromBits = b => (view.setBigUint64(0, b), view.getFloat64(0));
/** x as an exact integer multiple of 2^-1074 (every finite double is one). */
function scaled(x) {
  const b = bits(x),
    exp = (b >> 52n) & 0x7ffn,
    frac = b & ((1n << 52n) - 1n);
  const k = exp === 0n ? frac : (frac | (1n << 52n)) << (exp - 1n);
  return b >> 63n ? -k : k;
}
/** The next double above (dir 1) or below (dir -1) a finite x. */
function next(x, dir) {
  if (x === 0) return dir * 5e-324;
  return fromBits(bits(x) + (x > 0 === dir > 0 ? 1n : -1n));
}
const abs = k => (k < 0n ? -k : k);
/** r is the round-to-nearest, ties-to-even value of the exact sum K (in units of 2^-1074). */
function correctlyRounded(r, K) {
  if (!Number.isFinite(r)) return false;
  const d = abs(K - scaled(r));
  for (const n of [next(r, 1), next(r, -1)]) {
    if (!Number.isFinite(n)) continue;
    const dn = abs(K - scaled(n));
    if (dn < d) return false;
    if (dn === d && (bits(r) & 1n) === 1n) return false; // a tie goes to the even significand
  }
  return true;
}

test('exactSum is the correctly rounded sum of random binary64 values, whatever their order', () => {
  const random = seededRandom(130);
  const draw = () => {
    const kind = random();
    // a significand of 53 random bits, scaled over a wide exponent range; some subnormals; some exact cancellations
    const m = Math.floor(random() * 2 ** 26) * 2 ** 27 + Math.floor(random() * 2 ** 27);
    const sign = random() < 0.5 ? -1 : 1;
    if (kind < 0.1) return sign * m * 2 ** -1074;
    return sign * m * 2 ** (Math.floor(random() * 240) - 160);
  };
  let checked = 0;
  for (let t = 0; t < 2000; t++) {
    const n = 1 + Math.floor(random() * 12);
    const xs = Array.from({ length: n }, draw);
    if (random() < 0.3) xs.push(-xs[0], xs[0] * 2 ** -60); // cancellation, then a tiny remainder
    const K = xs.reduce((s, x) => s + scaled(x), 0n);
    const r = exactSum(xs);
    assert.ok(correctlyRounded(r, K), `exactSum(${JSON.stringify(xs)}) = ${r}`);
    const shuffled = [...xs].sort(() => random() - 0.5);
    assert.ok(Object.is(exactSum(shuffled), r) || (r === 0 && exactSum(shuffled) === 0), 'order independent');
    checked++;
  }
  assert.equal(checked, 2000);
});

test('exactSum: cancellation, ties to even across partials, and the empty sum', () => {
  assert.equal(exactSum([1e16, 1, -1e16]), 1); // a running sum in this order gives 0
  assert.equal(1e16 + 1 - 1e16, 0);
  assert.equal(exactSum(Array(10).fill(0.1)), 1);
  assert.equal(exactSum([1, 2 ** -53]), 1, 'exactly half-way: to the even neighbour');
  assert.equal(exactSum([1, 2 ** -53, 2 ** -80]), 1 + 2 ** -52, 'just above half-way: up');
  assert.equal(exactSum([1, -(2 ** -54), -(2 ** -80)]), 1 - 2 ** -53, 'just below half-way below 1: down');
  assert.equal(exactSum([]), 0);
  assert.equal(exactSum([2 ** 53, 1, 1]), 2 ** 53 + 2);
});
