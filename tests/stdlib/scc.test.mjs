// IRWB-086-B (lane 4B): the standard library's strongly connected components — Tarjan's one search over a digraph's
// nodes and successors, with the cycle flag the two clients read (block frequencies' cycles, inlining's call-graph
// cycles). Every small graph's expectation is written out; then the module is checked against a reference partition
// computed from reachability on every block graph of the whole corpus, which is the graph Typed's frequencies pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stronglyConnected } from '../../dist/stdlib/graph/scc.js';
import { installVendor } from '../../tools/node-vendor.mjs';

await installVendor();
const { projectSource, ingestProject } = await import('../../dist/typed/project.js');
const { projectFiles, projectIds } = await import('../../tools/corpus.mjs');
const { storeOf } = await import('../../dist/typed/ir.js');
const A = await import('../../dist/typed/analyses.js');

/** A graph from `(from, to)` edges over `nodes` in the given order (a node in no edge is still a node). */
const graph = (nodes, edges) => {
  const succ = new Map(nodes.map(n => [n, []]));
  for (const [from, to] of edges) succ.get(from).push(to);
  return { nodes, succ: n => succ.get(n) };
};
const pair = (a, b) => [a, b];
/** The members of each component, in the module's order, with each member set written sorted. */
const sets = r => r.members.map(ms => [...ms].sort());
/** The components as a canonical partition: for each node, the key of its component, sorted. */
const partition = r => [...r.component.keys()].map(n => `${n}=${r.component.get(n)}`).sort();

/** The nodes reachable from `start` (itself included when a cycle returns to it), by breadth of the graph. */
const reachable = (g, start) => {
  const out = new Set([start]),
    todo = [...g.succ(start)];
  while (todo.length) {
    const n = todo.pop();
    if (out.has(n)) continue;
    out.add(n);
    todo.push(...g.succ(n));
  }
  return out;
};
/**
 * The reference partition, computed without Tarjan: u and v are in one component exactly when each reaches the
 * other. Two nodes share a key exactly then, so the keys are the components.
 */
const reference = g => {
  const reaches = new Map(g.nodes.map(n => [n, reachable(g, n)]));
  const key = new Map(g.nodes.map(n => [n, g.nodes.filter(m => reaches.get(n).has(m) && reaches.get(m).has(n)).sort().join('|')]));
  const out = new Map();
  for (const n of g.nodes) if (!out.has(key.get(n))) out.set(key.get(n), []);
  for (const n of g.nodes) out.get(key.get(n)).push(n);
  return [...out.values()].map(ms => ms.sort());
};

const componentsOf = g => sets(stronglyConnected(g)).map(ms => ms.join(','));
/** Components as sorted member lists of sorted member lists: the order Tarjan completes components does not matter. */
const componentKeys = r => r.members.map(ms => [...ms].sort().join(',')).sort();

test('scc: a graph with no nodes has no components', () => {
  const r = stronglyConnected(graph([], []));
  assert.deepEqual(r.members, []);
  assert.deepEqual(r.cyclic, []);
  assert.equal(r.component.size, 0);
});

test('scc: one node and no edge is a component that is not a cycle; a self edge makes it one', () => {
  const plain = stronglyConnected(graph(['a'], []));
  assert.deepEqual(sets(plain), [['a']]);
  assert.deepEqual(plain.cyclic, [false]);
  assert.equal(plain.component.get('a'), 0);
  const loop = stronglyConnected(graph(['a'], [pair('a', 'a')]));
  assert.deepEqual(sets(loop), [['a']]);
  assert.deepEqual(loop.cyclic, [true]);
});

test('scc: a chain is one component per node, none of them a cycle', () => {
  const r = stronglyConnected(graph(['a', 'b', 'c'], [pair('a', 'b'), pair('b', 'c')]));
  assert.deepEqual(sets(r), [['c'], ['b'], ['a']], 'Tarjan completes a component when its root is done: c, then b, then a');
  assert.deepEqual(r.cyclic, [false, false, false]);
  assert.deepEqual([...r.component], [['c', 0], ['b', 1], ['a', 2]]);
});

test('scc: a two-node cycle is one component and a cycle; parallel edges are not', () => {
  const r = stronglyConnected(graph(['a', 'b'], [pair('a', 'b'), pair('b', 'a')]));
  assert.deepEqual(sets(r), [['a', 'b']]);
  assert.deepEqual(r.cyclic, [true]);
  const parallel = stronglyConnected(graph(['a', 'b'], [pair('a', 'b'), pair('a', 'b')]));
  assert.deepEqual(sets(parallel), [['b'], ['a']]);
  assert.deepEqual(parallel.cyclic, [false, false]);
});

