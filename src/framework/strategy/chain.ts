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
 * IRWB-131-A (T7 lane 7B, guide IRWB-122 sections 6.2, 6.3, 6.6): two more forms.
 *   - `choose(id, alternatives, cost)` runs every alternative as a nested chain on the current artifact (no store,
 *     the same origin and mode), drops the refused ones and keeps one accepted alternative by `decide`
 *     (`choose.ts`): the first accepted is the incumbent and stays unless a comparison holds. The winner is adopted
 *     as if it had been written in the chain (its steps, relation and evidence), and with a store it is re-run to
 *     publish it. The choice is recorded in `Certificate.choices`, beside the meaning evidence. In fused mode a
 *     `choose` is a discharge point: the steps before it are discharged (and published) first. Under `pending` or
 *     an owed alternative nothing is measured and the first accepted-or-owed alternative goes on (`pending`). A
 *     sampled cost runs only under the asynchronous driver.
 *   - `bind(decider, t)` is a step whose parameter the decider computes from the step's input; the step's report
 *     records the decided value.
 *
 * The outcome is the runner's `Outcome` plus a certificate: where the run started (`input`), what `within`
 * claims are anchored at (`origin`), the result, the composed relation and its evidence, each step's report,
 * the kept steps' correspondences (`chain`) and their composition, computed when
 * first read. `composeCertificate` is `seq` stated on certificates. A thrown error is a fault.
 */
import { driveAsync, driveSync, wait, type Steps } from '../core/steps.js';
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
import type { Cost, Observation } from '../measure/index.js';
import { decide, type ChooseOptions, type Decision } from './choose.js';

export type { ChooseOptions } from './choose.js';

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
  /** `bind`: the parameter is computed from the step's input. */
  readonly decider?: Decider<any, any>;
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
/** Computes the alternatives from the current artifact. Untrusted: what it proposes is checked like anything else. */
export interface Proposer {
  readonly id: string;
  readonly version: string;
  alternatives(current: Artifact<any>): readonly Alternative[];
}
export interface ChooseTerm {
  readonly kind: 'choose';
  readonly id: string;
  /** In order; the first is the incumbent. */
  readonly alternatives: readonly Alternative[] | Proposer;
  readonly cost: Cost<any>;
  readonly options: ChooseOptions;
}
export type Term = StepTerm | SeqTerm | AttemptTerm | ChooseTerm;

