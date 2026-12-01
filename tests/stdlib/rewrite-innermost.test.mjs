import test from 'node:test';
import assert from 'node:assert/strict';
import { indexRules, rewriteInnermost } from '../../dist/stdlib/index.js';

const term = (op, ...args) => ({ op, args });
const sig = { op: t => t.op, args: t => t.args };
const rebuild = { withArgs: (t, args) => ({ ...t, args }) };
const build = { make: (op, args) => term(op, ...args), ref: t => t };
const rule = (name, lhs, rhs, where = []) => ({ name, version: '1', lhs, rhs, where });
const leaf = op => ({ op, args: [] });
const run = (rules, input, options) =>
  rewriteInnermost(sig, rebuild, indexRules(rules), input, { build, ...options });

test('innermost normalizes new children before the replacement root and reaches a fixpoint', () => {
  const rules = [
    rule('introduce-child', leaf('start'), () => term('wrap', term('a'))),
    rule('child', leaf('a'), leaf('b'), ['enabled']),
    rule('fallback-child', leaf('a'), leaf('wrong')),
    rule('premature-parent', { op: 'wrap', args: [leaf('a')] }, leaf('wrong')),
    rule('normalized-parent', { op: 'wrap', args: [leaf('b')] }, leaf('done')),
  ];
  const stable = term('stable');
  const events = [];
  const result = run(rules, term('outer', term('start'), stable), {
    maxRewrites: 3,
    holds: guard => guard === 'enabled',
    onRewrite: ({ rule }, from, to) => events.push([rule.name, from.op, to.op]),
  });
  assert.deepEqual(result, { term: term('outer', term('done'), stable), rewrites: 3, exhausted: false });
  assert.equal(result.term.args[1], stable);
  assert.deepEqual(events, [
    ['introduce-child', 'start', 'wrap'],
    ['child', 'a', 'b'],
    ['normalized-parent', 'wrap', 'done'],
  ]);
  assert.equal(run(rules, result.term).term, result.term);
});

test('exhaustion keeps completed firings and leaves later siblings intact', () => {
  const untouched = term('a');
  const rules = [rule('a-b', leaf('a'), leaf('b')), rule('b-a', leaf('b'), leaf('a'))];
  let calls = 0;
  const result = run(rules, term('outer', term('a'), untouched), {
    maxRewrites: 3,
    onRewrite: () => calls++,
  });
  assert.deepEqual(result, { term: term('outer', term('b'), untouched), rewrites: 3, exhausted: true });
  assert.equal(result.term.args[1], untouched);
  assert.equal(calls, 3);
  assert.deepEqual(run(rules, untouched, { maxRewrites: 0 }), {
    term: untouched,
    rewrites: 0,
    exhausted: true,
  });
  const stable = term('stable');
  assert.deepEqual(run(rules, stable, { maxRewrites: 0 }), { term: stable, rewrites: 0, exhausted: false });
});

test('the default bound stops a rule that grows the traversal depth at every firing', () => {
  const rules = [rule('grow', leaf('a'), () => term('wrap', term('a')))];
  const result = run(rules, term('a'));
  assert.equal(result.rewrites, 10_000);
  assert.equal(result.exhausted, true);
  let node = result.term;
  for (let i = 0; i < result.rewrites; i++) {
    assert.equal(node.op, 'wrap');
    assert.equal(node.args.length, 1);
    [node] = node.args;
  }
  assert.deepEqual(node, term('a'));
});
