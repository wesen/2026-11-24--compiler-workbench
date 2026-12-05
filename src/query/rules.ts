/**
 * IRWB-132 (Q1 lane Q-D): the rewrite rules of the logical plan (guide IRWB-123 section 3.5) as term rules over the
 * standard library's signature machinery (`src/stdlib/term/`), as Tix's rules are.
 *
 * A plan is read as a term whose node is a logical operator and whose children are its inputs (`PlanTerm`). A rule
 * moves a node keeping its id; a node it creates gets an id minted from the node it came from (`n4` gives `n4.1`).
 * Minting needs the query's ids, so a Q1 rule (`QueryRule`) is turned into the library's `TermRule` per application
 * (`termRules`), with a context that mints ids and holds the catalog. Guards are domain data, evaluated by `holdsIn`.
 *
 * Side conditions beyond the guide's (design note): the evaluator's errors are strict (every operator evaluates its
 * expressions on every row it is defined on), so a rule that changes the rows an expression is evaluated on requires
 * that expression to be safe (no arithmetic: nothing else raises); R4 also requires a non-empty grouping (an
 * aggregate without grouping columns gives one row even for an empty input) and aggregates that cannot raise.
 */
import { canonical } from '../framework/index.js';
import type { Bindings, Signature } from '../stdlib/term/terms.js';
import type { Rebuild } from '../stdlib/term/rewrite.js';
import type { OpPattern, TermRule } from '../stdlib/term/types.js';
import type { Catalog, ColumnId, Expr, LogicalNode, Query } from './model.js';
import { compare } from './values.js';

// ---------- the term view ----------
/** A logical node with its inputs resolved. The node's own input fields always name `inputs`' ids. */
export interface PlanTerm {
  readonly id: string;
  readonly node: LogicalNode;
  readonly inputs: readonly PlanTerm[];
}

export const inputIds = (n: LogicalNode): string[] =>
  'input' in n ? [n.input] : 'left' in n ? [n.left, n.right] : [];

/** The term of node `node` (its input fields are rewritten to the children's ids). */
export function term(id: string, node: LogicalNode, inputs: readonly PlanTerm[] = []): PlanTerm {
  const ids = inputs.map(t => t.id);
  const n =
    'input' in node
      ? { ...node, input: ids[0] }
      : 'left' in node
        ? { ...node, left: ids[0], right: ids[1] }
        : node;
  return { id, node: n, inputs };
}

/** The node's own data: everything but its input fields. */
function attributes(n: LogicalNode): object {
  const {
    input: _i,
    left: _l,
    right: _r,
    ...rest
  } = n as LogicalNode & { input?: string; left?: string; right?: string };
  return rest;
}

export const planSig: Signature<PlanTerm> = {
  op: t => t.node.op,
  args: t => t.inputs,
  attr: t => canonical(attributes(t.node)),
};
export const planRebuild: Rebuild<PlanTerm> = { withArgs: (t, args) => term(t.id, t.node, args) };

/** The query's plan as a term from its root. */
export function toTerm(q: Query<LogicalNode>): PlanTerm {
  const visit = (id: string): PlanTerm => {
    const node = q.nodes[id];
    return { id, node, inputs: inputIds(node).map(visit) };
  };
  return visit(q.root);
}

/** The query whose plan is `t` (its nodes keyed by id); two nodes with one id are an error. */
export function fromTerm(q: Query<LogicalNode>, t: PlanTerm): Query<LogicalNode> {
  const nodes: Record<string, LogicalNode> = {};
  (function visit(t: PlanTerm) {
    if (Object.hasOwn(nodes, t.id)) throw new Error(`query ${q.name}: two nodes share the id ${t.id}`);
    nodes[t.id] = t.node;
    t.inputs.forEach(visit);
  })(t);
  return { ...q, root: t.id, nodes };
}

/** Every node id of a term. */
export function idsOf(t: PlanTerm, out: string[] = []): string[] {
  out.push(t.id);
  for (const i of t.inputs) idsOf(i, out);
  return out;
}

// ---------- what a rule reads: columns, safety, nullability ----------
/** The column ids a term produces. */
export function columnsOf(t: PlanTerm): ColumnId[] {
  const n = t.node;
  switch (n.op) {
    case 'scan':
      return n.columns.map(c => `${n.alias}.${c}`);
    case 'project':
      return n.exprs.map(x => x.id);
    case 'aggregate':
      return [...n.group, ...n.aggs.map(a => a.id)];
    case 'join':
      return [...columnsOf(t.inputs[0]), ...columnsOf(t.inputs[1])];
    default:
      return columnsOf(t.inputs[0]);
  }
}

