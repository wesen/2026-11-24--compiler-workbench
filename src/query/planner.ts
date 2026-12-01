/**
 * IRWB-135 (Q1 lane Q-E2): the cost-based planners (guide IRWB-123 section 3.6). Both are untrusted: their output is
 * a proposal that a decision validates (`reorder.ts`) or a choice the lowering validates (`lower.ts`), and the
 * result is checked like every other step. A wrong estimate can only make a plan slower.
 *
 * Join order, per reorderable block (`blocksOf`): the leaves estimated with their one-leaf conjuncts applied as the
 * rebuild places them; the join graph has an edge for every conjunct reading exactly two leaves (a conjunct reading
 * more is applied at the lowest join covering it, not an edge). When the graph is disconnected, every pair of leaves
 * in different components gets an edge, so cross products appear only between components.
 *   - up to `DP_LIMIT` (10) leaves: DPccp (Moerkotte and Neumann, VLDB 2006). `csgCmpPairs` enumerates every pair
 *     of a connected subgraph and a connected complement adjacent to it, once, over vertices numbered breadth
 *     first; the pairs are combined by increasing size of their union, so both sides' best plans are final. Bushy.
 *   - above: greedy operator ordering (Fegaras, DEXA 1998): join the adjacent pair of current trees whose join has
 *     the fewest estimated rows (then the lower cost), until one tree is left. Bushy.
 * A join costs its cheapest operator by the cost table (`cheapestJoin`); a leaf its scan and its selections. If the
 * best tree is not cheaper than the block's current one by the relative margin `MARGIN`, the current tree is kept.
 *
 * Operator choice, per node of a logical plan (`physicalChoice`): the cheapest join operator, and `hashagg` or
 * `sortagg` by the cost table (`sortagg` on a tie, and whenever Q-E1's rule says a later operator reads a FLOAT sum
 * added in arrival order). Merge joins are not chosen (guide 3.6).
 */
import type { Decider } from '../framework/index.js';
import {
  cardinality,
  estimateModule,
  joinCost,
  joinEstimate,
  selectEstimate,
  sortCost,
  type Cardinalities,
  type NodeEstimate,
  type QueryEstimates,
} from './cost.js';
import { floatSum, observesRunning, splitJoin, type PhysicalChoice } from './lower.js';
import type { ColumnType, LogicalModule, LogicalNode, Query } from './model.js';
import { canOverflow, columnTypes } from './physical.js';
import {
  bits,
  blocksOf,
  joinConjuncts,
  leafGroups,
  type Block,
  type JoinOrders,
  type JoinTree,
} from './reorder.js';
import { conjunction } from './rules.js';

/** The largest block the dynamic program plans; larger blocks are planned greedily (guide 3.6). */
export const DP_LIMIT = 10;
/**
 * The relative margin by which a tree must be cheaper than the block's current one to replace it, and the
 * tolerance of equal costs: two association orders of the same sums and products differ by a relative error below
 * (terms + factors)·2⁻⁵³ < 1e-13 for blocks of ten tables (design note, "Threshold").
 */
export const MARGIN = 1e-9;

type JoinChoice = { readonly op: 'nljoin' } | { readonly op: 'hashjoin'; readonly build: 'left' | 'right' };

/** The cheapest join operator by the cost table: a hash join (with an equality key) builds on the smaller input. */
export function cheapestJoin(
  l: number,
  r: number,
  out: number,
  keyed: boolean,
  strictResidual: boolean,
): { readonly choice: JoinChoice; readonly cost: number } {
  const nested = joinCost('nljoin', l, r, out);
  if (!keyed) return { choice: { op: 'nljoin' }, cost: nested };
  const build = l < r ? 'left' : 'right';
  const hash = joinCost('hashjoin', l, r, out, build, strictResidual);
  return hash < nested
    ? { choice: { op: 'hashjoin', build }, cost: hash }
    : { choice: { op: 'nljoin' }, cost: nested };
}

/** A sub-plan of a block: the leaves it covers (a bit set), its tree, its estimate and its cost. */
interface Item {
  readonly mask: number;
  readonly tree: JoinTree;
  readonly est: NodeEstimate;
  readonly cost: number;
}
export interface BlockPlan {
  readonly tree: JoinTree;
  /** The block's estimated cost: its joins, and its scans and selections. */
  readonly cost: number;
  readonly rows: number;
  /** `current` when no tree was cheaper than the block's own. */
  readonly method: 'dpccp' | 'greedy' | 'current';
}

