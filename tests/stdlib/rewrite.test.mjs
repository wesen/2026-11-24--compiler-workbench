// IRWB-085-B (lane 4A'): the standard library's rewrite driver — `bottomup(try(s))` over any signature:
// children before parents, the first matching rule once at a node, a rule's output not revisited, guards read
// through the caller's predicate, templates instantiated through the caller's build (and refused without one),
// and the two observation hooks (a rewrite, and a visited node no rule matched) that the domain loops need.
// The module is imported by its path, not through the library's barrel: four lanes add lines to that barrel.
import test from 'node:test';
import assert from 'node:assert/strict';

const { rewriteBottomUp } = await import('../../dist/stdlib/term/rewrite.js');
const { indexRules, structuralHash } = await import('../../dist/stdlib/term/terms.js');

// ---------- a small signature: terms are plain objects ----------
const lit = imm => ({ op: 'lit', imm, args: [] });
const op = (name, ...args) => ({ op: name, imm: 0, args });
const sig = {
  op: t => t.op,
  args: t => t.args,
  constant: t => (t.op === 'lit' ? t.imm : undefined),
  attr: t => (t.op === 'lit' ? String(t.imm) : ''),
};
const rebuild = {
  withArgs: (t, args) => ({ ...t, args: [...args] }),
};
const show = t => (t.op === 'lit' ? String(t.imm) : `${t.op}(${t.args.map(show).join(' ')})`);
const rule = (name, lhs, rhs, where) => ({ name, version: '1', lhs, rhs, ...(where ? { where } : {}) });
const add = { op: 'add', args: [{ var: 'x' }, { var: 'y' }] };
const twoConstants = { op: 'add', args: [{ constVar: 'x' }, { constVar: 'y' }] };

test('children are rewritten before the node, so the node is tried on the rewritten children', () => {
  // add(lit a, lit b) -> lit(a + b), applied children first and then at each parent
  const fold = rule('fold', twoConstants, b => lit(b.get('x').imm + b.get('y').imm));
  const seen = [];
  const t = op('add', op('add', lit(1), lit(2)), op('add', lit(3), lit(4)));
  const out = rewriteBottomUp(sig, rebuild, indexRules([fold]), t, {
    onRewrite: (m, from, to) => seen.push(`${show(from)} => ${show(to)}`),
  });
  assert.deepEqual(seen, ['add(1 2) => 3', 'add(3 4) => 7', 'add(3 7) => 10']);
  assert.equal(show(out), '10', 'the parent matched only once its children were constants');
});

test('the first rule of the table wins, in table order', () => {
  const left = rule('left', add, b => b.get('x'));
  const right = rule('right', add, b => b.get('y'));
  const t = op('add', lit(1), lit(2));
  assert.equal(show(rewriteBottomUp(sig, rebuild, indexRules([left, right]), t)), '1');
  assert.equal(show(rewriteBottomUp(sig, rebuild, indexRules([right, left]), t)), '2');
});

test('a rule once per node: what it builds is not revisited, neither the node nor inside it', () => {
  // add(x, x) -> mul(x, lit 2) and mul(x, lit 2) -> add(x, x): the two rules undo each other, so a driver that
  // revisited its output (innermost) would not terminate on add(lit 3, lit 3)
  const double = rule('double', { op: 'add', args: [{ var: 'x' }, { same: 'x' }] }, b =>
    op('mul', b.get('x'), lit(2)),
  );
  const undo = rule('undo', { op: 'mul', args: [{ var: 'x' }, { const: 2 }] }, b =>
    op('add', b.get('x'), b.get('x')),
  );
  const firings = [];
  const t = op('add', lit(3), lit(3));
  const out = rewriteBottomUp(sig, rebuild, indexRules([double, undo]), t, {
    onRewrite: m => firings.push(m.rule.name),
  });
  assert.equal(show(out), 'mul(3 2)');
  assert.deepEqual(firings, ['double'], 'the mul is returned unvisited, so `undo` never sees it');

  // and nothing inside the built term is walked: a `mul` whose arguments would match `double` stays as built
  const wrap = rule('wrap', { op: 'wrap', args: [{ var: 'x' }] }, () =>
    op('add', op('add', lit(1), lit(1)), lit(9)),
  );
  const other = rule('inner', { op: 'add', args: [{ same: 'x' }, { same: 'x' }] }, () => lit(0));
  assert.equal(
    show(rewriteBottomUp(sig, rebuild, indexRules([wrap, other]), op('wrap', lit(7)))),
    'add(add(1 1) 9)',
  );
});

