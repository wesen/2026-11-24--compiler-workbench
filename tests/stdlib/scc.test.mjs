// IRWB-086-A (lane 4B): the library's Tarjan SCC — components, cycle flags and completion order on
// small graphs, including the cases the guide names (a self-loop, an unreachable cycle, an irreducible
// loop). Imports the module path directly (dist/stdlib/graph/scc.js), not the barrel, per the wave 1 rule.
import test from 'node:test';
import assert from 'node:assert/strict';

const scc = await import('../../dist/stdlib/graph/scc.js');
const { stronglyConnected } = scc;
const g = (nodes, succ) => ({ nodes, succ: n => succ[n] ?? [] });

test('an empty graph has no components', () => {
  const r = stronglyConnected({ nodes: [], succ: () => [] });
  assert.equal(r.component.size, 0);
  assert.deepEqual(r.members, []);
  assert.deepEqual(r.cyclic, []);
});

test('a singleton without a self-edge is one acyclic component', () => {
  const r = stronglyConnected(g(['a'], {}));
  assert.deepEqual([...r.component], [['a', 0]]);
  assert.deepEqual(r.members, [['a']]);
  assert.deepEqual(r.cyclic, [false]);
});

test('a singleton with a self-loop is a cycle', () => {
  const r = stronglyConnected(g(['a'], { a: ['a'] }));
  assert.deepEqual(r.cyclic, [true]);
});

test('a two-node cycle is one cyclic component', () => {
  const r = stronglyConnected(g(['a', 'b'], { a: ['b'], b: ['a'] }));
  assert.equal(r.component.get('a'), r.component.get('b'));
  assert.equal(r.members.length, 1);
  assert.deepEqual([...r.members[0]].sort(), ['a', 'b']);
  assert.deepEqual(r.cyclic, [true]);
});

test('a DAG: one acyclic component per node, in Tarjan completion order', () => {
  // a -> b -> c: the search finishes c first, so it is component 0
  const r = stronglyConnected(g(['a', 'b', 'c'], { a: ['b'], b: ['c'] }));
  assert.deepEqual(
    [...r.component],
    [
      ['c', 0],
      ['b', 1],
      ['a', 2],
    ],
  );
  assert.deepEqual(r.members, [['c'], ['b'], ['a']]);
  assert.deepEqual(r.cyclic, [false, false, false]);
});

test('a cycle no path from the first node reaches still gets a component', () => {
  // roots are taken in nodes order, so the whole graph is covered: x <-> y is unreachable from a
  const r = stronglyConnected(g(['a', 'x', 'y'], { a: [], x: ['y'], y: ['x'] }));
  assert.equal(r.members.length, 2);
  assert.equal(r.component.get('x'), r.component.get('y'));
  // a is a singleton (acyclic, component 0); x and y share one cyclic component (component 1)
  assert.equal(r.cyclic[r.component.get('a')], false);
  assert.equal(r.cyclic[r.component.get('x')], true);
  assert.equal(r.cyclic[r.component.get('y')], true);
});

test('an irreducible loop: two entries into one cycle', () => {
  // e1 -> a, e2 -> b, a <-> b: no single header dominates the cycle, but it is one SCC
  const r = stronglyConnected(g(['e1', 'e2', 'a', 'b'], { e1: ['a'], e2: ['b'], a: ['b'], b: ['a'] }));
  assert.equal(r.component.get('a'), r.component.get('b'));
  assert.equal(r.cyclic[r.component.get('a')], true);
  assert.equal(r.cyclic[r.component.get('e1')], false);
});

test('two cycles connected one way: completion order is reverse topological', () => {
  // (a <-> b) -> (c <-> d): the component reachable from the other comes first
  const r = stronglyConnected(g(['a', 'b', 'c', 'd'], { a: ['b'], b: ['a', 'c'], c: ['d'], d: ['c'] }));
  const ab = r.component.get('a'),
    cd = r.component.get('c');
  assert.notEqual(ab, cd);
  assert.equal(ab, r.component.get('b'));
  assert.equal(cd, r.component.get('d'));
  assert.deepEqual(r.cyclic, [true, true]);
  // Tarjan emits a component before every component it can reach: cd (the target) first
  assert.equal(r.members[0].includes('c') || r.members[0].includes('d'), true);
});

test('the completion order of the corpus-shaped case: nested loops and an exit', () => {
  // entry -> header <-> body -> exit, header -> exit (a rotated loop's shape)
  const r = stronglyConnected(
    g(['entry', 'header', 'body', 'exit'], {
      entry: ['header'],
      header: ['body', 'exit'],
      body: ['header'],
    }),
  );
  assert.equal(r.cyclic[r.component.get('header')], true);
  assert.equal(r.cyclic[r.component.get('body')], true);
  assert.equal(r.component.get('header'), r.component.get('body'));
  assert.equal(r.cyclic[r.component.get('entry')], false);
  assert.equal(r.cyclic[r.component.get('exit')], false);
});
