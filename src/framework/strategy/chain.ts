/**
 * The strategy chain: transformations composed as a term and run on the runner's own phases
 * (passes/transformation.ts), with a certificate. Phase 2 guide section 4.
 *
 * A term is a `step` (a transformation with its relation, its obligations and any added `also`), a `seq` of
 * terms, a `choose` among checked alternatives, an `eachPart` (a term run on each independent part of the artifact),
 * or an `attemptStep` (the step, or the identity when it refuses in a way the caller tolerates; by default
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
import { driveAsync, driveSync, wait, type Steps } from '../core/steps.js';
import { fingerprint, immutable } from '../core/data.js';
import type { Cost, Observation } from '../measure/index.js';
import { rank } from './choose.js';
import type { Artifact } from '../core/types.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import {
  composeCorrespondence,
  makeCorrespondence,
  project,
  type EntityCorrespondence,
  type IRAdapter,
  type IRStore,
  type RevisionRef,
} from '../ir/index.js';
import { PassError, publishAccepted, type FactValues, type Needs } from '../passes/define-pass.js';
import { orThrow, type Outcome } from '../passes/outcome.js';
import {
  claimOf,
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
import { composeRelation, productRelation, type Relation } from '../relation.js';

type AnyTransformation = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;
type SpanningCheck = Check<Application<any, any>> & {
  /** The relation checked from the chain's input to the candidate. */
  readonly establishes?: Relation;
};

