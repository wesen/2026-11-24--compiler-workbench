import { defineAdapter, defineIR, type IREntity, type IRRelation } from '../framework/index.js';
import type { ColumnType, Expr, LogicalModule, LogicalNode } from './model.js';

const inputs = (n: LogicalNode): string[] =>
  'input' in n ? [n.input] : 'left' in n ? [n.left, n.right] : [];

/** Type a scalar expression in its input column scope. */
export function exprType(
  e: Expr,
  types: ReadonlyMap<string, ColumnType | 'null'>,
  fail: (message: string) => never = message => {
    throw Error(message);
  },
): ColumnType | 'null' {
  const expr = (arg: Expr) => exprType(arg, types, fail);
  switch (e.kind) {
    case 'col':
      return types.get(e.id) ?? fail(`unproduced column ${e.id}`);
    case 'lit':
      return literalType(e);
    case 'cmp': {
      const a = expr(e.args[0]),
        b = expr(e.args[1]);
      if (a !== 'null' && b !== 'null' && a !== b && ![a, b].every(t => t === 'int' || t === 'float'))
        fail('incompatible comparison types');
      return 'bool';
    }
    case 'and':
    case 'or':
      for (const arg of e.args) if (!['bool', 'null'].includes(expr(arg))) fail('expected boolean');
      return 'bool';
    case 'not':
      if (!['bool', 'null'].includes(expr(e.arg))) fail('expected boolean');
      return 'bool';
    case 'isnull':
      expr(e.arg);
      return 'bool';
    case 'arith': {
      const a = expr(e.args[0]),
        b = expr(e.args[1]);
      if (![a, b].every(t => ['int', 'float', 'null'].includes(t))) fail('expected numeric');
      return a === 'float' || b === 'float' ? 'float' : 'int';
    }
    default:
      return fail('aggregate outside aggregate or invalid expression');
  }
}

function validate(value: unknown): void {
  const m = value as LogicalModule;
  const names = new Set<string>();
  for (const q of m.queries) {
    if (names.has(q.name)) throw Error(`query ${q.name}: duplicate query`);
    names.add(q.name);
    const visited = new Set<string>();
    const active = new Set<string>();
    const fail = (id: string, message: string): never => {
      throw Error(`node ${id}: ${message}`);
    };
    function visit(id: string): Map<string, ColumnType | 'null'> {
      const n = q.nodes[id];
      if (!n) return fail(id, 'dangling input');
      if (active.has(id)) return fail(id, 'cycle');
      if (visited.has(id)) return fail(id, 'shared node');
      active.add(id);
      const child = inputs(n).map(visit);
      let cols = new Map(child.flatMap(c => [...c]));
      const expr = (e: Expr) => exprType(e, cols, message => fail(id, message));
      const predicate = (e: Expr) => {
        if (!['bool', 'null'].includes(expr(e))) fail(id, 'expected boolean predicate');
      };
      switch (n.op) {
        case 'scan': {
          const table = m.catalog.tables[n.table];
          if (!table) return fail(id, `unknown table ${n.table}`);
          cols = new Map();
          for (const name of n.columns) {
            const c = table.columns.find(c => c.name === name);
            if (!c) return fail(id, `unknown column ${name}`);
            cols.set(`${n.alias}.${name}`, c.type);
          }
          break;
        }
        case 'select':
          predicate(n.pred);
          break;
        case 'join':
          predicate(n.cond);
          break;
        case 'project': {
          const out = new Map<string, ColumnType | 'null'>();
          for (const item of n.exprs) {
            const t = expr(item.expr);
            out.set(item.id, t);
          }
          cols = out;
          break;
        }
        case 'aggregate': {
          const out = new Map<string, ColumnType | 'null'>();
          for (const group of n.group) {
            const t = cols.get(group);
            if (!t) return fail(id, `unproduced column ${group}`);
            out.set(group, t);
          }
          for (const agg of n.aggs) {
            if (agg.fn !== 'count*' && !agg.arg) return fail(id, 'aggregate missing argument');
            if (agg.fn === 'count*' && agg.arg) return fail(id, 'count* has argument');
            const t = agg.arg ? expr(agg.arg) : 'int';
            if ((agg.fn === 'sum' || agg.fn === 'avg') && !['int', 'float', 'null'].includes(t))
              return fail(id, 'expected numeric aggregate');
            out.set(
              agg.id,
              agg.fn === 'count' || agg.fn === 'count*'
                ? 'int'
                : agg.fn === 'avg'
                  ? 'float'
                  : t === 'null'
                    ? 'string'
                    : t,
            );
          }
          cols = out;
          break;
        }
        case 'sort':
          n.keys.forEach(k => expr(k.expr));
          break;
        case 'limit':
          if (q.nodes[n.input]?.op !== 'sort') return fail(id, 'limit input is not sort');
          break;
        case 'distinct':
          break;
        default:
          return fail(id, 'unknown operator');
      }
      active.delete(id);
      visited.add(id);
      return cols;
    }
    const output = visit(q.root);
    for (const id of Object.keys(q.nodes)) if (!visited.has(id)) fail(id, 'unreachable node');
    for (const c of q.output) {
      const t = output.get(c.id);
      if (!t) fail(q.root, `unproduced output column ${c.id}`);
      if (t !== 'null' && t !== c.type && !(t === 'int' && c.type === 'float'))
        fail(q.root, `output type mismatch ${c.id}`);
    }
  }
}

