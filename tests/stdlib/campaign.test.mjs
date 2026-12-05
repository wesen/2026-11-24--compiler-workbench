import test from 'node:test';
import assert from 'node:assert/strict';
import { campaign } from '../../dist/stdlib/index.js';

test('finite campaigns pass admissible assignments in product order to their differential', () => {
  const variable = (name, values) => ({
    name,
    domain(level) {
      assert.equal(level, 0);
      return values;
    },
  });
  const sem = {
    variables: [variable('x', [1, 2]), variable('y', [2, 4])],
    holds: ([x, y]) => x + y !== 5,
    lhs: ([x, y]) => x + y,
    rhs: ([x, y]) => x * y,
    agree: (a, b) => a === b,
  };

  const result = campaign('test', sem, ({ cases, lhs, rhs, compare, describeCase }) => {
    assert.deepEqual(cases, [
      [1, 2],
      [2, 2],
      [2, 4],
    ]);
    assert.deepEqual(describeCase(cases[0]), { x: 1, y: 2 });
    assert.deepEqual(
      cases.map(env => compare(lhs(env), rhs(env))),
      [{ ok: false, reason: '3 against 2' }, true, { ok: false, reason: '6 against 8' }],
    );
    return cases.length;
  });
  assert.equal(result, 3);
});
