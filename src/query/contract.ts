/**
 * IRWB-130 (Q1 lane Q-B): the checks of a Q1 step (guide IRWB-123 sections 3.4, 3.5, 3.7). Every Q1 step claims
 * `exact` (or, for arrival-order float sums, `within`) on the observation `query.result` anchored at the origin; the
 * checks decide that claim:
 *
 *   - `resultInvariant(options)`: the differential: generated databases (from the origin's catalog and constants),
 *     the origin evaluated and the candidate run on each, observations compared with `sameOutcomes`. Cases and the
 *     origin's outcomes are computed once per origin revision; a candidate query's verdicts are replayed while its
 *     fingerprint is unchanged.
 *   - `resultAgrees`: the differential of every query as a check on an application (`within` when the application's
 *     relation is `within`, else `exact`); `resultAgreesByQuery` the same per query, with counts in unit `query`.
 *   - `resultKept`: per query, the normal form first and the differential only where it answers `unknown`
 *     (`firstDecided`): the obligation of every logical rewrite.
 */
import {
  byParts,
  defineType,
  validateArtifact,
  differential,
  differentialCheck,
  fingerprint,
  firstDecided,
  type Artifact,
  type Check,
  type DifferentialInvariant,
} from '../framework/index.js';
import { boundedColumns, type Database } from './evaluate.js';
import { databases } from './generate.js';
import { PhysicalIR, type PhysicalModule } from './physical.js';
import { LogicalIR } from './ir.js';
import type { LogicalModule } from './model.js';
import { spjNormalFormOf, queryNames, type QueryApplication } from './normal-form.js';
import { observeAll, sameOutcomes, type Outcome, type Within } from './observe.js';

export type { QueryApplication } from './normal-form.js';
export type Mode = 'exact' | 'within';
export interface ResultOptions {
  /** One query, or (absent) every query of the module. */
  readonly query?: string;
  readonly mode?: Mode;
  readonly count?: number;
  readonly seed?: number;
}

type QuerySubject = Artifact<LogicalModule | PhysicalModule>;
const subject = defineType<QuerySubject>({
  id: 'query.subject',
  version: '1',
  description: 'A logical or physical query artifact',
  validate(value): asserts value is QuerySubject {
    if ((value as QuerySubject)?.kind === PhysicalIR.id) validateArtifact(PhysicalIR, value);
    else validateArtifact(LogicalIR, value);
  },
});
const ports = { baseline: LogicalIR, subject } as const;
type Ports = typeof ports;

const queryOf = (m: LogicalModule, name: string) => {
  const q = m.queries.find(x => x.name === name);
  if (!q) throw new Error(`no query ${name}`);
  return q;
};
/** A subject's fingerprint for the verdict memo: its IR kind and the plan the observed queries read. */
const SUBJECT_KEYS = new WeakMap<object, Map<string, string>>();
function subjectKey(subject: Artifact<unknown>, query: string | undefined): string {
  if (query === undefined) return `${subject.kind}:${subject.revision}`;
  const value = subject.value as LogicalModule;
  let keys = SUBJECT_KEYS.get(value);
  if (!keys) SUBJECT_KEYS.set(value, (keys = new Map()));
  let key = keys.get(query);
  if (key === undefined)
    keys.set(query, (key = `${subject.kind}:${fingerprint([value.catalog, queryOf(value, query)])}`));
  return key;
}

const INVARIANTS = new Map<string, DifferentialInvariant<Ports>>();
/** The differential of `query.result` (memoized by its options). Count 100 and seed 1 by default (guide 3.7). */
export function resultInvariant(options: ResultOptions = {}): DifferentialInvariant<Ports> {
  const { query, mode = 'exact', count = 100, seed = 1 } = options;
  const memo = JSON.stringify([query ?? null, mode, count, seed]);
  const known = INVARIANTS.get(memo);
  if (known) return known;
  const within = (origin: Artifact<LogicalModule>, side: 'baseline' | 'subject'): Within | undefined =>
    mode === 'within'
      ? {
          columns: name => boundedColumns(queryOf(origin.value, name), origin.value.catalog),
          reference: side === 'baseline',
        }
      : undefined;
  const invariant = differential<Ports, Database, readonly Outcome[]>({
    id: 'query.result',
    version: '1',
    description: `${query ?? 'every query'} observes the same result on generated databases (${mode})`,
    inputs: ports,
    baseline: 'baseline',
    subject: 'subject',
    count,
    seed,
    cases: ({ baseline }, random, n) => databases(baseline.value, random, n),
    run: (side, artifact, db, { baseline }) =>
      observeAll(
        artifact,
        db,
        within(baseline, side),
        query === undefined ? baseline.value.queries.map(q => q.name) : [query],
      ),
    compare: (a, b) => sameOutcomes(a, b),
    // only the reference side computes `pairable` (observe.ts): a candidate cannot make its own case inconclusive
    inconclusive: outcomes => outcomes.some(o => o.kind === 'rows' && o.floats?.pairable === false),
    baselineKey: ({ baseline }) => `${baseline.kind}:${baseline.revision}:${query ?? '*'}:${mode}`,
    caseInputsKey: ({ baseline }) => baseline.revision,
    subjectKey: subject => subjectKey(subject, query),
    describeCase: db => db,
  });
  INVARIANTS.set(memo, invariant);
  return invariant;
}

const modeOf = (app: QueryApplication): Mode => (app.relation.kind === 'within' ? 'within' : 'exact');
const AGREES = new Map<string, Check<QueryApplication>>();
function agrees(query: string | undefined, mode: Mode): Check<QueryApplication> {
  const memo = JSON.stringify([query ?? null, mode]);
  let check = AGREES.get(memo);
  if (!check)
    AGREES.set(
      memo,
      (check = differentialCheck<Ports, QueryApplication>(
        resultInvariant({ query, mode }),
        app => ({
          baseline: app.origin as Artifact<LogicalModule>,
          subject: app.candidate as QuerySubject,
        }),
        { claim: query === undefined ? 'query.result' : `query.result/${query}` },
      )),
    );
  return check;
}

/** The candidate observes the origin's result on generated databases, every query at once. */
export const resultAgrees: Check<QueryApplication> = {
  id: 'query.result',
  version: '1',
  run: app => agrees(undefined, modeOf(app)).run(app),
};

const originQueries = (app: QueryApplication) => (app.origin.value as LogicalModule).queries.map(q => q.name);

/** `resultAgrees`, one differential per query of the origin, conjoined with the counts in unit `query`. */
export const resultAgreesByQuery: Check<QueryApplication> = byParts(
  'query.result',
  originQueries,
  { id: 'query.result.differential', version: '1', run: ([app, q]) => agrees(q, modeOf(app)).run(app) },
  'query',
);

/**
 * The obligation of a logical rewrite: per query, the normal form (holds/proved, or unknown), then the differential
 * where the normal form did not decide; conjoined over the queries of both sides with counts in unit `query`.
 */
export const resultKept: Check<QueryApplication> = byParts(
  'query.result',
  queryNames,
  {
    id: 'query.result.kept',
    version: '1',
    run: ([app, q]) => firstDecided(`query.result/${q}`, spjNormalFormOf(q), agrees(q, modeOf(app))).run(app),
  },
  'query',
);
