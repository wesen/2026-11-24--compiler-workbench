/**
 * The strategy chain: transformations composed as a term and run on the runner's own phases
 * (passes/transformation.ts), with a certificate. Phase 2 guide section 4.
 *
 * A term is a `step` (a transformation with its relation, its obligations and any added `also`), a `seq` of
 * terms, or an `attemptStep` (the step, or the identity when it refuses in a way the caller tolerates; by default
 * only `ineligible`). A `seq` may carry `spanning` checks on the chain's input and result.
 *
 * Every step is `prepareApplication` followed by its discharge (ensures, added obligations, preservation claims)
 * and its publication. The two modes differ only in order and publication:
 *   - stepwise: prepare, discharge and publish one step at a time; a tolerated refusal is skipped;
 *   - fused:    prepare every step on the previous candidate (stages made and correspondences completed when
 *               first read), discharge them all, then publish the result once. Only `ineligible` is tolerated,
 *               since the later steps were prepared on the refused step's output.
 * `RunContext.pending` prepares every step, leaves its obligations owed and publishes nothing.
 *
 * The outcome is the runner's `Outcome` plus a certificate: where the run started (`input`), what `within`
 * claims are anchored at (`origin`), the result, the composed relation and its evidence, each step's report,
 * the kept steps' correspondences (`chain`) and their composition, computed when
 * first read. `composeCertificate` is `seq` stated on certificates. A thrown error is a fault.
 */
import { driveAsync, driveSync, type Steps } from '../core/steps.js';
import type { Artifact } from '../core/types.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import {
  composeCorrespondence,
  type EntityCorrespondence,
  type IRStore,
  type RevisionRef,
} from '../ir/index.js';
import { PassError, type Needs } from '../passes/define-pass.js';
import { orThrow, type Outcome } from '../passes/outcome.js';
import {
  dischargeChecks,
  prepareApplication,
  type ApplicationInputs,
  type Ensures,
  type ObligationEvidence,
  type PreparedApplication,
  type TransformationResult,
  type CrossTransformation,
  type Transformation,
  type TransformationOptions,
} from '../passes/transformation.js';
import { all, either, type Check, type Evidence } from '../check/evidence.js';
import { Publication, type Application } from '../check/application.js';
import { composeRelation, type Relation } from '../relation.js';

type AnyTransformation = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;
type SpanningCheck = Check<Application<any, any>> & {
  /** The relation checked from the chain's input to the candidate. */
  readonly establishes?: Relation;
};

export interface StepTerm {
  readonly kind: 'step';
  readonly id: string;
  readonly transformation: AnyTransformation;
  readonly relation: Relation;
  readonly obligations?: readonly Check<Application<any, any>>[];
  readonly also?: readonly Ensures<any, any, any>[];
  /** This step's parameters; absent, the run's. */
  readonly params?: unknown;
  /** The step's checks run outside this process (e.g. `'gpu'`): under `owed` they are left owed. */
  readonly external?: string;
  readonly outputId?: string;
}
export interface SeqTerm {
  readonly kind: 'seq';
  readonly terms: readonly Term[];
  /** Checks on the chain's input and result (`spanning`). */
  readonly spanning: readonly SpanningCheck[];
}
export interface AttemptTerm {
  readonly kind: 'attempt';
  readonly term: StepTerm;
  readonly tolerate: readonly RefusalStatus[];
  readonly refusedBy?: readonly NonNullable<Outcome<any>['refused']>['phase'][];
}
type RefusalStatus = Extract<Outcome<any>['status'], 'ineligible' | 'rejected' | 'undecided'>;
export type Term = StepTerm | SeqTerm | AttemptTerm;

