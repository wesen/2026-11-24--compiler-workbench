import {
  bind,
  byParts,
  differentialCheck,
  exact,
  transformation,
  within,
  type Artifact,
  type CorrespondenceEntry,
  type CrossResult,
  type Check,
  type Decider,
} from '../framework/index.js';
import { resultInvariant, type Mode, type QueryApplication } from './contract.js';
import { cardinality } from './cost.js';
import { LogicalIR, logicalAdapter } from './ir.js';
import { physicalChoice } from './planner.js';
import type { Expr, LogicalModule } from './model.js';
import {
  floatSum,
  observesRunning,
  splitJoin,
  type OperatorChoice,
  type PhysicalChoice,
} from './planning.js';
import {
  PhysicalIR,
  physicalAdapter,
  ascending,
  columnTypes,
  groupKeys,
  hasOrder,
  type PhysicalModule,
  type PhysicalNode,
} from './physical.js';

export { floatSum } from './planning.js';

export type Planner = (m: LogicalModule) => PhysicalChoice;
type Planners = Readonly<Record<string, Planner>>;

function fixed(m: LogicalModule, rule: boolean): PhysicalChoice {
  return Object.fromEntries(
    m.queries.map(q => {
      const types = columnTypes(q, m.catalog);
      const choices: Record<string, OperatorChoice> = Object.create(null);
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

/**
 * The planners as deciders of the lowering's parameter (IRWB-142): `bind(planner, lower)` decides the physical
 * operators on the step's actual input and records the decision in the step's report. `cost` reads the cardinality
 * estimates through the run's analysis manager (`needs`, IRWB-140 F1).
 */
const fixedDecider = (name: 'naive' | 'rule'): Decider<LogicalModule, PhysicalChoice> => ({
  id: `query.physical.${name}`,
  version: '1',
  decide: ({ value }) => fixedPlanners[name](value),
});
const costDecider: Decider<LogicalModule, PhysicalChoice, { readonly cardinality: typeof cardinality }> = {
  id: 'query.physical.cost',
  version: '1',
  needs: { cardinality },
  decide: ({ value }, { cardinality }) => physicalChoice(value, cardinality),
};
export const physicalPlanners = {
  naive: fixedDecider('naive'),
  rule: fixedDecider('rule'),
  cost: costDecider,
};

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
    report: { choice },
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

const RUNNING = within('query.result', 'query.sum-running/binary64');

/**
 * `query.lower`: the physical plan of the decided `PhysicalChoice` (its parameter), with enforcer sorts. Its relation
 * depends on the choice (IRWB-142, `claims`): `exact` at the origin, or `within` the running-sum bound when a hash
 * aggregate of the choice sums FLOATs in arrival order. The declared `within` is the weaker of the two.
 */
export const lower = transformation<LogicalModule, PhysicalModule, {}, PhysicalChoice>({
  id: 'query.lower',
  version: '2',
  description: 'Choose physical operators and enforce their input orders',
  from: { ir: LogicalIR, adapter: logicalAdapter },
  to: { ir: PhysicalIR, adapter: physicalAdapter },
  relation: RUNNING,
  claims: ({ before, params }) =>
    invalid(before.value, params) || modeFor(before.value, params) === 'within'
      ? RUNNING
      : exact('query.result', 'origin'),
  eligible: ({ before, params }) => {
    const reason = invalid(before.value, params);
    return reason ? { ok: false, reason } : { ok: true };
  },
  prepare: ({ before, params }) => materialize(before.value, params, `${before.id}.physical`),
  obligations: { ensures: [lowerAgrees] },
});

/** The lowering whose parameter the planner decides on the step's input. */
export const lowerStep = (planner: Decider<LogicalModule, PhysicalChoice, any>) => bind(planner, lower);
