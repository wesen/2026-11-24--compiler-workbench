/**
 * IRWB-135 (Q1 lane Q-E2): join ordering as a framework decision (guide IRWB-123 section 3.6).
 *
 * A *block* is a maximal sub-plan of `select` and `join` nodes; its *leaves* are the nodes directly below it that are
 * neither (scans, in the SQL subset); its *conjuncts* are its predicates and join conditions flattened over AND. As
 * a bag it is the product of its leaves filtered by its conjuncts (the normal form, `normal-form.ts`), so any join
 * tree over the same leaves with the same conjuncts is the same bag. The planner (`planner.ts`, untrusted) proposes a
 * tree per block; `joinOrder` validates the proposal (`eligible`), rebuilds the blocks with every conjunct at the
 * lowest tree node covering the leaves it reads (`prepare`), and checks the candidate has the proposed shape
 * (`conforms`). `joinStep` binds the planner's proposal on the actual input (the chain's `bind`) and declares
 * `exact('query.result', 'origin')` with the normal form, then the differential, as its obligation.
 *
 * A block is reorderable only if it satisfies the side conditions of a reordering under Q1's semantics:
 *   - every conjunct is safe (no arithmetic, the only expression that raises): errors are strict, and a reordering
 *     changes the rows (pairs) each conjunct is evaluated on, so a conjunct that can raise could raise on rows the
 *     original never evaluated it on, or stop raising on rows it did;
 *   - the block's row order cannot reach the observation (it is not under a `limit`, nor under a sort whose keys do
 *     not name every output column): a reordering changes the order of the rows a join produces.
 */
import {
  bind,
  canonical,
  decision,
  exact,
  makeDerivation,
  type AnalysisManager,
  type CheckResult,
  type Decider,
  type DerivationStep,
  type Evidence,
} from '../framework/index.js';
import { resultKept } from './contract.js';
import { LogicalIR, logicalAdapter } from './ir.js';
import type { Catalog, Expr, LogicalModule, LogicalNode, Query } from './model.js';
import { columnTypes } from './physical.js';
import { joinPlanner } from './planner.js';
import { conjunction, conjuncts, reads, safe } from './rules.js';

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

/** Whether each node's row order can reach the observation (the normal form's condition, `normal-form.ts`). */
function orderReaches(q: Query<LogicalNode>): Map<string, boolean> {
  const out = new Map<string, boolean>();
  (function visit(id: string, ordered: boolean) {
    out.set(id, ordered);
    const n = q.nodes[id];
    if (n.op === 'sort') {
      const total = q.output.every(c => n.keys.some(k => k.expr.kind === 'col' && k.expr.id === c.id));
      visit(n.input, ordered && !total);
    } else if (n.op === 'limit') visit(n.input, true);
    else for (const i of inputs(n)) visit(i, ordered);
  })(q.root, q.ordered);
  return out;
}

