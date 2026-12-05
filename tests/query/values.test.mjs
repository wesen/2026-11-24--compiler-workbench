// IRWB-130 (Q1 lane Q-B): SQL value semantics: Kleene's three-valued logic, comparison with NULL, ORDER BY's order,
// GROUP BY's equality (the exactly rounded sum is tested in tests/stdlib/exact-sum.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom } from '../../dist/framework/index.js';
import { and, compare, not, or, order, sameValue } from '../../dist/query/values.js';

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
  for (const op of ops)
    for (const [a, b] of [
      [null, 1],
      [1, null],
      [null, null],
      ['x', null],
    ])
      assert.equal(compare(op, a, b), 'unknown');
  const table = (a, b) => ops.map(op => compare(op, a, b));
  assert.deepEqual(table(1, 2), ['false', 'true', 'true', 'true', 'false', 'false']);
  assert.deepEqual(table(2, 2), ['true', 'false', 'false', 'true', 'false', 'true']);
  assert.deepEqual(table(2.5, 2), ['false', 'true', 'false', 'false', 'true', 'true']);
  assert.deepEqual(table(-0, 0), ['true', 'false', 'false', 'true', 'false', 'true']);
  assert.deepEqual(table('Oslo', 'Bergen'), ['false', 'true', 'false', 'false', 'true', 'true']);
  assert.deepEqual(
    table('Z', 'a'),
    ['false', 'true', 'true', 'true', 'false', 'false'],
    'by code unit, not locale',
  );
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
