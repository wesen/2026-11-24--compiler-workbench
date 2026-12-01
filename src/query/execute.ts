import { exactSum } from '../stdlib/num/exact-sum.js';
import { QueryError, valuesKey, type Database, type Row } from './evaluate.js';
import type { Agg, Catalog, Expr, Query, Value } from './model.js';
import { canOverflow, columnTypes, exprType, type PhysicalNode } from './physical.js';
import { and, compare, not, or, order, type Truth } from './values.js';

type Types = Parameters<typeof exprType>[1];
const truth = (v: Value): Truth => (v === null ? 'unknown' : v ? 'true' : 'false');
const sql = (t: Truth) => (t === 'unknown' ? null : t === 'true');
function value(e: Expr, row: Row, types: Types): Value {
  switch (e.kind) {
    case 'col':
      return row[e.id];
    case 'lit':
      return e.value;
    case 'not':
      return sql(not(truth(value(e.arg, row, types))));
    case 'isnull':
      return (value(e.arg, row, types) === null) !== e.negated;
    case 'and':
    case 'or': {
      const vs = e.args.map(a => truth(value(a, row, types)));
      return sql(e.kind === 'and' ? vs.reduce(and, 'true') : vs.reduce(or, 'false'));
    }
    case 'cmp':
      return sql(compare(e.op, value(e.args[0], row, types), value(e.args[1], row, types)));
    case 'arith': {
      const a = value(e.args[0], row, types) as number | null,
        b = value(e.args[1], row, types) as number | null;
      if (a === null || b === null) return null;
      const v = e.op === '+' ? a + b : e.op === '-' ? a - b : a * b;
      if (exprType(e, types) === 'int' ? !Number.isSafeInteger(v) : !Number.isFinite(v))
        throw new QueryError('overflow', 'arithmetic overflow');
      return v;
    }
  }
}

function aggregate(a: Agg, rows: readonly Row[], types: Types, running: boolean): Value {
  if (a.fn === 'count*') return rows.length;
  const arg = a.arg!;
  let xs = rows.map(r => value(arg, r, types)).filter(x => x !== null);
  if (a.distinct) xs = [...new Set(xs)];
  if (a.fn === 'count') return xs.length;
  if (!xs.length) return null;
  if (a.fn === 'min' || a.fn === 'max')
    return xs.reduce((best, x) => ((a.fn === 'min' ? order(x, best) < 0 : order(x, best) > 0) ? x : best));
  const numbers = xs as number[],
    floating = exprType(arg, types) === 'float';
  if (floating && !Number.isFinite(exactSum(numbers.map(Math.abs))))
    throw new QueryError('overflow', 'sum of magnitudes overflows');
  const sum = floating && running ? numbers.reduce((s, x) => s + x) : exactSum(numbers);
  if (!floating && !Number.isSafeInteger(sum))
    throw new QueryError('overflow', 'integer aggregate overflows');
  return a.fn === 'avg' ? sum / numbers.length : sum;
}

function compareKeys(a: readonly Value[], b: readonly Value[]): number {
  for (let i = 0; i < a.length; i++) {
    const c = order(a[i], b[i]);
    if (c) return c;
  }
  return 0;
}

