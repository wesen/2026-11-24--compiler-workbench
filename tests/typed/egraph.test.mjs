// IRWB-072-A: the e-graph (src/typed/egraph.ts) on a toy domain, and Typed's eqsat pass on hand-made trees.
import test from 'node:test';
import assert from 'node:assert/strict';

const { EGraph } = await import('../../dist/typed/egraph.js');

// A toy domain: terms are { op, args } with numeric constants in `n`; the analysis is the constant, if any.
const toy = {
  make: (op, attr) => (op === 'num' ? { c: +attr } : {}),
  merge: (a, b) => ({ ...(a.c !== undefined ? { c: a.c } : b.c !== undefined ? { c: b.c } : {}) }),
  equal: (a, b) => a.c === b.c,
  constant: d => d.c,
};
const read = {
  op: t => t.op,
  attr: t => (t.op === 'num' ? String(t.n) : t.op === 'var' ? t.name : ''),
  args: t => t.args ?? [],
};
const num = n => ({ op: 'num', n }),
  x = name => ({ op: 'var', name }),
  f = (op, ...args) => ({ op, args });
const domain = {
  guard: () => true,
  value: (c, b, g) =>
    typeof c === 'number' ? c : c.args.map(a => g.data(b.get(a).cls).c).reduce((s, v) => s + v, 0),
  constant: n => ({ op: 'num', attr: String(n) }),
  attr: () => '',
};
const rule = (name, lhs, rhs, table = 'toy') => ({ name, lhs, rhs, table });
const P = (op, ...args) => ({ op, args });
const V = n => ({ var: n }),
  K = n => ({ constVar: n });
const cost = (node, kids) =>
  node.op === 'num' || node.op === 'var' ? 1 : 1 + kids.reduce((s, k) => s + k.cost, 0);

test('congruence: merging a and b merges f(a) and f(b)', () => {
  const g = new EGraph(toy);
  const fa = g.addTree(read, f('f', x('a'))),
    fb = g.addTree(read, f('f', x('b'))),
    a = g.addTree(read, x('a')),
    b = g.addTree(read, x('b'));
  assert.notEqual(g.classOf(fa), g.classOf(fb));
  g.union(a, b, { kind: 'rule', app: { rule: 'a=b', premises: [], at: a }, relies: [] });
  g.rebuild();
  assert.equal(g.classOf(fa), g.classOf(fb));
  // the explanation of f(a) = f(b) is the one union, found through the congruence edge
  assert.deepEqual(
    g.explain(fa, fb).map(p => p.rule),
    ['a=b'],
  );
});

test('saturation reaches the cheaper term greedy order misses; the explanation cites each rule it used', () => {
  // (y + 3) + 4: no rule fires greedily on the root without first reassociating, which is not cheaper by itself
  const rules = [
    rule('assoc', P('add', P('add', V('x'), V('y')), V('z')), {
      op: 'add',
      args: [V('x'), { op: 'add', args: [V('y'), V('z')] }],
    }),
    rule('fold', P('add', K('a'), K('b')), { const: { args: ['a', 'b'] } }),
  ];
  const g = new EGraph(toy);
  const root = g.addTree(read, f('add', f('add', x('y'), num(3)), num(4)));
  const rep = g.saturate(rules, domain, { iterations: 10, nodes: 100 });
  assert.equal(rep.saturated, true);
  const best = g.extract(g.classOf(root), cost);
  assert.equal(best.size, 3);
  assert.deepEqual(
    best.kids.map(k => k.node.op),
    ['var', 'num'],
  );
  assert.equal(g.data(best.kids[1].cls).c, 7);
  // explain the root's input term against the extracted term, position by position
  const rules2 = [];
  const walk = (pos, e) => {
    rules2.push(...g.explain(pos, e.term).map(a => a.rule));
    e.kids.forEach((k, i) => walk(g.term(e.term).kids[i], k));
  };
  walk(root, best);
  assert.deepEqual(rules2.sort(), ['assoc', 'fold']);
});

test('the budget stops saturation, and says which limit did', () => {
  const comm = rule('comm', P('add', V('x'), V('y')), { op: 'add', args: [V('y'), V('x')] });
  const assoc = rule('assoc', P('add', P('add', V('x'), V('y')), V('z')), {
    op: 'add',
    args: [V('x'), { op: 'add', args: [V('y'), V('z')] }],
  });
  const g = new EGraph(toy);
  let t = x('a0');
  for (let i = 1; i < 9; i++) t = f('add', t, x(`a${i}`));
  g.addTree(read, t);
  const rep = g.saturate([comm, assoc], domain, { iterations: 50, nodes: 200 });
  assert.equal(rep.saturated, false);
  assert.equal(rep.stop, 'nodes');
  const g2 = new EGraph(toy);
  g2.addTree(read, t);
  assert.equal(g2.saturate([comm, assoc], domain, { iterations: 2, nodes: 1e6 }).stop, 'iterations');
});
