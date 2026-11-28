// IRWB-072-B: the e-graph (src/typed/egraph.ts) on a toy term language. No Typed import: the module is
// domain-independent, and these tests are what would move with it to src/stdlib/egraph/.
import test from 'node:test';
import assert from 'node:assert/strict';

const { EGraph } = await import('../../dist/typed/egraph.js');

// terms: { op, args, value? }; a constant is op 'num' with a value
const num = value => ({ op: 'num', args: [], value });
const sym = name => ({ op: `sym:${name}`, args: [] });
const app = (op, ...args) => ({ op, args });
const sig = { op: t => t.op, args: t => t.args, constant: t => t.value, attr: t => (t.value === undefined ? '' : String(t.value)) };
const none = { make: () => null, join: () => null };
const v = name => ({ var: name });
const kv = name => ({ constVar: name });
const RULES = {
  comm: { name: 'comm', lhs: { op: 'add', args: [v('x'), v('y')] }, rhs: { op: 'add', args: [v('y'), v('x')] } },
  assoc: {
    name: 'assoc',
    lhs: { op: 'add', args: [{ op: 'add', args: [v('x'), v('y')] }, v('z')] },
    rhs: { op: 'add', args: [v('x'), { op: 'add', args: [v('y'), v('z')] }] },
  },
  fold: { name: 'fold', lhs: { op: 'add', args: [kv('a'), kv('b')] }, rhs: { const: { sum: ['a', 'b'] } } },
  zero: { name: 'zero', lhs: { op: 'add', args: [v('x'), { const: 0 }] }, rhs: v('x') },
  double: { name: 'double', lhs: { op: 'add', args: [v('x'), { same: 'x' }] }, rhs: { op: 'twice', args: [v('x')] } },
  even: { name: 'even', where: ['even'], lhs: { op: 'half', args: [kv('a')] }, rhs: { const: { halve: 'a' } } },
};
const context = {
  holds: (g, m, graph) => g === 'even' && graph.constantOf(m.bindings.get('a')) % 2 === 0,
  value: (c, constant) => ('sum' in c ? c.sum.reduce((s, n) => s + constant(n), 0) : constant(c.halve) / 2),
  constantAttr: value => String(value),
  constantOp: 'num',
  justify: rule => rule.name,
};
const LIMITS = { maxNodes: 500, maxIterations: 20 };
const size = () => ({ own: 1, kids: ['t', 't'] });
const show = e => (e.kids.length ? `${e.node.op}(${e.kids.map(show).join(', ')})` : e.node.op === 'num' ? e.node.attr : e.node.op.slice(4));
const term = e => (e.node.op === 'num' ? num(+e.node.attr) : { op: e.node.op, args: e.kids.map(term) });

test('hashcons: equal terms are one node; congruence: equal children give equal parents after rebuild', () => {
  const g = new EGraph(none);
  const fa = g.addTerm(sig, app('f', sym('a'))),
    fb = g.addTerm(sig, app('f', sym('b')));
  assert.equal(g.addTerm(sig, app('f', sym('a'))), fa);
  assert.notEqual(g.find(fa), g.find(fb));
  g.union(g.addTerm(sig, sym('a')), g.addTerm(sig, sym('b')), 'given');
  g.rebuild();
  assert.equal(g.find(fa), g.find(fb));
  // the explanation of f(a) = f(b) is the equality it is congruent by
  assert.deepEqual([...g.explain(fa, fb)], ['given']);
});

test('saturation, extraction and explanation: (x + 1) + 2 is x + 3 by assoc and fold', () => {
  const g = new EGraph(none);
  const root = g.addTerm(sig, app('add', app('add', sym('x'), num(1)), num(2)));
  const run = g.saturate(Object.values(RULES), context, LIMITS);
  assert.equal(run.stop, 'saturated');
  const best = g.extract(root, 't', size);
  assert.equal(show(best), 'add(x, 3)');
  assert.deepEqual([best.cost, best.size], [3, 3]);
  assert.deepEqual(g.termCost(root, 't', size), { cost: 5, size: 5 });
  const proof = [...g.explainExtraction(root, best)].sort();
  assert.ok(proof.includes('assoc') && proof.includes('fold'), proof.join());
  assert.ok(!proof.includes('double') && !proof.includes('even'));
});

