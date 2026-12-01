/** Plan properties shared by join ordering and physical operator choice. */
import { boundedColumns } from './evaluate.js';
import { exprType } from './ir.js';
import type { Catalog, Expr, LogicalModule, LogicalNode, Query } from './model.js';
import { orderReaches } from './normal-form.js';
import { columnTypes, inScope, type JoinKeys, type PhysicalNode } from './physical.js';
import { conjuncts, reads, safe } from './rules.js';

export type OperatorChoice =
  | { readonly op: 'nljoin' | 'mergejoin' | 'sortagg' | 'hashagg' }
  | { readonly op: 'hashjoin'; readonly build: 'left' | 'right' };
export type PhysicalChoice = Readonly<Record<string, Readonly<Record<string, OperatorChoice>>>>;
type Types = ReturnType<typeof columnTypes>;
type Join = Extract<LogicalNode, { op: 'join' }>;

function joinConjunctTerms(e: Expr): Expr[] {
  return e.kind === 'and' ? e.args.flatMap(joinConjunctTerms) : [e];
}
export function splitJoin(n: Join, types: Types): { keys: JoinKeys; residual?: Expr } {
  const keys: [Expr, Expr][] = [],
    rest: Expr[] = [];
  const left = types.get(n.left)!,
    right = types.get(n.right)!;
  for (const e of joinConjunctTerms(n.cond)) {
    if (e.kind === 'cmp' && e.op === '=') {
      const [a, b] = e.args;
      if (inScope(a, left) && inScope(b, right)) {
        keys.push([a, b]);
        continue;
      }
      if (inScope(b, left) && inScope(a, right)) {
        keys.push([b, a]);
        continue;
      }
    }
    rest.push(e);
  }
  return {
    keys,
    ...(rest.length ? { residual: rest.length === 1 ? rest[0] : { kind: 'and' as const, args: rest } } : {}),
  };
}

export function floatSum(
  n: Extract<LogicalNode, { op: 'aggregate' }> | Extract<PhysicalNode, { aggs: unknown }>,
  types: Types,
) {
  return n.aggs.some(
    a => (a.fn === 'sum' || a.fn === 'avg') && exprType(a.arg!, types.get(n.input)!) === 'float',
  );
}

/** If a later operator consumes a rounded value, use exact grouping to keep its decision exact. */
export function observesRunning(q: Query<LogicalNode>, catalog: Catalog, types: Types): boolean {
  for (const n of Object.values(q.nodes)) {
    if (!('input' in n) || n.op === 'sort' || n.op === 'limit') continue;
    const bounded = boundedColumns({ ...q, root: n.input }, catalog);
    if (!bounded.size) continue;
    const unbounded = new Map([...types.get(n.input)!].filter(([id]) => !bounded.has(id)));
    if (n.op === 'select' && inScope(n.pred, unbounded)) continue;
    if (n.op === 'project' && n.exprs.every(x => x.expr.kind === 'col' || inScope(x.expr, unbounded)))
      continue;
    return false;
  }
  return true;
}

export type JoinTree = { readonly leaf: string } | { readonly join: readonly [JoinTree, JoinTree] };
/** The planner's proposal: per query, per block root node, a join tree over the block's leaves. */
export type JoinOrders = Readonly<Record<string, Readonly<Record<string, JoinTree>>>>;

export interface Conjunct {
  readonly expr: Expr;
  /** The node it came from (a selection or a join of the block). */
  readonly origin: string;
  /** The leaves it reads, as a bit set over `Block.leaves`. */
  readonly reads: number;
  /** Where it is placed: `reads`, or every leaf for a conjunct that reads none (it goes to the root join). */
  readonly mask: number;
}
export interface Block {
  readonly root: string;
  readonly leaves: readonly string[];
  /** Its selections and joins, in pre-order (the root first). */
  readonly interior: readonly string[];
  readonly conjuncts: readonly Conjunct[];
  /** Its current join tree. */
  readonly tree: JoinTree;
  /** Why it may not be reordered, if it may not. */
  readonly refusal?: string;
}