/** The column ids an expression reads. */
export function reads(e: Expr, out = new Set<ColumnId>()): Set<ColumnId> {
  switch (e.kind) {
    case 'col':
      out.add(e.id);
      break;
    case 'lit':
      break;
    case 'not':
    case 'isnull':
      reads(e.arg, out);
      break;
    default:
      for (const a of e.args) reads(a, out);
  }
  return out;
}

/** An expression that cannot raise: no arithmetic (the only expression that raises, `QueryError('overflow')`). */
export function safe(e: Expr): boolean {
  switch (e.kind) {
    case 'arith':
      return false;
    case 'col':
    case 'lit':
      return true;
    case 'not':
    case 'isnull':
      return safe(e.arg);
    default:
      return e.args.every(safe);
  }
}

/** Whether column `id` is a NOT NULL column of a scan below `t`, reached through operators that pass rows through. */
export function notNullColumn(t: PlanTerm, id: ColumnId, catalog: Catalog): boolean {
  const n = t.node;
  if (n.op === 'scan') {
    const name = n.columns.find(c => `${n.alias}.${c}` === id);
    const column =
      name === undefined ? undefined : catalog.tables[n.table]?.columns.find(c => c.name === name);
    return column !== undefined && !column.nullable;
  }
  if (n.op === 'project' || n.op === 'aggregate') return false;
  return t.inputs.some(i => notNullColumn(i, id, catalog));
}

const TRUE: Expr = { kind: 'lit', value: true };
const lit = (value: boolean | null): Expr => ({ kind: 'lit', value });

/** The conjuncts of a predicate: nested ANDs flattened, TRUE dropped. */
export function conjuncts(e: Expr): Expr[] {
  if (e.kind === 'and') return e.args.flatMap(conjuncts);
  return e.kind === 'lit' && e.value === true ? [] : [e];
}
/** The conjunction of predicates: TRUE for none, the predicate itself for one. */
export function conjunction(es: readonly Expr[]): Expr {
  return es.length === 0 ? TRUE : es.length === 1 ? es[0] : { kind: 'and', args: [...es] };
}

/** `e` with every column a projection computes replaced by its expression (R5's `p[X]`). */
export function substitute(e: Expr, by: ReadonlyMap<ColumnId, Expr>): Expr {
  switch (e.kind) {
    case 'col':
      return by.get(e.id) ?? e;
    case 'lit':
      return e;
    case 'not':
    case 'isnull':
      return { ...e, arg: substitute(e.arg, by) };
    case 'and':
    case 'or':
      return { ...e, args: e.args.map(a => substitute(a, by)) };
    default:
      return { ...e, args: [substitute(e.args[0], by), substitute(e.args[1], by)] };
  }
}

/** Which folds R7 makes beyond the sound ones: the mutants of guide 3.7 (rule-level), never used by a pass. */
export interface FoldMutation {
  /** `x = x` to TRUE on a nullable column too (unsound: NULL = NULL is unknown). */
  readonly nullableSelfEquality?: boolean;
  /** `q OR NOT q` to TRUE (unsound: the IR form of σ_q ⊎ σ_¬q = E; a row where q is unknown is in neither). */
  readonly excludedMiddle?: boolean;
}

/**
 * R7's predicate folding: a comparison of two literals evaluated; a comparison with a NULL literal whose other side
 * cannot raise is NULL; `x = x` is TRUE for a NOT NULL column; IS NULL of a literal evaluated; NOT of a literal; TRUE
 * dropped from AND and FALSE from OR (an AND with a FALSE argument, or an OR with a TRUE one, is that literal when
 * every argument is safe: errors are strict). Idempotent.
 */
