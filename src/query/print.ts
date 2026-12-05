import type { ColumnId, Expr, LogicalNode, Query } from './model.js';
import type { Estimate, PhysicalNode } from './physical.js';

function expression(expr: Expr, column: (id: ColumnId) => string, parent = 0): string {
  function operator(text: string, precedence: number): string {
    return precedence < parent ? `(${text})` : text;
  }
  const print = (arg: Expr, precedence = 0) => expression(arg, column, precedence);
  switch (expr.kind) {
    case 'col':
      return column(expr.id);
    case 'lit':
      if (typeof expr.value === 'string')
        return `'${expr.value.replaceAll("'", "''").replaceAll('\n', '\\n').replaceAll('\r', '\\r')}'`;
      return String(expr.value).toUpperCase();
    case 'not':
      return operator(`NOT ${print(expr.arg, 3)}`, 3);
    case 'isnull':
      return operator(`${print(expr.arg, 5)} IS ${expr.negated ? 'NOT ' : ''}NULL`, 4);
    case 'and':
    case 'or': {
      const precedence = expr.kind === 'and' ? 2 : 1;
      return operator(
        expr.args.map(arg => print(arg, precedence)).join(` ${expr.kind.toUpperCase()} `),
        precedence,
      );
    }
    case 'arith':
    case 'cmp': {
      const precedence = expr.kind === 'cmp' ? 4 : expr.op === '*' ? 6 : 5;
      const [left, right] = expr.args;
      return operator(
        `${print(left, expr.kind === 'cmp' ? precedence + 1 : precedence)} ${expr.op} ${print(right, precedence + 1)}`,
        precedence,
      );
    }
  }
}

type Estimates = Readonly<Record<string, { readonly rows: number; readonly cost?: number }>>;

export function printLogicalQuery(query: Query<LogicalNode>, estimates?: Estimates): string {
  return printQuery(query, estimates);
}

export function printPhysicalQuery(
  query: Query<PhysicalNode>,
  estimates?: Readonly<Record<string, Estimate>>,
): string {
  return printQuery(query, estimates, true);
}

function printQuery(
  query: Query<LogicalNode | PhysicalNode>,
  estimates?: Estimates,
  physical = false,
): string {
  const output = query.output.map(col => `${col.name} ← ${col.id}`).join(', ');
  const lines = [`query ${query.name} (${query.ordered ? 'ordered' : 'bag'})  output: ${output}`];
  const print = (expr: Expr) => expression(expr, id => id);
  const sortColumn = (id: ColumnId) => {
    const matches = query.output.filter(col => col.id === id);
    if (matches.length !== 1) return id;
    const name = matches[0].name;
    return query.output.filter(col => col.name === name).length === 1 ? name : id;
  };

  function visit(id: string, indent: string, branch = ''): void {
    const node = query.nodes[id];
    let label: string;
    switch (node.op) {
      case 'scan':
      case 'seqscan':
        label = `${node.op} ${node.table} AS ${node.alias} (${node.columns.join(', ')})`;
        break;
      case 'select':
      case 'filter':
        label = `${node.op === 'select' ? 'σ' : 'filter'} ${print(node.pred)}`;
        break;
      case 'project':
        label = `${physical ? 'project' : 'π'} ${node.exprs.map(({ id, expr }) => `${id} ← ${print(expr)}`).join(', ')}`;
        break;
      case 'join':
        label = node.cond.kind === 'lit' && node.cond.value === true ? '×' : `⋈ ${print(node.cond)}`;
        break;
      case 'nljoin':
        label = `nljoin ${print(node.cond)}`;
        break;
      case 'hashjoin':
      case 'mergejoin': {
        const keys = node.keys.map(([left, right]) => `${print(left)} = ${print(right)}`).join(', ');
        const build = node.op === 'hashjoin' ? ` build ${node.build}` : '';
        const residual = node.residual ? `; residual ${print(node.residual)}` : '';
        label = `${node.op}${build}; keys ${keys}${residual}`;
        break;
      }
      case 'aggregate':
      case 'hashagg':
      case 'sortagg': {
        const group = node.group.length ? `group ${node.group.join(', ')}` : 'global';
        const aggs = node.aggs.map(agg => {
          const fn = agg.fn === 'count*' ? 'count' : agg.fn;
          const name = agg.id.startsWith(`${id}.`) ? agg.id.slice(id.length + 1) : agg.id;
          return `${name} = ${fn}(${agg.distinct ? 'DISTINCT ' : ''}${agg.arg ? print(agg.arg) : '*'})`;
        });
        label = `${node.op === 'aggregate' ? 'γ' : node.op} ${[group, aggs.join(', ')].filter(Boolean).join('; ')}`;
        break;
      }
      case 'distinct':
        label = 'δ';
        break;
      case 'hashdistinct':
        label = 'hashdistinct';
        break;
      case 'sort':
        label = `${'enforcer' in node ? 'sort (enforcer)' : physical ? 'sort' : 'τ'} ${node.keys.map(key => `${expression(key.expr, sortColumn)} ${key.desc ? 'DESC' : 'ASC'}`).join(', ')}`;
        break;
      case 'limit':
        label = `${physical ? 'limit' : 'λ'} ${node.count}`;
        break;
    }
    const estimate = estimates?.[id];
    const cost = estimate?.cost === undefined ? '' : `, cost ${estimate.cost}`;
    const stats = estimate ? `  [rows ${estimate.rows}${cost}]` : '';
    lines.push(`${id.padEnd(4)} ${indent}${branch}${label}${stats}`);
    const childIndent = indent + (branch === '├ ' ? '│ ' : branch ? '  ' : '');
    if ('input' in node) visit(node.input, childIndent, '└ ');
    if ('left' in node) {
      visit(node.left, childIndent, '├ ');
      visit(node.right, childIndent, '└ ');
    }
  }
  visit(query.root, '');
  return lines.join('\n');
}