function* entities(m: LogicalModule): Generator<IREntity> {
  for (const [name, table] of Object.entries(m.catalog.tables))
    yield { id: `table/${name}`, kind: 'table', attributes: { ...table } };
  for (const q of m.queries) {
    yield { id: q.name, kind: 'query', attributes: { output: q.output, ordered: q.ordered } };
    for (const [id, node] of Object.entries(q.nodes).sort(([a], [b]) => a.localeCompare(b))) {
      const {
        input: _input,
        left: _left,
        right: _right,
        ...attributes
      } = node as LogicalNode & { input?: string; left?: string; right?: string };
      yield { id: `${q.name}/${id}`, kind: node.op, attributes };
    }
  }
}
function* relations(m: LogicalModule): Generator<IRRelation> {
  for (const q of m.queries) {
    for (const [order, id] of Object.keys(q.nodes).sort().entries())
      yield {
        id: `contains/${q.name}/${id}`,
        kind: 'contains',
        category: 'containment',
        from: q.name,
        to: `${q.name}/${id}`,
        order,
      };
    yield {
      id: `root/${q.name}`,
      kind: 'root',
      category: 'binding',
      from: q.name,
      to: `${q.name}/${q.root}`,
    };
    for (const [id, n] of Object.entries(q.nodes)) {
      for (const [order, input] of inputs(n).entries())
        yield {
          id: `input/${q.name}/${id}/${order}`,
          kind: 'input',
          category: 'dependency',
          from: `${q.name}/${id}`,
          to: `${q.name}/${input}`,
          order,
        };
      if (n.op === 'scan')
        yield {
          id: `reads/${q.name}/${id}`,
          kind: 'reads',
          category: 'dependency',
          from: `${q.name}/${id}`,
          to: `table/${n.table}`,
        };
    }
  }
}
/** A literal's type: its `type` when present (an integral FLOAT literal), else its value's. */
export function literalType(e: Extract<Expr, { kind: 'lit' }>): ColumnType | 'null' {
  if (e.type) return e.type;
  const v = e.value;
  return v === null
    ? 'null'
    : typeof v === 'number'
      ? Number.isSafeInteger(v)
        ? 'int'
        : 'float'
      : typeof v === 'boolean'
        ? 'bool'
        : 'string';
}

export const LogicalIR = defineIR<LogicalModule>({
  id: 'query.logical',
  version: '1',
  description: 'Logical query plans',
  validate,
  entities: m => [...entities(m)].map(e => e.id),
});
export const logicalAdapter = defineAdapter<LogicalModule>({
  id: 'query.logical.adapter',
  version: '1',
  description: 'Logical query plans',
  kind: LogicalIR.id,
  schemaVersion: LogicalIR.version,
  validate,
  relationKinds: { contains: 'containment', root: 'binding', input: 'dependency', reads: 'dependency' },
  entities,
  relations,
  resolve: (m, id) => [...entities(m)].find(e => e.id === id),
  describe: (_, id) => ({ label: id }),
});
