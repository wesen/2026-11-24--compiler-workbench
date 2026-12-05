/**
 * IRWB-135 (Q1 lane Q-E2): cardinality estimation and the cost table (guide IRWB-123 section 3.6).
 *
 * Estimation is System R's (Selinger et al., SIGMOD 1979) with the independence assumption. Every node gets an
 * estimate: its rows and, per column it produces, the distinct non-NULL values, the NULL fraction and a numeric
 * range. A scan's distinct counts are the catalog's, bounded by the column's domain (two for BOOL, the integers of a
 * declared range for INT). Distinct counts are capped by the rows (`min(ndv, rows)`) after every operator except a join, which keeps
 * its inputs': the estimated rows of a set of joined tables is then the product of the leaves' rows and of the
 * selectivities of the conjuncts the set covers, whatever the join tree. That is the property the join-order dynamic
 * program needs (one cardinality per subset of tables, Selinger's principle of optimality).
 *
 * The cost of a physical plan is counted in rows touched, the quantities `execute(...).work` adds operator by
 * operator, so an estimate predicts a number the executor reports: with each node's true row count, `planCost`
 * equals the executor's work exactly, and the gap between an estimate and the work is the estimator's error.
 *
 * `cardinality` is the estimate as a framework analysis of a logical module, cached by revision by an analysis
 * manager; the catalog (with the statistics) is part of the artifact, so the cache key is honest.
 */
import { defineAnalysis, defineType } from '../framework/index.js';
import { LogicalIR } from './ir.js';
import type { Agg, Catalog, ColumnId, Expr, LogicalModule, LogicalNode, Query, Table } from './model.js';
import { canOverflow, type Estimate, type PhysicalNode } from './physical.js';
import { compare } from './values.js';

export interface ColumnEstimate {
  /** Distinct non-NULL values. */
  readonly ndv: number;
  /** Fraction of NULLs. */
  readonly nulls: number;
  readonly range?: readonly [number, number];
}
export interface NodeEstimate {
  readonly rows: number;
  readonly columns: Readonly<Record<ColumnId, ColumnEstimate>>;
}
/** A query's estimates by node id. */
export type QueryEstimates = Readonly<Record<string, NodeEstimate>>;
/** A module's estimates by query name. */
export type Cardinalities = Readonly<Record<string, QueryEstimates>>;

/** The selectivity of a predicate the table does not cover (guide 3.6, "anything else"). */
const OTHER = 1 / 3;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const MIRROR = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '=': '=', '<>': '<>' } as const;

function rangeFraction(op: '<' | '<=' | '>' | '>=', [lo, hi]: readonly [number, number], c: number): number {
  if (hi === lo) return Number(op === '<' ? lo < c : op === '<=' ? lo <= c : op === '>' ? lo > c : lo >= c);
  return clamp(op === '<' || op === '<=' ? (c - lo) / (hi - lo) : (hi - c) / (hi - lo));
}

function comparison(e: Extract<Expr, { kind: 'cmp' }>, cols: NodeEstimate['columns']): number {
  let [a, b] = e.args,
    op: keyof typeof MIRROR = e.op;
  if (a.kind === 'lit') [a, b, op] = [b, a, MIRROR[op]];
  if (a.kind !== 'col') return OTHER;
  const ca = cols[a.id];
  if (b.kind === 'col') {
    const cb = cols[b.id];
    return op === '=' && ca && cb ? 1 / Math.max(1, ca.ndv, cb.ndv) : OTHER;
  }
  if (!ca || b.kind !== 'lit') return OTHER;
  const live = 1 - ca.nulls,
    ndv = Math.max(1, ca.ndv);
  if (op === '=') return live / ndv;
  if (op === '<>') return live * (1 - 1 / ndv);
  return ca.range && typeof b.value === 'number' ? live * rangeFraction(op, ca.range, b.value) : OTHER;
}

/** The estimated fraction of rows on which `e` is true (guide 3.6's table). */
export function selectivity(e: Expr, cols: NodeEstimate['columns']): number {
  return truthFraction(e, cols, true);
}

/** A NOT keeps only rows on which its input is false. SQL UNKNOWN contributes to neither fraction. */
function truthFraction(e: Expr, cols: NodeEstimate['columns'], truth: boolean): number {
  switch (e.kind) {
    case 'lit':
      return Number(e.value === truth);
    case 'col': {
      const c = cols[e.id];
      const yes = c ? 1 / Math.max(1, c.ndv) : OTHER;
      return (1 - (c?.nulls ?? 0)) * (truth ? yes : 1 - yes);
    }
    case 'cmp': {
      const [left, right] = e.args;
      if (left.kind === 'lit' && right.kind === 'lit')
        return Number(compare(e.op, left.value, right.value) === (truth ? 'true' : 'false'));
      if (e.args.some(arg => arg.kind === 'lit' && arg.value === null)) return 0;
      const yes = comparison(e, cols);
      if (truth) return yes;
      const live = e.args.reduce(
        (fraction, arg) => fraction * (arg.kind === 'col' ? 1 - (cols[arg.id]?.nulls ?? 0) : 1),
        1,
      );
      return Math.max(0, live - yes);
    }
    case 'and':
    case 'or': {
      const requiresAll = (e.kind === 'and') === truth;
      return e.args.reduce(
        (fraction, arg) => {
          const next = truthFraction(arg, cols, truth);
          return requiresAll ? fraction * next : fraction + next - fraction * next;
        },
        requiresAll ? 1 : 0,
      );
    }
    case 'not':
      return truthFraction(e.arg, cols, !truth);
    case 'isnull': {
      const c = e.arg.kind === 'col' ? cols[e.arg.id] : undefined;
      const nulls = c ? c.nulls : OTHER;
      return e.negated === truth ? 1 - nulls : nulls;
    }
    default:
      return truth ? OTHER : 1 - OTHER;
  }
}

