import {
  byParts,
  differentialCheck,
  exact,
  step,
  transformation,
  within,
  type Artifact,
  type CorrespondenceEntry,
  type CrossResult,
  type Check,
} from '../framework/index.js';
import { resultInvariant, type Mode, type QueryApplication } from './contract.js';
import { boundedColumns } from './evaluate.js';
import { LogicalIR, logicalAdapter } from './ir.js';
import { physicalChoice } from './planner.js';
import type { Catalog, Expr, LogicalModule, LogicalNode, Query } from './model.js';
import {
  PhysicalIR,
  physicalAdapter,
  ascending,
  columnTypes,
  exprType,
  groupKeys,
  hasOrder,
  inScope,
  type JoinKeys,
  type PhysicalModule,
  type PhysicalNode,
} from './physical.js';

type Choice =
  | { readonly op: 'nljoin' | 'mergejoin' | 'sortagg' | 'hashagg' }
  | { readonly op: 'hashjoin'; readonly build: 'left' | 'right' };
export type PhysicalChoice = Readonly<Record<string, Readonly<Record<string, Choice>>>>;
export type Planner = (m: LogicalModule) => PhysicalChoice;
type Planners = Readonly<Record<string, Planner>>;
type Types = ReturnType<typeof columnTypes>;
type Join = Extract<LogicalNode, { op: 'join' }>;

