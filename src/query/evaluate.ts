/**
 * IRWB-130 (Q1 lane Q-B): the definitional interpreter of the logical plan (guide IRWB-123 section 3.3). Each
 * operator is computed the most direct way, so that it can be read against the guide's table of bag semantics:
 * a join is a nested loop over both inputs, a grouping a partition by the grouping values under `sameValue`.
 *
 * Decisions (design note, "Semantics"):
 *   - Types are static: each node's column types are computed from the catalog (as the IR's validator does), so an
 *     INT result outside the safe-integer range raises `QueryError('overflow')` and a FLOAT one does not.
 *   - A FLOAT result that is not finite raises `overflow` too, so every value is finite.
 *   - Errors are strict: an operator evaluates its expressions on every row (or pair) it is defined on, and every
 *     argument of AND and OR, so whether a query raises does not depend on evaluation order.
 *   - SUM and AVG use `exactSum`, so the result does not depend on the order of rows. For a FLOAT SUM or AVG the
 *     evaluation also gives a bound: every summation order of the same values lies within it (Higham eq. 4.4), which
 *     is what a `within` comparison against an arrival-order executor uses (decision D3).
 *   - A bounded column read by anything but a plain column reference above its aggregate, or a sort whose order
 *     between two adjacent rows the bounds cannot decide, makes the bounds no claim for the query (`claim: false`).
 */
import { sumBound } from '../stdlib/num/error-bound.js';
import type { Catalog, ColumnId, ColumnType, Expr, LogicalNode, Query, Value } from './model.js';
import { and, BINARY64, compare, exactSum, not, or, order, type Truth } from './values.js';

export type Row = Readonly<Record<ColumnId, Value>>;
/** Every table of the catalog: its rows, each in the table's column order. */
export type Database = Readonly<Record<string, readonly (readonly Value[])[]>>;

export class QueryError extends Error {
  constructor(
    readonly code: 'overflow' | 'type',
    message: string,
  ) {
    super(message);
    this.name = 'QueryError';
  }
}

type Type = ColumnType | 'null';
/** A node's static shape: the type of every column it produces, and which of them carry a bound. */
interface Shape {
  readonly types: ReadonlyMap<ColumnId, Type>;
  readonly bounded: ReadonlySet<ColumnId>;
}
type Bounds = Readonly<Record<ColumnId, number>>;

export interface Evaluation {
  readonly rows: readonly Row[];
  /** The columns of the result that carry a bound: FLOAT SUM and AVG aggregates, passed up by column references. */
  readonly bounded: ReadonlySet<ColumnId>;
  /** The bound of each bounded column of `row` (undefined for a row without one). */
  bound(row: Row): Bounds | undefined;
  /** Whether the bounds decide a `within` comparison of this result (else such a comparison is inconclusive). */
  readonly claim: boolean;
}

const inputsOf = (n: LogicalNode): string[] =>
  'input' in n ? [n.input] : 'left' in n ? [n.left, n.right] : [];

function reads(e: Expr, into = new Set<ColumnId>()): Set<ColumnId> {
  switch (e.kind) {
    case 'col':
      into.add(e.id);
      break;
    case 'lit':
      break;
    case 'not':
    case 'isnull':
      reads(e.arg, into);
      break;
    default:
      for (const a of e.args) reads(a, into);
  }
  return into;
}
const readsAny = (e: Expr, cols: ReadonlySet<ColumnId>) => [...reads(e)].some(c => cols.has(c));

function typeOf(e: Expr, types: ReadonlyMap<ColumnId, Type>): Type {
  switch (e.kind) {
    case 'col': {
      const t = types.get(e.id);
      if (t === undefined) throw new QueryError('type', `unproduced column ${e.id}`);
      return t;
    }
    case 'lit':
      return e.value === null
        ? 'null'
        : typeof e.value === 'number'
          ? Number.isSafeInteger(e.value)
            ? 'int'
            : 'float'
          : typeof e.value === 'boolean'
            ? 'bool'
            : 'string';
    case 'arith':
      return e.args.some(a => typeOf(a, types) === 'float') ? 'float' : 'int';
    default:
      return 'bool';
  }
}

