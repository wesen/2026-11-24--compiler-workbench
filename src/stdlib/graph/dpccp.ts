const lowest = (mask: number) => 31 - Math.clz32(mask & -mask);
/** Vertices outside the set that share an edge with it. Adjacency and sets are bit masks. */
export function neighbours(adj: readonly number[], set: number): number {
  let n = 0;
  for (let m = set; m; m &= m - 1) n |= adj[lowest(m)];
  return n & ~set;
}
/** The nonempty subsets of `set`. */
function* subsets(set: number): Generator<number> {
  for (let s = set; s; s = (s - 1) & set) yield s;
}

/**
 * DPccp's enumeration: every csg-cmp pair (S1, S2) of a connected graph whose vertices are numbered breadth first,
 * once: S1 and S2 connected, disjoint, and adjacent (Moerkotte and Neumann, VLDB 2006, EnumerateCsg/EnumerateCmp).
 * In the compiler's mask representation, each of at most 30 vertices has one adjacency mask.
 */
export function csgCmpPairs(adj: readonly number[]): (readonly [number, number])[] {
  const n = adj.length,
    out: (readonly [number, number])[] = [];
  const csgRec = (s: number, x: number, emit: (s: number) => void) => {
    const nb = neighbours(adj, s) & ~x;
    for (const t of subsets(nb)) emit(s | t);
    for (const t of subsets(nb)) csgRec(s | t, x | nb, emit);
  };
  const cmp = (s1: number) => {
    const x = s1 | ((1 << (lowest(s1) + 1)) - 1);
    const nb = neighbours(adj, s1) & ~x;
    for (let v = n - 1; v >= 0; v--)
      if (nb & (1 << v)) {
        out.push([s1, 1 << v]);
        csgRec(1 << v, x | (nb & ((1 << (v + 1)) - 1)), s2 => out.push([s1, s2]));
      }
  };
  for (let i = n - 1; i >= 0; i--) {
    cmp(1 << i);
    csgRec(1 << i, (1 << (i + 1)) - 1, cmp);
  }
  return out;
}