export function fold(e: Expr, notNull: (id: ColumnId) => boolean, mutation: FoldMutation = {}): Expr {
  const f = (x: Expr) => fold(x, notNull, mutation);
  switch (e.kind) {
    case 'col':
    case 'lit':
    case 'arith':
      return e;
    case 'isnull': {
      const a = f(e.arg);
      return a.kind === 'lit' ? lit((a.value === null) !== e.negated) : { ...e, arg: a };
    }
    case 'not': {
      const a = f(e.arg);
      return a.kind === 'lit' && (a.value === null || typeof a.value === 'boolean')
        ? lit(a.value === null ? null : !a.value)
        : { ...e, arg: a };
    }
    case 'cmp': {
      const [a, b] = e.args.map(f) as [Expr, Expr];
      if (a.kind === 'lit' && b.kind === 'lit') {
        const t = compare(e.op, a.value, b.value);
        return lit(t === 'unknown' ? null : t === 'true');
      }
      if (
        (a.kind === 'lit' && a.value === null && safe(b)) ||
        (b.kind === 'lit' && b.value === null && safe(a))
      )
        return lit(null);
      if (
        e.op === '=' &&
        a.kind === 'col' &&
        b.kind === 'col' &&
        a.id === b.id &&
        (notNull(a.id) || mutation.nullableSelfEquality)
      )
        return TRUE;
      return { ...e, args: [a, b] };
    }
    case 'and':
    case 'or': {
      const unit = e.kind === 'and';
      const args = e.args.map(f).filter(a => !(a.kind === 'lit' && a.value === unit));
      if (args.some(a => a.kind === 'lit' && a.value === !unit) && args.every(safe)) return lit(!unit);
      if (
        !unit &&
        mutation.excludedMiddle &&
        args.some(a => args.some(b => b.kind === 'not' && canonical(b.arg) === canonical(a)))
      )
        return TRUE;
      return args.length === 0 ? lit(unit) : args.length === 1 ? args[0] : { ...e, args };
    }
  }
}

// ---------- rules ----------
/** Side conditions, evaluated against the matched term by `holdsIn` (the matched node is the pattern's root). */
export type Guard =
  /** The selection's predicate reads only columns of the join's left (right) input. */
  | { readonly colsOf: 'left' | 'right' }
  /** The expression at `at` cannot raise: the matched predicate, the join's condition, or the expressions of the
   * node below the selection (a projection's, a sort's keys). */
  | { readonly safe: 'pred' | 'cond' | 'below' }
  /** R4: the predicate reads only grouping columns; the grouping is not empty; no aggregate can raise. */
  | { readonly onGroup: true }
  | { readonly nonEmptyGroup: true }
  | { readonly aggregatesSafe: true }
  /** R1: the predicate has at least two conjuncts, one of them safe. */
  | { readonly conjunction: true }
  /** R7: folding changes the predicate. */
  | { readonly foldable: true }
  /** R7: the predicate is TRUE. */
  | { readonly trueSelection: true }
  /** R9: every grouping column is a plain column of the projection. */
  | { readonly groupsKept: true };

/** What a rule's right-hand side and guards may read beside the matched term. */
export interface RuleContext {
  readonly catalog: Catalog;
  /** An id not yet used in the query, minted from `base`: `base.1`, `base.2`, … */
  fresh(base: string): string;
  /** R7's mutation (rule-level mutants only). */
  readonly mutation?: FoldMutation;
}

/** The context of one query's rewrite: every id of the query is taken. */
export function ruleContext(catalog: Catalog, q: Query<LogicalNode>, mutation?: FoldMutation): RuleContext {
  const used = new Set(Object.keys(q.nodes));
  return {
    catalog,
    ...(mutation ? { mutation } : {}),
    fresh(base) {
      let k = 1;
      while (used.has(`${base}.${k}`)) k++;
      used.add(`${base}.${k}`);
      return `${base}.${k}`;
    },
  };
}

/** How the derivation records a firing: the matched site relates to its replacement as … */
export type FiringRelation = 'split' | 'modified' | 'merged' | 'removed';

/** A Q1 rule: the library's rule shape with a right-hand side that also reads the context. */
export interface QueryRule {
  readonly name: string;
  readonly version: string;
  readonly lhs: OpPattern;
  readonly where?: readonly Guard[];
  readonly relation: FiringRelation;
  rewrite(b: Bindings<PlanTerm>, matched: PlanTerm, ctx: RuleContext): PlanTerm;
  /** The source of the functions `rewrite` closes over (part of the rule's fingerprint). */
  readonly captured?: string;
}

/** The library's rules for one application's context. */
export function termRules(rules: readonly QueryRule[], ctx: RuleContext): TermRule<Guard, never, PlanTerm>[] {
  return rules.map(r => ({
    name: r.name,
    version: r.version,
    lhs: r.lhs,
    ...(r.where ? { where: r.where } : {}),
    rhs: (b: Bindings<PlanTerm>, matched: PlanTerm) => r.rewrite(b, matched, ctx),
  }));
}

const predOf = (t: PlanTerm): Expr => (t.node as Extract<LogicalNode, { op: 'select' }>).pred;
const notNullBelow = (t: PlanTerm, ctx: RuleContext) => (id: ColumnId) =>
  notNullColumn(t.inputs[0], id, ctx.catalog);