/** Computes a step's parameter from its input. Untrusted: the step's `eligible` and obligations check the value. */
export interface Decider<S, P> {
  readonly id: string;
  readonly version: string;
  decide(input: Artifact<S>): P | Promise<P>;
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
  const r = options.relation as { kind?: unknown } | undefined;
  if (r !== undefined && r?.kind !== 'exact' && r?.kind !== 'within')
    throw new Error(`Step ${t.id} must declare its relation`);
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
/** One choice among alternatives by a cost; the first alternative is the incumbent. */
export function choose(
  id: string,
  alternatives: readonly Alternative[] | Proposer,
  cost: Cost<any>,
  options: ChooseOptions = {},
): ChooseTerm {
  if (Array.isArray(alternatives)) namesOf(id, alternatives);
  return { kind: 'choose', id, alternatives, cost, options };
}
const namesOf = (id: string, alternatives: readonly Alternative[]) => {
  const names = alternatives.map(a => a.name);
  if (!names.length || new Set(names).size !== names.length)
    throw new Error(`choose ${id} needs alternatives with distinct names`);
  return alternatives;
};
/** A step whose parameter `decider` computes from the step's input (a decided parameter, T7-5 (c)). */
export function bind<S, P>(
  decider: Decider<S, P>,
  t: Transformation<S, any, P> | CrossTransformation<S, any, any, P>,
  options: Omit<StepOptions, 'params'> = {},
): StepTerm {
  return { ...step(t, options), decider };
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
  /** `bind`: which decider gave the step its parameter, and the value. */
  readonly decided?: { readonly by: string; readonly value: unknown };
}
/** What one `choose` did: every alternative, every comparison and the choice. */
export interface ChoiceRecord {
  readonly id: string;
  readonly cost: {
    readonly id: string;
    readonly version: string;
    readonly unit: string;
    readonly kind: Cost<any>['kind'];
  };
  /** `id@version`, when the alternatives were proposed. */
  readonly proposer?: string;
  /** The first accepted alternative (the first alternative when none was accepted). */
  readonly incumbent: string;
  readonly chosen: string;
  readonly reason: Decision['reason'] | 'only-one-accepted' | 'none-accepted' | 'pending';
  readonly alternatives: readonly {
    readonly name: string;
    readonly status: Outcome<any>['status'];
    readonly result?: RevisionRef;
    readonly relation?: Relation;
    /** The alternative's outcome evidence: for a refusal, the evidence that refused it. */
    readonly evidence: Evidence;
    readonly refusal?: string;
    readonly refused?: Outcome<any>['refused'];
    readonly observation?: Observation;
  }[];
  readonly comparisons: readonly Evidence[];
  /** Looks taken; 0 when nothing was measured. */
  readonly looks: number;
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
  /** One record per `choose` that ran, in the order they ran; absent when none did. */
  readonly choices?: readonly ChoiceRecord[];
}

type ChainOutcome = Outcome<any, any> & { readonly certificate: Certificate };
type Prepared = PreparedApplication<any>;

const ref = (a: Artifact): RevisionRef => ({ artifact: a.id, revision: a.revision });
const flatten = (term: Term): (StepTerm | AttemptTerm | ChooseTerm)[] =>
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

const choicesOf = (choices: readonly ChoiceRecord[]) => (choices.length ? { choices } : {});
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
      ...choicesOf([...(a.choices ?? []), ...(b.choices ?? [])]),
    },
    lazyChain(
      [a.chain, b.chain].flatMap(chain => Array.from({ length: chain.length }, (_, i) => () => chain[i])),
    ),
  );
}

