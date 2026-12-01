import {
  AnalysisManager,
  type Artifact,
  attemptStep,
  bind,
  type Certificate,
  choose,
  createIRArtifact,
  type Decider,
  exactCost,
  orThrow,
  runSync,
  seededRandom,
  seq,
} from '../framework/index.js';
import { bindQuery } from './bind.js';
import { cardinality, estimateQuery, planCost } from './cost.js';
import type { Database } from './evaluate.js';
import { execute } from './execute.js';
import { sampleDatabase } from './generate.js';
import { logicalAdapter } from './ir.js';
import { lowerStep, planners } from './lower.js';
import type { PhysicalChoice } from './planning.js';
import type { Catalog, LogicalModule, Query } from './model.js';
import { parseQuery } from './parser.js';
import { REWRITE_PASSES } from './passes.js';
import { PhysicalIR, type PhysicalModule, type PhysicalNode } from './physical.js';
import { physicalChoice } from './planner.js';
import { printLogicalQuery, printPhysicalQuery } from './print.js';
import { joinStep } from './reorder.js';

export interface QueryOptimization {
  readonly origin: Artifact<LogicalModule>;
  readonly physical: Artifact<PhysicalModule>;
  readonly certificate: Certificate;
}

export function compileQuery(source: string): Artifact<LogicalModule> {
  return createIRArtifact(logicalAdapter, 'query', bindQuery(parseQuery(source)));
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

const estimate = exactCost<PhysicalModule>('query.estimate', '1', 'work', ({ value }) =>
  sum(value.queries.map(query => planCost(query, value.catalog).total)),
);

/**
 * The physical operators by the cost table, as a decider of the lowering: it reads the cardinality estimates of
 * the module it is given through the run's analysis manager (`needs`).
 */
const costPlanner: Decider<LogicalModule, PhysicalChoice, { readonly cardinality: typeof cardinality }> = {
  id: 'query.physical.cost',
  version: '1',
  needs: { cardinality },
  decide: ({ value }, { cardinality }) => physicalChoice(value, cardinality),
};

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

export function optimizeQuery(
  origin: Artifact<LogicalModule>,
  options: { readonly cost?: 'estimate' | 'work' } = {},
): QueryOptimization {
  let database: Database | undefined;
  const cost =
    options.cost === 'work'
      ? exactCost<PhysicalModule>('query.work', '1', 'work', ({ value }) => {
          const sample = (database ??= sampleDatabase(origin.value, seededRandom(1)));
          return sum(value.queries.map(query => countedWork(query, value.catalog, sample)));
        })
      : estimate;

  // The lowering of the reordered module is a decided step (IRWB-140, census W3): the cost planner decides the
  // physical operators on the actual reordered artifact, and that choice decides the lowering's relation as well as
  // its parameter (`within` when a hash aggregate sums FLOATs in arrival order), so the body builds the step.
  const lowerOrdered = bind(costPlanner, (choice, input) =>
    lowerStep(input.value, 'cost', { ...planners, cost: () => choice }),
  );

  const strategy = choose(
    'query.strategy',
    {
      id: 'query.strategies',
      version: '1',
      alternatives: ({ value }) => [
        { name: 'optimizer', term: seq(joinStep(), lowerOrdered) },
        { name: 'syntactic', term: lowerStep(value, 'cost') },
        { name: 'naive', term: lowerStep(value, 'naive') },
      ],
    },
    cost,
  );

  const outcome = runSync(seq(...REWRITE_PASSES.map(pass => attemptStep(pass)), strategy), origin, {
    manager: new AnalysisManager(),
  });
  return { origin, physical: orThrow(outcome).artifact, certificate: outcome.certificate };
}

export function runQuery(physical: Artifact<PhysicalModule>, query: string, db: Database) {
  const { queries, catalog } = physical.value;
  const plan = queries.find(plan => plan.name === query);
  if (!plan) throw new Error(`Unknown query ${query}`);
  return execute(plan, catalog, db);
}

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
  return [
    ...revisions,
    `Certificate\n${JSON.stringify(summary, null, 2)}`,
    `Choices\n${JSON.stringify(choices ?? [], null, 2)}`,
  ].join('\n\n');
}
