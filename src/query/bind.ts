import type {
  Agg,
  Catalog,
  ColumnType,
  Expr,
  LogicalModule,
  LogicalNode,
  OutputColumn,
  Query,
  Table,
  Value,
} from './model.js';
import { sourceError, type Position, type QuerySyntax, type Select, type SyntaxExpr } from './parser.js';

function bindCatalog(syntax: QuerySyntax): Catalog {
  const tables = new Map<string, Table>();
  const statistics = new Map<string, QuerySyntax['statistics'][number]>();
  for (const stats of syntax.statistics) {
    const { name, at } = stats.table;
    if (statistics.has(name)) sourceError(at, `duplicate STATS for table ${name}`);
    statistics.set(name, stats);
  }
  for (const declaration of syntax.tables) {
    const { name, at } = declaration.name;
    if (tables.has(name)) sourceError(at, `duplicate table ${name}`);
    const names = new Map<string, ColumnType>();
    for (const column of declaration.columns) {
      if (names.has(column.name)) sourceError(column.at, `duplicate column ${column.name}`);
      names.set(column.name, column.type);
    }
    const key = new Set<string>();
    for (const column of declaration.key ?? []) {
      if (!names.has(column.name)) sourceError(column.at, `unknown key column ${column.name}`);
      if (key.has(column.name)) sourceError(column.at, `duplicate key column ${column.name}`);
      key.add(column.name);
    }
    const stats = statistics.get(name);
    statistics.delete(name);
    const rows = stats?.rows ?? 1;
    const ndv = new Map<string, number>();
    const nulls = new Map<string, number>();
    const range = new Map<string, readonly [number, number]>();
    for (const entry of stats?.entries ?? []) {
      const { name, at } = entry.column;
      const type = names.get(name);
      if (!type) sourceError(at, `unknown statistics column ${name}`);
      const map = { ndv, nulls, range }[entry.kind];
      if (map.has(name)) sourceError(at, `duplicate ${entry.kind.toUpperCase()} for column ${name}`);
      if (entry.kind === 'range') {
        if (type !== 'int' && type !== 'float') sourceError(at, 'RANGE requires a numeric column');
        if (entry.value[0] > entry.value[1]) sourceError(at, 'RANGE lower bound exceeds upper bound');
        range.set(name, entry.value);
      } else {
        ({ ndv, nulls })[entry.kind].set(name, entry.value);
      }
    }
    for (const name of names.keys()) {
      if (!ndv.has(name)) ndv.set(name, rows);
      if (!nulls.has(name)) nulls.set(name, 0);
    }
    tables.set(name, {
      name,
      columns: declaration.columns.map(({ name, type, nullable }) => ({
        name,
        type,
        nullable: nullable && !key.has(name),
      })),
      ...(key.size ? { key: [...key] } : {}),
      stats: {
        rows,
        ndv: Object.fromEntries(ndv),
        nulls: Object.fromEntries(nulls),
        range: Object.fromEntries(range),
      },
    });
  }
  for (const { table } of statistics.values()) sourceError(table.at, `unknown table ${table.name}`);
  return { tables: Object.fromEntries(tables) };
}

interface Bound {
  readonly expr: Expr;
  readonly type: ColumnType | 'null';
  readonly nullable: boolean;
}
interface ScopeColumn extends OutputColumn {
  readonly alias: string;
}

function literal(value: Value, type: Bound['type']): Bound {
  // an integral FLOAT literal (`3.0`) is the number 3: the IR carries its type (coordinator, after IRWB-129's report)
  const float = type === 'float' && typeof value === 'number' && Number.isSafeInteger(value);
  return {
    expr: { kind: 'lit', value, ...(float ? { type: 'float' as const } : {}) },
    type,
    nullable: value === null,
  };
}

function reference(column: OutputColumn): Bound {
  return { expr: { kind: 'col', id: column.id }, type: column.type, nullable: column.nullable };
}

function resolve(scope: readonly ScopeColumn[], expr: Extract<SyntaxExpr, { kind: 'col' }>): ScopeColumn {
  const matches = scope.filter(
    col => col.name === expr.name && (!expr.qualifier || col.alias === expr.qualifier),
  );
  const name = expr.qualifier ? `${expr.qualifier}.${expr.name}` : expr.name;
  if (!matches.length) sourceError(expr.at, `unknown column ${name}`);
  if (matches.length > 1) sourceError(expr.at, `ambiguous column ${name}`);
  return matches[0];
}