const subset = (xs: Iterable<string>, of: readonly string[]) => [...xs].every(x => of.includes(x));

/** The guard evaluator: `t` is the matched term (the pattern's root). */
export const holdsIn =
  (ctx: RuleContext) =>
  (g: Guard, _b: Bindings<PlanTerm>, t: PlanTerm): boolean => {
    const below = t.inputs[0];
    if ('colsOf' in g) return subset(reads(predOf(t)), columnsOf(below.inputs[g.colsOf === 'left' ? 0 : 1]));
    if ('safe' in g) {
      if (g.safe === 'pred') return safe(predOf(t));
      const n = below.node;
      if (g.safe === 'cond') return n.op === 'join' && safe(n.cond);
      return n.op === 'project'
        ? n.exprs.every(x => safe(x.expr))
        : n.op === 'sort'
          ? n.keys.every(k => safe(k.expr))
          : false;
    }
    if ('onGroup' in g) return below.node.op === 'aggregate' && subset(reads(predOf(t)), below.node.group);
    if ('nonEmptyGroup' in g) return below.node.op === 'aggregate' && below.node.group.length > 0;
    if ('aggregatesSafe' in g)
      return (
        below.node.op === 'aggregate' &&
        below.node.aggs.every(a => a.fn !== 'sum' && a.fn !== 'avg' && (!a.arg || safe(a.arg)))
      );
    if ('conjunction' in g) {
      const cs = conjuncts(predOf(t));
      return cs.length >= 2 && cs.some(safe);
    }
    if ('foldable' in g) {
      const p = predOf(t);
      return canonical(fold(p, notNullBelow(t, ctx), ctx.mutation)) !== canonical(p);
    }
    if ('trueSelection' in g) {
      const p = predOf(t);
      return p.kind === 'lit' && p.value === true;
    }
    // groupsKept: δ(π_X(γ_{G;A}(E))), every g of G a plain column of X
    const project = below.node,
      aggregate = below.inputs[0]?.node;
    return (
      project.op === 'project' &&
      aggregate?.op === 'aggregate' &&
      aggregate.group.every(g => project.exprs.some(x => x.expr.kind === 'col' && x.expr.id === g))
    );
  };

const v = (name: string) => ({ var: name });
const select = (...args: OpPattern['args']): OpPattern => ({ op: 'select', args });

const splitConjunction = (name: string, outer: (cs: readonly Expr[]) => number): QueryRule => ({
  name,
  version: '1',
  captured: outer.toString(),
  lhs: select(v('E')),
  where: [{ conjunction: true }],
  relation: 'split',
  rewrite(b, m, ctx) {
    const cs = conjuncts(predOf(m));
    const i = outer(cs);
    const inner = term(
      ctx.fresh(m.id),
      { op: 'select', input: '', pred: conjunction(cs.filter((_, j) => j !== i)) },
      [b.get('E')!],
    );
    return term(m.id, { ...m.node, pred: cs[i] } as LogicalNode, [inner]);
  },
});
/** R1: σ_{p AND q}(E) → σ_p(σ_q(E)); p is the first safe conjunct (it is evaluated on fewer rows), q the others; the
 * inner selection is new. */
export const SPLIT_CONJUNCTION = splitConjunction('split-conjunction', cs => cs.findIndex(safe));
/** A mutant: R1 with the first conjunct outside whether or not it can raise. */
export const SPLIT_CONJUNCTION_UNSAFE = splitConjunction('split-conjunction/mutant-unsafe-outer', () => 0);