export interface StepOptions {
  /** The step's relation; absent, today's spelling on `observe` (`relationOf`). */
  readonly relation?: Relation;
  /** The observation today's spelling is normalized on; absent, the output IR's id. */
  readonly observe?: string;
  /** An explicit replacement for the declared ensures. */
  readonly obligations?: readonly Check<Application<any, any>>[];
  readonly also?: readonly Ensures<any, any, any>[];
  readonly params?: unknown;
  readonly external?: string;
  readonly outputId?: string;
}
export function step(t: AnyTransformation, options: StepOptions = {}): StepTerm {
  const { observe, ...rest } = options;
  return {
    ...rest,
    kind: 'step',
    id: t.id,
    transformation: t,
    relation: options.relation ?? (observe === undefined ? t.claimed : { ...t.claimed, observe }),
  };
}
const asTerm = (x: Term | AnyTransformation): Term => ('kind' in x ? x : step(x));

export function seq(...terms: readonly (Term | AnyTransformation)[]): SeqTerm {
  return { kind: 'seq', terms: terms.map(asTerm), spanning: [] };
}
/** A step whose ineligibility is tolerated by default. */
export function attemptStep(
  t: StepTerm | AnyTransformation,
  {
    tolerate = ['ineligible'],
    refusedBy,
  }: Pick<AttemptTerm, 'refusedBy'> & {
    readonly tolerate?: readonly RefusalStatus[];
  } = {},
): AttemptTerm {
  return { kind: 'attempt', term: 'kind' in t ? t : step(t), tolerate, refusedBy };
}
/** The sequence with checks on its input and result. */
export function spanning(term: SeqTerm, ...checks: readonly SpanningCheck[]): SeqTerm {
  return { ...term, spanning: [...term.spanning, ...checks] };
}

export interface RunContext {
  /** Completed step reports in term order, with the time spent running each step (milliseconds). */
  readonly onStep?: (report: StepReport, ms: number) => void;
  /** The chain's origin, the anchor of `within` relations (default: the input). */
  readonly origin?: Artifact<unknown>;
  readonly manager?: AnalysisManager;
  readonly store?: IRStore;
  readonly mode?: 'stepwise' | 'fused';
  /** Leave the obligations of external steps owed, with this reason. */
  readonly owed?: string;
  /** Prepare every step, leave its obligations owed and publish nothing. */
  readonly pending?: { readonly reason: string };
  readonly auditPreservation?: boolean;
  readonly params?: unknown;
  /** Values today's checks read beside `origin` (e.g. Tix's `toleranceRule`). */
  readonly inputs?: ApplicationInputs;
}

export interface StepReport {
  readonly id: string;
  readonly status: Outcome<any>['status'];
  readonly evidence: Evidence;
  readonly outcome: Outcome<any, any>;
  readonly correspondence?: EntityCorrespondence;
}
export interface Certificate {
  /** What `within` claims are anchored at (`RunContext.origin`, default the input). */
  readonly origin: RevisionRef;
  /** Where the run started. */
  readonly input: RevisionRef;
  /** Absent when the chain refused. */
  readonly result?: RevisionRef;
  readonly relation: Relation | undefined;
  readonly evidence: Evidence;
  readonly correspondence: EntityCorrespondence | undefined;
  readonly chain: readonly EntityCorrespondence[];
  readonly steps: readonly StepReport[];
}

type ChainOutcome = Outcome<any, any> & { readonly certificate: Certificate };
type Prepared = PreparedApplication<any>;

const ref = (a: Artifact): RevisionRef => ({ artifact: a.id, revision: a.revision });
const flatten = (term: Term): (StepTerm | AttemptTerm)[] =>
  term.kind === 'seq' ? term.terms.flatMap(flatten) : [term];

function certificate(
  fields: Omit<Certificate, 'chain' | 'correspondence'>,
  chain: readonly EntityCorrespondence[],
): Certificate {
  let composed: EntityCorrespondence | undefined;
  return {
    ...fields,
    chain,
    get correspondence() {
      return (composed ??= chain.length
        ? chain.slice(1).reduce((a, b) => composeCorrespondence(a, b, { maxPairs: 10_000_000 }), chain[0])
        : undefined);
    },
  };
}

