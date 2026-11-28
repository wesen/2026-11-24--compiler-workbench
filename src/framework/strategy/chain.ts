/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): transformations composed as a term, run in two modes, with a
 * certificate. Design doc IRWB-079 section 4.6.
 *
 * A term is a `step` (a transformation with its relation and its obligations as checks), a `seq` of terms, or an
 * `attemptStep` (Stratego's `try`: the step, or the identity when it is ineligible or rejected). A `seq` may carry
 * checks that span it (`spanning`): obligations on the chain's input and result, for a claim no single step's
 * observation establishes.
 *
 * Both modes make every candidate the same way, with today's runner as a `pending` application (needs, requires,
 * eligible, prepare, the writes check; no ensures, nothing published), and check every obligation the same way,
 * as a `Check` on that step's own `Application` (its before, candidate and correspondence). They differ only in
 * order and publication:
 *   - stepwise: prepare, check and publish one step at a time; a failure names its step;
 *   - fused:    prepare every step, then check every step, then publish the result once.
 * So the law "same artifact, same composed correspondence, same evidence" holds by construction wherever every
 * step that runs is accepted. Where an attempted step's check fails, stepwise skips it and goes on; fused has
 * already prepared the later steps on its output and rejects the whole application (the boundary of the law).
 *
 * The outcome is a value (accepted, unchanged, ineligible, rejected, undecided), and carries a certificate: the
 * origin, the result, the composed relation, `all` over the evidence of the steps that contributed, each step's
 * status, and the composed correspondence, computed when first read. A thrown error is a fault.
 */
import { driveAsync, driveSync, type Steps } from '../core/steps.js';
import type { Artifact } from '../core/types.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import type { AnalysisDefinition, PreparedTransformation } from '../contracts/types.js';
import { composeCorrespondence, type EntityCorrespondence, type IRStore } from '../ir/index.js';
import { PassError, publishAccepted } from '../passes/define-pass.js';
import {
  isCross,
  runTransformation,
  type ApplicationInputs,
  type ContractPorts,
  type CrossTransformation,
  type Transformation,
} from '../passes/transformation.js';
import { all, declared, type Check, type Evidence } from '../check/evidence.js';
import { Publication, fromEnsures, type Application } from '../check/application.js';
import { composeRelation, relationOf, type Relation } from '../relation.js';

type AnyTransformation = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;

export interface StepTerm {
  readonly kind: 'step';
  readonly id: string;
  readonly transformation: AnyTransformation;
  readonly relation: Relation;
  readonly obligations: readonly Check<Application<any, any>>[];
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
  readonly spanning: readonly Check<Application<any, any>>[];
}
export interface AttemptTerm {
  readonly kind: 'attempt';
  readonly term: StepTerm;
}
export type Term = StepTerm | SeqTerm | AttemptTerm;

export interface StepOptions {
  /** The step's relation; absent, today's spelling on `observe` (`relationOf`). */
  readonly relation?: Relation;
  /** The observation today's spelling is normalized on; absent, the output IR's id. */
  readonly observe?: string;
  /** The step's obligations; absent, its transformation's `ensures`, each as a check (`fromEnsures`). */
  readonly obligations?: readonly Check<Application<any, any>>[];
  readonly params?: unknown;
  readonly external?: string;
  readonly outputId?: string;
}
const outputIR = (t: AnyTransformation): string => (isCross(t) ? t.to.ir.id : t.ir.id);

export function step(t: AnyTransformation, options: StepOptions = {}): StepTerm {
  return {
    kind: 'step',
    id: t.id,
    transformation: t,
    relation: options.relation ?? relationOf(t.relation, options.observe ?? outputIR(t)),
    obligations: options.obligations ?? t.obligations.ensures.map(e => fromEnsures(t, e)),
    ...(options.params !== undefined ? { params: options.params } : {}),
    ...(options.external !== undefined ? { external: options.external } : {}),
    ...(options.outputId !== undefined ? { outputId: options.outputId } : {}),
  };
}
const asTerm = (x: Term | AnyTransformation): Term => ('kind' in x ? x : step(x));

export function seq(...terms: readonly (Term | AnyTransformation)[]): SeqTerm {
  return { kind: 'seq', terms: terms.map(asTerm), spanning: [] };
}
/** `try` on a step: the step, or the identity when it is ineligible or rejected (not when it is undecided). */
export function attemptStep(t: StepTerm | AnyTransformation): AttemptTerm {
  const s = asTerm(t);
  if (s.kind !== 'step') throw new Error('attemptStep takes a step (an attempt of a sequence is not built)');
  return { kind: 'attempt', term: s };
}
/** The sequence with checks on its input and result. */
export function spanning(term: SeqTerm, ...checks: readonly Check<Application<any, any>>[]): SeqTerm {
  return { ...term, spanning: [...term.spanning, ...checks] };
}

