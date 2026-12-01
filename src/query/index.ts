import {
  AnalysisManager,
  type Artifact,
  attemptStep,
  type Certificate,
  choose,
  type Cost,
  createIRArtifact,
  eachPart,
  exactCost,
  orThrow,
  type Parts,
  run,
  runSync,
  sampledCost,
  seededRandom,
  seq,
} from '../framework/index.js';
import { bindQuery } from './bind.js';
import { estimateQuery, planCost } from './cost.js';
import type { Database } from './evaluate.js';
import { execute } from './execute.js';
import { sampleDatabase } from './generate.js';
import { logicalAdapter } from './ir.js';
import { lowerStep, physicalPlanners } from './lower.js';
import type { Catalog, LogicalModule, Query } from './model.js';
import { parseQuery } from './parser.js';
import { REWRITE_PASSES } from './passes.js';
import { PhysicalIR, physicalAdapter, type PhysicalModule, type PhysicalNode } from './physical.js';
import { printLogicalQuery, printPhysicalQuery } from './print.js';
import { joinStep } from './reorder.js';

export interface QueryOptimization {
  readonly origin: Artifact<LogicalModule>;
  readonly physical: Artifact<PhysicalModule>;
  readonly certificate: Certificate;
}
export interface OptimizeOptions {
  /** What `query.strategy` ranks by: the cost model (default), or work counted on the sample database. */
  readonly cost?: 'estimate' | 'work';
  /** One strategy per query (default; `eachPart`), or one for the whole module. */
  readonly choice?: 'query' | 'module';
}
export interface OptimizeAsyncOptions extends Omit<OptimizeOptions, 'cost'> {
  /** As `optimizeQuery`, or `time`: execution time measured on the sample database (a sampled cost). */
  readonly cost?: 'estimate' | 'work' | 'time';
  /** The machine the time is measured on, for the record (default `cpu (this process)`). */
  readonly device?: string;
}

