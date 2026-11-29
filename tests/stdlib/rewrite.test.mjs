// IRWB-085-A (lane 4A' of IRWB-083 phase 1): the children-first rewrite driver, `rewriteBottomUp` —
// the one strategy the four Tix loops share (Stratego's bottomup(try(s)), s = "the first rule of the
// table that matches here"). Pinned here on a toy signature:
//   - children are rewritten first, and the node is matched with its rewritten children;
//   - the first rule of the table wins;
//   - a rewritten node is not revisited (it is not innermost: a rule whose output matches its own
//     pattern terminates, and a rule whose output matches another rule's is not applied to it);
//   - a term no rule touched keeps its identity, and the domain's rebuild runs only on change;
//   - guards go through the caller's `holds` (every guard holds by default);
//   - a template right-hand side needs a `build`, and without one it is an error named by the rule;
//   - `onRewrite` fires once per rewrite with the match, the node and its replacement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexRules, structuralHash } from '../../dist/stdlib/term/terms.js';
import { rewriteBottomUp } from '../../dist/stdlib/term/rewrite.js';

// ---------- a toy signature: terms are plain objects ----------
const sig = {
  op: t => t.op,
  args: t => t.args,
  constant: t => (t.op === 'const' ? t.imm : undefined),
  attr: t => (t.op === 'const' ? String(t.imm) : ''),
};
const constTerm = n => ({ op: 'const', args: [], imm: n | 0 });
const term = (op, ...args) => ({ op, args });
const rebuild = { withArgs: (t, args) => ({ ...t, args: [...args] }) };
const build = {
  ref: t => t,
  value: c => c,
  constant: v => constTerm(v),
  make: (op, args) => ({ op, args: [...args] }),
};
const rule = (name, lhs, rhs, where) => ({ name, version: '1', lhs, rhs, ...(where ? { where } : {}) });
// `build` is the default option (the toy rules' right-hand sides are templates); the refusal test
// below calls the driver without it.
const drive = (rules, t, options) =>
  rewriteBottomUp(sig, rebuild, indexRules(rules), t, { build, ...options });
const hash = t => structuralHash(sig, t);
const t_ = term('t');
const a = term('a');

test('children are rewritten first, and the node is matched with its rewritten children', () => {
  // s(x) -> t(x) at the child; f(t(x)) -> done(t(x)) matches only after the child was rewritten
  const rules = [
    rule('s-to-t', { op: 's', args: [{ var: 'x' }] }, { op: 't', args: [{ var: 'x' }] }),
    rule(
      'f-of-t',
      { op: 'f', args: [{ op: 't', args: [{ var: 'x' }] }] },
      { op: 'done', args: [{ op: 't', args: [{ var: 'x' }] }] },
    ),
  ];
  assert.equal(hash(drive(rules, term('f', term('s', a)))), 'done (t (a ()))');
  // the child rewrite alone, when the parent does not match: g(s(a)) -> g(t(a)) only
  assert.equal(hash(drive(rules, term('g', term('s', a)))), 'g (t (a ()))');
});

test('the first rule of the table that matches a node wins', () => {
  const rules = [
    rule('first', { op: 'pick', args: [] }, { op: 'one', args: [] }),
    rule('second', { op: 'pick', args: [] }, { op: 'two', args: [] }),
  ];
  assert.equal(hash(drive(rules, term('pick'))), 'one ()');
  // at a node only the second matches, the first does not shadow it
  const ordered = [
    rule('needs-t', { op: 'pick', args: [t_] }, { op: 'one', args: [t_] }),
    rule('any', { op: 'pick', args: [{ var: 'x' }] }, { op: 'two', args: [{ var: 'x' }] }),
  ];
  assert.equal(hash(drive(ordered, term('pick', t_))), 'one (t ())');
  assert.equal(hash(drive(ordered, term('pick', a))), 'two (a ())');
});