const pushJoin = (
  side: 'left' | 'right',
  where: readonly Guard[] = [{ colsOf: side }, { safe: 'pred' }, { safe: 'cond' }],
): QueryRule => ({
  name: `push-selection-join-${side}`,
  version: '1',
  lhs: select({ op: 'join', args: [v('E'), v('F')] }),
  where,
  relation: 'modified',
  rewrite(b, m) {
    const j = m.inputs[0];
    const [E, F] = [b.get('E')!, b.get('F')!];
    const pushed = term(m.id, m.node, [side === 'left' ? E : F]);
    return term(j.id, j.node, side === 'left' ? [pushed, F] : [E, pushed]);
  },
});
/** R2: σ_p(E ⋈_c F) → σ_p(E) ⋈_c F when p reads only E's columns; p and c safe. */
export const PUSH_SELECTION_JOIN_LEFT = pushJoin('left');
/** R2, mirrored: σ_p(E ⋈_c F) → E ⋈_c σ_p(F) when p reads only F's columns; p and c safe. */
export const PUSH_SELECTION_JOIN_RIGHT = pushJoin('right');
/** Guide 3.7's mutant: R2 without its side condition (a selection pushed left whatever it reads). */
export const PUSH_SELECTION_JOIN_UNGUARDED: QueryRule = {
  ...pushJoin('left', [{ safe: 'pred' }, { safe: 'cond' }]),
  name: 'push-selection-join-left/mutant-unguarded',
};
/** A mutant: R2 without the safety of the predicate (pushed, it is evaluated on rows the join would drop). */
export const PUSH_SELECTION_JOIN_UNSAFE: QueryRule = {
  ...pushJoin('left', [{ colsOf: 'left' }, { safe: 'cond' }]),
  name: 'push-selection-join-left/mutant-unsafe',
};

/** R3: σ_p(E ⋈_c F) → E ⋈_{c AND p} F; p safe (it is evaluated on every pair). After R2 in a table: it takes the
 * selections that read both sides. */
export const SELECTION_INTO_JOIN: QueryRule = {
  name: 'selection-into-join',
  version: '1',
  lhs: select({ op: 'join', args: [v('E'), v('F')] }),
  where: [{ safe: 'pred' }],
  relation: 'merged',
  rewrite(b, m) {
    const j = m.inputs[0];
    const n = j.node as Extract<LogicalNode, { op: 'join' }>;
    const cond = conjunction([...conjuncts(n.cond), ...conjuncts(predOf(m))]);
    return term(j.id, { ...n, cond }, [b.get('E')!, b.get('F')!]);
  },
};

const pushBelow = (
  name: string,
  op: string,
  where: readonly Guard[],
  move?: (m: PlanTerm) => Expr,
): QueryRule => ({
  name,
  version: '1',
  ...(move ? { captured: move.toString() } : {}),
  lhs: select({ op, args: [v('E')] }),
  where,
  relation: 'modified',
  rewrite(b, m) {
    const below = m.inputs[0];
    const pushed = term(m.id, move ? ({ ...m.node, pred: move(m) } as LogicalNode) : m.node, [b.get('E')!]);
    return term(below.id, below.node, [pushed]);
  },
});
/** R4: σ_p(γ_{G;A}(E)) → γ_{G;A}(σ_p(E)) when p reads only G, G is not empty, no aggregate can raise, p safe. */
export const PUSH_SELECTION_AGGREGATE = pushBelow('push-selection-aggregate', 'aggregate', [
  { onGroup: true },
  { nonEmptyGroup: true },
  { aggregatesSafe: true },
  { safe: 'pred' },
]);
/** A mutant: R4 with the guide's side condition only (no `G ≠ ∅`). */
export const PUSH_SELECTION_AGGREGATE_EMPTY_GROUP: QueryRule = {
  ...pushBelow('push-selection-aggregate', 'aggregate', [
    { onGroup: true },
    { aggregatesSafe: true },
    { safe: 'pred' },
  ]),
  name: 'push-selection-aggregate/mutant-empty-group',
};
/** R5: σ_p(π_X(E)) → π_X(σ_{p[X]}(E)); p and X's expressions safe. */
export const PUSH_SELECTION_PROJECT = pushBelow(
  'push-selection-project',
  'project',
  [{ safe: 'pred' }, { safe: 'below' }],
  m => {
    const n = m.inputs[0].node as Extract<LogicalNode, { op: 'project' }>;
    return substitute(predOf(m), new Map(n.exprs.map(x => [x.id, x.expr])));
  },
);
/** R6: σ_p(τ_K(E)) → τ_K(σ_p(E)); p and the keys safe (a stable sort of a filtered list is the filtered sorted list). */
export const PUSH_SELECTION_SORT = pushBelow('push-selection-sort', 'sort', [
  { safe: 'pred' },
  { safe: 'below' },
]);

/** R7: σ_p(E) → σ_{fold p}(E). */
export const FOLD_PREDICATES: QueryRule = {
  name: 'fold-predicates',
  version: '1',
  lhs: select(v('E')),
  where: [{ foldable: true }],
  relation: 'modified',
  rewrite(b, m, ctx) {
    return term(
      m.id,
      { ...m.node, pred: fold(predOf(m), notNullBelow(m, ctx), ctx.mutation) } as LogicalNode,
      [b.get('E')!],
    );
  },
};
/** R7: σ_TRUE(E) → E. */
export const DROP_TRUE_SELECTION: QueryRule = {
  name: 'drop-true-selection',
  version: '1',
  lhs: select(v('E')),
  where: [{ trueSelection: true }],
  relation: 'removed',
  rewrite: b => b.get('E')!,
};