const lowest = (mask: number) => 31 - Math.clz32(mask & -mask);
function neighbours(adj: readonly number[], set: number): number {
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

/** The block's join graph: an edge per two-leaf conjunct; when disconnected, every pair across components too. */
export function joinGraph(block: Block): number[] {
  const n = block.leaves.length;
  const adj = new Array<number>(n).fill(0);
  for (const c of block.conjuncts)
    if (bits(c.reads) === 2) {
      const i = lowest(c.reads),
        j = lowest(c.reads & ~(1 << i));
      adj[i] |= 1 << j;
      adj[j] |= 1 << i;
    }
  const component = new Array<number>(n).fill(0);
  for (let v = 0; v < n; v++) {
    if (component[v]) continue;
    let seen = 1 << v;
    for (let grown = seen; grown; ) {
      const next = neighbours(adj, seen);
      grown = next & ~seen;
      seen |= next;
    }
    for (let m = seen; m; m &= m - 1) component[lowest(m)] = seen;
  }
  for (let i = 0; i < n; i++) adj[i] |= ((1 << n) - 1) & ~component[i];
  return adj;
}

/** Plan one block (`dpLimit` lowers the dynamic program's limit, to test the greedy fallback). */
export function planBlock(
  q: Query<LogicalNode>,
  block: Block,
  estimates: QueryEstimates,
  options: { readonly dpLimit?: number } = {},
): BlockPlan {
  const n = block.leaves.length,
    all = (1 << n) - 1;
  const adj = joinGraph(block);
  const leaf = (i: number): Item => {
    const id = block.leaves[i];
    let est = estimates[id];
    // a non-scan leaf's own subtree costs the same in every tree: it is left out
    let cost = q.nodes[id].op === 'scan' ? est.rows : 0;
    for (const g of leafGroups(block, i)) {
      cost += est.rows;
      est = selectEstimate(est, conjunction(g.exprs));
    }
    return { mask: 1 << i, tree: { leaf: id }, est, cost };
  };
  const scope = (e: NodeEstimate) => new Map(Object.keys(e.columns).map(c => [c, 'int' as ColumnType]));
  const join = (a: Item, b: Item, orient = true): Item => {
    const cond = conjunction(joinConjuncts(block, a.mask, b.mask));
    const est = joinEstimate(a.est, b.est, cond);
    const { keys, residual } = splitJoin(
      { op: 'join', left: 'a', right: 'b', cond },
      new Map([
        ['a', scope(a.est)],
        ['b', scope(b.est)],
      ]),
    );
    const { cost } = cheapestJoin(
      a.est.rows,
      b.est.rows,
      est.rows,
      keys.length > 0,
      !!residual && canOverflow(residual),
    );
    // the larger input on the left: the hash join probes with it
    const [l, r] = orient && b.est.rows > a.est.rows ? [b, a] : [a, b];
    return { mask: a.mask | b.mask, tree: { join: [l.tree, r.tree] }, est, cost: a.cost + b.cost + cost };
  };
  const leaves = block.leaves.map((_, i) => leaf(i));

  let best: Item, method: BlockPlan['method'];
  if (n <= (options.dpLimit ?? DP_LIMIT)) {
    // number the vertices breadth first from vertex 0 (the graph is connected)
    const order = [0];
    for (let k = 0, seen = 1; k < order.length; k++)
      for (let m = adj[order[k]] & ~seen; m; m &= m - 1) {
        order.push(lowest(m));
        seen |= m & -m;
      }
    const position = new Map(order.map((v, i) => [v, i]));
    const renumbered = order.map(v => {
      let m = 0;
      for (let a = adj[v]; a; a &= a - 1) m |= 1 << position.get(lowest(a))!;
      return m;
    });
    const back = (set: number) => {
      let m = 0;
      for (let s = set; s; s &= s - 1) m |= 1 << order[lowest(s)];
      return m;
    };
    const table = new Map<number, Item>(leaves.map(x => [x.mask, x]));
    const pairs = csgCmpPairs(renumbered)
      .map(([a, b]) => [back(a), back(b)] as const)
      .sort((x, y) => bits(x[0] | x[1]) - bits(y[0] | y[1]));
    for (const [a, b] of pairs) {
      const item = join(table.get(a)!, table.get(b)!);
      const known = table.get(item.mask);
      if (!known || item.cost < known.cost) table.set(item.mask, item);
    }
    best = table.get(all)!;
    method = 'dpccp';
  } else {
    let items = leaves;
    while (items.length > 1) {
      let pick: { i: number; j: number; item: Item } | undefined;
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          if (!(neighbours(adj, items[i].mask) & items[j].mask)) continue;
          const item = join(items[i], items[j]);
          if (
            !pick ||
            item.est.rows < pick.item.est.rows ||
            (item.est.rows === pick.item.est.rows && item.cost < pick.item.cost)
          )
            pick = { i, j, item };
        }
      items = [...items.filter((_, k) => k !== pick!.i && k !== pick!.j), pick!.item];
    }
    best = items[0];
    method = 'greedy';
  }

  // the block's current tree, if it is in the search space (no join without an edge between its sides)
  let legal = true;
  const current = (function walk(t: JoinTree): Item {
    if ('leaf' in t) return leaves[block.leaves.indexOf(t.leaf)];
    const a = walk(t.join[0]),
      b = walk(t.join[1]);
    if (!(neighbours(adj, a.mask) & b.mask)) legal = false;
    return { ...join(a, b, false), tree: t };
  })(block.tree);
  if (legal && !(best.cost < current.cost * (1 - MARGIN)))
    return { tree: current.tree, cost: current.cost, rows: current.est.rows, method: 'current' };
  return { tree: best.tree, cost: best.cost, rows: best.est.rows, method };
}

