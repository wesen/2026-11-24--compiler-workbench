import { canonical, defineAdapter, defineIR, type IREntity } from '../framework/index.js';
import { literalType, LogicalIR, logicalAdapter } from './ir.js';
import type {
  Catalog,
  ColumnType,
  Expr,
  LogicalModule,
  LogicalNode,
  Module,
  Query,
  SortKey,
} from './model.js';

export interface Estimate {
  readonly rows: number;
  readonly cost: number;
}
type Rename<From extends LogicalNode['op'], To extends string> = Omit<
  Extract<LogicalNode, { op: From }>,
  'op'
> & { readonly op: To };
export type JoinKeys = readonly (readonly [Expr, Expr])[];
type KeyJoin = {
  readonly left: string;
  readonly right: string;
  readonly keys: JoinKeys;
  readonly residual?: Expr;
} & ({ readonly op: 'hashjoin'; readonly build: 'left' | 'right' } | { readonly op: 'mergejoin' });

export type PhysicalNode = (
  | Rename<'scan', 'seqscan'>
  | Rename<'select', 'filter'>
  | Rename<'join', 'nljoin'>
  | Rename<'aggregate', 'hashagg' | 'sortagg'>
  | Rename<'distinct', 'hashdistinct'>
  | Extract<LogicalNode, { op: 'project' | 'limit' }>
  | (Extract<LogicalNode, { op: 'sort' }> & { readonly enforcer?: true })
  | KeyJoin
) & { readonly est?: Estimate };
export type PhysicalModule = Module<PhysicalNode>;
type Types = ReadonlyMap<string, ColumnType | 'null'>;

export function exprType(e: Expr, types: Types): ColumnType | 'null' {
  switch (e.kind) {
    case 'col': {
      const type = types.get(e.id);
      if (!type) throw Error(`unproduced column ${e.id}`);
      return type;
    }
    case 'lit':
      return literalType(e);
    case 'arith':
      return e.args.some(a => exprType(a, types) === 'float') ? 'float' : 'int';
    default:
      return 'bool';
  }
}

function operands(e: Expr): readonly Expr[] {
  return 'args' in e ? e.args : 'arg' in e ? [e.arg] : [];
}
export function canOverflow(e: Expr): boolean {
  return e.kind === 'arith' || operands(e).some(canOverflow);
}
export function inScope(e: Expr, cols: Types): boolean {
  return e.kind === 'col' ? cols.has(e.id) : operands(e).every(x => inScope(x, cols));
}

/** Static column types by node id, shared by planner validation and physical execution. */
export function columnTypes(q: Query<LogicalNode | PhysicalNode>, catalog: Catalog) {
  const nodes = new Map<string, Types>();
  function visit(id: string): Types {
    const known = nodes.get(id);
    if (known) return known;
    const n = q.nodes[id];
    let types: Types;
    if ('left' in n) types = new Map([...visit(n.left), ...visit(n.right)]);
    else if ('table' in n) {
      const cols = catalog.tables[n.table].columns;
      types = new Map(n.columns.map(c => [`${n.alias}.${c}`, cols.find(x => x.name === c)!.type]));
    } else {
      const input = visit(n.input);
      if ('exprs' in n) types = new Map(n.exprs.map(x => [x.id, exprType(x.expr, input)]));
      else if ('aggs' in n) {
        const out = new Map(n.group.map(g => [g, input.get(g)!]));
        for (const a of n.aggs) {
          const t = a.arg ? exprType(a.arg, input) : 'int';
          out.set(
            a.id,
            a.fn === 'avg'
              ? 'float'
              : a.fn === 'count*' || a.fn === 'count'
                ? 'int'
                : t === 'null'
                  ? 'string'
                  : t,
          );
        }
        types = out;
      } else types = input;
    }
    nodes.set(id, types);
    return types;
  }
  visit(q.root);
  return nodes;
}

/** Ascending prefix guaranteed by the producer. Selections, limits and stable distinct retain order. */
export function hasOrder(nodes: Query<PhysicalNode>['nodes'], id: string, keys: readonly Expr[]): boolean {
  if (!keys.length) return true;
  const n = nodes[id];
  const matches = (available: readonly Expr[]) =>
    keys.every((e, i) => available[i] && canonical(e) === canonical(available[i]));
  switch (n.op) {
    case 'sort':
      return keys.every((_, i) => n.keys[i] && !n.keys[i].desc) && matches(n.keys.map(k => k.expr));
    case 'sortagg':
      return matches(groupKeys(n.group));
    case 'mergejoin':
      return keys.every((e, i) => n.keys[i]?.some(k => canonical(k) === canonical(e)));
    case 'filter':
    case 'limit':
    case 'hashdistinct':
      return hasOrder(nodes, n.input, keys);
    case 'project': {
      const source: Expr[] = [];
      for (const key of keys) {
        if (key.kind !== 'col') return false;
        const projection = n.exprs.find(x => x.id === key.id);
        if (!projection) return false;
        source.push(projection.expr);
      }
      return hasOrder(nodes, n.input, source);
    }
    default:
      return false;
  }
}
export const groupKeys = (ids: readonly string[]): Expr[] => ids.map(id => ({ kind: 'col', id }));
export const ascending = (expr: Expr): SortKey => ({ expr, desc: false });