test('scc: a cycle no path from the first node reaches is still found, and its component index follows node order', () => {
  const r = stronglyConnected(
    graph(['entry', 'x', 'y', 'lonely'], [pair('entry', 'x'), pair('x', 'y'), pair('y', 'x')]),
  );
  // components complete in Tarjan's order: the cycle {x, y} first (its stack pops y then x), then the entry, then
  // the node no edge touches
  assert.deepEqual(sets(r), [['x', 'y'], ['entry'], ['lonely']]);
  assert.deepEqual(r.cyclic, [true, false, false]);
});

test('scc: an irreducible two-entry loop is one cyclic component', () => {
  // n0 -> n1, n2; n1 -> n3; n2 -> n3; n3 -> n1, n2 (the D graph of tests/stdlib/graph.test.mjs)
  const r = stronglyConnected(
    graph(
      ['n0', 'n1', 'n2', 'n3'],
      [pair('n0', 'n1'), pair('n0', 'n2'), pair('n1', 'n3'), pair('n3', 'n1'), pair('n2', 'n3'), pair('n3', 'n2')],
    ),
  );
  // one depth-first search from n0 enters the loop at n1, reaches n2 through n3, and completes {n1, n2, n3} when n1
  // is done; n0, the only way in, completes after it
  assert.deepEqual(sets(r), [['n1', 'n2', 'n3'], ['n0']]);
  assert.deepEqual(r.cyclic, [true, false]);
});

test('scc: a nested cycle and a node both reach from a chain are told apart', () => {
  // e -> h; h -> h (self edge); h -> t; t -> h; e -> s
  const r = stronglyConnected(
    graph(['e', 'h', 't', 's'], [pair('e', 'h'), pair('h', 'h'), pair('h', 't'), pair('t', 'h'), pair('e', 's')]),
  );
  // {h, t} is a cycle; s is a node the entry reaches without a way back; the entry is neither
  assert.deepEqual(sets(r), [['h', 't'], ['s'], ['e']]);
  assert.deepEqual(r.cyclic, [true, false, false]);
});

test('scc: the corpus block graphs — the components equal a reachability reference on every function', () => {
  let functions = 0,
    cyclic = 0;
  for (const id of projectIds()) {
    const st = storeOf(ingestProject(projectSource(id, projectFiles(id))).value);
    for (const f of st.fns.values()) {
      functions++;
      const cfg = A.cfgOf(f);
      // the graph Typed's block frequencies pass: every block a node, successors restricted to blocks
      const g = {
        nodes: f.blocks.map(b => b.id),
        succ: n => (cfg.succ[n] ?? []).filter(s => cfg.succ[s]),
      };
      const r = stronglyConnected(g);
      assert.deepEqual(
        componentKeys(r),
        reference(g)
          .map(ms => ms.join(','))
          .sort(),
        `${id}/${f.name}: components`,
      );
      for (const n of g.nodes) assert.ok(r.component.has(n), `${id}/${f.name}: ${n} has a component`);
      // the partition is the components: two nodes share an index exactly when they share a component
      for (const a of g.nodes)
        for (const b of g.nodes)
          assert.equal(
            r.component.get(a) === r.component.get(b),
            r.members[r.component.get(a)].includes(b),
            `${id}/${f.name}: ${a} and ${b} in one component`,
          );
      // a component is cyclic exactly when it has more than one node or a node with an edge to itself
      assert.deepEqual(
        r.members.map((ms, i) => (r.cyclic[i] ? 'cycle' : 'plain')).sort(),
        reference(g)
          .map(ms => (ms.length > 1 || g.succ(ms[0]).includes(ms[0]) ? 'cycle' : 'plain'))
          .sort(),
        `${id}/${f.name}: cycle flags`,
      );
      cyclic += r.cyclic.filter(Boolean).length;
    }
  }
  assert.ok(functions > 100, `${functions} functions`);
  assert.ok(cyclic > 10, `${cyclic} cyclic components among them`);
});

test('scc: the library index exports the primitive', async () => {
  const lib = await import('../../dist/stdlib/index.js');
  const r = lib.stronglyConnected(graph(['a'], [pair('a', 'a')]));
  assert.deepEqual(r.cyclic, [true]);
});