/** The largest block the planner and the rebuild handle: leaf sets are bit sets in a 32-bit integer. */
export const MAX_LEAVES = 30;
const isSPJ = (n: LogicalNode) => n.op === 'select' || n.op === 'join';
const inputs = (n: LogicalNode): string[] =>
  'input' in n ? [n.input] : 'left' in n ? [n.left, n.right] : [];
export const bits = (mask: number) => {
  let k = 0;
  for (let m = mask; m; m &= m - 1) k++;
  return k;
};

/** The blocks of a query with at least two leaves. */
export function blocksOf(q: Query<LogicalNode>, catalog: Catalog): Block[] {
  const parent = new Map<string, string>();
  for (const [id, n] of Object.entries(q.nodes)) for (const i of inputs(n)) parent.set(i, id);
  const types = columnTypes(q, catalog);
  const ordered = new Map<string, boolean>();
  (function visit(id: string, reaches: boolean) {
    ordered.set(id, reaches);
    const node = q.nodes[id];
    const inputOrder = orderReaches(q, node, reaches);
    for (const input of inputs(node)) visit(input, inputOrder);
  })(q.root, q.ordered);
  const out: Block[] = [];
  for (const [root, n] of Object.entries(q.nodes)) {
    const up = parent.get(root);
    if (!isSPJ(n) || (up !== undefined && isSPJ(q.nodes[up]))) continue;
    const leaves: string[] = [],
      interior: string[] = [],
      found: { expr: Expr; origin: string }[] = [];
    const tree = (function visit(id: string): JoinTree {
      const n = q.nodes[id];
      if (n.op === 'select') {
        interior.push(id);
        for (const expr of conjuncts(n.pred)) found.push({ expr, origin: id });
        return visit(n.input);
      }
      if (n.op === 'join') {
        interior.push(id);
        for (const expr of conjuncts(n.cond)) found.push({ expr, origin: id });
        return { join: [visit(n.left), visit(n.right)] };
      }
      leaves.push(id);
      return { leaf: id };
    })(root);
    if (leaves.length < 2) continue;
    const all = (1 << leaves.length) - 1;
    const owner = new Map<string, number>();
    leaves.forEach((leaf, i) => {
      for (const column of types.get(leaf)!.keys()) owner.set(column, i);
    });
    const blockConjuncts = found.map(({ expr, origin }) => {
      let mask = 0;
      for (const column of reads(expr)) mask |= 1 << owner.get(column)!;
      return { expr, origin, reads: mask, mask: mask || all };
    });
    const refusal =
      leaves.length > MAX_LEAVES
        ? `more than ${MAX_LEAVES} tables (leaf sets are 32-bit sets)`
        : blockConjuncts.some(c => !safe(c.expr))
          ? 'a conjunct can raise (arithmetic): a reordering evaluates it on other rows'
          : ordered.get(root)
            ? 'the order of its rows reaches the observation'
            : undefined;
    out.push({ root, leaves, interior, conjuncts: blockConjuncts, tree, ...(refusal ? { refusal } : {}) });
  }
  return out;
}

/**
 * The selections a leaf carries after the rebuild, bottom-up: the conjuncts placed on it (those reading only it),
 * grouped by the node they came from, the group from the deepest origin nearest the leaf.
 */
export function leafGroups(block: Block, leaf: number): { origin: string; exprs: Expr[] }[] {
  const groups: { origin: string; exprs: Expr[] }[] = [];
  for (const c of block.conjuncts) {
    if (c.mask !== 1 << leaf) continue;
    const g = groups.find(g => g.origin === c.origin);
    if (g) g.exprs.push(c.expr);
    else groups.push({ origin: c.origin, exprs: [c.expr] });
  }
  return groups.reverse();
}

/** The conjuncts a join of the leaf sets `a` and `b` applies: those it covers and neither side covers alone. */
export const joinConjuncts = (block: Block, a: number, b: number): Expr[] =>
  block.conjuncts
    .filter(c => (c.mask & (a | b)) === c.mask && (c.mask & a) !== c.mask && (c.mask & b) !== c.mask)
    .map(c => c.expr);