export interface RunContext {
  /** The chain's origin, the anchor of `within` relations (default: the input). */
  readonly origin?: Artifact<unknown>;
  readonly manager?: AnalysisManager;
  readonly store?: IRStore;
  readonly mode?: 'stepwise' | 'fused';
  /** Leave the obligations of external steps owed, with this reason. */
  readonly owed?: string;
  readonly params?: unknown;
  /** Values today's checks read beside `origin` (e.g. Tix's `toleranceRule`). */
  readonly inputs?: ApplicationInputs;
}

export type Status = 'accepted' | 'unchanged' | 'ineligible' | 'rejected' | 'undecided';
export interface RevisionRef {
  readonly artifact: string;
  readonly revision: string;
}
export interface StepReport {
  readonly id: string;
  readonly status: Status;
  readonly evidence: Evidence;
}
export interface Certificate {
  readonly origin: RevisionRef;
  readonly result?: RevisionRef;
  /** Composed over the steps that contributed; undefined where the law is partial (different observations). */
  readonly relation: Relation | undefined;
  /** `all` over the evidence of the steps that contributed, then the spanning checks'. */
  readonly evidence: Evidence;
  /** Composed when first read; undefined when no step changed the input. */
  readonly correspondence: EntityCorrespondence | undefined;
  readonly steps: readonly StepReport[];
}
export type Outcome<Out = unknown> =
  | {
      readonly status: 'accepted' | 'unchanged';
      readonly artifact: Artifact<Out>;
      readonly evidence: Evidence;
      readonly certificate: Certificate;
    }
  | {
      readonly status: 'ineligible';
      readonly reason: string;
      readonly evidence: Evidence;
      readonly certificate: Certificate;
    }
  | { readonly status: 'rejected'; readonly evidence: Evidence; readonly certificate: Certificate }
  | {
      readonly status: 'undecided';
      readonly evidence: Evidence;
      readonly candidate?: Artifact<Out>;
      readonly certificate: Certificate;
    };

/** One step's candidate, made in memory. */
interface Made {
  readonly step: StepTerm;
  readonly optional: boolean;
  readonly before: Artifact;
  readonly after: Artifact;
  readonly correspondence: EntityCorrespondence;
  readonly app: Application<any, any>;
}

const ref = (a: Artifact): RevisionRef => ({ artifact: a.id, revision: a.revision });
const flatten = (t: Term): { step: StepTerm; optional: boolean }[] =>
  t.kind === 'step'
    ? [{ step: t, optional: false }]
    : t.kind === 'attempt'
      ? [{ step: t.term, optional: true }]
      : t.terms.flatMap(flatten);

/** The candidate of one step, by today's runner without its ensures; `illegal` is ineligibility. */
function* make(
  s: StepTerm,
  optional: boolean,
  before: Artifact,
  origin: Artifact,
  ctx: RunContext,
): Steps<Made | { readonly ineligible: string } | 'unchanged'> {
  const t = s.transformation;
  const params = s.params ?? ctx.params,
    inputs = { ...(ctx.inputs ?? {}), origin };
  let result;
  try {
    result = yield* runTransformation(t as Transformation<any, any, any>, before, {
      manager: ctx.manager,
      params,
      inputs,
      ...(s.outputId !== undefined ? { outputId: s.outputId } : {}),
      pending: { reason: 'checked by the chain runner' },
    });
  } catch (e) {
    if (e instanceof PassError && e.code === 'illegal') return { ineligible: e.message };
    throw e;
  }
  if (!result.changed) return 'unchanged';
  const after = result.artifact as Artifact,
    correspondence = result.correspondence!;
  const facts: Record<string, unknown> = {};
  for (const [name, def] of Object.entries((t.needs ?? {}) as Record<string, AnalysisDefinition<any, any>>))
    facts[name] = (yield* ctx.manager!.analyseSteps(def, before)).value;
  const cross = isCross(t) ? t : undefined;
  const app: Application<any, any> = {
    step: s.id,
    before,
    candidate: after,
    origin,
    relation: s.relation,
    spelling: t.relation,
    correspondence,
    params,
    inputs,
    facts,
    ...(ctx.manager ? { manager: ctx.manager } : {}),
    cross: !!cross,
    ports: (): ContractPorts =>
      cross?.bind?.({ before, candidate: after, relation: t.relation, params, inputs }) ?? {
        inputs: { input: before, ...inputs },
        outputs: { output: after },
      },
    publication: new Publication(),
  };
  return { step: s, optional, before, after, correspondence, app };
}