function lazyChain(readers: readonly (() => EntityCorrespondence)[]): readonly EntityCorrespondence[] {
  const chain = new Array<EntityCorrespondence>(readers.length);
  readers.forEach((get, i) => Object.defineProperty(chain, i, { get, enumerable: true }));
  return Object.freeze(chain);
}

const same = (x: RevisionRef, y: RevisionRef) => x.artifact === y.artifact && x.revision === y.revision;
/** Flatten conjunctions and keep alternative evidence grouped. */
const partsOf = (e: Evidence): readonly Evidence[] =>
  e.claim === 'chain' && e.method === 'all' && e.parts ? e.parts : [e];

/**
 * The certificate of `a` followed by `b`: what `run(seq(a, b))` certifies. Undefined unless `b` starts where `a`
 * ended and, when `b` claims a `within` relation, `b` was anchored at `a`'s origin (a bound about another anchor
 * does not compose). The evidence is flat, as `seq`'s; there is a result only when both have one.
 */
export function composeCertificate(a: Certificate, b: Certificate): Certificate | undefined {
  if (!same(a.result ?? a.input, b.input)) return undefined;
  if (b.relation?.kind === 'within' && !same(a.origin, b.origin)) return undefined;
  return certificate(
    {
      origin: a.origin,
      input: a.input,
      ...(a.result && b.result ? { result: b.result } : {}),
      relation: !a.chain.length
        ? b.relation
        : !b.chain.length
          ? a.relation
          : a.relation && b.relation && composeRelation(a.relation, b.relation),
      evidence: all('chain', ...partsOf(a.evidence), ...partsOf(b.evidence)),
      steps: [...a.steps, ...b.steps],
    },
    lazyChain(
      [a.chain, b.chain].flatMap(chain => Array.from({ length: chain.length }, (_, i) => () => chain[i])),
    ),
  );
}

