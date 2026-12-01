// IRWB-130 (Q1 lane Q-B): SQL value semantics: Kleene's three-valued logic, comparison with NULL, ORDER BY's order,
// GROUP BY's equality, and the exactly rounded sum checked against an exact rational sum (BigInt multiples of 2^-1074).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom } from '../../dist/framework/index.js';
import { and, compare, exactSum, not, or, order, sameValue } from '../../dist/query/values.js';

const T = ['false', 'unknown', 'true'];
const rank = t => T.indexOf(t);

test("and, or and not are Kleene's strong three-valued logic (min, max, and 1 - x on false < unknown < true)", () => {
  for (const a of T) {
    assert.equal(not(a), T[2 - rank(a)]);
    for (const b of T) {
      assert.equal(and(a, b), T[Math.min(rank(a), rank(b))], `${a} and ${b}`);
      assert.equal(or(a, b), T[Math.max(rank(a), rank(b))], `${a} or ${b}`);
    }
  }
  // the guide's table, row by row
  assert.deepEqual(
    [and('true', 'unknown'), or('true', 'unknown'), and('false', 'unknown'), or('false', 'unknown')],
    ['unknown', 'true', 'false', 'unknown'],
  );
});

test('a comparison with NULL on either side is unknown; otherwise numbers, strings and booleans compare', () => {
  const ops = ['=', '<>', '<', '<=', '>', '>='];
  for (const op of ops) for (const [a, b] of [[null, 1], [1, null], [null, null], ['x', null]]) assert.equal(compare(op, a, b), 'unknown');
  const table = (a, b) => ops.map(op => compare(op, a, b));
  assert.deepEqual(table(1, 2), ['false', 'true', 'true', 'true', 'false', 'false']);
  assert.deepEqual(table(2, 2), ['true', 'false', 'false', 'true', 'false', 'true']);
  assert.deepEqual(table(2.5, 2), ['false', 'true', 'false', 'false', 'true', 'true']);
  assert.deepEqual(table(-0, 0), ['true', 'false', 'false', 'true', 'false', 'true']);
  assert.deepEqual(table('Oslo', 'Bergen'), ['false', 'true', 'false', 'false', 'true', 'true']);
  assert.deepEqual(table('Z', 'a'), ['false', 'true', 'true', 'true', 'false', 'false'], 'by code unit, not locale');
  assert.deepEqual(table(false, true), ['false', 'true', 'true', 'true', 'false', 'false']);
});

test('order puts NULL first and is total; sameValue makes NULL equal NULL and -0 equal 0', () => {
  const sorted = [3, null, -1, 0, null, 2.5].sort(order);
  assert.deepEqual(sorted, [null, null, -1, 0, 2.5, 3]);
  assert.deepEqual(['b', null, 'B', 'a'].sort(order), [null, 'B', 'a', 'b']);
  assert.deepEqual([true, null, false].sort(order), [null, false, true]);
  assert.equal(order(null, null), 0);
  assert.equal(order(-0, 0), 0);
  assert.equal(sameValue(null, null), true);
  assert.equal(sameValue(-0, 0), true);
  assert.equal(sameValue(null, 'NULL'), false);
  assert.equal(sameValue(1, '1'), false);
});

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
  return fromBits(bits(x) + ((x > 0) === dir > 0 ? 1n : -1n));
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