/** The estimate with `rows` rows and every distinct count capped by them. */
function capped(columns: NodeEstimate['columns'], rows: number): NodeEstimate {
  return {
    rows,
    columns: Object.fromEntries(
      Object.entries(columns).map(([id, c]) => [id, { ...c, ndv: Math.min(c.ndv, rows) }]),
    ),
  };
}
const computed = (rows: number): ColumnEstimate => ({ ndv: rows, nulls: 0 });

/** The distinct values a column's type allows: two for BOOL, the integers of a declared range for INT. */
function domainSize(table: Table, column: string): number {
  const type = table.columns.find(c => c.name === column)?.type;
  const range = table.stats.range[column];
  return type === 'bool'
    ? 2
    : type === 'int' && range
      ? Math.floor(range[1]) - Math.ceil(range[0]) + 1
      : Infinity;
}
export function scanEstimate(table: Table, alias: string, columns: readonly string[]): NodeEstimate {
  const { rows, ndv, nulls, range } = table.stats;
  return capped(
    Object.fromEntries(
      columns.map(c => [
        `${alias}.${c}`,
        {
          ndv: Math.min(ndv[c] ?? rows, domainSize(table, c)),
          nulls: nulls[c] ?? 0,
          ...(range[c] ? { range: range[c] } : {}),
        },
      ]),
    ),
    rows,
  );
}
export function selectEstimate(input: NodeEstimate, pred: Expr): NodeEstimate {
  return capped(input.columns, input.rows * selectivity(pred, input.columns));
}
/** A join keeps its inputs' distinct counts (module comment). */
export function joinEstimate(left: NodeEstimate, right: NodeEstimate, cond: Expr): NodeEstimate {
  const columns = { ...left.columns, ...right.columns };
  return { rows: left.rows * right.rows * selectivity(cond, columns), columns };
}
function aggregateEstimate(
  input: NodeEstimate,
  group: readonly ColumnId[],
  aggs: readonly Agg[],
): NodeEstimate {
  const rows = group.length
    ? Math.min(
        input.rows,
        group.reduce((p, g) => p * (input.columns[g]?.ndv ?? input.rows), 1),
      )
    : 1;
  return capped(
    Object.fromEntries([
      ...group.map(g => [g, input.columns[g] ?? computed(rows)] as const),
      ...aggs.map(a => [a.id, computed(rows)] as const),
    ]),
    rows,
  );
}

type AnyNode = LogicalNode | PhysicalNode;
/** The condition a hash or merge join evaluates: its keys' equalities and its residual. */
function keyCondition(n: Extract<PhysicalNode, { op: 'hashjoin' | 'mergejoin' }>): Expr {
  const args: Expr[] = n.keys.map(args => ({ kind: 'cmp', op: '=', args }));
  return { kind: 'and', args: n.residual ? [...args, n.residual] : args };
}

/** Every node's estimate, for a logical or a physical plan (the physical operators rename the logical ones). */
export function estimateQuery(q: Query<AnyNode>, catalog: Catalog): QueryEstimates {
  const out: Record<string, NodeEstimate> = Object.create(null);
  function visit(id: string): NodeEstimate {
    const known = out[id];
    if (known) return known;
    const n = q.nodes[id];
    let e: NodeEstimate;
    switch (n.op) {
      case 'scan':
      case 'seqscan':
        e = scanEstimate(catalog.tables[n.table], n.alias, n.columns);
        break;
      case 'select':
      case 'filter':
        e = selectEstimate(visit(n.input), n.pred);
        break;
      case 'join':
      case 'nljoin':
        e = joinEstimate(visit(n.left), visit(n.right), n.cond);
        break;
      case 'hashjoin':
      case 'mergejoin':
        e = joinEstimate(visit(n.left), visit(n.right), keyCondition(n));
        break;
      case 'project': {
        const input = visit(n.input);
        e = {
          rows: input.rows,
          columns: Object.fromEntries(
            n.exprs.map(x => [
              x.id,
              (x.expr.kind === 'col' && input.columns[x.expr.id]) || computed(input.rows),
            ]),
          ),
        };
        break;
      }
      case 'aggregate':
      case 'hashagg':
      case 'sortagg':
        e = aggregateEstimate(visit(n.input), n.group, n.aggs);
        break;
      case 'distinct':
      case 'hashdistinct': {
        const input = visit(n.input);
        const all = Object.values(input.columns).reduce((p, c) => p * Math.max(1, c.ndv), 1);
        e = capped(input.columns, Math.min(input.rows, all));
        break;
      }
      case 'sort':
        e = visit(n.input);
        break;
      case 'limit': {
        const input = visit(n.input);
        e = capped(input.columns, Math.min(n.count, input.rows));
        break;
      }
    }
    return (out[id] = e);
  }
  visit(q.root);
  return out;
}

