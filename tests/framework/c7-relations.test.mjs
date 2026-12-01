import test from 'node:test';
import assert from 'node:assert/strict';
import { composeRelation, exact, within } from '../../dist/framework/relation.js';

test('composition refuses an unknown kind on either side', () => {
  const unknown = { kind: 'bag', observe: 'result', anchor: 'input' };
  for (const relation of [exact('result'), within('result', 'bound'), unknown]) {
    assert.equal(composeRelation(unknown, relation), undefined);
    assert.equal(composeRelation(relation, unknown), undefined);
  }
});

test('known relation combinations preserve the established anchors and bounds', () => {
  const input = exact('result', 'input');
  const origin = exact('result', 'origin');
  const first = within('result', 'first');
  const second = within('result', 'second');
  assert.equal(composeRelation(input, origin), input);
  assert.equal(composeRelation(origin, second), second);
  assert.equal(composeRelation(first, input), first);
  assert.equal(composeRelation(first, second), second);
  assert.equal(composeRelation(first, within('other', 'second')), undefined);
});
