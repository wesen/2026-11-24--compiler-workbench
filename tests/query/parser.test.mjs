import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseQuery } from '../../dist/query/parser.js';

test('parses all three corpus files with ten named SELECTs each', () => {
  for (const project of ['shop', 'uni', 'graph', 'star']) {
    const file = new URL(`../../corpus/query/${project}/main.sql`, import.meta.url);
    const parsed = parseQuery(readFileSync(file, 'utf8'));
    assert.equal(parsed.queries.length, 10, project);
    assert.ok(parsed.tables.length >= 2, project);
    assert.ok(parsed.statistics.length > 0, project);
  }
});

test('preserves expression precedence, decimal spelling, quoted text and positions', () => {
  const {
    queries: [query],
  } = parseQuery(
    "-- comment\r\nQuErY Q AS SELECT -3.0 + 2 * 5 AS X, 'D''Arcy' FROM T WHERE NOT x >= 14 AND y IS NULL OR TRUE;",
  );
  assert.equal(query.name.name, 'q');
  const [calculated, text] = query.items;
  assert.deepEqual(calculated.expr.left, {
    kind: 'lit',
    at: { line: 2, column: 19 },
    value: -3,
    float: true,
  });
  assert.equal(calculated.expr.op, '+');
  assert.equal(calculated.expr.right.op, '*');
  assert.equal(calculated.alias.name, 'x');
  assert.equal(text.expr.value, "D'Arcy");
  assert.equal(query.where.op, 'or');
  assert.equal(query.where.left.op, 'and');
  assert.equal(query.where.left.left.kind, 'not');
  assert.equal(query.where.left.left.arg.op, '>=');
  assert.equal(query.where.left.right.kind, 'isnull');
  assert.equal(query.where.right.value, true);
});

test('locates lexical, syntax, integer and end-of-input errors', () => {
  const cases = [
    ['-- first\r\n@', /^Error: 2:1: unexpected character "@"/],
    ["QUERY q AS SELECT 'hello", /^Error: 1:19: unterminated string/],
    ["QUERY q AS SELECT 'hello''", /^Error: 1:19: unterminated string/],
    ['CREATE TABLE t (a MONEY);', /^Error: 1:19: expected column type/],
    [
      'QUERY q AS SELECT 9007199254740992 FROM t;',
      /^Error: 1:19: INT literal is outside the safe integer range/,
    ],
    [
      'QUERY q AS SELECT a FROM t ORDER BY a LIMIT -1;',
      /^Error: 1:45: expected a nonnegative safe integer for LIMIT/,
    ],
    ['QUERY q AS SELECT a\nFROM', /^Error: 2:5: expected identifier/],
    ['QUERY q AS SELECT a FROM t', /^Error: 1:27: expected ;/],
  ];
  for (const [source, error] of cases) assert.throws(() => parseQuery(source), error, source);
});
