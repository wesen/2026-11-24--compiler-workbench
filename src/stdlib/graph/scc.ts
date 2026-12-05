/**
 * Strongly connected components, by Tarjan's one-search algorithm (Tarjan, SIAM J. Computing 1(2), 1972), with the
 * cycle flag the two clients need (IRWB-086-B): block frequencies tell an edge that stays in a block's cycle from
 * one that leaves it, and inlining refuses a callee that calls back into its caller. A component is maximal in both
 * directions: every node in it reaches every other, and no node outside it is mutually reachable with it.
 *
 *   component(n)   the index of n's component, in the order the search completes components (1-based order over
 *                  `members`, which holds each component's nodes in the order they left the stack)
 *   cyclic(i)      component i is a cycle: more than one node, or its one node has an edge to itself
 *
 * Input domain: a finite graph whose successors are nodes of the graph (`stdlib/graph/digraph.ts`), with every node
 * of `nodes` visited — the roots are `nodes` in order, so a component no entry reaches is still found. No entry is
 * taken: the components of a graph do not depend on where a walk starts.
 *
 * The walk is an explicit stack, so a graph deeper than the call stack cannot overflow: the frame holds the node and
 * the number of its successors already taken.
 */
import type { Digraph } from './digraph.js';

export interface Components<N> {
  /** The index of each node's component, in the order the search completes components. */
  readonly component: ReadonlyMap<N, number>;
  /** Component i's nodes, `members[i]`, in the order Tarjan's stack popped them. */
  readonly members: readonly (readonly N[])[];
  /** `cyclic[i]`: component i has more than one node, or its one node has an edge to itself. */
  readonly cyclic: readonly boolean[];
}

export function stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>): Components<N> {
  const index = new Map<N, number>(),
    low = new Map<N, number>(),
    component = new Map<N, number>(),
    onStack = new Set<N>(),
    stack: N[] = [];
  const members: N[][] = [],
    cyclic: boolean[] = [];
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
          ms: N[] = [];
        for (;;) {
          const x = stack.pop()!;
          onStack.delete(x);
          component.set(x, id);
          ms.push(x);
          if (x === top.node) break;
        }
        members.push(ms);
        cyclic.push(ms.length > 1 || graph.succ(top.node).includes(top.node));
      }
    }
  }
  return { component, members, cyclic };
}
