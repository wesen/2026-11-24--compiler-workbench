// Run against the pre-D4 build. Read the actual private functions from emitted JavaScript.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { literalType } from '../../../../../../dist/query/ir.js';
import { QueryError } from '../../../../../../dist/query/evaluate.js';
import { exprType as physicalType } from '../../../../../../dist/query/physical.js';
import { corpusExpressions } from '../../../../../../tests/query/corpus-expressions.mjs';

function original(file, name) {
  const url = new URL('../../../../../../dist/query/' + file, import.meta.url);
  const source = ts.createSourceFile(file, readFileSync(url, 'utf8'), ts.ScriptTarget.Latest, true);
  let declaration;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(declaration, name);
  return declaration.getText(source);
}

const logicalType = new Function(
  'literalType',
  'cols',
  'fail',
  'id',
  'expression',
  `
  ${original('ir.js', 'expr')}
  return expr(expression);
`,
);
const referenceType = new Function(
  'literalType',
  'QueryError',
  `
  ${original('evaluate.js', 'typeOf')}
  return typeOf;
`,
)(literalType, QueryError);

const fail = (_id, message) => assert.fail(message);
const snapshot = {};
let count = 0;
for (const [id, expressions] of corpusExpressions()) {
  snapshot[id] = expressions
    .map(([e, scope]) => {
      const expected = physicalType(e, scope);
      assert.equal(referenceType(e, scope), expected, id);
      assert.equal(logicalType(literalType, scope, fail, id, e), expected, id);
      count++;
      return expected[0]; // int, float, string, bool and null have distinct initials.
    })
    .join('');
}
console.error(
  `Three implementations agree on ${count} expressions across ${Object.keys(snapshot).length} queries.`,
);
console.log(JSON.stringify(snapshot, null, 2));
