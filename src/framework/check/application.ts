/** Check an application and hold its contract records until the runner publishes it. */
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import type { DifferentialEvidence } from '../contracts/differential.js';
import type {
  CheckEvidence,
  CheckResult,
  IRType,
  PreparedTransformation,
  TransformationDefinition,
} from '../contracts/types.js';
import { drive, wait, type Steps } from '../core/steps.js';
import type { Artifact } from '../core/types.js';
import type { EntityCorrespondence } from '../ir/index.js';
import { correspondenceFailure, type Coverage } from '../ir/correspondence.js';
import { discardEvidence, semanticCorrespondence } from '../passes/define-pass.js';
import type {
  ApplicationInputs,
  ContractPorts,
  EnsuresCheck,
  EnsuresContext,
} from '../passes/transformation.js';
import type { Relation } from '../relation.js';
import { all, strengthOfMethod, type Check, type Evidence, type Verdict } from './evidence.js';

/** Records a check made that become visible only when the candidate is published (a v6 contract's execution). */
export class Publication {
  private readonly held: PreparedTransformation[] = [];
  private rolledBack?: string;
  hold(prepared: PreparedTransformation): void {
    if (this.rolledBack !== undefined) discardEvidence(prepared, this.rolledBack);
    else this.held.push(prepared);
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
    if (this.rolledBack !== undefined) return;
    this.rolledBack = reason;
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
  readonly ports: (contract?: TransformationDefinition<any, any>) => ContractPorts;
  readonly publication: Publication;
  /** For a check spanning a chain: the correspondences of the steps it spans, in order (each step's own). */
  readonly chain?: readonly EntityCorrespondence[];
}

const counted = (e: DifferentialEvidence | undefined) =>
  e && typeof e.agree === 'number'
    ? { counts: { unit: 'case', holds: e.agree, fails: e.disagree, unknown: e.inconclusive } }
    : {};

/** Normalize a hand-written callback answer before it enters an application record. */
export function evidenceOf(claim: string, answer: CheckResult | Evidence | undefined): Evidence {
  if (answer && 'strength' in answer) return { ...answer, claim: answer.claim ?? claim };
  const r = answer ?? { ok: false };
  const ev = r.evidence as
    | (Partial<DifferentialEvidence> & { problems?: readonly unknown[]; method?: string })
    | undefined;
  const verdict: Verdict = r.ok ? 'holds' : ev?.status === 'inconclusive' ? 'unknown' : 'fails';
  const witness = verdict === 'fails' ? (ev?.problems?.[0] ?? ev?.counterexamples?.[0]) : undefined;
  return {
    claim,
    verdict,
    strength: strengthOfMethod(ev?.method),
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

/** The artifact and correspondence stay lazy when the function reads only the values. */
export function ensuresContext<S, P, Out>(app: Application<S, Out>): EnsuresContext<S, P, Out> {
  return {
    before: app.before,
    candidate: app.candidate,
    relation: app.spelling,
    params: app.params as P,
    inputs: app.inputs,
    origin: app.origin,
    facts: app.facts,
    claimed: app.relation,
    get correspondence() {
      return app.correspondence;
    },
  };
}

/** Lift a function obligation into the same application check the runner already discharges. */
export function functionCheck<S, P, Out>(
  e: EnsuresCheck<S, P, Out>,
  version: string,
): Check<Application<S, Out>> {
  function* run(app: Application<S, Out>): Steps<Evidence> {
    return evidenceOf(e.id, yield* wait(e.check(ensuresContext(app))));
  }
  return { id: e.id, version, run: app => drive(run(app)) };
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
  const bound = options.bind?.(app) ?? app.ports(def);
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

/** IRWB-116-A: a correspondence requirement, as a v6 contract states one, between an application's two artifacts. */
interface CoverageRequirement {
  /** The claim, and the record's id (a contract's requirement id: `covers`, `kernels`). */
  readonly id: string;
  /** The record's relation (default `semanticCorrespondence`'s). */
  readonly relation?: string;
  /** Default `nonempty`, as a contract's requirement. */
  readonly coverage?: Coverage;
  readonly from: IRType<any>;
  readonly to: IRType<any>;
  /** The correspondence to check (a spanning check's cheaper equal one); absent, the application's. */
  readonly correspondence?: (app: Application<any, any>) => EntityCorrespondence;
}

/**
 * IRWB-116-A (lane 5E-1): a correspondence requirement as a check. The record is built as `contractSteps` builds it
 * for the manager (across IRs, restricted to the entities the two types declare), and judged by
 * `correspondenceFailure`, the manager's own validation: so the check refuses what the requirement refuses, with
 * the manager's message as its reason, and its `detail` is the record the manager would have kept. It decides the
 * claim for this pair of artifacts exactly: `proved`.
 */
export function coverage(req: CoverageRequirement): Check<Application<any, any>> {
  return {
    id: req.id,
    version: '1',
    run(app) {
      const c = req.correspondence?.(app) ?? app.correspondence;
      const record = semanticCorrespondence(
        c,
        req.id,
        req.relation,
        app.cross
          ? {
              source: declaredEntities(req.from, app.before),
              target: declaredEntities(req.to, app.candidate),
            }
          : undefined,
      );
      const failure = correspondenceFailure(
        record,
        app.before,
        app.candidate,
        { source: req.from, target: req.to },
        req.coverage ?? 'nonempty',
      );
      return {
        claim: req.id,
        verdict: failure === undefined ? 'holds' : 'fails',
        strength: 'proved',
        method: 'coverage',
        premises: [],
        ...(failure !== undefined ? { reason: failure } : {}),
        detail: record,
      };
    },
  };
}

const isTally = (d: unknown): d is DifferentialEvidence =>
  !!d && typeof d === 'object' && typeof (d as DifferentialEvidence).agree === 'number';

/**
 * IRWB-116-A (lane 5E-1): the differential tally behind evidence, the one place that looks for it: the evidence's
 * own `detail` when it is a tally, else the first tally among its parts, depth first, in order.
 */
export function tallyOf(e: Evidence | undefined): DifferentialEvidence | undefined {
  if (!e) return undefined;
  if (isTally(e.detail)) return e.detail;
  for (const p of e.parts ?? []) {
    const found = tallyOf(p);
    if (found) return found;
  }
  return undefined;
}