function* runChain(term: Term, input: Artifact, ctx: RunContext): Steps<ChainOutcome> {
  const origin = ctx.origin ?? (ctx.inputs?.origin as Artifact | undefined) ?? input;
  const inputs = { ...ctx.inputs, origin };
  const fused = ctx.mode === 'fused';
  if (ctx.pending && ctx.store)
    throw new PassError('badResult', 'A pending chain publishes nothing; give it no store');
  const store = ctx.store;
  const generation = fused && store?.revisions(input.id).length ? store.generation(input.id) : undefined;
  const items = flatten(term);
  // Reserve report slots during preparation to keep reports in term order in either mode.
  const reports: (StepReport | undefined)[] = [];
  const elapsed: number[] = [];
  const kept: TransformationResult<any, any>[] = [];
  const parts: Evidence[] = [];
  const spans = term.kind === 'seq' ? term.spanning : [];
  const spanObligations: ObligationEvidence[] = [];
  const held = new Publication();
  const spanPublication = new Publication();
  const deferred: {
    readonly term: StepTerm | AttemptTerm;
    readonly step: StepTerm;
    readonly position: number;
    readonly phase: Prepared | Outcome<any, any>;
  }[] = [];
  let relation: Relation | undefined;
  let current = input;
  let owes: string | undefined;
  let spanningEvidence: Evidence | undefined;
  let lastPrepared: Prepared | undefined;
  let published = false;

  const check = function* (item: (typeof deferred)[number]): Steps<Outcome<any, any> | undefined> {
    const { term, step, phase, position } = item;
    const outcome = 'status' in phase ? phase : yield* phase.discharge();
    reports[position] = {
      id: step.id,
      status: outcome.status,
      evidence: outcome.evidence,
      outcome,
      get correspondence() {
        if (!('status' in phase)) return phase.app.correspondence;
        return 'result' in phase ? phase.result.correspondence : undefined;
      },
    };
    if ('result' in outcome) {
      if (outcome.result.changed) {
        relation = kept.length ? relation && composeRelation(relation, step.relation) : step.relation;
        kept.push(outcome.result);
        parts.push(outcome.evidence);
        current = outcome.result.artifact;
        owes = outcome.result.pending ?? owes;
        if (outcome.status === 'undecided' && !ctx.pending) return outcome;
      }
      return;
    }
    if (
      term.kind === 'attempt' &&
      term.tolerate.includes(outcome.status) &&
      (!fused || outcome.status === 'ineligible') &&
      (!term.refusedBy || (outcome.refused && term.refusedBy.includes(outcome.refused.phase)))
    )
      return;
    return outcome;
  };

  const finish = (failure?: Outcome<any, any>): ChainOutcome => {
    const steps = reports.filter(s => s !== undefined);
    const obligations = [...steps.flatMap(s => s.outcome.obligations), ...spanObligations];
    const composed = relation;
    const alternatives =
      spanningEvidence &&
      composed &&
      (composed.anchor === 'input' || same(ref(origin), ref(input))) &&
      spans.every(
        ({ establishes: r }) =>
          r?.kind === composed.kind &&
          r.observe === composed.observe &&
          r.anchor === composed.anchor &&
          (r.kind !== 'within' || (composed.kind === 'within' && r.bound === composed.bound)),
      )
        ? either('chain', all('steps', ...parts), spanningEvidence)
        : undefined;
    // A refusal still reports the verdict of the required obligations in the outcome.
    const lastPart = spanningEvidence ?? (failure && !('result' in failure) ? failure.evidence : undefined);
    const evidence = (!failure && alternatives) || all('chain', ...parts, ...(lastPart ? [lastPart] : []));
    const cert = certificate(
      {
        origin: ref(origin),
        input: ref(input),
        ...(!failure || 'result' in failure ? { result: ref(current) } : {}),
        relation,
        evidence: alternatives ?? evidence,
        steps,
      },
      lazyChain(kept.map(r => () => r.correspondence!)),
    );
    if (term.kind === 'step') return { ...steps[0].outcome, certificate: cert };
    if (failure && !('result' in failure)) return { ...failure, obligations, evidence, certificate: cert };
    const last = kept.at(-1);
    const single = kept.length === 1 ? last : undefined;
    const result: TransformationResult<any, any> = {
      ...(single?.changes ? { changes: single.changes } : {}),
      ...(single?.derivation ? { derivation: single.derivation } : {}),
      ...(single && 'report' in single ? { report: single.report } : {}),
      ...(single && 'contract' in single ? { contract: single.contract } : {}),
      pass: single?.pass ?? { id: 'chain', version: '1' },
      before: input,
      artifact: current,
      changed: kept.length > 0,
      relation: relation?.kind === 'within' ? 'tolerance' : (last?.relation ?? 'exact'),
      edits: kept.reduce((n, r) => n + r.edits, 0),
      preserved: kept.flatMap(r => r.preserved),
      get correspondence() {
        return cert.correspondence;
      },
      obligations,
      evidence,
      ...(owes !== undefined ? { pending: owes } : {}),
    };
    return owes !== undefined
      ? { status: 'undecided', candidate: current, result, obligations, evidence, certificate: cert }
      : { status: last ? 'accepted' : 'unchanged', result, obligations, evidence, certificate: cert };
  };

  try {
    for (const term of items) {
      const step = term.kind === 'attempt' ? term.term : term;
      const pending =
        ctx.pending ?? (step.external && ctx.owed !== undefined ? { reason: ctx.owed } : undefined);
      const start = ctx.onStep ? performance.now() : 0;
      const phase = yield* prepareApplication(
        step.transformation,
        current,
        {
          origin,
          inputs: ctx.inputs,
          manager: ctx.manager,
          params: step.params ?? ctx.params,
          outputId: step.outputId,
          ensures: step.also,
          store: pending ? undefined : store,
          pending,
          auditPreservation: ctx.auditPreservation,
        },
        {
          claimed: step.relation,
          checks: step.obligations,
          fusedBase: fused ? input : undefined,
          fusedGeneration: generation,
          lazy: fused,
          deferView: fused || store === undefined,
        },
      );
      const item = { term, step, phase, position: reports.length };
      reports.push(undefined);
      if (fused && (!('status' in phase) || ('result' in phase && phase.result.changed))) {
        if (ctx.onStep) elapsed[item.position] = performance.now() - start;
        deferred.push(item);
        current = 'status' in phase ? phase.result!.artifact : phase.app.candidate;
        continue;
      }
      let failure;
      try {
        failure = yield* check(item);
        if (!('status' in phase) && reports[item.position]?.status === 'accepted') phase.publish();
      } catch (error) {
        if (!('status' in phase)) phase.rejected(error);
        throw error;
      } finally {
        if (!('status' in phase)) phase.close();
      }
      if (ctx.onStep) {
        const ms = performance.now() - start;
        if (fused) elapsed[item.position] = ms;
        else ctx.onStep(reports[item.position]!, ms);
      }
      if (failure) return finish(failure);
    }
    for (const item of deferred) {
      const start = ctx.onStep ? performance.now() : 0;
      const failure = yield* check(item);
      if (ctx.onStep) elapsed[item.position] += performance.now() - start;
      if (failure) return finish(failure);
      if (!('status' in item.phase)) {
        lastPrepared = item.phase;
        for (const record of item.phase.app.publication.prepared) held.hold(record);
      }
    }

    if (spans.length && kept.length && owes === undefined) {
      const cert = certificate(
        { origin: ref(origin), input: ref(input), relation, evidence: all('chain', ...parts), steps: [] },
        lazyChain(kept.map(r => () => r.correspondence!)),
      );
      const app: Application<any, any> = {
        step: 'spanning',
        before: input,
        candidate: current,
        origin,
        relation: relation ?? items.map(t => (t.kind === 'attempt' ? t.term : t))[0].relation,
        spelling: relation?.kind === 'within' ? 'tolerance' : 'exact',
        get correspondence() {
          return cert.correspondence!;
        },
        params: ctx.params,
        inputs,
        facts: {},
        manager: ctx.manager,
        cross: input.id !== current.id,
        ports: () => ({ inputs: { input, origin }, outputs: { output: current } }),
        publication: spanPublication,
        chain: cert.chain,
      };
      const spanParts: Evidence[] = [];
      const { refusal } = yield* dischargeChecks(spans, app, spanObligations, spanParts);
      spanningEvidence = all('spanning', ...spanParts);
      if (refusal)
        return finish({
          status: spanningEvidence.verdict === 'fails' ? 'rejected' : 'undecided',
          evidence: spanningEvidence,
          candidate: current,
          obligations: spanObligations,
          error: refusal.error,
          refused: { phase: 'ensures', id: refusal.id },
        });
      for (const record of spanPublication.prepared) held.hold(record);
    }
    if (fused && owes === undefined && lastPrepared) current = lastPrepared.publish(held);
    else if (!fused) spanPublication.commit();
    published = owes === undefined;
    return finish();
  } catch (error) {
    for (const { phase } of deferred) if (!('status' in phase)) phase.rejected(error);
    throw error;
  } finally {
    for (const { phase } of deferred) if (!('status' in phase)) phase.close(published);
    if (!published) spanPublication.rollback('Chain was not published');
    if (fused && ctx.onStep)
      reports.forEach((report, i) => {
        if (report) ctx.onStep!(report, elapsed[i]);
      });
  }
}