function* runChain(term: Term, input: Artifact, ctx: RunContext, sync = false): Steps<ChainOutcome> {
  const origin = ctx.origin ?? input;
  const inputs = { ...ctx.inputs, origin };
  const fused = ctx.mode === 'fused';
  if (ctx.pending && ctx.store)
    throw new PassError('badResult', 'A pending chain publishes nothing; give it no store');
  const store = ctx.store;
  const generationOf = (a: Artifact) =>
    fused && store?.revisions(a.id).length ? store.generation(a.id) : undefined;
  // a fused segment: the steps prepared on one candidate and published together (a `choose` starts a new one)
  let segment = input;
  let generation = generationOf(input);
  const items = flatten(term);
  // Reserve report slots during preparation to keep reports in term order in either mode.
  const reports: (StepReport | undefined)[] = [];
  const elapsed: number[] = [];
  const kept: TransformationResult<any, any>[] = [];
  const parts: Evidence[] = [];
  const choices: ChoiceRecord[] = [];
  const spans = term.kind === 'seq' ? term.spanning : [];
  const spanObligations: ObligationEvidence[] = [];
  let held = new Publication();
  const spanPublication = new Publication();
  const deferred: {
    readonly term: StepTerm | AttemptTerm;
    readonly step: StepTerm;
    readonly position: number;
    readonly phase: Prepared | Outcome<any, any>;
    readonly decided?: StepReport['decided'];
  }[] = [];
  let discharged = 0;
  let relation: Relation | undefined;
  let firstClaimed: Relation | undefined;
  let current = input;
  let owes: string | undefined;
  let spanningEvidence: Evidence | undefined;
  let lastPrepared: Prepared | undefined;
  let published = false;

  const check = function* (item: (typeof deferred)[number]): Steps<Outcome<any, any> | undefined> {
    const { term, step, phase, position, decided } = item;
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
      ...(decided ? { decided } : {}),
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

  // fused: discharge the steps prepared since the last discharge point, in order
  const discharge = function* (): Steps<Outcome<any, any> | undefined> {
    while (discharged < deferred.length) {
      const item = deferred[discharged++];
      const start = ctx.onStep ? performance.now() : 0;
      const failure = yield* check(item);
      if (ctx.onStep) elapsed[item.position] += performance.now() - start;
      if (failure) return failure;
      if (!('status' in item.phase)) {
        lastPrepared = item.phase;
        for (const record of item.phase.app.publication.prepared) held.hold(record);
      }
    }
  };

  /**
   * The chosen alternative's outcome, adopted as if its term had been written here: its reports, its kept steps
   * (one correspondence each), its relation after the prefix's and its evidence parts. A refusal is returned.
   */
  const adopt = (o: ChainOutcome, times: readonly number[]): Outcome<any, any> | undefined => {
    const c = o.certificate;
    c.steps.forEach((report, i) => {
      const position = reports.push(report) - 1;
      if (fused) elapsed[position] = times[i] ?? 0;
      else ctx.onStep?.(report, times[i] ?? 0);
    });
    const changed = c.steps.flatMap(s =>
      'result' in s.outcome && s.outcome.result.changed ? [s.outcome.result] : [],
    );
    if (changed.length) {
      relation = kept.length ? relation && c.relation && composeRelation(relation, c.relation) : c.relation;
      firstClaimed ??= c.relation;
      kept.push(...changed);
    }
    choices.push(...(c.choices ?? []));
    if (!('result' in o)) return o;
    if (o.result.changed) {
      parts.push(...partsOf(c.evidence));
      current = o.result.artifact;
      owes = o.result.pending ?? owes;
      if (o.status === 'undecided' && !ctx.pending) return o;
    }
    return;
  };

  const runChoose = function* (
    choice: ChooseTerm,
  ): Steps<{ outcome: ChainOutcome; times: readonly number[]; record: ChoiceRecord }> {
    const { id, cost } = choice;
    if (cost.kind === 'sampled' && sync)
      throw new Error(
        `choose ${id}: cost ${cost.id}@${cost.version} is sampled; a measured choice runs only under the asynchronous driver (run)`,
      );
    const proposer = Array.isArray(choice.alternatives) ? undefined : (choice.alternatives as Proposer);
    const alternatives = namesOf(
      id,
      proposer ? proposer.alternatives(current) : (choice.alternatives as Alternative[]),
    );
    const nested = (onStep: RunContext['onStep'], withStore: boolean): RunContext => ({
      ...ctx,
      origin,
      store: withStore ? store : undefined,
      onStep,
    });
    const runs: { outcome: ChainOutcome; times: number[] }[] = [];
    for (const alternative of alternatives) {
      const times: number[] = [];
      const outcome = yield* runChain(
        alternative.term,
        current,
        nested((_, ms) => times.push(ms), false),
        sync,
      );
      runs.push({ outcome, times });
    }
    // accepted, unchanged or owed: the alternatives with a result; the rest are refusals, dropped and recorded
    const usable = runs.flatMap((r, i) => ('result' in r.outcome ? [i] : []));
    const owed = ctx.pending !== undefined || usable.some(i => runs[i].outcome.status === 'undecided');
    let winner: number;
    let reason: ChoiceRecord['reason'];
    let decision: Decision | undefined;
    if (!usable.length) [winner, reason] = [0, 'none-accepted'];
    else if (owed) [winner, reason] = [usable[0], 'pending'];
    else if (usable.length === 1) [winner, reason] = [usable[0], 'only-one-accepted'];
    else {
      const results = usable.map(
        i => (runs[i].outcome as { result: TransformationResult<any, any> }).result.artifact,
      );
      decision = yield* decide(cost, results, choice.options);
      [winner, reason] = [usable[decision.winner], decision.reason];
    }
    const measured = new Map(decision?.observations.map((o, k) => [usable[k], o]));
    const record: ChoiceRecord = {
      id,
      cost: { id: cost.id, version: cost.version, unit: cost.unit, kind: cost.kind },
      ...(proposer ? { proposer: `${proposer.id}@${proposer.version}` } : {}),
      incumbent: alternatives[usable[0] ?? 0].name,
      chosen: alternatives[winner].name,
      reason,
      alternatives: runs.map(({ outcome: o }, i) => ({
        name: alternatives[i].name,
        status: o.status,
        ...('result' in o ? { result: ref(o.result.artifact), relation: o.certificate.relation } : {}),
        evidence: o.evidence,
        ...('error' in o ? { refusal: 'reason' in o ? o.reason : o.error.message } : {}),
        ...(o.refused ? { refused: o.refused } : {}),
        ...(measured.has(i) ? { observation: measured.get(i)! } : {}),
      })),
      comparisons: decision?.comparisons ?? [],
      looks: decision?.looks ?? 0,
    };
    const chosen = runs[winner];
    if (!store || chosen.outcome.status !== 'accepted' || !chosen.outcome.result.changed)
      return { ...chosen, record };
    // publish the winner: run it again with the store; a nondeterministic alternative is a fault
    const times: number[] = [];
    const again = yield* runChain(
      alternatives[winner].term,
      current,
      nested((_, ms) => times.push(ms), true),
      sync,
    );
    if (
      again.status !== 'accepted' ||
      again.result.artifact.revision !== chosen.outcome.result.artifact.revision
    )
      throw new PassError(
        'badResult',
        `choose ${id}: alternative ${alternatives[winner].name} gave another outcome when run again to publish it`,
      );
    return { outcome: again, times, record };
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
    const evidence =
      (!failure && alternatives) || all('chain', ...parts, ...(lastPart ? partsOf(lastPart) : []));
    const cert = certificate(
      {
        origin: ref(origin),
        input: ref(input),
        ...(!failure || 'result' in failure ? { result: ref(current) } : {}),
        relation,
        evidence: alternatives ?? evidence,
        steps,
        ...choicesOf(choices),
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
      if (term.kind === 'choose') {
        // a discharge point: the alternatives run on a checked (and, with a store, published) input
        if (fused) {
          const failure = yield* discharge();
          if (failure) return finish(failure);
          if (owes === undefined && lastPrepared) current = lastPrepared.publish(held);
          lastPrepared = undefined;
          held = new Publication();
        }
        const { outcome, times, record } = yield* runChoose(term);
        // the chosen alternative's own choices come first
        const failure = adopt(outcome, times);
        choices.push(record);
        if (failure) return finish(failure);
        segment = current;
        generation = generationOf(current);
        continue;
      }
      const step = term.kind === 'attempt' ? term.term : term;
      const pending =
        ctx.pending ?? (step.external && ctx.owed !== undefined ? { reason: ctx.owed } : undefined);
      const start = ctx.onStep ? performance.now() : 0;
      const decided = step.decider && {
        by: `${step.decider.id}@${step.decider.version}`,
        value: yield* wait(step.decider.decide(current)),
      };
      const phase = yield* prepareApplication(
        step.transformation,
        current,
        {
          origin,
          inputs: ctx.inputs,
          manager: ctx.manager,
          params: decided ? decided.value : (step.params ?? ctx.params),
          outputId: step.outputId,
          ensures: step.also,
          store: pending ? undefined : store,
          pending,
          auditPreservation: ctx.auditPreservation,
        },
        {
          claimed: step.relation,
          checks: step.obligations,
          fusedBase: fused ? segment : undefined,
          fusedGeneration: generation,
          lazy: fused,
          deferView: fused || store === undefined,
        },
      );
      const item = { term, step, phase, position: reports.length, ...(decided ? { decided } : {}) };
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
        // the first item's claim, as before; a leading choose's is its winner's (the first kept)
        relation: (relation ??
          (items[0].kind === 'choose'
            ? firstClaimed
            : (items[0].kind === 'attempt' ? items[0].term : items[0]).relation))!,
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
    else if (owes === undefined) held.commit();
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
    runChain(normalized, input, ctx, true),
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