export function compileQuery(source: string): Artifact<LogicalModule> {
  return createIRArtifact(logicalAdapter, 'query', bindQuery(parseQuery(source)));
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

const estimate = exactCost<PhysicalModule>('query.estimate', '1', 'work', ({ value }) =>
  sum(value.queries.map(query => planCost(query, value.catalog).total)),
);

function countedWork(query: Query<PhysicalNode>, catalog: Catalog, db: Database): number {
  let failedWork: number | undefined;
  try {
    return execute(query, catalog, db, work => {
      failedWork = work;
    }).work;
  } catch (error) {
    if (failedWork === undefined) throw error;
    return failedWork;
  }
}

/** The database the measured costs run on, and what it is (IRWB-142: the work cost's provenance). */
function sample(origin: Artifact<LogicalModule>) {
  const db = sampleDatabase(origin.value, seededRandom(1));
  const rows = Object.entries(db)
    .map(([table, rows]) => `${table}=${rows.length}`)
    .join(', ');
  return {
    db,
    provenance: {
      generator: 'query.sample@1 (sampleDatabase)',
      seed: '1',
      rows,
      scale: 'catalog STATS rows',
    },
  };
}

function workCost(origin: Artifact<LogicalModule>): Cost<PhysicalModule> {
  const { db, provenance } = sample(origin);
  return exactCost<PhysicalModule>(
    'query.work',
    '1',
    'work',
    ({ value }) => sum(value.queries.map(query => countedWork(query, value.catalog, db))),
    { provenance },
  );
}

/**
 * Execution time on the work cost's sample database (IRWB-142): one sample is the elapsed time of one execution of
 * every query of the candidate; the framework's session interleaves the candidates in a shuffled order per round
 * and `choose` compares the samples at its looks, as for `gpuTime`.
 */
function timeCost(origin: Artifact<LogicalModule>, device: string): Cost<PhysicalModule> {
  const { db, provenance } = sample(origin);
  const workload = `${provenance.rows}; seed ${provenance.seed}`;
  const protocol =
    'query.time@1: performance.now() around one execution of every query of the candidate on the sample ' +
    "database; one execution per alternative per round, in the session's shuffled order; no warm-up";
  return sampledCost<PhysicalModule>({
    id: 'query.time',
    version: '1',
    unit: 'ms',
    device,
    workload,
    protocol,
    provenance: { device, workload, data: `${provenance.generator}, seed ${provenance.seed}`, protocol },
    key: candidate => candidate.contentHash,
    *sample(candidates, rounds) {
      const samples = candidates.map((): number[] => []);
      for (let r = 0; r < rounds; r++)
        candidates.forEach(({ value }, i) => {
          const start = performance.now();
          for (const query of value.queries) countedWork(query, value.catalog, db);
          samples[i].push(performance.now() - start);
        });
      return samples;
    },
  });
}

/**
 * The queries of a module as independent parts (IRWB-142, `eachPart`): a query's result depends on the catalog and
 * its own plan only, so the module's observation is the product of its queries'. A part is a one-query module with
 * the whole catalog (the cost model and the sample database read it).
 */
export const queryParts: Parts<LogicalModule, PhysicalModule> = {
  id: 'query.per-query',
  version: '1',
  adapter: logicalAdapter,
  split: ({ id, value }) =>
    value.queries.map(query => ({
      name: query.name,
      artifact: createIRArtifact(logicalAdapter, `${id}/${query.name}`, { ...value, queries: [query] }),
    })),
  assemble: (input, results) =>
    createIRArtifact(physicalAdapter, `${input.id}.physical`, {
      ...input.value,
      queries: results.map(({ name, artifact }) => {
        if (artifact.kind !== PhysicalIR.id)
          throw new Error(`query.per-query: query ${name} was not lowered`);
        return (artifact.value as PhysicalModule).queries[0];
      }),
    }),
};

/**
 * The checked optimizer: the rewrites, then `query.strategy`, a choice among the cost-based optimizer (the planned
 * join order, then the cost planner's operators), the binder's join order with the cost planner's operators, and
 * nested loops; per query (`eachPart`) or for the whole module. Every lowering is `bind(planner, lower)`.
 */
function optimizer(cost: Cost<PhysicalModule>, choice: 'query' | 'module' = 'query') {
  const strategy = choose(
    'query.strategy',
    [
      { name: 'optimizer', term: seq(joinStep(), lowerStep(physicalPlanners.cost)) },
      { name: 'syntactic', term: lowerStep(physicalPlanners.cost) },
      { name: 'naive', term: lowerStep(physicalPlanners.naive) },
    ],
    cost,
  );
  return seq(
    ...REWRITE_PASSES.map(pass => attemptStep(pass)),
    choice === 'module' ? strategy : eachPart(queryParts, strategy),
  );
}

export function optimizeQuery(
  origin: Artifact<LogicalModule>,
  options: OptimizeOptions = {},
): QueryOptimization {
  if ((options.cost as string) === 'time') throw new Error('cost time is measured: use optimizeQueryAsync');
  const cost = options.cost === 'work' ? workCost(origin) : estimate;
  const outcome = runSync(optimizer(cost, options.choice), origin, { manager: new AnalysisManager() });
  return { origin, physical: orThrow(outcome).artifact, certificate: outcome.certificate };
}

/** `optimizeQuery` under the asynchronous driver, which a measured (sampled) cost needs. */
export async function optimizeQueryAsync(
  origin: Artifact<LogicalModule>,
  options: OptimizeAsyncOptions = {},
): Promise<QueryOptimization> {
  const cost =
    options.cost === 'time'
      ? timeCost(origin, options.device ?? 'cpu (this process)')
      : options.cost === 'work'
        ? workCost(origin)
        : estimate;
  const outcome = await run(optimizer(cost, options.choice), origin, { manager: new AnalysisManager() });
  return { origin, physical: orThrow(outcome).artifact, certificate: outcome.certificate };
}

export function runQuery(physical: Artifact<PhysicalModule>, query: string, db: Database) {
  const { queries, catalog } = physical.value;
  const plan = queries.find(plan => plan.name === query);
  if (!plan) throw new Error(`Unknown query ${query}`);
  return execute(plan, catalog, db);
}

const costText = (values: readonly number[]) =>
  values.length === 1
    ? String(Math.round(values[0] * 100) / 100)
    : `median ${[...values].sort((a, b) => a - b)[values.length >> 1].toPrecision(3)} of ${values.length}`;

export function explain({ origin, certificate }: QueryOptimization): string {
  function revision(artifact: Artifact, label: string): string {
    let plans: string[];
    if (artifact.kind === PhysicalIR.id) {
      const { queries, catalog } = artifact.value as PhysicalModule;
      plans = queries.map(query => {
        const cost = planCost(query, catalog);
        return `${printPhysicalQuery(query, cost.nodes)}\nestimated work ${cost.total}`;
      });
    } else {
      const { queries, catalog } = artifact.value as LogicalModule;
      plans = queries.map(query => printLogicalQuery(query, estimateQuery(query, catalog)));
    }
    return [`${label} · ${artifact.kind} · ${artifact.revision}`, ...plans].join('\n\n');
  }

  const { result, relation, evidence, steps, choices } = certificate;
  const revisions = [revision(origin, 'Origin')];
  for (const { id, outcome } of steps)
    if (outcome.status === 'accepted' && outcome.result.changed)
      revisions.push(revision(outcome.result.artifact, id));

  const summary = {
    origin: certificate.origin,
    result,
    relation,
    evidence: { verdict: evidence.verdict, strength: evidence.strength, method: evidence.method },
    steps: steps.map(({ id, status, evidence, decided, outcome }) => ({
      id,
      status,
      relation: 'result' in outcome ? outcome.result.relation : undefined,
      evidence,
      decided,
    })),
  };
  const perQuery = steps
    .flatMap(step => step.parts ?? [])
    .map(({ name, certificate: { relation, evidence, choices } }) => {
      const choice = choices?.find(c => c.id === 'query.strategy');
      const costs = choice?.alternatives
        .map(a => `${a.name} ${a.observation ? costText(a.observation.values) : a.status}`)
        .join(', ');
      return `${name}: ${choice?.chosen} (${choice?.reason}) · ${relation?.kind} · ${evidence.verdict}/${evidence.strength} · ${costs}`;
    });
  return [
    ...revisions,
    ...(perQuery.length ? [`Per query (strategy, relation, evidence, costs)\n${perQuery.join('\n')}`] : []),
    `Certificate\n${JSON.stringify(summary, null, 2)}`,
    `Choices\n${JSON.stringify(choices ?? [], null, 2)}`,
  ].join('\n\n');
}