test('guards are the caller predicate, with the bindings and the matched term', () => {
  const zero = rule('add-zero', { op: 'add', args: [{ var: 'x' }, { constVar: 'k' }] }, b => b.get('x'), [
    { isZero: true },
  ]);
  const holds = (g, b) => b.get('k').imm === (g.isZero ? 0 : 1);
  const index = indexRules([zero]);
  const t = op('add', lit(5), lit(2));
  assert.equal(
    show(rewriteBottomUp(sig, rebuild, index, t, { holds })),
    'add(5 2)',
    'the guard refuses k = 2',
  );
  assert.equal(show(rewriteBottomUp(sig, rebuild, index, op('add', lit(5), lit(0)), { holds })), '5');
  // absent, every guard holds
  assert.equal(show(rewriteBottomUp(sig, rebuild, index, op('add', lit(5), lit(2)))), '5');
});

test('a template right-hand side is built through the caller build, and refused without one', () => {
  const build = {
    ref: t => t,
    value: (c, b) => b.get(c.left).imm + b.get(c.right).imm,
    constant: (v, _root, type) => ({ ...lit(v), ...(type ? { type } : {}) }),
    make: (name, args) => op(name, ...args),
  };
  const sum = rule('sum', twoConstants, { const: { left: 'x', right: 'y' }, type: 'i32' });
  const index = indexRules([sum]);
  const out = rewriteBottomUp(sig, rebuild, index, op('add', op('add', lit(2), lit(3)), lit(4)), { build });
  assert.equal(show(out), '9');
  assert.equal(out.type, 'i32', 'the template constant carries its declared type');
  assert.throws(
    () => rewriteBottomUp(sig, rebuild, index, op('add', lit(2), lit(3))),
    /^Error: rewrite: rule 'sum' has a template right-hand side and no build$/,
  );
});

test('the observation hooks: a rewrite per site, a visit at every node no rule matched', () => {
  const fold = rule('fold', twoConstants, b => lit(b.get('x').imm + b.get('y').imm));
  const visited = [];
  let sites = 0;
  const t = op('neg', op('add', lit(1), op('neg', lit(2))));
  const out = rewriteBottomUp(sig, rebuild, indexRules([fold]), t, {
    onRewrite: () => sites++,
    onVisit: e => visited.push(show(e)),
  });
  // `neg` has no rule in the table; the sum's second child is not a constant, so the sum is visited too. The hook
  // fires after a node's children, so the leaves come first.
  assert.equal(out, t, 'no fold applies: the term is returned as it is');
  assert.equal(sites, 0);
  assert.deepEqual(visited, ['1', '2', 'neg(2)', 'add(1 neg(2))', 'neg(add(1 neg(2)))']);

  const foldable = op('add', lit(4), lit(5));
  visited.length = 0;
  sites = 0;
  assert.equal(
    show(
      rewriteBottomUp(sig, rebuild, indexRules([fold]), foldable, {
        onRewrite: () => sites++,
        onVisit: e => visited.push(show(e)),
      }),
    ),
    '9',
  );
  assert.equal(sites, 1);
  assert.deepEqual(visited, ['4', '5'], 'the leaves are visited; the node itself is rewritten, not visited');
});

test('a node whose children did not change is the same object; a changed node is rebuilt', () => {
  const fold = rule('fold', twoConstants, b => lit(b.get('x').imm + b.get('y').imm));
  const index = indexRules([fold]);
  const leaf = lit(1);
  const untouched = op('neg', leaf);
  const same = rewriteBottomUp(sig, rebuild, index, untouched);
  assert.equal(same, untouched, 'no rule applies anywhere: the term comes back as it is');
  assert.equal(same.args[0], leaf);

  const changed = op('neg', op('add', lit(1), lit(2)));
  const rewritten = rewriteBottomUp(sig, rebuild, index, changed);
  assert.notEqual(rewritten, changed, 'a parent of a rewritten child is rebuilt');
  assert.equal(rewritten.args[0].op, 'lit');
  assert.equal(structuralHash(sig, rewritten), structuralHash(sig, op('neg', lit(3))));
  // the input is not mutated
  assert.equal(show(changed), 'neg(add(1 2))');
});