/** Run a term (or one transformation) as steps for either driver. */
export function* runSteps(
  term: Term | AnyTransformation,
  input: Artifact,
  ctx: RunContext = {},
): Steps<ChainOutcome> {
  return yield* runChain(asTerm(term), input, ctx);
}

/** Run a term (or one transformation) under the asynchronous driver. */
export function run(
  term: Term | AnyTransformation,
  input: Artifact,
  ctx: RunContext = {},
): Promise<ChainOutcome> {
  return driveAsync(runSteps(term, input, ctx));
}

/** The same runner under the synchronous driver. */
export function runSync(term: Term | AnyTransformation, input: Artifact, ctx: RunContext = {}): ChainOutcome {
  const normalized = asTerm(term);
  return driveSync(
    runSteps(normalized, input, ctx),
    normalized.kind === 'step' ? `Pass ${normalized.id}` : 'run',
  );
}

function* applySteps(
  t: AnyTransformation,
  before: Artifact,
  {
    params,
    ensures,
    outputId,
    manager,
    store,
    origin,
    inputs,
    pending,
    auditPreservation,
  }: TransformationOptions<any, any, any> = {},
): Steps<Outcome<any, any>> {
  if (pending && store)
    throw new PassError(
      'badResult',
      `Pass ${t.id}: a pending application publishes nothing; give it no store`,
    );
  const { certificate, ...outcome } = yield* runSteps(step(t, { params, also: ensures, outputId }), before, {
    manager,
    store,
    origin,
    inputs,
    pending,
    auditPreservation,
    // The chain falls back to run params for a nullish step parameter. Preserve explicit null here.
    params,
  });
  return outcome;
}