const truth = (v: Value): Truth => (v === null ? 'unknown' : v ? 'true' : 'false');
const asValue = (t: Truth): Value => (t === 'unknown' ? null : t === 'true');

/** The canonical text of a list of values (equal under `sameValue` exactly when the texts are equal). */
export const valuesKey = (values: readonly Value[]): string => JSON.stringify(values);

/** The columns of `q`'s result that carry a bound under `evaluate` (static: no database is read). */
export function boundedColumns(q: Query<LogicalNode>, catalog: Catalog): ReadonlySet<ColumnId> {
  return interpreter(q, catalog).shape(q.root).bounded;
}

/** The rows of `q` on `db`, with the bounds of its FLOAT aggregates. Raises `QueryError` on overflow. */
export function evaluateBounded(q: Query<LogicalNode>, catalog: Catalog, db: Database): Evaluation {
  const it = interpreter(q, catalog);
  // the shape of every node first: it records where a bounded column is read (`claim`)
  const bounded = it.shape(q.root).bounded;
  const rows = it.run(q.root, db);
  return {
    rows,
    bounded,
    bound: row => it.bounds.get(row),
    claim: it.claim(),
  };
}

/** The definitional result of `q` on `db` (guide 3.3). Raises `QueryError` on overflow. */
export function evaluate(q: Query<LogicalNode>, catalog: Catalog, db: Database): readonly Row[] {
  return evaluateBounded(q, catalog, db).rows;
}

