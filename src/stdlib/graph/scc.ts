/**
 * Strongly connected components (Tarjan, SIAM J. Computing 1(2), 1972): the maximal sets of nodes each
 * reachable from every other, found in one depth-first search in linear time. A component is emitted when
 * its root's low-link equals its index, so the components come in Tarjan's completion order: a component
 * before every component it can reach (the reverse of a topological order of the condensation).
 *
 * A component is a **cycle** when it has more than one node or a self-edge; that flag, not the component
 * itself, is what a caller usually needs — block frequencies to tell "stays in the loop" from "leaves it",
 * an inliner to refuse callees in a call-graph cycle. Strongly connected components, not natural loops,
 * because a rotated loop can be irreducible.
 *
 * The search is iterative (an explicit stack), covers the whole graph — roots are taken in `nodes` order, so
 * a node no path from another node reaches still gets a component — and never revisits a finished node.
 *
 * Input domain: a finite graph whose successors are nodes of the graph (`nodes`), as `Digraph` without the
 * `entry`: this algorithm has no entry, it covers every node.
 */
import type { Digraph } from './digraph.js';

export interface Components<N> {
  /** The component index of each node, in Tarjan's completion order. */
  readonly component: ReadonlyMap<N, number>;
  /** The members of each component, in the order the search popped them. */
  readonly members: readonly (readonly N[])[];
  /** Per component: more than one node, or a self-edge. */
  readonly cyclic: readonly boolean[];
}

/** Every strongly connected component of the graph, in Tarjan's completion order, with its cycle flags. */
export function stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>): Components<N> {
  const index = new Map<N, number>(),
    low = new Map<N, number>(),
    component = new Map<N, number>(),
    onStack = new Set<N>(),
    stack: N[] = [];
  const members: N[][] = [];
  const cyclic: boolean[] = [];
  let n = 0;
  for (const root of graph.nodes) {
    if (index.has(root)) continue;
    const work: { node: N; i: number }[] = [{ node: root, i: 0 }];
    index.set(root, n);
    low.set(root, n++);
    stack.push(root);
    onStack.add(root);
    while (work.length) {
      const top = work[work.length - 1];
      const ss = graph.succ(top.node);
      if (top.i < ss.length) {
        const s = ss[top.i++];
        if (!index.has(s)) {
          index.set(s, n);
          low.set(s, n++);
          stack.push(s);
          onStack.add(s);
          work.push({ node: s, i: 0 });
        } else if (onStack.has(s)) low.set(top.node, Math.min(low.get(top.node)!, index.get(s)!));
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1].node;
        low.set(parent, Math.min(low.get(parent)!, low.get(top.node)!));
      }
      if (low.get(top.node) === index.get(top.node)) {
        const id = members.length,
          found: N[] = [];
        for (;;) {
          const x = stack.pop()!;
          onStack.delete(x);
          component.set(x, id);
          found.push(x);
          if (x === top.node) break;
        }
        members.push(found);
        cyclic.push(found.length > 1 || graph.succ(top.node).includes(top.node));
      }
    }
  }
  return { component, members, cyclic };
}