function requireBoolean(value: Bound, at: Position): Expr {
  if (value.type !== 'bool' && value.type !== 'null') sourceError(at, 'expected a boolean expression');
  return value.expr;
}

function numeric(type: Bound['type']): boolean {
  return type === 'int' || type === 'float' || type === 'null';
}

type ResolveColumn = (expr: Extract<SyntaxExpr, { kind: 'col' }>) => Bound;
type BindAggregate = (expr: Extract<SyntaxExpr, { kind: 'agg' }>) => Bound;

function bindExpr(
  syntax: SyntaxExpr,
  column: ResolveColumn,
  aggregate: BindAggregate,
  floatLiterals: WeakSet<Expr>,
): Bound {
  const bind = (expr: SyntaxExpr) => bindExpr(expr, column, aggregate, floatLiterals);
  switch (syntax.kind) {
    case 'col':
      return column(syntax);
    case 'agg':
      return aggregate(syntax);
    case 'lit': {
      const { value } = syntax;
      const type =
        value === null
          ? 'null'
          : typeof value === 'number'
            ? syntax.float
              ? 'float'
              : 'int'
            : typeof value === 'boolean'
              ? 'bool'
              : 'string';
      const bound = literal(value, type);
      if (type === 'float') floatLiterals.add(bound.expr);
      return bound;
    }
    case 'isnull':
      return {
        expr: { kind: 'isnull', arg: bind(syntax.arg).expr, negated: syntax.negated },
        type: 'bool',
        nullable: false,
      };
    case 'not': {
      const arg = bind(syntax.arg);
      return {
        expr: { kind: 'not', arg: requireBoolean(arg, syntax.arg.at) },
        type: 'bool',
        nullable: arg.nullable,
      };
    }
    case 'negate': {
      const arg = bind(syntax.arg);
      if (!numeric(arg.type)) sourceError(syntax.at, 'expected a numeric operand');
      return {
        expr: { kind: 'arith', op: '-', args: [{ kind: 'lit', value: 0 }, arg.expr] },
        type: arg.type === 'float' ? 'float' : 'int',
        nullable: arg.nullable,
      };
    }
    case 'binary': {
      const a = bind(syntax.left);
      const b = bind(syntax.right);
      const { op, at } = syntax;
      const args = [a.expr, b.expr] as const;
      const nullable = a.nullable || b.nullable;
      if (op === '+' || op === '-' || op === '*') {
        if (!numeric(a.type) || !numeric(b.type)) sourceError(at, 'expected numeric operands');
        return {
          expr: { kind: 'arith', op, args },
          type: a.type === 'float' || b.type === 'float' ? 'float' : 'int',
          nullable,
        };
      }
      if (op === 'and' || op === 'or') {
        requireBoolean(a, syntax.left.at);
        requireBoolean(b, syntax.right.at);
        const absorbs = op === 'or';
        const known = isLiteral(a.expr, absorbs) || isLiteral(b.expr, absorbs);
        return { expr: { kind: op, args }, type: 'bool', nullable: nullable && !known };
      }
      if (
        a.type !== 'null' &&
        b.type !== 'null' &&
        a.type !== b.type &&
        !(numeric(a.type) && numeric(b.type))
      ) {
        sourceError(at, 'incompatible comparison types');
      }
      return { expr: { kind: 'cmp', op, args }, type: 'bool', nullable };
    }
  }
}

function isLiteral(expr: Expr, value: Value): boolean {
  return expr.kind === 'lit' && expr.value === value;
}

function hasAggregate(expr: SyntaxExpr): boolean {
  switch (expr.kind) {
    case 'agg':
      return true;
    case 'not':
    case 'negate':
    case 'isnull':
      return hasAggregate(expr.arg);
    case 'binary':
      return hasAggregate(expr.left) || hasAggregate(expr.right);
    default:
      return false;
  }
}

function uniqueId(used: Set<string>, node: string, name: string): string {
  const base = `${node}.${name}`;
  let id = base;
  for (let suffix = 2; used.has(id); suffix++) id = `${base}_${suffix}`;
  used.add(id);
  return id;
}