/** Forget the algorithm for Q0's tree and relational type checks and the shared dependency edges. */
function logical(n: PhysicalNode): LogicalNode {
  switch (n.op) {
    case 'seqscan':
      return { ...n, op: 'scan' };
    case 'filter':
      return { ...n, op: 'select' };
    case 'nljoin':
      return { ...n, op: 'join' };
    case 'hashjoin':
    case 'mergejoin': {
      const conjuncts: Expr[] = n.keys.map(args => ({ kind: 'cmp', op: '=', args }));
      if (n.residual) conjuncts.push(n.residual);
      return { op: 'join', left: n.left, right: n.right, cond: { kind: 'and', args: conjuncts } };
    }
    case 'hashagg':
    case 'sortagg':
      return { ...n, op: 'aggregate' };
    case 'hashdistinct':
      return { ...n, op: 'distinct' };
    case 'limit':
    case 'sort':
    case 'project':
      return n;
    default:
      throw Error('unknown physical operator');
  }
}
function relational(m: PhysicalModule): LogicalModule {
  return {
    ...m,
    queries: m.queries.map(q => ({
      ...q,
      nodes: Object.fromEntries(Object.entries(q.nodes).map(([id, n]) => [id, logical(n)])),
    })),
  };
}

export function validatePhysical(value: unknown): void {
  const m = value as PhysicalModule;
  const checkLogical: (value: unknown) => void = LogicalIR.validate;
  checkLogical(relational(m));
  for (const q of m.queries) {
    const types = columnTypes(q, m.catalog);
    for (const [id, n] of Object.entries(q.nodes)) {
      const fail = (reason: string) => {
        throw Error(`node ${id}: ${reason}`);
      };
      if (n.op === 'sortagg' && !hasOrder(q.nodes, n.input, groupKeys(n.group)))
        fail('sortagg needs sorted groups');
      if (n.op !== 'hashjoin' && n.op !== 'mergejoin') continue;
      if (!n.keys.length) fail('join needs equality keys');
      if (n.op === 'hashjoin' && !['left', 'right'].includes(n.build)) fail('hashjoin needs a build side');
      for (const [side, index] of [
        ['left', 0],
        ['right', 1],
      ] as const) {
        const keys = n.keys.map(pair => pair[index]);
        if (!keys.every(e => inScope(e, types.get(n[side])!))) fail(`join key outside ${side} input`);
        if (n.op === 'mergejoin' && !hasOrder(q.nodes, n[side], keys))
          fail(`mergejoin needs sorted ${side} input`);
      }
    }
  }
}
function* entities(m: PhysicalModule): Generator<IREntity> {
  for (const [name, table] of Object.entries(m.catalog.tables))
    yield { id: `table/${name}`, kind: 'table', attributes: { ...table } };
  for (const q of m.queries) {
    yield { id: q.name, kind: 'query', attributes: { ordered: q.ordered, output: q.output } };
    for (const [id, n] of Object.entries(q.nodes)) {
      const attributes = Object.fromEntries(
        Object.entries(n).filter(([k]) => !['input', 'left', 'right'].includes(k)),
      );
      yield { id: `${q.name}/${id}`, kind: n.op, attributes };
    }
  }
}
export const PhysicalIR = defineIR<PhysicalModule>({
  id: 'query.physical',
  version: '1',
  description: 'Executable relational operators',
  validate: validatePhysical,
  entities: m => [...entities(m)].map(e => e.id),
});
export const physicalAdapter = defineAdapter<PhysicalModule>({
  id: 'query.physical.adapter',
  version: '1',
  kind: PhysicalIR.id,
  schemaVersion: PhysicalIR.version,
  description: PhysicalIR.description,
  validate: validatePhysical,
  relationKinds: logicalAdapter.relationKinds,
  entities,
  relations: m => logicalAdapter.relations(relational(m)),
  resolve: (m, id) => [...entities(m)].find(e => e.id === id),
  describe: (_, id) => ({ label: id }),
});
