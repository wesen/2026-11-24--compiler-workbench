/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): an obligation is a `Check` on an application, whatever it is today.
 *
 * Today an `ensures` is one of three things: a function returning `CheckResult`, a differential (an invariant
 * whose evidence is a tally of cases), or a v6 `TransformationDefinition` that the analysis manager verifies and
 * records (an execution with its checks and the correspondence requirement it checked). Here all three are
 * `Check<Application>` and answer `Evidence`:
 *
 *   - `functionCheck(e)`     a `CheckResult` function; its method names its strength (`strengthOfMethod`);
 *   - `differentialCheck(spec, ports)`  a differential run directly; its tally becomes `counts` (unit `case`), and a
 *                             check with no decided case is `unknown`, not a failure;
 *   - `contractCheck(def)`   the manager verifies the contract on this application's ports and THIS step's
 *                             correspondence, with its commit deferred: the prepared execution is handed to
 *                             `ctx.publication`, which the runner commits at its one publication point (F33) and
 *                             rolls back on any other exit. So the manager records what it records today.
 *
 * The manager's records are kept by the publication handle in the context, not by the evidence: evidence is data
 * that combinators copy, and a commit handle inside it would be duplicated by `all`.
 *
 * IRWB-084 (IRWB-083 lane 1A): the runner (passes/transformation.ts) discharges its obligations through the same
 * two step functions the checks are made of, `contractSteps` and `functionSteps`, which also return the raw values
 * the runner reports today (the prepared execution, the `CheckResult`, the manager's error). So a contract is
 * verified, restricted to its ports and found again on rejection in one place.
 */
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import {
  differentialSpec,
  runDifferential,
  runDifferentialAsync,
  type DifferentialEvidence,
  type DifferentialInvariant,
  type DifferentialSpec,
} from '../contracts/differential.js';
import type {
  CheckEvidence,
  CheckResult,
  IRType,
  PortValues,
  Ports,
  PreparedTransformation,
  TransformationDefinition,
} from '../contracts/types.js';
import { drive, wait, type Steps } from '../core/steps.js';
import type { Artifact } from '../core/types.js';
import type { EntityCorrespondence } from '../ir/index.js';
import { discardEvidence, semanticCorrespondence } from '../passes/define-pass.js';
import type {
  ApplicationInputs,
  ContractPorts,
  CrossTransformation,
  Ensures,
  EnsuresCheck,
  Transformation,
} from '../passes/transformation.js';
import type { Relation } from '../relation.js';
import {
  all,
  strengthOfMethod,
  verdictOf,
  type Check,
  type Evidence,
  type Strength,
  type Verdict,
} from './evidence.js';

/** Records a check made that become visible only when the candidate is published (a v6 contract's execution). */
export class Publication {
  private readonly held: PreparedTransformation[] = [];
  hold(prepared: PreparedTransformation): void {
    this.held.push(prepared);
  }
  get size(): number {
    return this.held.length;
  }
  /** The prepared executions held, in the order they were verified. */
  get prepared(): readonly PreparedTransformation[] {
    return this.held;
  }
  commit(): void {
    for (const p of this.held) if (p.execution.status !== 'accepted') p.commit();
  }
  rollback(reason: string): void {
    for (const p of this.held) discardEvidence(p, reason);
  }
}

/** What an obligation is checked on: one step's application, or (for a spanning check) the whole chain's. */
export interface Application<In = unknown, Out = unknown> {
  /** The step (or chain) whose candidate this is. */
  readonly step: string;
  readonly before: Artifact<In>;
  readonly candidate: Artifact<Out>;
  /** The chain's origin: what a `within` relation is anchored at. */
  readonly origin: Artifact<unknown>;
  readonly relation: Relation;
  /** Today's spelling of the relation, for the existing `EnsuresCheck` functions. */
  readonly spelling: 'exact' | 'tolerance';
  /** The step's own correspondence (for a chain: composed when first read). */
  readonly correspondence: EntityCorrespondence;
  readonly params: unknown;
  /** The values today's checks read from the application's bag (`origin`, a tolerance rule, ...). */
  readonly inputs: ApplicationInputs;
  /** The analyses the step declared as `needs`, on `before` (IRWB-075-A asked for them; no WeakMap needed). */
  readonly facts: Readonly<Record<string, unknown>>;
  readonly manager?: AnalysisManager;
  /** Whether `before` and `candidate` are of different IRs (a contract's ports are then restricted to theirs). */
  readonly cross: boolean;
  /** The ports of a v6 contract on this application: the step's own `bind`, or `input` / `output`. */
  readonly ports: () => ContractPorts;
  readonly publication: Publication;
  /** For a check spanning a chain: the correspondences of the steps it spans, in order (each step's own). */
  readonly chain?: readonly EntityCorrespondence[];
}

type AnyTransformation = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;

const counted = (e: DifferentialEvidence | undefined) =>
  e && typeof e.agree === 'number'
    ? { counts: { unit: 'case', holds: e.agree, fails: e.disagree, unknown: e.inconclusive } }
    : {};

/** Today's `CheckResult` as evidence: its verdict by `verdictOf` (`ok` holds; an inconclusive tally is unknown). */
export function fromCheckResult(claim: string, r: CheckResult, strength?: Strength): Evidence {
  const ev = r.evidence as
    | (Partial<DifferentialEvidence> & { problems?: readonly unknown[]; method?: string })
    | undefined;
  const verdict: Verdict = verdictOf(r);
  const witness = verdict === 'fails' ? (ev?.problems?.[0] ?? ev?.counterexamples?.[0]) : undefined;
  return {
    claim,
    verdict,
    strength: strength ?? strengthOfMethod(ev?.method),
    method: ev?.method ?? 'function',
    premises: [],
    ...counted(ev as DifferentialEvidence | undefined),
    ...(witness !== undefined ? { witness } : {}),
    ...(r.reason !== undefined && verdict !== 'holds' ? { reason: r.reason } : {}),
    ...(r.evidence !== undefined ? { detail: r.evidence } : {}),
  };
}

/**
 * A tally of a differential as evidence for `claim`: the tally is evidence already (IRWB-084, differential.ts
 * `tally`), so this keeps its verdict, strength, counts and witness, and its reason when it did not hold.
 */
export function fromDifferential(claim: string, e: DifferentialEvidence): Evidence {
  return {
    claim,
    verdict: e.verdict,
    strength: e.strength,
    method: e.method,
    premises: e.premises,
    ...(e.counts ? { counts: e.counts } : {}),
    ...(e.witness !== undefined ? { witness: e.witness } : {}),
    ...(e.verdict !== 'holds' && e.reason !== undefined ? { reason: e.reason } : {}),
    detail: e,
  };
}

/**
 * An `ensures` function on an application, as steps: its `CheckResult` (what the runner reports today), and that
 * result as evidence. A function that answers nothing is a result `{ ok: false }`.
 */
export function* functionSteps<S, P, Out>(
  e: EnsuresCheck<S, P, Out>,
  app: Application<S, Out>,
  strength?: Strength,
): Steps<{ readonly result: CheckResult; readonly evidence: Evidence }> {
  const result: CheckResult = (yield* wait(
    e.check({
      before: app.before,
      candidate: app.candidate,
      relation: app.spelling,
      params: app.params as P,
      inputs: app.inputs,
    }),
  )) ?? { ok: false };
  return { result, evidence: fromCheckResult(e.id, result, strength) };
}

/** An `ensures` function as a check. */
export function functionCheck<S = any, P = any, Out = any>(
  e: EnsuresCheck<S, P, Out>,
  strength?: Strength,
): Check<Application<S, Out>> {
  return {
    id: e.id,
    version: '1',
    run: app =>
      drive(
        (function* (): Steps<Evidence> {
          return (yield* functionSteps(e, app, strength)).evidence;
        })(),
      ),
  };
}

/** A differential run directly on ports bound from the application (no manager record: see `contractCheck`). */
export function differentialCheck<P extends Ports, Case, O>(
  spec: DifferentialSpec<P, Case, O> | DifferentialInvariant<P>,
  ports: (app: Application<any, any>) => PortValues<P>,
): Check<Application<any, any>> {
  const s = 'cases' in spec ? spec : differentialSpec(spec);
  return {
    id: s.id,
    version: s.version,
    run: app =>
      drive(
        (function* (): Steps<Evidence> {
          const inputs = ports(app);
          const tally = yield* wait(s.decide ? runDifferentialAsync(s, inputs) : runDifferential(s, inputs));
          return fromDifferential(s.id, tally);
        })(),
      ),
  };
}

/** A check recorded by the manager, as evidence (its assurance names its strength). */
function fromCheckEvidence(c: CheckEvidence): Evidence {
  const status = (c.evidence as { status?: string } | undefined)?.status;
  const verdict: Verdict = c.ok ? 'holds' : status === 'inconclusive' ? 'unknown' : 'fails';
  return {
    claim: c.definition.id,
    verdict,
    strength: strengthOfMethod(c.assurance),
    method: `${c.phase}:${c.assurance}`,
    premises: [],
    ...counted(c.evidence as DifferentialEvidence | undefined),
    ...(verdict !== 'holds' ? { reason: c.reason } : {}),
    detail: c.evidence,
  };
}

// the invocation ids of the contracts verified here, numbered per manager (so two runs on fresh managers record
// equal executions): the id is how a rejected execution is found again in the manager's snapshot
const invocations = new WeakMap<AnalysisManager, number>();
const declaredEntities = (type: unknown, artifact: unknown): readonly string[] | undefined =>
  (type as IRType<unknown> | undefined)?.entities?.((artifact as Artifact).value);

/** The contract's one counted condition (a differential's cases) is the contract's decided share. */
const countedShare = (parts: readonly Evidence[]) => {
  const counted = parts.filter(p => p.counts);
  return counted.length === 1 ? { counts: counted[0].counts! } : {};
};

/** What verifying a contract on an application gave: its evidence, and the raw values the runner reports. */
export interface ContractRun {
  readonly evidence: Evidence;
  /** The prepared execution, held by `app.publication`; absent when the contract was rejected. */
  readonly prepared?: PreparedTransformation;
  /** The manager's own error when the contract was rejected (a `ContractError` with its code). */
  readonly error?: unknown;
}

/**
 * A v6 contract on an application, as steps. The manager verifies it on the application's ports with the step's
 * correspondence (restricted to each port's declared entities across IRs), commit deferred; the prepared execution
 * is held by `app.publication`, which the runner commits at its one publication point and rolls back on any other
 * exit. A rejection leaves the manager's `rejected` execution, as today; its checks become the evidence, and the
 * manager's error is returned beside it. A fault before verification began (no execution was recorded) is thrown.
 */
export function* contractSteps(
  def: TransformationDefinition<any, any>,
  app: Application<any, any>,
  options: {
    readonly correspondence?: (app: Application<any, any>) => EntityCorrespondence;
    readonly bind?: (app: Application<any, any>) => ContractPorts;
  } = {},
): Steps<ContractRun> {
  const manager = app.manager;
  if (!manager) throw new Error(`Contract ${def.id} needs an analysis manager`);
  const bound = options.bind?.(app) ?? app.ports();
  const c = options.correspondence?.(app) ?? app.correspondence;
  const required = def.correspondence.length
    ? def.correspondence.map(req =>
        semanticCorrespondence(
          c,
          req.id,
          req.relation,
          app.cross
            ? {
                source: declaredEntities(def.inputs[req.from], bound.inputs[req.from]),
                target: declaredEntities(def.outputs[req.to], bound.outputs[req.to]),
              }
            : undefined,
        ),
      )
    : [semanticCorrespondence(c)];
  const n = (invocations.get(manager) ?? 0) + 1;
  invocations.set(manager, n);
  const invocationId = `check:${def.id}:${n}`;
  let prepared: PreparedTransformation;
  try {
    prepared = yield* manager.verifyTransformationSteps(
      bound.inputs as never,
      bound.outputs as never,
      def,
      required,
      { deferCommit: true, invocationId },
    );
  } catch (error) {
    const execution = manager.snapshot().executions.find(x => x.invocationId === invocationId);
    if (!execution) throw error; // a fault before verification began
    const parts = execution.checks.map(fromCheckEvidence);
    const e = all(def.id, ...parts);
    return {
      evidence: {
        ...e,
        ...countedShare(parts),
        method: 'contract',
        // a check that threw before recording itself still rejects the contract
        ...(e.verdict === 'holds' ? { verdict: 'fails' as const, strength: 'sampled' as const } : {}),
        reason: e.reason ?? (error as Error).message,
        detail: { execution: execution.id, status: execution.status },
      },
      error,
    };
  }
  app.publication.hold(prepared);
  const parts = prepared.execution.checks.map(fromCheckEvidence);
  return {
    evidence: {
      ...all(def.id, ...parts),
      ...countedShare(parts),
      method: 'contract',
      detail: { execution: prepared.execution.id, status: prepared.execution.status },
    },
    prepared,
  };
}

/**
 * A v6 contract as a check (`contractSteps`). `correspondence` overrides the application's (a spanning check that
 * has a cheaper equal one), and `bind` its ports.
 */
export function contractCheck(
  def: TransformationDefinition<any, any>,
  options: {
    readonly correspondence?: (app: Application<any, any>) => EntityCorrespondence;
    /** The contract's ports; absent, the application's (`app.ports`). */
    readonly bind?: (app: Application<any, any>) => ContractPorts;
  } = {},
): Check<Application<any, any>> {
  return {
    id: def.id,
    version: def.version,
    run: app =>
      drive(
        (function* (): Steps<Evidence> {
          return (yield* contractSteps(def, app, options)).evidence;
        })(),
      ),
  };
}

const isContract = (e: Ensures<any, any, any>): e is TransformationDefinition<any, any> =>
  (e as { category?: string }).category === 'transformation';

/** One `ensures` of a transformation as a check: a v6 contract, or a function. */
export function fromEnsures(_t: AnyTransformation, e: Ensures<any, any, any>): Check<Application<any, any>> {
  return isContract(e) ? contractCheck(e) : functionCheck(e);
}