/** The blocks of a query with at least two leaves. */
export function blocksOf(q: Query<LogicalNode>, catalog: Catalog): Block[] {
  const parent = new Map<string, string>();
  for (const [id, n] of Object.entries(q.nodes)) for (const i of inputs(n)) parent.set(i, id);
  const types = columnTypes(q, catalog);
  const ordered = orderReaches(q);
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

/** The leaves of a tree, in order. */
export function treeLeaves(t: JoinTree): string[] {
  return 'leaf' in t ? [t.leaf] : [...treeLeaves(t.join[0]), ...treeLeaves(t.join[1])];
}
function wellFormed(t: unknown): t is JoinTree {
  if (!t || typeof t !== 'object') return false;
  const keys = Object.keys(t);
  if (keys.length !== 1) return false;
  const x = t as { leaf?: unknown; join?: unknown };
  if (keys[0] === 'leaf') return typeof x.leaf === 'string';
  return keys[0] === 'join' && Array.isArray(x.join) && x.join.length === 2 && x.join.every(wellFormed);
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

/** The block rebuilt on `tree`: its new interior nodes (the root keeps its id) and the ids it no longer uses. */
function rebuildBlock(
  q: Query<LogicalNode>,
  block: Block,
  tree: JoinTree,
  used: Set<string>,
): { nodes: Record<string, LogicalNode>; produced: string[] } {
  const index = new Map(block.leaves.map((l, i) => [l, i]));
  const maskOf = (t: JoinTree): number =>
    'leaf' in t ? 1 << index.get(t.leaf)! : maskOf(t.join[0]) | maskOf(t.join[1]);
  // old joins by the leaves they cover
  const oldJoins = new Map<number, string>();
  (function visit(t: JoinTree, id: string) {
    const n = q.nodes[id];
    if (n.op === 'select') return visit(t, n.input);
    if (n.op === 'join' && 'join' in t) {
      oldJoins.set(maskOf(t), id);
      visit(t.join[0], n.left);
      visit(t.join[1], n.right);
    }
  })(block.tree, block.root);
  const fresh = (base: string) => {
    let k = 1;
    while (used.has(`${base}.${k}`)) k++;
    used.add(`${base}.${k}`);
    return `${base}.${k}`;
  };
  // join ids: the root keeps the block's; a join covering an old join's leaves keeps its id; the rest take the
  // remaining old ids, in post-order
  const newJoins: JoinTree[] = [];
  (function collect(t: JoinTree) {
    if ('leaf' in t) return;
    collect(t.join[0]);
    collect(t.join[1]);
    newJoins.push(t);
  })(tree);
  const joinIds = new Map<JoinTree, string>([[tree, block.root]]);
  const taken = new Set([block.root]);
  for (const t of newJoins) {
    const id = oldJoins.get(maskOf(t));
    if (!joinIds.has(t) && id !== undefined && !taken.has(id)) (joinIds.set(t, id), taken.add(id));
  }
  const spare = [...oldJoins.values()].filter(id => !taken.has(id));
  for (const t of newJoins) if (!joinIds.has(t)) joinIds.set(t, spare.shift() ?? fresh(block.root));

  const nodes: Record<string, LogicalNode> = Object.create(null);
  const produced: string[] = [];
  const add = (id: string, n: LogicalNode) => {
    nodes[id] = n;
    if (id === block.root) produced.unshift(id);
    else produced.push(id);
  };
  const selectIds = new Set(block.interior.filter(id => q.nodes[id].op === 'select' && id !== block.root));
  (function build(t: JoinTree): string {
    if ('leaf' in t) {
      let below = t.leaf;
      for (const g of leafGroups(block, index.get(t.leaf)!)) {
        const id = selectIds.has(g.origin) ? g.origin : fresh(g.origin);
        selectIds.delete(g.origin);
        add(id, { op: 'select', input: below, pred: conjunction(g.exprs) });
        below = id;
      }
      return below;
    }
    const [l, r] = t.join;
    const left = build(l),
      right = build(r);
    const id = joinIds.get(t)!;
    add(id, { op: 'join', left, right, cond: conjunction(joinConjuncts(block, maskOf(l), maskOf(r))) });
    return id;
  })(tree);
  return { nodes, produced };
}

/** The module with every planned block rebuilt (unchanged blocks keep their nodes); one derivation step per changed block. */
export function rebuild(
  m: LogicalModule,
  plan: JoinOrders,
): { module: LogicalModule; steps: DerivationStep[] } {
  const steps: DerivationStep[] = [];
  const queries = m.queries.map(q => {
    const trees = plan[q.name];
    if (!trees) return q;
    const used = new Set(Object.keys(q.nodes));
    let nodes: Readonly<Record<string, LogicalNode>> = q.nodes;
    for (const block of blocksOf(q, m.catalog)) {
      const tree = trees[block.root];
      if (!tree) continue;
      const r = rebuildBlock(q, block, tree, used);
      const before = Object.fromEntries(block.interior.map(id => [id, q.nodes[id]]));
      if (canonical(before) === canonical(r.nodes)) continue;
      const kept = Object.entries(nodes).filter(([id]) => !block.interior.includes(id));
      nodes = { ...Object.fromEntries(kept), ...r.nodes };
      const entity = (id: string) => `${q.name}/${id}`;
      steps.push({
        by: { decision: 'query.join-order' },
        consumes: block.interior.map(entity),
        produces: r.produced.map(entity),
        premises: ['guard:conjuncts-safe', 'guard:order-unobserved'],
        relation: 'modified',
      });
    }
    return nodes === q.nodes ? q : { ...q, nodes };
  });
  return { module: steps.length ? { ...m, queries } : m, steps };
}

const ok: CheckResult = { ok: true };
const no = (reason: string): CheckResult => ({ ok: false, reason });

/** Whether `plan` is a proposal for `m`: known queries and blocks, every tree over its block's leaves once each. */
export function validPlan(m: LogicalModule, plan: JoinOrders): CheckResult {
  if (!plan || typeof plan !== 'object') return no('missing join orders');
  for (const [name, trees] of Object.entries(plan)) {
    const q = m.queries.find(q => q.name === name);
    if (!q) return no(`unknown query ${name}`);
    if (!trees || typeof trees !== 'object') return no(`missing trees for ${name}`);
    const blocks = new Map(blocksOf(q, m.catalog).map(b => [b.root, b]));
    for (const [root, tree] of Object.entries(trees)) {
      const block = blocks.get(root);
      const site = `${name}/${root}`;
      if (!block) return no(`${site} is not the root of a block of two or more tables`);
      if (!wellFormed(tree)) return no(`${site}: not a join tree`);
      const leaves = treeLeaves(tree);
      if (leaves.length !== block.leaves.length || new Set(leaves).size !== leaves.length)
        return no(`${site}: the tree does not name each of the block's ${block.leaves.length} leaves once`);
      if (!leaves.every(l => block.leaves.includes(l)))
        return no(`${site}: the tree names a leaf of no block`);
      if (block.refusal) return no(`${site}: ${block.refusal}`);
    }
  }
  return ok;
}

/**
 * Every planned block of `candidate` has its tree's shape: a decided structural comparison, so its evidence is
 * `proved` (a bare `CheckResult` would be reported `sampled`, the strength of a function check).
 */
export function realizes(candidate: LogicalModule, plan: JoinOrders): Evidence {
  const answer = (reason?: string): Evidence => ({
    claim: 'query.join-order.conforms',
    verdict: reason ? 'fails' : 'holds',
    strength: 'proved',
    method: 'structural',
    premises: [],
    ...(reason ? { reason } : {}),
  });
  for (const [name, trees] of Object.entries(plan)) {
    const q = candidate.queries.find(q => q.name === name);
    if (!q) return answer(`query ${name} is missing`);
    const blocks = new Map(blocksOf(q, candidate.catalog).map(b => [b.root, b]));
    for (const [root, tree] of Object.entries(trees))
      if (canonical(blocks.get(root)?.tree ?? null) !== canonical(tree))
        return answer(`${name}/${root} does not have the planned join tree`);
  }
  return answer();
}

/** Reorder the joins of each planned block: the planner's trees validated, applied and checked. */
export const joinOrder = decision<LogicalModule, JoinOrders>({
  id: 'query.join-order',
  version: '1',
  description: 'reorder the joins of each SPJ block, every conjunct at the lowest join covering it',
  ir: LogicalIR,
  adapter: logicalAdapter,
  writes: { entities: ['join', 'select'], relations: ['contains', 'input'] },
  eligible: validPlan,
  prepare(m, plan) {
    const { module, steps } = rebuild(m, plan);
    if (!steps.length) return { native: m };
    return { native: module, derivation: makeDerivation('query.join-order', steps), edits: steps.length };
  },
  conforms: realizes,
});

export interface JoinStepOptions {
  /** Read the cardinality analysis through this manager (cached by revision). */
  readonly manager?: AnalysisManager;
  /** The proposal; by default the cost-based planner (`planner.ts`). */
  readonly decider?: Decider<LogicalModule, JoinOrders>;
}
/**
 * The join-order step: the planner runs on the step's actual input (`bind`), its proposal is recorded in the step's
 * report; the claim is `exact('query.result', 'origin')`, decided by the normal form, then the differential.
 */
export function joinStep(options: JoinStepOptions = {}) {
  return bind(options.decider ?? joinPlanner(options.manager), joinOrder, {
    relation: exact('query.result', 'origin'),
    also: [resultKept],
  });
}