/** Every query's estimates: the value of the `cardinality` analysis. */
export function estimateModule(m: LogicalModule): Cardinalities {
  return Object.fromEntries(m.queries.map(q => [q.name, estimateQuery(q, m.catalog)]));
}

const CardinalitiesType = defineType<Cardinalities>({
  id: 'query.cardinalities',
  version: '1',
  description: 'estimated rows and column statistics per query and node',
  validate(value): asserts value is Cardinalities {
    if (!value || typeof value !== 'object')
      throw new Error('cardinalities must be an object keyed by query');
    for (const nodes of Object.values(value as object))
      for (const e of Object.values(nodes as object))
        if (!Number.isFinite((e as NodeEstimate)?.rows) || (e as NodeEstimate).rows < 0)
          throw new Error('an estimate needs finite, non-negative rows');
  },
});

/** The cardinality estimate as a framework analysis of a logical module (cached by revision by a manager). */
export const cardinality = defineAnalysis<LogicalModule, Cardinalities>({
  id: 'query.cardinality',
  version: '1',
  description: 'System R cardinality estimates of every node of every query (guide 3.6)',
  input: LogicalIR,
  output: CardinalitiesType,
  run: (_ctx, module) => estimateModule(module.value),
});

// ---------- the cost table: rows touched, as execute(...).work counts them ----------

/** A sort of `n` rows: n·⌈log₂ n⌉ comparisons, none for zero or one row. */
export const sortCost = (n: number) => (n > 1 ? n * Math.ceil(Math.log2(n)) : 0);

/**
 * A join of `l` and `r` rows giving `out`: `nljoin` |L|·|R|; `hashjoin` 2|build| + |probe| + |out|; `mergejoin`
 * |L| + |R| + |out|. A residual that can raise is evaluated strictly on every pair by a hash or merge join: |L|·|R|.
 */
export function joinCost(
  op: 'nljoin' | 'hashjoin' | 'mergejoin',
  l: number,
  r: number,
  out: number,
  build: 'left' | 'right' = 'right',
  strictResidual = false,
): number {
  if (op === 'nljoin') return l * r;
  const strict = strictResidual ? l * r : 0;
  if (op === 'mergejoin') return l + r + out + strict;
  return (build === 'left' ? 2 * l + r : 2 * r + l) + out + strict;
}

export interface PlanCost {
  readonly total: number;
  /** Per node: its rows and its own cost (not its inputs'). */
  readonly nodes: Readonly<Record<string, Estimate>>;
}

/**
 * The cost of a physical plan: the sum over its nodes of the cost table, on the estimator's rows or on the rows
 * `rowsOf` gives (with every node's true row count on a database, the total is the executor's work there).
 */
export function planCost(
  q: Query<PhysicalNode>,
  catalog: Catalog,
  rowsOf?: (id: string) => number,
): PlanCost {
  const estimates = rowsOf ? undefined : estimateQuery(q, catalog);
  const rows = rowsOf ?? ((id: string) => estimates![id].rows);
  // the executor sorts a merge join's enforcer only when both of the join's inputs have rows
  const idle = new Set<string>();
  for (const n of Object.values(q.nodes))
    if (n.op === 'mergejoin' && (rows(n.left) === 0 || rows(n.right) === 0))
      for (const side of [n.left, n.right]) {
        const child = q.nodes[side];
        if (child.op === 'sort' && child.enforcer) idle.add(side);
      }
  const nodes: Record<string, Estimate> = Object.create(null);
  let total = 0;
  for (const [id, n] of Object.entries(q.nodes)) {
    const out = rows(id);
    let cost: number;
    switch (n.op) {
      case 'seqscan':
        cost = out;
        break;
      case 'nljoin':
      case 'hashjoin':
      case 'mergejoin':
        cost = joinCost(
          n.op,
          rows(n.left),
          rows(n.right),
          out,
          n.op === 'hashjoin' ? n.build : undefined,
          n.op !== 'nljoin' && !!n.residual && canOverflow(n.residual),
        );
        break;
      case 'sort':
        cost = idle.has(id) ? 0 : sortCost(rows(n.input));
        break;
      case 'limit':
        cost = Math.min(n.count, rows(n.input));
        break;
      default:
        cost = rows(n.input);
    }
    nodes[id] = { rows: out, cost };
    total += cost;
  }
  return { total, nodes };
}