export function execute(
  q: Query<PhysicalNode>,
  catalog: Catalog,
  db: Database,
  onQueryError?: (work: number) => void,
): { rows: readonly Row[]; work: number } {
  const types = columnTypes(q, catalog);
  let work = 0;
  function sorted(rows: Row[], n: Extract<PhysicalNode, { op: 'sort' }>): Row[] {
    const input = types.get(n.input)!;
    work += rows.length > 1 ? rows.length * Math.ceil(Math.log2(rows.length)) : 0;
    const keyed = rows.map(row => ({ row, keys: n.keys.map(k => value(k.expr, row, input)) }));
    return keyed
      .sort((a, b) => {
        for (const [i, k] of n.keys.entries()) {
          const c = order(a.keys[i], b.keys[i]);
          if (c) return k.desc ? -c : c;
        }
        return 0;
      })
      .map(x => x.row);
  }
  function run(id: string): Row[] {
    const n = q.nodes[id];
    if (n.op === 'seqscan') {
      const at = n.columns.map(c => catalog.tables[n.table].columns.findIndex(x => x.name === c));
      const rows = db[n.table];
      work += rows.length;
      return rows.map(r => Object.fromEntries(n.columns.map((c, i) => [`${n.alias}.${c}`, r[at[i]]])));
    }
    if ('left' in n) {
      // A sort inserted for a merge evaluates the join's keys. Its input still runs strictly,
      // but there are no join-key evaluations when the opposite relation is empty.
      const enforcer = (id: string) => {
        const child = q.nodes[id];
        return n.op === 'mergejoin' && child.op === 'sort' && child.enforcer ? child : undefined;
      };
      const ls = enforcer(n.left),
        rs = enforcer(n.right);
      let left = run(ls?.input ?? n.left),
        right = run(rs?.input ?? n.right);
      if (left.length && right.length) {
        if (ls) left = sorted(left, ls);
        if (rs) right = sorted(right, rs);
      }
      const out: Row[] = [];
      const both = types.get(id)!;
      if (n.op === 'nljoin') {
        work += left.length * right.length;
        for (const l of left)
          for (const r of right) {
            const row = { ...l, ...r };
            if (value(n.cond, row, both) === true) out.push(row);
          }
        return out;
      }
      const residual = n.residual;
      if (residual && canOverflow(residual)) {
        // A false or unknown equality does not short-circuit SQL's strict conjunction.
        work += left.length * right.length;
        for (const l of left) for (const r of right) value(residual, { ...l, ...r }, both);
      }
      const emit = (l: Row, r: Row) => {
        const row = { ...l, ...r };
        if (!residual || value(residual, row, both) === true) out.push(row);
      };
      if (n.op === 'hashjoin')
        work += n.build === 'left' ? 2 * left.length + right.length : 2 * right.length + left.length;
      else work += left.length + right.length;
      // Computed keys of a join are evaluated only if there is a pair.
      if (!left.length || !right.length) return out;
      const key = (row: Row, side: 0 | 1) =>
        n.keys.map(pair => value(pair[side], row, types.get(side === 0 ? n.left : n.right)!));
      if (n.op === 'hashjoin') {
        const buildLeft = n.build === 'left';
        const buckets = new Map<string, Row[]>();
        for (const row of buildLeft ? left : right) {
          const k = key(row, buildLeft ? 0 : 1);
          if (k.includes(null)) continue;
          const s = valuesKey(k),
            bucket = buckets.get(s);
          if (bucket) bucket.push(row);
          else buckets.set(s, [row]);
        }
        for (const row of buildLeft ? right : left) {
          const k = key(row, buildLeft ? 1 : 0);
          if (k.includes(null)) continue;
          for (const hit of buckets.get(valuesKey(k)) ?? []) {
            if (buildLeft) emit(hit, row);
            else emit(row, hit);
          }
        }
      } else {
        const lk = left.map(r => key(r, 0)),
          rk = right.map(r => key(r, 1));
        let i = 0,
          j = 0;
        while (i < lk.length && j < rk.length) {
          const c = compareKeys(lk[i], rk[j]);
          if (c < 0) {
            i++;
            continue;
          }
          if (c > 0) {
            j++;
            continue;
          }
          let endL = i + 1,
            endR = j + 1;
          while (endL < lk.length && !compareKeys(lk[i], lk[endL])) endL++;
          while (endR < rk.length && !compareKeys(rk[j], rk[endR])) endR++;
          if (!lk[i].includes(null))
            for (let l = i; l < endL; l++) for (let r = j; r < endR; r++) emit(left[l], right[r]);
          i = endL;
          j = endR;
        }
      }
      work += out.length;
      return out;
    }
    const rows = run(n.input),
      input = types.get(n.input)!;
    if (n.op === 'sort') return sorted(rows, n);
    if (n.op === 'limit') {
      const out = rows.slice(0, n.count);
      work += out.length;
      return out;
    }
    work += rows.length;
    switch (n.op) {
      case 'filter':
        return rows.filter(r => value(n.pred, r, input) === true);
      case 'project':
        return rows.map(r => Object.fromEntries(n.exprs.map(x => [x.id, value(x.expr, r, input)])));
      case 'hashdistinct': {
        const seen = new Set<string>(),
          cols = [...input.keys()];
        return rows.filter(r => {
          const k = valuesKey(cols.map(c => r[c]));
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      case 'hashagg':
      case 'sortagg': {
        const out: Row[] = [];
        const finish = (group: Row[]) =>
          out.push(
            Object.fromEntries([
              ...n.group.map(g => [g, group[0][g]]),
              ...n.aggs.map(a => [a.id, aggregate(a, group, input, n.op === 'hashagg')]),
            ]),
          );
        if (!n.group.length) finish(rows);
        else if (n.op === 'sortagg') {
          let start = 0;
          while (start < rows.length) {
            let end = start + 1;
            while (end < rows.length && n.group.every(g => rows[start][g] === rows[end][g])) end++;
            finish(rows.slice(start, end));
            start = end;
          }
        } else {
          const groups = new Map<string, Row[]>();
          for (const r of rows) {
            const k = valuesKey(n.group.map(g => r[g])),
              group = groups.get(k);
            if (group) group.push(r);
            else groups.set(k, [r]);
          }
          for (const group of groups.values()) finish(group);
        }
        return out;
      }
    }
  }
  try {
    const rows = run(q.root);
    return { rows, work };
  } catch (error) {
    if (error instanceof QueryError) onQueryError?.(work);
    throw error;
  }
}