function conjuncts(e: Expr): Expr[] {
  return e.kind === 'and' ? e.args.flatMap(conjuncts) : [e];
}
export function splitJoin(n: Join, types: Types): { keys: JoinKeys; residual?: Expr } {
  const keys: [Expr, Expr][] = [],
    rest: Expr[] = [];
  const left = types.get(n.left)!,
    right = types.get(n.right)!;
  for (const e of conjuncts(n.cond)) {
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

function fixed(m: LogicalModule, rule: boolean): PhysicalChoice {
  return Object.fromEntries(
    m.queries.map(q => {
      const types = columnTypes(q, m.catalog);
      const choices: Record<string, Choice> = Object.create(null);
      for (const [id, n] of Object.entries(q.nodes)) {
        if (n.op === 'join')
          choices[id] =
            rule && splitJoin(n, types).keys.length ? { op: 'hashjoin', build: 'right' } : { op: 'nljoin' };
        if (n.op === 'aggregate')
          choices[id] = {
            op: rule && (!floatSum(n, types) || observesRunning(q, m.catalog, types)) ? 'hashagg' : 'sortagg',
          };
      }
      return [q.name, choices];
    }),
  );
}
export const fixedPlanners: Planners = { naive: m => fixed(m, false), rule: m => fixed(m, true) };
/** The fixed planners and `cost`, the operators by the cost table (IRWB-135, `planner.ts`). */
export const planners: Planners = { ...fixedPlanners, cost: m => physicalChoice(m) };
const defaultPlanners = planners;

function invalid(m: LogicalModule, choice: PhysicalChoice): string | undefined {
  if (!choice || typeof choice !== 'object') return 'missing physical choice';
  for (const name of Object.keys(choice))
    if (!m.queries.some(q => q.name === name)) return `unknown query ${name}`;
  for (const q of m.queries) {
    const c = Object.hasOwn(choice, q.name) ? choice[q.name] : undefined;
    if (!c || typeof c !== 'object') return `missing choices for ${q.name}`;
    const types = columnTypes(q, m.catalog);
    for (const [id, n] of Object.entries(q.nodes)) {
      if (n.op !== 'aggregate' && n.op !== 'join') continue;
      const item = Object.hasOwn(c, id) ? c[id] : undefined;
      const site = `${q.name}/${id}`;
      if (!item) return `missing operator for ${site}`;
      if (
        n.op === 'aggregate'
          ? !['hashagg', 'sortagg'].includes(item.op)
          : !['nljoin', 'hashjoin', 'mergejoin'].includes(item.op)
      )
        return `invalid operator for ${site}`;
      if (item.op === 'hashjoin' ? !['left', 'right'].includes(item.build) : 'build' in item)
        return `invalid build side for ${site}`;
      if (n.op === 'join' && item.op !== 'nljoin' && !splitJoin(n, types).keys.length)
        return `no eligible equality key for ${site}`;
    }
    for (const id of Object.keys(c))
      if (!['aggregate', 'join'].includes(q.nodes[id]?.op)) return `unexpected choice for ${q.name}/${id}`;
  }
}
function modeFor(m: LogicalModule, choice: PhysicalChoice): Mode {
  return m.queries.some(q => {
    const types = columnTypes(q, m.catalog);
    return Object.entries(q.nodes).some(
      ([id, n]) => n.op === 'aggregate' && choice[q.name]?.[id]?.op === 'hashagg' && floatSum(n, types),
    );
  })
    ? 'within'
    : 'exact';
}

export function materialize(
  m: LogicalModule,
  choice: PhysicalChoice,
  planner: string,
  outputId: string,
): CrossResult<PhysicalModule> {
  const correspondence: CorrespondenceEntry[] = [];
  const queries = m.queries.map(q => {
    const types = columnTypes(q, m.catalog);
    const nodes: Record<string, PhysicalNode> = Object.create(null);
    function enforce(parent: string, input: string, keys: readonly Expr[]) {
      if (hasOrder(nodes, input, keys)) return input;
      let id = `${parent}.sort.${input}`;
      while (Object.hasOwn(q.nodes, id) || Object.hasOwn(nodes, id)) id += '.';
      nodes[id] = { op: 'sort', input, keys: keys.map(ascending), enforcer: true };
      correspondence.push({ from: [], to: [`${q.name}/${id}`], relation: 'enforces' });
      return id;
    }
    function visit(id: string): void {
      const n = q.nodes[id];
      if ('input' in n) visit(n.input);
      if ('left' in n) {
        visit(n.left);
        visit(n.right);
      }
      const c = choice[q.name][id];
      switch (n.op) {
        case 'scan':
          nodes[id] = { ...n, op: 'seqscan' };
          break;
        case 'select':
          nodes[id] = { ...n, op: 'filter' };
          break;
        case 'distinct':
          nodes[id] = { ...n, op: 'hashdistinct' };
          break;
        case 'join': {
          if (c.op === 'nljoin') {
            nodes[id] = { ...n, op: 'nljoin' };
            break;
          }
          const { keys, residual } = splitJoin(n, types);
          const terms = { keys, ...(residual ? { residual } : {}) };
          if (c.op === 'hashjoin') nodes[id] = { ...terms, ...c, left: n.left, right: n.right };
          else
            nodes[id] = {
              ...terms,
              op: 'mergejoin',
              left: enforce(
                id,
                n.left,
                keys.map(k => k[0]),
              ),
              right: enforce(
                id,
                n.right,
                keys.map(k => k[1]),
              ),
            };
          break;
        }
        case 'aggregate':
          nodes[id] =
            c.op === 'sortagg'
              ? { ...n, op: 'sortagg', input: enforce(id, n.input, groupKeys(n.group)) }
              : { ...n, op: 'hashagg' };
          break;
        default:
          nodes[id] = n;
      }
      const entity = `${q.name}/${id}`;
      correspondence.push({ from: [entity], to: [entity], relation: 'implements' });
    }
    visit(q.root);
    return { ...q, nodes };
  });
  return {
    output: { ...m, queries },
    outputId,
    correspondence,
    edits: correspondence.length,
    report: { decision: `query.lower.${planner}`, choice },
  };
}

// A module can mix exact queries with queries using arrival-order sums. Running the exact queries
// under their own stronger check also avoids asking for bounds on an exact HAVING.
const lowerAgrees: Check<QueryApplication> = byParts(
  'query.result',
  app => (app.origin.value as LogicalModule).queries.map(q => q.name),
  {
    id: 'query.lower.result',
    version: '1',
    run: ([app, name]) => {
      const candidate = app.candidate as Artifact<PhysicalModule>;
      const q = candidate.value.queries.find(q => q.name === name)!;
      const types = columnTypes(q, candidate.value.catalog);
      const running =
        app.relation.kind === 'within' &&
        Object.values(q.nodes).some(n => n.op === 'hashagg' && floatSum(n, types));
      return differentialCheck(
        resultInvariant({ query: name, mode: running ? 'within' : 'exact' }),
        (ctx: QueryApplication) => ({
          baseline: ctx.origin as Artifact<LogicalModule>,
          subject: ctx.candidate as Artifact<PhysicalModule>,
        }),
      ).run(app);
    },
  },
  'query',
);

export function lower(mode: Mode, planners: Planners = defaultPlanners) {
  return transformation<LogicalModule, PhysicalModule, {}, { planner: string }>({
    id: 'query.lower',
    version: '1',
    description: 'Choose physical operators and enforce their input orders',
    from: { ir: LogicalIR, adapter: logicalAdapter },
    to: { ir: PhysicalIR, adapter: physicalAdapter },
    relation:
      mode === 'within'
        ? within('query.result', 'query.sum-running/binary64')
        : exact('query.result', 'origin'),
    eligible: ({ before, params }) => {
      if (!params || !Object.hasOwn(planners, params.planner))
        return { ok: false, reason: 'unknown physical planner' };
      const choice = planners[params.planner](before.value);
      const reason =
        invalid(before.value, choice) ??
        (modeFor(before.value, choice) !== mode
          ? 'planner choice requires a different result relation'
          : undefined);
      return reason ? { ok: false, reason } : { ok: true };
    },
    prepare: ({ before, params }) =>
      materialize(
        before.value,
        planners[params.planner](before.value),
        params.planner,
        `${before.id}.physical`,
      ),
    obligations: { ensures: [lowerAgrees] },
  });
}

/** Construct a step for this input. The pass recomputes and validates the named deterministic choice on application. */
export function lowerStep(m: LogicalModule, planner: string, planners: Planners = defaultPlanners) {
  const plan = Object.hasOwn(planners, planner) ? planners[planner](m) : undefined;
  const mode = plan && !invalid(m, plan) ? modeFor(m, plan) : 'exact';
  return step(lower(mode, planners), { params: { planner } });
}