/** Every obligation of a step on its application, stopping at the first failure; owed when external. */
function* checkAll(
  id: string,
  checks: readonly Check<Application<any, any>>[],
  app: Application<any, any>,
  owed: string | undefined,
): Steps<Evidence> {
  if (owed !== undefined) return all(id, ...checks.map(c => declared(c.id, 'unknown', `owed: ${owed}`)));
  if (!checks.length) return declared(id, 'holds', 'no obligation: the producer declares it');
  const parts: Evidence[] = [];
  for (const c of checks) {
    const e = (yield c.run(app)) as Evidence;
    parts.push(e);
    if (e.verdict === 'fails') break;
  }
  return all(id, ...parts);
}

/**
 * The one publication point of `m`'s candidate, continuing the lineage of `from` (the step's input stepwise, the
 * chain's input fused), with every held record committed inside it (F33). The head and generation are the
 * runner's: a cross-IR output advances its own lineage's head when it has one; a same-IR output advances `from`.
 */
function publish(m: Made, from: Artifact, ctx: RunContext, held: readonly Publication[]): void {
  const store = ctx.store,
    t = m.step.transformation,
    after = m.after;
  let head: Artifact | undefined, generation: number | undefined;
  if (store) {
    store.retain(from);
    if (isCross(t)) {
      if (store.revisions(after.id).length) {
        head = store.head(after.id);
        generation = store.generation(after.id);
      }
    } else if (after.id === from.id) {
      head = from;
      generation = store.generation(from.id);
    }
  }
  const records = {
    execution: { status: 'prepared' },
    commit: () => held.forEach(p => p.commit()),
    rollback: (reason?: string) => held.forEach(p => p.rollback(reason ?? 'not published')),
  } as unknown as PreparedTransformation;
  publishAccepted(t, store, head, after, records, generation);
}