function interpreter(q: Query<LogicalNode>, catalog: Catalog) {
  const shapes = new Map<string, Shape>();
  const bounds = new Map<Row, Bounds>();
  let claim = true;

  function shape(id: string): Shape {
    const known = shapes.get(id);
    if (known) return known;
    const n = q.nodes[id];
    const ins = inputsOf(n).map(shape);
    const types = new Map(ins.flatMap(s => [...s.types]));
    const bounded = new Set(ins.flatMap(s => [...s.bounded]));
    let out: Shape = { types, bounded };
    switch (n.op) {
      case 'scan': {
        const table = catalog.tables[n.table];
        out = {
          types: new Map(
            n.columns.map(c => [`${n.alias}.${c}`, table.columns.find(x => x.name === c)!.type] as const),
          ),
          bounded: new Set(),
        };
        break;
      }
      case 'select':
        if (readsAny(n.pred, bounded)) claim = false;
        break;
      case 'join':
        if (readsAny(n.cond, bounded)) claim = false;
        break;
      case 'project':
        for (const x of n.exprs) if (x.expr.kind !== 'col' && readsAny(x.expr, bounded)) claim = false;
        out = {
          types: new Map(n.exprs.map(x => [x.id, typeOf(x.expr, types)] as const)),
          bounded: new Set(
            n.exprs.filter(x => x.expr.kind === 'col' && bounded.has(x.expr.id)).map(x => x.id),
          ),
        };
        break;
      case 'aggregate': {
        if (n.group.some(g => bounded.has(g)) || n.aggs.some(a => a.arg && readsAny(a.arg, bounded)))
          claim = false;
        const out_ = new Map<ColumnId, Type>(n.group.map(g => [g, types.get(g)!] as const));
        const b = new Set<ColumnId>();
        for (const a of n.aggs) {
          const t = a.arg ? typeOf(a.arg, types) : 'int';
          out_.set(a.id, a.fn === 'count' || a.fn === 'count*' ? 'int' : a.fn === 'avg' ? 'float' : t);
          if ((a.fn === 'sum' || a.fn === 'avg') && t === 'float') b.add(a.id);
        }
        out = { types: out_, bounded: b };
        break;
      }
      case 'distinct':
        if (bounded.size) claim = false;
        break;
      case 'sort':
      case 'limit':
        break;
    }
    shapes.set(id, out);
    return out;
  }

  function value(e: Expr, row: Row, types: ReadonlyMap<ColumnId, Type>): Value {
    switch (e.kind) {
      case 'col': {
        const v = row[e.id];
        if (v === undefined) throw new QueryError('type', `unproduced column ${e.id}`);
        return v;
      }
      case 'lit':
        return e.value;
      case 'cmp':
        return asValue(compare(e.op, value(e.args[0], row, types), value(e.args[1], row, types)));
      case 'and':
        return asValue(e.args.map(a => truth(value(a, row, types))).reduce(and, 'true'));
      case 'or':
        return asValue(e.args.map(a => truth(value(a, row, types))).reduce(or, 'false'));
      case 'not':
        return asValue(not(truth(value(e.arg, row, types))));
      case 'isnull':
        return (value(e.arg, row, types) === null) !== e.negated;
      case 'arith': {
        const a = value(e.args[0], row, types),
          b = value(e.args[1], row, types);
        if (a === null || b === null) return null;
        if (typeof a !== 'number' || typeof b !== 'number')
          throw new QueryError('type', `arithmetic on ${typeof a} and ${typeof b}`);
        const r = e.op === '+' ? a + b : e.op === '-' ? a - b : a * b;
        if (typeOf(e, types) === 'int' ? !Number.isSafeInteger(r) : !Number.isFinite(r))
          throw new QueryError('overflow', `${a} ${e.op} ${b} overflows`);
        return r;
      }
    }
  }

  /** SUM or AVG of non-null numbers: the exact value (overflow decided on it) and, for FLOAT, its bound. */
  function total(fn: 'sum' | 'avg', xs: number[], type: Type): { v: number; bound?: number } {
    const s = exactSum(xs),
      m = exactSum(xs.map(Math.abs));
    if (type === 'float' ? !Number.isFinite(m) : !Number.isSafeInteger(s))
      throw new QueryError('overflow', `${fn} of ${xs.length} values overflows`);
    const { u, eta } = BINARY64,
      n = xs.length;
    const bSum = sumBound(BINARY64, n, m, 0) + u * Math.abs(s);
    if (fn === 'sum') return type === 'float' ? { v: s, bound: bSum } : { v: s };
    const a = s / n;
    return type === 'float'
      ? { v: a, bound: (bSum / n + 2 * u * Math.abs(a) + 2 * eta) / (1 - u) }
      : { v: a };
  }

  function run(id: string, db: Database): Row[] {
    const n = q.nodes[id];
    switch (n.op) {
      case 'scan': {
        const table = catalog.tables[n.table],
          rows = db[n.table];
        if (!rows) throw new Error(`database has no table ${n.table}`);
        const at = n.columns.map(c => table.columns.findIndex(x => x.name === c));
        return rows.map(r => Object.fromEntries(n.columns.map((c, i) => [`${n.alias}.${c}`, r[at[i]]])));
      }
      case 'select': {
        const types = shape(n.input).types;
        return run(n.input, db).filter(r => truth(value(n.pred, r, types)) === 'true');
      }
      case 'project': {
        const types = shape(n.input).types,
          out: Row[] = [];
        for (const r of run(n.input, db)) {
          const row = Object.fromEntries(n.exprs.map(x => [x.id, value(x.expr, r, types)]));
          const b = bounds.get(r);
          if (b) {
            const carried = n.exprs.filter(x => x.expr.kind === 'col' && x.expr.id in b);
            if (carried.length)
              bounds.set(row, Object.fromEntries(carried.map(x => [x.id, b[(x.expr as { id: string }).id]])));
          }
          out.push(row);
        }
        return out;
      }
      case 'join': {
        const types = new Map([...shape(n.left).types, ...shape(n.right).types]);
        const left = run(n.left, db),
          right = run(n.right, db),
          out: Row[] = [];
        for (const l of left)
          for (const r of right) {
            const row = { ...l, ...r };
            if (truth(value(n.cond, row, types)) !== 'true') continue;
            const bl = bounds.get(l),
              br = bounds.get(r);
            if (bl || br) bounds.set(row, { ...bl, ...br });
            out.push(row);
          }
        return out;
      }
      case 'aggregate': {
        const types = shape(n.input).types;
        const input = run(n.input, db);
        const groups = new Map<string, Row[]>();
        for (const r of input) {
          const key = valuesKey(n.group.map(g => r[g]));
          (groups.get(key) ?? groups.set(key, []).get(key)!).push(r);
        }
        if (n.group.length === 0 && groups.size === 0) groups.set('[]', []);
        const out: Row[] = [];
        for (const rows of groups.values()) {
          const row: Record<ColumnId, Value> = {};
          const b: Record<ColumnId, number> = {};
          for (const g of n.group) row[g] = rows[0][g];
          for (const a of n.aggs) {
            if (a.fn === 'count*') {
              row[a.id] = rows.length;
              continue;
            }
            let xs = rows
              .map(r => value(a.arg!, r, types))
              .filter((v): v is Exclude<Value, null> => v !== null);
            if (a.distinct) xs = [...new Set(xs)];
            if (a.fn === 'count') row[a.id] = xs.length;
            else if (xs.length === 0) row[a.id] = null;
            else if (a.fn === 'min' || a.fn === 'max')
              row[a.id] = xs.reduce((m, x) => (order(x, m) < 0 === (a.fn === 'min') ? x : m));
            else {
              const t = total(a.fn, xs as number[], typeOf(a.arg!, types));
              row[a.id] = t.v;
              if (t.bound !== undefined) b[a.id] = t.bound;
            }
          }
          if (Object.keys(b).length) bounds.set(row, b);
          out.push(row);
        }
        return out;
      }
      case 'distinct': {
        const seen = new Set<string>();
        return run(n.input, db).filter(r => {
          const key = valuesKey(
            Object.keys(r)
              .sort()
              .map(k => r[k]),
          );
          return !seen.has(key) && !!seen.add(key);
        });
      }
      case 'sort': {
        const s = shape(n.input),
          keys = n.keys;
        const keyed = run(n.input, db).map(r => ({ r, k: keys.map(k => value(k.expr, r, s.types)) }));
        keyed.sort((x, y) => {
          for (let i = 0; i < keys.length; i++) {
            const c = order(x.k[i], y.k[i]);
            if (c !== 0) return keys[i].desc ? -c : c;
          }
          return 0;
        });
        // whether every summation order within the bounds sorts two adjacent rows the same way
        const decided = (x: (typeof keyed)[number], y: (typeof keyed)[number]): boolean => {
          for (let i = 0; i < keys.length; i++) {
            const e = keys[i].expr,
              a = x.k[i],
              b = y.k[i];
            if (!readsAny(e, s.bounded)) {
              if (order(a, b) !== 0) return true;
              continue;
            }
            // whether a FLOAT aggregate is NULL does not depend on summation order
            if (a === null || b === null) {
              if (a !== b) return true;
              continue;
            }
            if (e.kind !== 'col') return false;
            const ea = bounds.get(x.r)?.[e.id] ?? Infinity,
              eb = bounds.get(y.r)?.[e.id] ?? Infinity;
            return Math.abs((a as number) - (b as number)) > ea + eb;
          }
          return true;
        };
        if (keys.some(k => readsAny(k.expr, s.bounded)))
          for (let j = 1; j < keyed.length && claim; j++) claim = decided(keyed[j - 1], keyed[j]);
        return keyed.map(x => x.r);
      }
      case 'limit':
        return run(n.input, db).slice(0, n.count);
    }
  }

  return { shape, run, bounds, claim: () => claim };
}