test('an explanation is a proof: the cited rules alone prove the two terms equal', () => {
  for (const t of [
    app('add', app('add', sym('x'), num(1)), num(2)),
    app('add', num(4), app('add', sym('y'), app('add', num(0), num(5)))),
    app('add', app('add', num(1), sym('x')), app('add', sym('x'), num(-1))),
    app('add', app('half', num(8)), app('add', sym('z'), app('half', num(6)))),
  ]) {
    const g = new EGraph(none);
    const root = g.addTerm(sig, t);
    g.saturate(Object.values(RULES), context, LIMITS);
    const best = g.extract(root, 't', size);
    const cited = new Set(g.explainExtraction(root, best));
    // replay in a fresh graph with only the cited rules
    const h = new EGraph(none);
    const a = h.addTerm(sig, t),
      b = h.addTerm(sig, term(best));
    h.saturate(Object.values(RULES).filter(r => cited.has(r.name)), context, LIMITS);
    assert.equal(h.find(a), h.find(b), `${show(best)} from ${[...cited].join()}`);
  }
});

test('guards, repeats and constants: half folds only an even constant; x + x is twice(x)', () => {
  const g = new EGraph(none);
  const odd = g.addTerm(sig, app('half', num(7))),
    even = g.addTerm(sig, app('half', num(8))),
    dbl = g.addTerm(sig, app('add', sym('x'), sym('x'))),
    not = g.addTerm(sig, app('add', sym('x'), sym('y')));
  g.saturate(Object.values(RULES), context, LIMITS);
  assert.equal(g.constantOf(odd), undefined);
  assert.equal(g.constantOf(even), 4);
  assert.equal(show(g.extract(dbl, 't', size)), 'twice(x)');
  assert.equal(g.extract(not, 't', size).size, 3);
});

test('the budget stops saturation, and the graph is still usable', () => {
  const chain = n => (n === 0 ? sym('x0') : app('add', chain(n - 1), sym(`x${n}`)));
  const g = new EGraph(none);
  const root = g.addTerm(sig, chain(9));
  const run = g.saturate([RULES.comm, RULES.assoc], context, { maxNodes: 200, maxIterations: 20 });
  assert.equal(run.stop, 'nodes');
  assert.ok(g.size >= 200 && g.size < 260, `${g.size} nodes`);
  assert.equal(g.extract(root, 't', size).size, 19);
  const few = new EGraph(none);
  few.addTerm(sig, chain(9));
  assert.equal(few.saturate([RULES.comm, RULES.assoc], context, { maxNodes: 1e6, maxIterations: 2 }).stop, 'iterations');
});

test('extraction by context: a constant is free as an immediate, and only a constant can be one', () => {
  // add costs 1; its second operand is an immediate when it is a constant below 10
  const cost = (n, ctx, constantOf) => {
    if (ctx === 'imm') return { own: n.op === 'num' ? 0 : Infinity, kids: [] };
    if (n.op === 'num') return { own: 2, kids: [] };
    if (n.op === 'add') return { own: 1, kids: ['reg', constantOf(1) !== undefined && constantOf(1) < 10 ? 'imm' : 'reg'] };
    return { own: 0, kids: [] };
  };
  const g = new EGraph(none);
  const small = g.addTerm(sig, app('add', num(3), sym('x'))),
    large = g.addTerm(sig, app('add', num(30), sym('x')));
  assert.equal(g.termCost(small, 'reg', cost).cost, 3);
  g.saturate([RULES.comm], context, LIMITS);
  const a = g.extract(small, 'reg', cost),
    b = g.extract(large, 'reg', cost);
  assert.deepEqual([show(a), a.cost, a.kids[1].ctx], ['add(x, 3)', 1, 'imm']);
  assert.equal(b.cost, 3);
  assert.equal(g.extract(g.addTerm(sig, sym('x')), 'imm', cost), undefined);
});

test('unsound input is refused: two different constants cannot be merged; a function rhs is not supported', () => {
  const g = new EGraph(none);
  const one = g.addTerm(sig, num(1)),
    two = g.addTerm(sig, num(2));
  assert.throws(() => g.union(one, two, 'wrong'), /two different constants/);
  assert.throws(() => g.saturate([{ name: 'fn', lhs: RULES.comm.lhs, rhs: () => null }], context, LIMITS), /function right-hand side/);
  assert.throws(() => g.explain(one, g.addTerm(sig, sym('q'))), /not proved equal/);
});