function bindSelect(syntax: Select, catalog: Catalog): Query<LogicalNode> {
  const nodes: Record<string, LogicalNode> = {};
  const floatLiterals = new WeakSet<Expr>();
  const bind = (expr: SyntaxExpr, column: ResolveColumn, aggregate: BindAggregate) =>
    bindExpr(expr, column, aggregate, floatLiterals);
  // An integral FLOAT and INT share an IR value but are different source expressions.
  const expressionKey = (expr: Expr) =>
    JSON.stringify(expr, (_, value) => (floatLiterals.has(value) ? { ...value, float: true } : value));
  let count = 0;
  const nextId = () => `n${count + 1}`;
  function add(node: LogicalNode): string {
    const id = nextId();
    nodes[id] = node;
    count++;
    return id;
  }
  function scalar(expr: SyntaxExpr, scope: readonly ScopeColumn[], clause: string): Bound {
    return bind(
      expr,
      col => reference(resolve(scope, col)),
      agg => sourceError(agg.at, `aggregate in ${clause}`),
    );
  }
  const aliases = new Set<string>();
  function from(input: Select['from']): { root: string; scope: ScopeColumn[] } {
    if (input.kind === 'table') {
      const tableName = input.table.name;
      if (!Object.hasOwn(catalog.tables, tableName))
        sourceError(input.table.at, `unknown table ${tableName}`);
      const table = catalog.tables[tableName];
      const alias = input.alias.name;
      if (aliases.has(alias)) sourceError(input.alias.at, `duplicate table alias ${alias}`);
      aliases.add(alias);
      return {
        root: add({ op: 'scan', table: tableName, alias, columns: table.columns.map(col => col.name) }),
        scope: table.columns.map(col => ({ ...col, alias, id: `${alias}.${col.name}` })),
      };
    }
    const left = from(input.left);
    const right = from(input.right);
    const scope = [...left.scope, ...right.scope];
    const cond = input.on
      ? requireBoolean(scalar(input.on, scope, 'JOIN ON'), input.on.at)
      : literal(true, 'bool').expr;
    return { root: add({ op: 'join', left: left.root, right: right.root, cond }), scope };
  }

  let { root, scope } = from(syntax.from);
  if (syntax.where) {
    const pred = requireBoolean(scalar(syntax.where, scope, 'WHERE'), syntax.where.at);
    root = add({ op: 'select', input: root, pred });
  }
  const grouped = Boolean(
    syntax.group.length ||
      syntax.having ||
      syntax.items.some(item => 'expr' in item && hasAggregate(item.expr)) ||
      syntax.order.some(key => hasAggregate(key.expr)),
  );
  const group = new Set(syntax.group.map(col => resolve(scope, col).id));
  function checkGroup(column: ScopeColumn, at: Position): Bound {
    if (grouped && !group.has(column.id)) sourceError(at, `ungrouped column ${column.id}`);
    return reference(column);
  }

  const aggregateId = nextId();
  const aggs: Agg[] = [];
  const aggregateNames = new Set(group);
  const aggregateRefs = new Map<string, Bound>();
  function aggregate(expr: Extract<SyntaxExpr, { kind: 'agg' }>, preferredName?: string): Bound {
    const { fn } = expr;
    const arg =
      expr.arg &&
      bind(
        expr.arg,
        col => reference(resolve(scope, col)),
        nested => sourceError(nested.at, 'nested aggregate'),
      );
    const numericAgg = fn === 'sum' || fn === 'avg';
    if (numericAgg && arg && !numeric(arg.type))
      sourceError(expr.arg!.at, `${fn.toUpperCase()} requires a numeric argument`);
    // Preserve a numeric context for SUM(NULL) in the validator's type inference.
    const value: Expr | undefined =
      fn === 'sum' && arg?.type === 'null'
        ? { kind: 'arith', op: '+', args: [arg.expr, { kind: 'lit', value: 0 }] }
        : arg?.expr;
    const key = JSON.stringify([fn, arg?.type, arg && expressionKey(arg.expr)]);
    const existing = aggregateRefs.get(key);
    if (existing) return existing;
    const id = uniqueId(aggregateNames, aggregateId, preferredName ?? (fn === 'count*' ? 'count' : fn));
    aggs.push({ id, fn, ...(value ? { arg: value } : {}) });
    const isCount = fn === 'count' || fn === 'count*';
    const resultType = isCount ? 'int' : fn === 'avg' ? 'float' : arg!.type;
    const type = resultType === 'null' ? (fn === 'sum' ? 'int' : 'string') : resultType;
    const bound = reference({ id, name: id, type, nullable: !isCount && (!group.size || arg!.nullable) });
    aggregateRefs.set(key, bound);
    return bound;
  }

  const scopedColumn: ResolveColumn = col => checkGroup(resolve(scope, col), col.at);
  const items: { name: string; bound: Bound }[] = [];
  for (const item of syntax.items) {
    if ('star' in item) {
      for (const col of scope) items.push({ name: col.name, bound: checkGroup(col, item.star) });
    } else {
      const { expr, alias } = item;
      const name = alias?.name ?? (expr.kind === 'col' ? expr.name : `expr${items.length + 1}`);
      const bound = bind(expr, scopedColumn, agg => aggregate(agg, agg === expr ? name : undefined));
      items.push({ name, bound });
    }
  }
  const having =
    syntax.having && requireBoolean(bind(syntax.having, scopedColumn, aggregate), syntax.having.at);
  const order = syntax.order.map(key => ({
    ...key,
    bound: bind(
      key.expr,
      col => {
        if (!col.qualifier) {
          const matches = items.filter(item => item.name === col.name);
          if (matches.length > 1) sourceError(col.at, `ambiguous output column ${col.name}`);
          if (matches.length === 1) return matches[0].bound;
        }
        return scopedColumn(col);
      },
      aggregate,
    ),
  }));
  if (grouped) root = add({ op: 'aggregate', input: root, group: [...group], aggs });
  if (having) root = add({ op: 'select', input: root, pred: having });

  const projected = syntax.distinct || items.some(item => item.bound.expr.kind !== 'col');
  const projectId = nextId();
  const taken = new Set(grouped ? [...group, ...aggs.map(agg => agg.id)] : scope.map(col => col.id));
  const expressions = new Map<string, Expr>();
  const visible = new Map<string, string>();
  const selected = new Map<Expr, string>();
  const output = items.map(({ name, bound }): OutputColumn => {
    const { expr, type, nullable } = bound;
    const id = expr.kind === 'col' ? expr.id : uniqueId(taken, projectId, name);
    if (projected) {
      expressions.set(id, expr);
      visible.set(expressionKey(expr), id);
      selected.set(expr, id);
    }
    return { name, id, type: type === 'null' ? 'string' : type, nullable };
  });

  function sortExpr(expr: Expr, at: Position): Expr {
    const id = selected.get(expr) ?? (syntax.distinct ? visible.get(expressionKey(expr)) : undefined);
    if (id) return { kind: 'col', id };
    switch (expr.kind) {
      case 'col':
        if (syntax.distinct)
          sourceError(at, 'ORDER BY with DISTINCT must be determined by the SELECT outputs');
        expressions.set(expr.id, expr);
        return expr;
      case 'lit':
        return expr;
      case 'not':
      case 'isnull':
        return { ...expr, arg: sortExpr(expr.arg, at) };
      case 'and':
      case 'or':
        return { ...expr, args: expr.args.map(arg => sortExpr(arg, at)) };
      case 'arith':
      case 'cmp':
        return { ...expr, args: [sortExpr(expr.args[0], at), sortExpr(expr.args[1], at)] };
    }
  }

  const keys = order.map(({ expr, desc, bound }) => ({
    expr: projected ? sortExpr(bound.expr, expr.at) : bound.expr,
    desc,
  }));
  if (projected)
    root = add({
      op: 'project',
      input: root,
      exprs: [...expressions].map(([id, expr]) => ({ id, expr })),
    });
  if (syntax.distinct) root = add({ op: 'distinct', input: root });
  const ordered = keys.length > 0;
  if (ordered)
    root = add({
      op: 'sort',
      input: root,
      keys: [...keys, ...output.map(col => ({ expr: reference(col).expr, desc: false }))],
    });
  if (syntax.limit) {
    if (!ordered) sourceError(syntax.limit.at, 'LIMIT requires ORDER BY');
    root = add({ op: 'limit', input: root, count: syntax.limit.count });
  }
  return { name: syntax.name.name, root, nodes, output, ordered };
}

export function bindQuery(syntax: QuerySyntax): LogicalModule {
  const catalog = bindCatalog(syntax);
  const names = new Set<string>();
  const queries = syntax.queries.map(query => {
    const { name, at } = query.name;
    if (names.has(name)) sourceError(at, `duplicate query ${name}`);
    names.add(name);
    return bindSelect(query, catalog);
  });
  return { catalog, queries };
}