export interface PlannedBlock extends BlockPlan {
  readonly query: string;
  readonly root: string;
  readonly leaves: number;
}
/** Every reorderable block of every query, planned. */
export function planBlocks(
  m: LogicalModule,
  card: Cardinalities = estimateModule(m),
  options: { readonly dpLimit?: number } = {},
): PlannedBlock[] {
  return m.queries.flatMap(q =>
    blocksOf(q, m.catalog)
      .filter(b => !b.refusal)
      .map(b => ({
        query: q.name,
        root: b.root,
        leaves: b.leaves.length,
        ...planBlock(q, b, card[q.name], options),
      })),
  );
}
/** The join orders of every reorderable block: the proposal `joinOrder` takes. */
export function planJoins(
  m: LogicalModule,
  card: Cardinalities = estimateModule(m),
  options: { readonly dpLimit?: number } = {},
): JoinOrders {
  const out: Record<string, Record<string, JoinTree>> = {};
  for (const p of planBlocks(m, card, options)) (out[p.query] ??= {})[p.root] = p.tree;
  return out;
}

/**
 * The join-order planner as a chain decider. It reads the cardinality estimates as an analysis it `needs`, so the
 * run's analysis manager computes them once per revision (IRWB-140, census F1 and D3).
 */
export function joinPlanner(
  options: { readonly dpLimit?: number } = {},
): Decider<LogicalModule, JoinOrders, { readonly cardinality: typeof cardinality }> {
  return {
    id: 'query.join-order.dpccp',
    version: '1',
    needs: { cardinality },
    decide: (a, { cardinality }) => planJoins(a.value, cardinality, options),
  };
}

/** The physical operators by the cost table: the `cost` planner of the lowering. */
export function physicalChoice(m: LogicalModule, card: Cardinalities = estimateModule(m)): PhysicalChoice {
  return Object.fromEntries(
    m.queries.map(q => {
      const types = columnTypes(q, m.catalog),
        est = card[q.name];
      const choices: Record<string, PhysicalChoice[string][string]> = Object.create(null);
      for (const [id, n] of Object.entries(q.nodes)) {
        if (n.op === 'join') {
          const { keys, residual } = splitJoin(n, types);
          choices[id] = cheapestJoin(
            est[n.left].rows,
            est[n.right].rows,
            est[id].rows,
            keys.length > 0,
            !!residual && canOverflow(residual),
          ).choice;
        } else if (n.op === 'aggregate') {
          const rows = est[n.input].rows;
          const exact = floatSum(n, types) && !observesRunning(q, m.catalog, types);
          // hashagg |in|; sortagg |in| and the sort that enforces its input's order
          choices[id] = { op: exact || rows + sortCost(rows) <= rows ? 'sortagg' : 'hashagg' };
        }
      }
      return [q.name, choices];
    }),
  );
}
