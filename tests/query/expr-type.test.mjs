import test from 'node:test';
import assert from 'node:assert/strict';
import { exprType } from '../../dist/query/physical.js';
import { corpusExpressions } from './corpus-expressions.mjs';
import expected from './corpus-expression-types.json' with { type: 'json' };

test('every bound corpus expression retains the type agreed by the three original typers', () => {
  const actual = Object.fromEntries(
    Array.from(corpusExpressions(), ([name, expressions]) => [
      name,
      expressions.map(([expr, scope]) => exprType(expr, scope)[0]).join(''),
    ]),
  );
  assert.deepEqual(actual, expected);
});