export interface StepTerm {
  readonly kind: 'step';
  readonly decider?: Decider<any, any>;
  readonly id: string;
  readonly transformation: AnyTransformation;
  readonly relation: Relation;
  readonly obligations?: readonly Check<Application<any, any>>[];
  readonly also?: readonly Ensures<any, any, any>[];
  /** This step's parameters; absent, the run's. */
  readonly params?: unknown;
  /**
   * IRWB-142: the step's relation on its actual input and parameters, when its transformation declares `claims` and
   * the step gives no relation; `relation` is then the declared (weakest) one until the step runs.
   */
  readonly claims?: (input: Artifact, params: unknown) => Relation;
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
export interface Alternative {
  readonly name: string;
  readonly term: Term;
}
export interface Proposer {
  readonly id: string;
  readonly version: string;
  alternatives(current: Artifact<any>): readonly Alternative[];
}
export interface ChooseOptions {
  readonly margin?: number;
  readonly alpha?: number;
  readonly looks?: readonly number[];
}
export interface ChooseTerm {
  readonly kind: 'choose';
  readonly id: string;
  readonly alternatives: readonly Alternative[] | Proposer;
  readonly cost: Cost<any>;
  readonly options: ChooseOptions;
}
/**
 * A decided step (`bind(decider, body)`): the decider's value on the term's input selects the step, its
 * transformation and relation as well as its parameters; `body` builds it. The step's report records the decision.
 */
export interface BindTerm {
  readonly kind: 'bind';
  readonly decider: Decider<any, any, any>;
  readonly body: (value: any, input: Artifact<any>) => StepTerm;
}
/** One independent part of an artifact (`Parts.split`): its name and its own artifact. */
export interface Part<T = unknown> {
  readonly name: string;
  readonly artifact: Artifact<T>;
}
/**
 * The independent parts of an artifact (IRWB-142): the domain states that the whole's observation is the product of
 * its parts' observations, so a relation that holds on every part holds on the whole (`productRelation`).
 */
export interface Parts<S, T = unknown> {
  readonly id: string;
  readonly version: string;
  /** The input IR's adapter: an unchanged part corresponds to itself, entity by entity. */
  readonly adapter: IRAdapter<S>;
  /** The parts, with distinct names; a part's entity ids are the whole's. */
  split(artifact: Artifact<S>): readonly Part<S>[];
  /** The whole made of the parts' results, in `split`'s order. */
  assemble(input: Artifact<S>, results: readonly Part[]): Artifact<T>;
}
/** `eachPart(parts, term)`: `term` run on each part of the artifact (with the origin's part as its origin). */
export interface PartsTerm {
  readonly kind: 'parts';
  readonly parts: Parts<any, any>;
  readonly term: Term;
}
export type Term = StepTerm | SeqTerm | AttemptTerm | ChooseTerm | BindTerm | PartsTerm;

/**
 * The congruence `all(term)` of strategic rewriting over independent parts (IRWB-142): one step, `parts.id`, whose
 * relation is the product of the parts' relations, whose evidence is the conjunction of the parts' (one part per
 * name, counts in unit `part`), whose correspondence is the union of the parts', and whose report keeps each part's
 * certificate. The parts' choices enter the certificate labelled with their part. Stepwise, without a store.
 */
export function eachPart(parts: Parts<any, any>, term: Term | AnyTransformation): PartsTerm {
  return { kind: 'parts', parts, term: asTerm(term) };
}

export function choose(
  id: string,
  alternatives: ChooseTerm['alternatives'],
  cost: Cost<any>,
  options: ChooseOptions = {},
): ChooseTerm {
  if (Array.isArray(alternatives)) namesOf(id, alternatives);
  return { kind: 'choose', id, alternatives, cost, options };
}

function namesOf(id: string, alternatives: readonly Alternative[]): readonly Alternative[] {
  const names = alternatives.map(a => a.name);
  if (!names.length || names.includes('') || new Set(names).size !== names.length)
    throw new Error(`choose ${id} needs alternatives with distinct, nonempty names`);
  return alternatives;
}

/**
 * Untrusted code that decides a step's parameter (or, with a body, the step) from the step's input. A decider is an
 * analysis of its input: the analyses it `needs` are computed on that input through the run's analysis manager
 * (`RunContext.manager`), as a transformation's are, and passed to `decide` (IRWB-140, census F1).
 */
export interface Decider<S, P, N extends Needs = {}> {
  readonly id: string;
  readonly version: string;
  readonly needs?: N;
  decide(input: Artifact<S>, analyses: FactValues<N>): P | Promise<P>;
}
/** A step whose parameter is the decider's value on the step's input. */
export function bind<S, P, N extends Needs>(
  decider: Decider<S, P, N>,
  t: Transformation<S, any, P> | CrossTransformation<S, any, any, P>,
  options?: Omit<StepOptions, 'params'>,
): StepTerm;
/** A step chosen by the decider's value on the step's input (a decided step; the body builds it). */
export function bind<S, P, N extends Needs>(
  decider: Decider<S, P, N>,
  body: (value: P, input: Artifact<S>) => StepTerm,
): BindTerm;
export function bind(
  decider: Decider<any, any, any>,
  t: AnyTransformation | ((value: any, input: Artifact<any>) => StepTerm),
  options: Omit<StepOptions, 'params'> = {},
): StepTerm | BindTerm {
  if (typeof t === 'function') return { kind: 'bind', decider, body: t };
  return { ...step(t, options), decider };
}
export interface ChoiceRecord {
  readonly id: string;
  /** The part of an `eachPart` the choice was made on (nested parts joined by `/`). */
  readonly part?: string;
  readonly cost: Pick<Cost<any>, 'id' | 'version' | 'unit' | 'kind'>;
  /** The cost's provenance (device, workload, protocol), when it declares one. */
  readonly provenance?: Readonly<Record<string, string>>;
  readonly proposer?: string;
  /** Explicit decision policy, when the caller overrode the defaults. */
  readonly options?: ChooseOptions;
  readonly incumbent: string;
  readonly chosen: string;
  readonly reason: 'faster' | 'incumbent-not-beaten' | 'only-one-accepted' | 'none-accepted' | 'pending';
  readonly alternatives: readonly {
    readonly name: string;
    readonly status: Outcome<any>['status'];
    readonly result?: RevisionRef;
    readonly relation: Relation | undefined;
    readonly refusal?: string;
    readonly refused?: Outcome<any>['refused'];
    readonly evidence?: Evidence;
    readonly observation?: Observation;
  }[];
  /** Earlier look inputs, only if a cost replaced samples instead of extending the session. */
  readonly earlierLooks?: readonly (readonly Observation[])[];
  readonly comparisons: readonly Evidence[];
  readonly looks: number;
}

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
  const relation =
    options.relation === undefined
      ? observe === undefined
        ? t.claimed
        : { ...t.claimed, observe }
      : options.relation;
  if (relation?.kind !== 'exact' && relation?.kind !== 'within')
    throw new Error(`Pass ${t.id} must declare its relation`);
  const claims =
    options.relation === undefined && t.claims
      ? (input: Artifact, params: unknown) => {
          const claim = claimOf(t, input, params);
          return observe === undefined ? claim : { ...claim, observe };
        }
      : undefined;
  return {
    ...rest,
    kind: 'step',
    id: t.id,
    transformation: t,
    relation,
    ...(claims && { claims }),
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
  readonly decided?: { readonly by: string; readonly params: string; readonly value: unknown };
  /** An `eachPart` step: each part's name and certificate, in `split`'s order. */
  readonly parts?: readonly { readonly name: string; readonly certificate: Certificate }[];
  readonly id: string;
  readonly status: Outcome<any>['status'];
  readonly evidence: Evidence;
  readonly outcome: Outcome<any, any>;
  readonly correspondence?: EntityCorrespondence;
}
export interface Certificate {
  readonly choices?: readonly ChoiceRecord[];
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
const flatten = (term: Term): (StepTerm | AttemptTerm | ChooseTerm | BindTerm | PartsTerm)[] =>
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
 * does not compose). The evidence is flat, as `seq`'s; there is a result only when both have one. The choices are
 * `a`'s, then `b`'s. A certificate with no steps (`identityCertificate`) is a unit: the other side's relation and
 * evidence are kept as they are.
 */
export function composeCertificate(a: Certificate, b: Certificate): Certificate | undefined {
  if (!same(a.result ?? a.input, b.input)) return undefined;
  if (b.relation?.kind === 'within' && !same(a.origin, b.origin)) return undefined;
  return certificate(
    {
      ...((a.choices || b.choices) && { choices: [...(a.choices ?? []), ...(b.choices ?? [])] }),
      origin: a.origin,
      input: a.input,
      ...(a.result && b.result ? { result: b.result } : {}),
      relation: !a.chain.length
        ? b.relation
        : !b.chain.length
          ? a.relation
          : a.relation && b.relation && composeRelation(a.relation, b.relation),
      evidence: !a.steps.length
        ? b.evidence
        : !b.steps.length
          ? a.evidence
          : all('chain', ...partsOf(a.evidence), ...partsOf(b.evidence)),
      steps: [...a.steps, ...b.steps],
    },
    lazyChain(
      [a.chain, b.chain].flatMap(chain => Array.from({ length: chain.length }, (_, i) => () => chain[i])),
    ),
  );
}

/**
 * The certificate of no step at `artifact` (the unit of `composeCertificate`), anchored at `origin` (default the
 * artifact), carrying `choices` made elsewhere: records of runs that do not compose with the chain they led to (the
 * stages of a staged search) enter a certificate by composition with it (IRWB-140, census F4).
 */
export function identityCertificate(
  artifact: Artifact,
  {
    origin = artifact,
    choices,
  }: { readonly origin?: Artifact; readonly choices?: readonly ChoiceRecord[] } = {},
): Certificate {
  return certificate(
    {
      ...(choices && { choices: [...choices] }),
      origin: ref(origin),
      input: ref(artifact),
      result: ref(artifact),
      relation: undefined,
      evidence: all('chain'),
      steps: [],
    },
    [],
  );
}

/** Checked applications whose records and preservation claims still belong to a speculative path. */
class Branch extends Publication {
  private readonly phases: Prepared[] = [];
  private readonly publications = new Set<Publication>();
  firstRelation?: Relation;
  track(phase: Prepared) {
    this.phases.push(phase);
  }
  take(phase: Prepared) {
    this.track(phase);
    this.takePublication(phase.app.publication);
  }
  takePublication(publication: Publication) {
    if (this.publications.has(publication)) return;
    this.publications.add(publication);
    for (const record of publication.prepared) this.hold(record);
  }
  adopt(other: Branch) {
    this.firstRelation ??= other.firstRelation;
    this.phases.push(...other.phases);
    for (const publication of other.publications) this.takePublication(publication);
  }
  crossedInto(id: string) {
    return this.phases.some(({ app }) => app.cross && app.candidate.id === id);
  }
  override rollback(reason: string) {
    // Copies are for commit order. Only the originating publication discards its records.
    for (const publication of this.publications) publication.rollback(reason);
    for (const phase of this.phases) phase.close();
    this.phases.length = 0;
  }
}

type RunnerContext = RunContext & { readonly sync?: boolean; readonly branch?: Branch };

/** The decider's value on `input`, its needs computed through the run's manager first (census F1). */
function* decideOn(
  decider: Decider<any, any, any>,
  input: Artifact,
  manager: AnalysisManager | undefined,
): Steps<NonNullable<StepReport['decided']>> {
  const needs = Object.entries((decider.needs ?? {}) as Needs);
  if (needs.length && !manager)
    throw new PassError('badResult', `Decider ${decider.id} needs an analysis manager`);
  const analyses: Record<string, unknown> = {};
  for (const [name, def] of needs) analyses[name] = (yield* manager!.analyseSteps(def, input)).value;
  const value = immutable(yield* wait(decider.decide(input, analyses)));
  return { by: `${decider.id}@${decider.version}`, params: fingerprint(value), value };
}

function* runChoice(
  term: ChooseTerm,
  input: Artifact,
  ctx: RunnerContext,
  base: Artifact,
  generation: number | undefined,
): Steps<{
  outcome: ChainOutcome;
  branch: Branch;
  timings: ReadonlyMap<StepReport, number>;
  publish(records: Branch, artifact?: Artifact): void;
}> {
  const { cost, alternatives } = term;
  if (ctx.sync && cost.kind === 'sampled' && !ctx.pending)
    throw new Error(`Sampled cost ${cost.id} requires the asynchronous driver`);
  // runSteps is also public: an external synchronous driver must stop before sampling.
  if (cost.kind === 'sampled' && !ctx.pending) yield* wait(Promise.resolve());
  const proposer = 'alternatives' in alternatives ? alternatives : undefined;
  const proposed = namesOf(
    term.id,
    'alternatives' in alternatives ? alternatives.alternatives(input) : alternatives,
  );
  const branches: Branch[] = [];
  const outcomes: ChainOutcome[] = [];
  const accepted: { index: number; artifact: Artifact }[] = [];
  const usable: number[] = [];
  let owed = false;
  // The measurement may await another process. Remember the head as soon as the output lineage is known.
  const heads = new Map<string, { base: Artifact; generation: number } | undefined>();
  let kept: Branch | undefined;
  const timings = new Map<StepReport, number>();
  try {
    for (const alternative of proposed) {
      const branch = new Branch();
      branches.push(branch);
      const outcome = yield* runChain(alternative.term, input, {
        ...ctx,
        store: undefined,
        branch,
        onStep:
          ctx.onStep &&
          ((report, ms) => {
            timings.set(report, ms);
          }),
      });
      const index = outcomes.length;
      outcomes.push(outcome);
      if ('result' in outcome) {
        usable.push(index);
        owed ||= outcome.status === 'undecided';
      }
      if (outcome.status === 'accepted' || outcome.status === 'unchanged') {
        const artifact = outcome.result.artifact;
        accepted.push({ index, artifact });
        if (ctx.store && artifact.id !== base.id && !heads.has(artifact.id)) {
          heads.set(
            artifact.id,
            ctx.store.revisions(artifact.id).length
              ? { base: ctx.store.head(artifact.id), generation: ctx.store.generation(artifact.id) }
              : undefined,
          );
        }
      }
    }
    const pending = ctx.pending !== undefined || owed;
    const ranked =
      !pending && accepted.length > 1
        ? yield* rank(
            cost,
            accepted.map(a => a.artifact),
            term.options,
          )
        : undefined;
    const index = (pending ? usable[0] : accepted[ranked?.winner ?? 0]?.index) ?? 0;
    const winner = outcomes[index];
    const observations = new Map(accepted.map((a, i) => [a.index, ranked?.observations[i]]));
    const record: ChoiceRecord = {
      id: term.id,
      cost: { id: cost.id, version: cost.version, kind: cost.kind, unit: cost.unit },
      ...(cost.provenance && { provenance: { ...cost.provenance } }),
      ...(Object.keys(term.options).length && {
        options: { ...term.options, ...(term.options.looks && { looks: [...term.options.looks] }) },
      }),
      ...(proposer && { proposer: `${proposer.id}@${proposer.version}` }),
      incumbent: proposed[accepted[0]?.index ?? usable[0] ?? 0].name,
      chosen: proposed[index].name,
      reason: !usable.length
        ? 'none-accepted'
        : pending
          ? 'pending'
          : !ranked
            ? 'only-one-accepted'
            : ranked.winner
              ? 'faster'
              : 'incumbent-not-beaten',
      ...(ranked?.earlierLooks && { earlierLooks: ranked.earlierLooks }),
      comparisons: ranked?.comparisons ?? [],
      looks: ranked?.looks ?? 0,
      alternatives: outcomes.map((outcome, i) => {
        const alt = proposed[i];
        const cert = outcome.certificate;
        const observation = observations.get(i);
        const refusal = outcome.refused;
        const evidence =
          refusal &&
          outcome.obligations.findLast(o => o.id === refusal.id && o.phase === refusal.phase)?.check;
        return {
          name: alt.name,
          status: outcome.status,
          relation: cert.chain.length ? cert.relation : branches[i].firstRelation,
          ...(cert.result && { result: cert.result }),
          ...(outcome.status !== 'accepted' &&
            outcome.status !== 'unchanged' && {
              refusal: 'error' in outcome ? outcome.error.message : outcome.result.pending,
              ...(refusal && { refused: refusal }),
              evidence: evidence ?? outcome.evidence,
            }),
          ...(observation && { observation }),
        };
      }),
    };
    const cert = winner.certificate;
    const outcome = {
      ...winner,
      certificate: certificate(
        {
          input: cert.input,
          origin: cert.origin,
          relation: cert.relation,
          evidence: cert.evidence,
          steps: cert.steps,
          choices: [...(cert.choices ?? []), record],
          ...(cert.result && { result: cert.result }),
        },
        cert.chain,
      ),
    };
    if (winner.status === 'accepted' || winner.status === 'unchanged') kept = branches[index];
    const branch = kept ?? new Branch();
    branch.firstRelation = branches[index].firstRelation;
    return {
      outcome,
      timings,
      branch,
      publish(records, artifact) {
        if (ctx.branch) ctx.branch.adopt(records);
        else if ('result' in winner && winner.result.changed) {
          const next = artifact ?? winner.result.artifact;
          // A same-IR fork opens a fresh lineage. A lowering can revise its existing destination.
          const head =
            next.id === base.id
              ? { base, generation }
              : next.id === input.id || branch.crossedInto(next.id)
                ? heads.get(next.id)
                : undefined;
          ctx.store?.retain(base);
          publishAccepted(term, ctx.store, head?.base, next, records, head?.generation);
        } else records.commit();
      },
    };
  } finally {
    for (const branch of branches) if (branch !== kept) branch.rollback('Alternative was not selected');
  }
}

/** The parts of `input` (and of `origin`, by name), each run through `term.term`; see `eachPart`. */
function* runParts(
  term: PartsTerm,
  input: Artifact,
  origin: Artifact,
  ctx: RunnerContext,
): Steps<{ outcome: Outcome<any, any>; report: StepReport; choices: ChoiceRecord[]; branch: Branch }> {
  const { parts } = term;
  if (ctx.mode === 'fused') throw new PassError('badResult', `eachPart ${parts.id} runs stepwise only`);
  if (ctx.store) throw new PassError('badResult', `eachPart ${parts.id} publishes nothing to a store`);
  const pieces = parts.split(input);
  const names = pieces.map(p => p.name);
  if (names.includes('') || new Set(names).size !== names.length)
    throw new PassError('badResult', `eachPart ${parts.id} needs parts with distinct, nonempty names`);
  const origins = new Map(
    (same(ref(origin), ref(input)) ? pieces : parts.split(origin)).map(p => [p.name, p.artifact]),
  );
  const branch = new Branch();
  const runs: { name: string; outcome: ChainOutcome }[] = [];
  let refusal: ChainOutcome | undefined;
  for (const piece of pieces) {
    const partOrigin = origins.get(piece.name);
    if (!partOrigin)
      throw new PassError('badResult', `eachPart ${parts.id}: the origin has no part ${piece.name}`);
    const sub = new Branch();
    let outcome: ChainOutcome;
    try {
      outcome = yield* runChain(term.term, piece.artifact, {
        ...ctx,
        origin: partOrigin,
        branch: sub,
        onStep: undefined,
      });
    } catch (error) {
      sub.rollback(String(error));
      branch.rollback(String(error));
      throw error;
    }
    runs.push({ name: piece.name, outcome });
    if (!('result' in outcome)) {
      sub.rollback(`Part ${piece.name} was refused`);
      refusal = outcome;
      break;
    }
    branch.adopt(sub);
  }
  const each = runs.map(({ name, outcome }) => ({ ...outcome.certificate.evidence, claim: name }));
  const count = (v: Evidence['verdict']) => each.filter(e => e.verdict === v).length;
  const evidence: Evidence = {
    ...all(parts.id, ...each),
    method: 'by-part',
    premises: [
      ...new Set([
        ...each.flatMap(e => e.premises),
        `${parts.id}@${parts.version}: the observation of the whole is the product of its parts' observations`,
      ]),
    ],
    counts: { unit: 'part', holds: count('holds'), fails: count('fails'), unknown: count('unknown') },
  };
  const choices = runs.flatMap(({ name, outcome }) =>
    (outcome.certificate.choices ?? []).map(c => ({ ...c, part: c.part ? `${name}/${c.part}` : name })),
  );
  const partReports = runs.map(({ name, outcome }) => ({ name, certificate: outcome.certificate }));
  if (refusal) {
    branch.rollback(`Part of ${parts.id} was refused`);
    const { certificate: _certificate, ...refused } = refusal;
    const outcome = { ...refused, evidence } as Outcome<any, any>;
    return {
      outcome,
      choices,
      branch,
      report: { id: parts.id, status: outcome.status, evidence, outcome, parts: partReports },
    };
  }
  const results = runs.map(({ name, outcome }) => ({
    name,
    artifact: (outcome as Extract<ChainOutcome, { result: unknown }>).result.artifact as Artifact,
  }));
  const changed = runs.some(r => 'result' in r.outcome && r.outcome.result.changed);
  const assembled = changed ? parts.assemble(input, results) : input;
  const relations = runs.flatMap(({ outcome }) =>
    outcome.certificate.chain.length ? [outcome.certificate.relation] : [],
  );
  const relation = relations.every(r => r !== undefined)
    ? productRelation(relations as Relation[])
    : undefined;
  const owed = runs.map(r => ('result' in r.outcome ? r.outcome.result.pending : undefined)).find(Boolean);
  let correspondence: EntityCorrespondence | undefined;
  const result: TransformationResult<any, any> = {
    pass: { id: parts.id, version: parts.version },
    before: input,
    artifact: assembled,
    changed,
    relation: relation?.kind === 'within' ? 'tolerance' : 'exact',
    edits: runs.reduce((n, r) => n + ('result' in r.outcome ? r.outcome.result.edits : 0), 0),
    preserved: [],
    obligations: [],
    evidence,
    // The union of the parts' composed correspondences; an unchanged part corresponds to itself.
    get correspondence() {
      return (correspondence ??= (() => {
        const sources = new Set<string>(),
          targets = new Set<string>(),
          entries: EntityCorrespondence['entries'][number][] = [];
        runs.forEach(({ outcome }, i) => {
          const c = outcome.certificate.correspondence;
          if (c) {
            c.sourceEntities.forEach(id => sources.add(id));
            c.targetEntities.forEach(id => targets.add(id));
            entries.push(...c.entries);
          } else
            for (const { id } of project(parts.adapter, results[i].artifact.value).entities) {
              sources.add(id);
              targets.add(id);
            }
        });
        return makeCorrespondence(ref(input), ref(assembled), [...sources], [...targets], entries);
      })());
    },
    ...(owed !== undefined ? { pending: owed } : {}),
  };
  const outcome: Outcome<any, any> =
    owed !== undefined
      ? { status: 'undecided', candidate: assembled, result, obligations: [], evidence }
      : { status: changed ? 'accepted' : 'unchanged', result, obligations: [], evidence };
  return {
    outcome,
    choices,
    branch,
    report: {
      id: parts.id,
      status: outcome.status,
      evidence,
      outcome,
      parts: partReports,
      get correspondence() {
        return changed ? result.correspondence : undefined;
      },
    },
  };
}

const stepOf = (term: StepTerm | AttemptTerm): StepTerm => (term.kind === 'attempt' ? term.term : term);
function decidedStep(term: BindTerm, value: unknown, input: Artifact): StepTerm {
  const s = term.body(value, input);
  if (s?.kind !== 'step' || s.decider)
    throw new PassError(
      'badResult',
      `Decider ${term.decider.id}: a decided step's body must return a step without a decider`,
    );
  return s;
}

function* runChain(term: Term, input: Artifact, ctx: RunnerContext): Steps<ChainOutcome> {
  const origin = ctx.origin ?? input;
  const inputs = { ...ctx.inputs, origin };
  const fused = ctx.mode === 'fused';
  if (ctx.pending && ctx.store)
    throw new PassError('badResult', 'A pending chain publishes nothing; give it no store');
  const store = ctx.store;
  const generation = fused && store?.revisions(input.id).length ? store.generation(input.id) : undefined;
  const standaloneChoice = term.kind === 'choose';
  const items = flatten(term);
  // Reserve report slots during preparation to keep reports in term order in either mode.
  const reports: (StepReport | undefined)[] = [];
  const elapsed: number[] = [];
  const obligationsByPosition: (readonly ObligationEvidence[])[] = [];
  const choices: ChoiceRecord[] = [];
  const kept: TransformationResult<any, any>[] = [];
  const parts: Evidence[] = [];
  const spans = term.kind === 'seq' ? term.spanning : [];
  const spanObligations: ObligationEvidence[] = [];
  const held = new Branch();
  const spanPublication = new Publication();
  type Item = {
    readonly term: StepTerm | AttemptTerm;
    readonly step: StepTerm;
    readonly decided?: StepReport['decided'];
    readonly position: number;
    readonly phase: Prepared | Outcome<any, any>;
  };
  const deferred: Item[] = [];
  let discharged = 0;
  const prepared: Prepared[] = [];
  let publishChoice: ((records: Branch, artifact: Artifact) => void) | undefined;
  let directChoice: ChainOutcome | undefined;
  let firstRelation: Relation | undefined;
  let relation: Relation | undefined;
  let current = input;
  let owes: string | undefined;
  let spanningEvidence: Evidence | undefined;
  let lastPrepared: Prepared | undefined;
  let published = false;

  const check = function* (item: Item): Steps<Outcome<any, any> | undefined> {
    const { term, step, phase, position } = item;
    const outcome = 'status' in phase ? phase : yield* phase.discharge();
    obligationsByPosition[position] = outcome.obligations;
    reports[position] = {
      ...(item.decided && { decided: item.decided }),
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

  // Drain the prefix at each choice, keeping its publication held until the fused chain succeeds.
  const discharge = function* (): Steps<Outcome<any, any> | undefined> {
    while (discharged < deferred.length) {
      const item = deferred[discharged++];
      const start = ctx.onStep ? performance.now() : 0;
      const failure = yield* check(item);
      if (ctx.onStep) elapsed[item.position] += performance.now() - start;
      if (failure) return failure;
      if (!('status' in item.phase)) {
        lastPrepared = item.phase;
        if (item.phase.app.cross || item.phase.app.before.id !== item.phase.app.candidate.id)
          publishChoice = undefined;
        held.takePublication(item.phase.app.publication);
      }
    }
  };

  const finish = (failure?: Outcome<any, any>): ChainOutcome => {
    if (directChoice) return directChoice;
    const steps = reports.filter(s => s !== undefined);
    const obligations = [...obligationsByPosition.flat(), ...spanObligations];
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
    const tail =
      lastPart && failure && 'certificate' in failure ? partsOf(lastPart) : lastPart ? [lastPart] : [];
    const evidence = (!failure && alternatives) || all('chain', ...parts, ...tail);
    const cert = certificate(
      {
        ...(choices.length > 0 && { choices }),
        origin: ref(origin),
        input: ref(input),
        ...(!failure || 'result' in failure ? { result: ref(current) } : {}),
        relation,
        evidence: alternatives ?? evidence,
        steps,
      },
      lazyChain(kept.map(r => () => r.correspondence!)),
    );
    if (term.kind === 'step' || term.kind === 'bind') return { ...steps[0].outcome, certificate: cert };
    if (failure && !('result' in failure)) return { ...failure, obligations, evidence, certificate: cert };
    const last = kept.at(-1);
    const single = kept.length === 1 ? last : undefined;
    const result: TransformationResult<any, any> = {
      ...(single?.changes ? { changes: single.changes } : {}),
      ...(single?.derivation ? { derivation: single.derivation } : {}),
      ...(single && 'report' in single ? { report: single.report } : {}),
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
    for (const itemTerm of items) {
      if (itemTerm.kind === 'choose') {
        if (fused) {
          const failure = yield* discharge();
          if (failure) return finish(failure);
        }
        const choiceInput = current;
        const base = fused ? input : choiceInput;
        const gen = fused
          ? generation
          : store?.revisions(base.id).length
            ? store.generation(base.id)
            : undefined;
        const { outcome, branch, publish, timings } = yield* runChoice(
          itemTerm,
          current,
          { ...ctx, origin },
          base,
          gen ?? 0,
        );
        const cert = outcome.certificate;
        firstRelation ??= branch.firstRelation;
        const next = 'result' in outcome ? outcome.result.artifact : undefined;
        choices.push(...cert.choices!);
        const position = reports.length;
        if (standaloneChoice) directChoice = outcome;
        if (cert.steps.length) obligationsByPosition[position] = outcome.obligations;
        cert.steps.forEach((report, i) => {
          reports.push(report);
          if (ctx.onStep && fused) elapsed[position + i] = timings.get(report)!;
        });
        if (cert.chain.length) {
          relation = kept.length
            ? relation && cert.relation && composeRelation(relation, cert.relation)
            : cert.relation;
          // A multi-step winner contributes every link to the enclosing certificate.
          for (const s of cert.steps)
            if ('result' in s.outcome && s.outcome.result.changed) kept.push(s.outcome.result);
          if ('result' in outcome) {
            parts.push(...partsOf(cert.evidence));
            current = outcome.result.artifact;
            owes = outcome.result.pending ?? owes;
          }
          lastPrepared = undefined;
          // A same-lineage suffix carries the original compare-and-swap guard through to publication.
          if (!publishChoice || next?.id !== choiceInput.id) publishChoice = publish;
        }
        if (fused) {
          held.adopt(branch);
        } else {
          if (outcome.status === 'accepted' || outcome.status === 'unchanged') {
            try {
              publish(branch);
            } catch (error) {
              branch.rollback(String(error));
              throw error;
            }
          }
          for (const report of cert.steps) ctx.onStep?.(report, timings.get(report)!);
        }
        if (!('result' in outcome) || (outcome.status === 'undecided' && !ctx.pending))
          return finish(outcome);
        continue;
      }
      if (itemTerm.kind === 'parts') {
        const start = ctx.onStep ? performance.now() : 0;
        const done = yield* runParts(itemTerm, current, origin, ctx);
        const { outcome, report } = done;
        choices.push(...done.choices);
        const position = reports.length;
        reports.push(report);
        obligationsByPosition[position] = outcome.obligations;
        const claimed = report.parts!.flatMap(p =>
          p.certificate.chain.length ? [p.certificate.relation] : [],
        );
        const partsRelation = claimed.every(r => r !== undefined)
          ? productRelation(claimed as Relation[])
          : undefined;
        firstRelation ??= partsRelation;
        if ('result' in outcome && outcome.result.changed) {
          relation = kept.length
            ? relation && partsRelation && composeRelation(relation, partsRelation)
            : partsRelation;
          kept.push(outcome.result);
          parts.push(outcome.evidence);
          current = outcome.result.artifact;
          owes = outcome.result.pending ?? owes;
        }
        if ('result' in outcome && (outcome.status !== 'undecided' || ctx.pending)) {
          if (ctx.branch) ctx.branch.adopt(done.branch);
          else done.branch.commit();
        }
        ctx.onStep?.(report, performance.now() - start);
        if (!('result' in outcome) || (outcome.status === 'undecided' && !ctx.pending))
          return finish(outcome);
        continue;
      }
      const start = ctx.onStep ? performance.now() : 0;
      const decider = itemTerm.kind === 'bind' ? itemTerm.decider : (stepOf(itemTerm).decider ?? undefined);
      const decided = decider && (yield* decideOn(decider, current, ctx.manager));
      const term = itemTerm.kind === 'bind' ? decidedStep(itemTerm, decided!.value, current) : itemTerm;
      const declared = stepOf(term);
      const params = declared.decider ? decided!.value : (declared.params ?? ctx.params);
      // A relation that depends on the application is resolved on this input and these parameters (IRWB-142).
      const step = declared.claims ? { ...declared, relation: declared.claims(current, params) } : declared;
      firstRelation ??= step.relation;
      const pending =
        ctx.pending ?? (step.external && ctx.owed !== undefined ? { reason: ctx.owed } : undefined);
      const phase = yield* prepareApplication(
        step.transformation,
        current,
        {
          origin,
          inputs: ctx.inputs,
          manager: ctx.manager,
          params,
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
      const item = { term, step, phase, decided, position: reports.length };
      reports.push(undefined);
      if (fused && (!('status' in phase) || ('result' in phase && phase.result.changed))) {
        if (ctx.onStep) elapsed[item.position] = performance.now() - start;
        deferred.push(item);
        if (!('status' in phase)) prepared.push(phase);
        current = 'status' in phase ? phase.result!.artifact : phase.app.candidate;
        continue;
      }
      let failure;
      try {
        failure = yield* check(item);
        if (!('status' in phase) && reports[item.position]?.status === 'accepted') {
          if (ctx.branch) ctx.branch.take(phase);
          else phase.publish();
        }
      } catch (error) {
        if (!('status' in phase)) phase.rejected(error);
        throw error;
      } finally {
        if (!('status' in phase)) phase.close(!!ctx.branch && reports[item.position]?.status === 'accepted');
      }
      if (ctx.onStep) {
        const ms = performance.now() - start;
        if (fused) elapsed[item.position] = ms;
        else ctx.onStep(reports[item.position]!, ms);
      }
      if (failure) return finish(failure);
    }
    const failure = yield* discharge();
    if (failure) return finish(failure);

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
        relation: relation ?? firstRelation!,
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
      held.takePublication(spanPublication);
    }
    if (ctx.branch && owes === undefined) {
      if (fused) {
        for (const phase of prepared) ctx.branch.track(phase);
        ctx.branch.adopt(held);
      } else ctx.branch.takePublication(spanPublication);
    } else if (fused && owes === undefined) {
      if (publishChoice) publishChoice(held, current);
      else if (lastPrepared) current = lastPrepared.publish(held);
    } else if (!fused) spanPublication.commit();
    published = owes === undefined;
    return finish();
  } catch (error) {
    for (const phase of prepared) phase.rejected(error);
    throw error;
  } finally {
    if (ctx.branch) ctx.branch.firstRelation = firstRelation;
    for (const phase of prepared) phase.close(published);
    if (!published && fused) held.rollback('Chain was not published');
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
    runChain(normalized, input, { ...ctx, sync: true }),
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
  return orThrow(await driveAsync(applySteps(t, before, options)));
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
  return orThrow(driveSync(applySteps(t, before, options), `Pass ${t.id}`));
}