test('a rewritten node is not revisited', () => {
  // a -> b and b -> c: the rewritten child is not offered to the table again
  const chain = [
    rule('a-b', { op: 'a', args: [] }, { op: 'b', args: [] }),
    rule('b-c', { op: 'b', args: [] }, { op: 'c', args: [] }),
  ];
  assert.equal(hash(drive(chain, term('f', a))), 'f (b ())');
  // the same at the node: f(x) -> g(x), g(x) -> h(x); the output g is not rewritten to h
  const node = [
    rule('f-g', { op: 'f', args: [{ var: 'x' }] }, { op: 'g', args: [{ var: 'x' }] }),
    rule('g-h', { op: 'g', args: [{ var: 'x' }] }, { op: 'h', args: [{ var: 'x' }] }),
  ];
  assert.equal(hash(drive(node, term('f', a))), 'g (a ())');
  // a rule whose output matches its own pattern terminates: a -> f(a), the inner a stays
  const self = [rule('grow', { op: 'a', args: [] }, { op: 'f', args: [term('a')] })];
  assert.equal(hash(drive(self, a)), 'f (a ())');
});

test('a term no rule touched keeps its identity; the rebuild runs only on change', () => {
  const rules = [rule('a-b', { op: 'a', args: [] }, { op: 'b', args: [] })];
  const untouched = term('f', term('g'), term('h'));
  assert.equal(drive(rules, untouched), untouched);
  const c = term('c');
  const out = drive(rules, term('f', a, c));
  assert.equal(hash(out), 'f (b (),c ())');
  // the untouched child is the same object in the rebuilt parent, in sig.args order
  assert.equal(out.args[1], c);
  let rebuilt = 0;
  const counting = { withArgs: (t, args) => (rebuilt++, { ...t, args: [...args] }) };
  rewriteBottomUp(sig, counting, indexRules(rules), term('f', a, c), { build });
  assert.equal(rebuilt, 1); // one parent rebuilt; a leaf rewrite needs no rebuild
  rewriteBottomUp(sig, counting, indexRules(rules), term('f', term('g'), c), { build });
  assert.equal(rebuilt, 1); // nothing changed, no rebuild
});

test('guards go through holds, and every guard holds by default', () => {
  const rules = [rule('p-q', { op: 'p', args: [] }, { op: 'q', args: [] }, [{ block: true }])];
  assert.equal(hash(drive(rules, term('f', term('p')))), 'f (q ())');
  const input = term('f', term('p'));
  const seen = [];
  const out = drive(rules, input, {
    holds: (g, b, t) => (seen.push({ g, bound: [...b.keys()], node: t }), false),
  });
  assert.equal(out, input); // the guard rejected the only match, so nothing changed
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].g, { block: true });
  assert.deepEqual(seen[0].bound, []);
  assert.equal(seen[0].node, input.args[0]);
  assert.equal(hash(drive(rules, term('p'), { holds: () => false })), 'p ()');
});

test('a template right-hand side without a build is an error named by the rule', () => {
  const rules = [rule('tpl', { op: 'pick', args: [] }, { op: 'one', args: [] })];
  const index = indexRules(rules);
  assert.throws(
    () => rewriteBottomUp(sig, rebuild, index, term('pick')),
    /rule tpl has a template right-hand side/,
  );
  assert.equal(hash(drive(rules, term('pick'))), 'one ()');
  // a computed constant goes through the build's value and constant
  const withConst = [rule('k', { op: 'pick', args: [] }, { const: 7, type: 'i32' })];
  assert.deepEqual(drive(withConst, term('pick')), constTerm(7));
});

test('a function right-hand side reads the bindings and the matched node; onRewrite sees each rewrite', () => {
  const rules = [
    rule('dbl', { op: 'dbl', args: [{ var: 'x' }] }, (b, matched) => {
      assert.equal(matched.op, 'dbl');
      return term('add', b.get('x'), b.get('x'));
    }),
  ];
  const events = [];
  const out = drive(rules, term('f', term('dbl', a), term('dbl', t_)), {
    onRewrite: (m, from, to) => events.push([m.rule.name, from.op, to.op]),
  });
  assert.equal(hash(out), 'f (add (a (),a ()),add (t (),t ()))');
  assert.deepEqual(events, [
    ['dbl', 'dbl', 'add'],
    ['dbl', 'dbl', 'add'],
  ]);
});