/** R9: δ(γ_{G;A}(E)) → γ_{G;A}(E): an aggregate's rows are distinct on its grouping columns. */
export const REMOVE_DISTINCT: QueryRule = {
  name: 'remove-distinct',
  version: '1',
  lhs: { op: 'distinct', args: [{ op: 'aggregate', args: [v('E')] }] },
  relation: 'removed',
  rewrite: (_b, m) => m.inputs[0],
};
/** R9 through the binder's projection: δ(π_X(γ_{G;A}(E))) → π_X(γ_{G;A}(E)) when X keeps every grouping column. */
export const REMOVE_DISTINCT_PROJECT: QueryRule = {
  name: 'remove-distinct-project',
  version: '1',
  lhs: { op: 'distinct', args: [{ op: 'project', args: [{ op: 'aggregate', args: [v('E')] }] }] },
  where: [{ groupsKept: true }],
  relation: 'removed',
  rewrite: (_b, m) => m.inputs[0],
};

/** R8: every scan keeps only the columns read above it; every column below a `distinct` is read. */
export function pruneColumns(q: Query<LogicalNode>): {
  readonly query: Query<LogicalNode>;
  readonly pruned: readonly string[];
} {
  const pruned: string[] = [];
  function visit(t: PlanTerm, needed: ReadonlySet<ColumnId>): PlanTerm {
    const n = t.node;
    const plus = (...es: readonly Expr[]) => {
      const s = new Set(needed);
      for (const e of es) reads(e, s);
      return s;
    };
    let below: ReadonlySet<ColumnId>;
    switch (n.op) {
      case 'scan': {
        const columns = n.columns.filter(c => needed.has(`${n.alias}.${c}`));
        if (columns.length === n.columns.length) return t;
        pruned.push(t.id);
        return term(t.id, { ...n, columns }, []);
      }
      case 'select':
        below = plus(n.pred);
        break;
      case 'join':
        below = plus(n.cond);
        break;
      case 'project':
        below = new Set(n.exprs.flatMap(x => [...reads(x.expr)]));
        break;
      case 'aggregate':
        below = new Set([...n.group, ...n.aggs.flatMap(a => (a.arg ? [...reads(a.arg)] : []))]);
        break;
      case 'distinct':
        below = new Set(columnsOf(t.inputs[0]));
        break;
      case 'sort':
        below = plus(...n.keys.map(k => k.expr));
        break;
      case 'limit':
        below = needed;
        break;
    }
    const inputs = t.inputs.map(i => visit(i, below));
    return inputs.every((x, i) => x === t.inputs[i]) ? t : term(t.id, n, inputs);
  }
  const out = visit(toTerm(q), new Set(q.output.map(c => c.id)));
  return { query: pruned.length ? fromTerm(q, out) : q, pruned };
}
/** R8's identity, for its record and its campaign. */
export const PRUNE_COLUMNS = {
  name: 'prune-columns',
  version: '1',
  relation: 'modified' as const,
  prune: pruneColumns,
};

/** The rule tables of the passes (order is precedence: the first rule that matches a node wins). */
export const NORMALIZE_RULES: readonly QueryRule[] = [
  FOLD_PREDICATES,
  DROP_TRUE_SELECTION,
  SPLIT_CONJUNCTION,
];
export const PUSH_RULES: readonly QueryRule[] = [
  PUSH_SELECTION_JOIN_LEFT,
  PUSH_SELECTION_JOIN_RIGHT,
  SELECTION_INTO_JOIN,
  PUSH_SELECTION_AGGREGATE,
  PUSH_SELECTION_PROJECT,
  PUSH_SELECTION_SORT,
];
export const DISTINCT_RULES: readonly QueryRule[] = [REMOVE_DISTINCT, REMOVE_DISTINCT_PROJECT];

/** The functions every rule's meaning depends on beside its own `rewrite` (their source is part of a fingerprint). */
export const RULE_HELPERS: readonly ((...args: never[]) => unknown)[] = [
  term,
  toTerm,
  fromTerm,
  columnsOf,
  reads,
  safe,
  notNullColumn,
  conjuncts,
  conjunction,
  substitute,
  fold,
  holdsIn,
  termRules,
];