/** The outcome of one step, without its chain certificate. */
export function applyOutcome<S, N extends Needs, P>(
  t: Transformation<S, N, P>,
  before: Artifact<S>,
  options?: TransformationOptions<S, P>,
): Promise<Outcome<S>>;
export function applyOutcome<In, Out, N extends Needs, P>(
  t: CrossTransformation<In, Out, N, P>,
  before: Artifact<In>,
  options?: TransformationOptions<In, P, Out>,
): Promise<Outcome<In, Out>>;
export function applyOutcome(
  t: AnyTransformation,
  before: Artifact<any>,
  options?: TransformationOptions<any, any, any>,
): Promise<Outcome<any, any>> {
  return driveAsync(applySteps(t, before, options));
}

/** The same one-step outcome, driven synchronously. */
export function applyOutcomeSync<S, N extends Needs, P>(
  t: Transformation<S, N, P>,
  before: Artifact<S>,
  options?: TransformationOptions<S, P>,
): Outcome<S>;
export function applyOutcomeSync<In, Out, N extends Needs, P>(
  t: CrossTransformation<In, Out, N, P>,
  before: Artifact<In>,
  options?: TransformationOptions<In, P, Out>,
): Outcome<In, Out>;
export function applyOutcomeSync(
  t: AnyTransformation,
  before: Artifact<any>,
  options?: TransformationOptions<any, any, any>,
): Outcome<any, any> {
  return driveSync(applySteps(t, before, options), `Pass ${t.id}`);
}

/** The asynchronous driver: every analysis, `prepare` and obligation may answer with a promise. */
export function applyTransformation<S, N extends Needs, P>(
  t: Transformation<S, N, P>,
  before: Artifact<S>,
  options?: TransformationOptions<S, P>,
): Promise<TransformationResult<S>>;
export function applyTransformation<In, Out, N extends Needs, P>(
  t: CrossTransformation<In, Out, N, P>,
  before: Artifact<In>,
  options?: TransformationOptions<In, P, Out>,
): Promise<TransformationResult<In, Out>>;
export async function applyTransformation(
  t: AnyTransformation,
  before: Artifact<any>,
  options?: TransformationOptions<any, any, any>,
): Promise<TransformationResult<any, any>> {
  return orThrow(await applyOutcome(t as Transformation<any, any, any>, before, options));
}

/** The synchronous driver: the same runner; it throws when a step answers with a promise. */
export function applyTransformationSync<S, N extends Needs, P>(
  t: Transformation<S, N, P>,
  before: Artifact<S>,
  options?: TransformationOptions<S, P>,
): TransformationResult<S>;
export function applyTransformationSync<In, Out, N extends Needs, P>(
  t: CrossTransformation<In, Out, N, P>,
  before: Artifact<In>,
  options?: TransformationOptions<In, P, Out>,
): TransformationResult<In, Out>;
export function applyTransformationSync(
  t: AnyTransformation,
  before: Artifact<any>,
  options?: TransformationOptions<any, any, any>,
): TransformationResult<any, any> {
  return orThrow(applyOutcomeSync(t as Transformation<any, any, any>, before, options));
}