function* runChain(term: Term, input: Artifact, ctx: RunContext): Steps<Outcome> {
  const origin = (ctx.origin ?? input) as Artifact;
  const fused = ctx.mode === 'fused';
  const items = flatten(term);
  const spans = term.kind === 'seq' ? term.spanning : [];
  // one report per step in chain order; a made step's report is filled in when its checks have run
  const reports: StepReport[] = [];
  const slot = new Map<Made, number>();
  const contributed: Made[] = [];
  const evidenceOf = new Map<Made, Evidence>();
  let current = input;

  const relationOfChain = (): Relation | undefined => {
    let r: Relation | undefined;
    contributed.forEach((m, i) => (r = i === 0 ? m.step.relation : r && composeRelation(r, m.step.relation)));
    return r;
  };
  const composer = () => {
    const chain = contributed.map(m => m.correspondence);
    let composed: EntityCorrespondence | undefined;
    return () =>
      (composed ??= chain.length
        ? chain.slice(1).reduce((a, b) => composeCorrespondence(a, b, { maxPairs: 10_000_000 }), chain[0])
        : undefined);
  };
  const certificate = (result: Artifact | undefined, extra: readonly Evidence[] = []): Certificate => {
    const composed = composer();
    return {
      origin: ref(origin),
      ...(result ? { result: ref(result) } : {}),
      relation: relationOfChain(),
      evidence: all('chain', ...contributed.map(m => evidenceOf.get(m)!), ...extra),
      get correspondence() {
        return composed();
      },
      steps: reports,
    };
  };
  const report = (m: Made, status: Status, evidence: Evidence) =>
    (reports[slot.get(m)!] = { id: m.step.id, status, evidence });
  /** The chain ends without a result: `extra` is the evidence of what failed and is not among the steps kept. */
  const failure = (extra: readonly Evidence[], candidate: Artifact | undefined): Outcome => {
    const certificate_ = certificate(candidate, extra);
    return certificate_.evidence.verdict === 'fails'
      ? { status: 'rejected', evidence: certificate_.evidence, certificate: certificate_ }
      : {
          status: 'undecided',
          evidence: certificate_.evidence,
          ...(candidate ? { candidate } : {}),
          certificate: certificate_,
        };
  };
  const ownChecks = (m: Made) =>
    checkAll(
      m.step.id,
      m.step.obligations,
      m.app,
      m.step.external && ctx.owed !== undefined ? ctx.owed : undefined,
    );
  /** A made step's checks have answered: keep it (`holds`), or say how the chain ends. */
  const settle = (
    m: Made,
    evidence: Evidence,
    held: readonly Publication[],
  ): 'kept' | 'skipped' | Outcome => {
    evidenceOf.set(m, evidence);
    if (evidence.verdict === 'holds') {
      report(m, 'accepted', evidence);
      return 'kept';
    }
    held.forEach(p => p.rollback(`${m.step.id}: ${evidence.reason ?? evidence.verdict}`));
    report(m, evidence.verdict === 'fails' ? 'rejected' : 'undecided', evidence);
    const at = contributed.indexOf(m);
    if (!fused && m.optional && evidence.verdict === 'fails') {
      contributed.splice(at, 1);
      return 'skipped';
    }
    // a rejected step contributes nothing; an undecided one's candidate is the chain's (its checks are owed)
    contributed.splice(evidence.verdict === 'fails' ? at : at + 1);
    return evidence.verdict === 'fails' ? failure([evidence], undefined) : failure([], m.after);
  };

  for (const { step: s, optional } of items) {
    const made = yield* make(s, optional, current, origin, ctx);
    if (made === 'unchanged') {
      reports.push({ id: s.id, status: 'unchanged', evidence: declared(s.id, 'holds', 'unchanged') });
      continue;
    }
    if ('ineligible' in made) {
      const evidence = declared(s.id, 'unknown', made.ineligible);
      reports.push({ id: s.id, status: 'ineligible', evidence });
      if (optional) continue;
      const c = certificate(undefined);
      return { status: 'ineligible', reason: made.ineligible, evidence, certificate: c };
    }
    slot.set(
      made,
      reports.push({ id: s.id, status: 'undecided', evidence: declared(s.id, 'unknown', 'not checked') }) - 1,
    );
    contributed.push(made);
    if (!fused) {
      const settled = settle(made, yield* ownChecks(made), [made.app.publication]);
      if (settled === 'skipped') continue;
      if (settled !== 'kept') return settled;
      publish(made, made.before, ctx, [made.app.publication]);
    }
    current = made.after;
  }

  // fused: every candidate is made; now every step's obligations, in chain order
  const held: Publication[] = [];
  if (fused)
    for (const m of [...contributed]) {
      held.push(m.app.publication);
      const settled = settle(m, yield* ownChecks(m), held);
      if (settled !== 'kept') return settled as Outcome;
    }

  // the checks that span the chain, on its input and result
  let spanEvidence: Evidence[] = [];
  if (spans.length && contributed.length) {
    const publication = new Publication();
    const composed = composer();
    const app: Application<any, any> = {
      step: 'chain',
      before: input,
      candidate: current,
      origin,
      relation: relationOfChain() ?? contributed[0].step.relation,
      spelling: 'exact',
      get correspondence() {
        return composed()!;
      },
      params: ctx.params,
      inputs: { ...(ctx.inputs ?? {}), origin },
      facts: {},
      ...(ctx.manager ? { manager: ctx.manager } : {}),
      cross: input.id !== current.id,
      ports: () => ({ inputs: { input, origin }, outputs: { output: current } }),
      publication,
      chain: contributed.map(m => m.correspondence),
    };
    const e = yield* checkAll('spanning', spans, app, undefined);
    spanEvidence = [e];
    held.push(publication);
    if (e.verdict !== 'holds') {
      held.forEach(p => p.rollback(`spanning: ${e.reason ?? e.verdict}`));
      return failure([e], current);
    }
    // stepwise: the steps are published; the spanning checks' records are committed now
    if (!fused) publication.commit();
  }
  if (fused && contributed.length) publish(contributed[contributed.length - 1], input, ctx, held);
  const cert = certificate(current, spanEvidence);
  return {
    status: contributed.length ? 'accepted' : 'unchanged',
    artifact: current,
    evidence: cert.evidence,
    certificate: cert,
  };
}

/** Run a term (or one transformation) under the asynchronous driver. */
export function run(
  term: Term | AnyTransformation,
  input: Artifact<any>,
  ctx: RunContext = {},
): Promise<Outcome<any>> {
  return driveAsync(runChain(asTerm(term), input, ctx));
}
/** The same steps under the synchronous driver; it throws when a step answers with a promise. */
export function runSync(
  term: Term | AnyTransformation,
  input: Artifact<any>,
  ctx: RunContext = {},
): Outcome<any> {
  return driveSync(runChain(asTerm(term), input, ctx), 'run');
}
