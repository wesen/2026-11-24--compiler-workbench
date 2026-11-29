/**
 * IRWB-081-A (IRWB-079 lane 0C), on the runner since IRWB-100-A (IRWB-099 lane 2A): transformations composed as a
 * term, run in two modes, with a certificate. Design doc IRWB-079 section 4.6; phase 2 guide section 4.
 *
 * A term is a `step` (a transformation with its relation and its obligations), a `seq` of terms, or an
 * `attemptStep` (Stratego's `try`: the step, or the identity when it refuses in a way the caller tolerates). A
 * `seq` may carry checks that span it (`spanning`): obligations on the chain's input and result, for a claim no
 * single step's observation establishes.
 *
 * Every step is the runner's own application, in its phases (passes/transformation.ts): `prepareSteps` makes the
 * candidate (needs, requires, eligible, prepare, writes), `dischargeSteps` checks every `ensures` (the
 * transformation's own or the step's checks, then the step's `also`) and every preservation claim, and `publish`
 * is its one publication point. The two modes differ only in order and publication:
 *   - stepwise: prepare, discharge and publish one step at a time; a refusal names its step;
 *   - fused:    prepare every step (each cross-IR candidate a stage, made an artifact when something needs it, and
 *               its correspondence completed on first read), discharge every step, then publish the result once.
 * So "same artifact, same composed correspondence, same evidence" holds by construction wherever every step that
 * runs is accepted or refuses in a way it does not tolerate. A tolerated rejection is skipped stepwise; fused has
 * prepared the later steps on its output and rejects the run. `attemptStep` tolerates only `ineligible` unless the
 * caller says more, so that boundary is the caller's statement.
 *
 * The outcome is the runner's `Outcome` (outcome.ts) plus a certificate: the origin, the result, the composed
 * relation, `all` over the evidence of the steps that contributed, each step's report (its status, evidence,
 * outcome and correspondence), the kept steps' correspondences (`chain`) and their composition, computed when first
 * read. A thrown error is a fault.
 */
import { driveAsync, driveSync, type Steps } from '../core/steps.js';
import type { Artifact } from '../core/types.js';
import { composeCorrespondence, type EntityCorrespondence, type RevisionRef } from '../ir/index.js';
import type { IRStore } from '../ir/index.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import { PassError, realize } from '../passes/define-pass.js';
import {
  dischargeSteps,
  isCross,
  prepareSteps,
  type ApplicationInputs,
  type CrossTransformation,
  type Ensures,
  type ObligationEvidence,
  type Prepared,
  type Transformation,
  type TransformationResult,
} from '../passes/transformation.js';
import type { Outcome } from '../passes/outcome.js';
import { all, declared, type Check, type Evidence } from '../check/evidence.js';
import { Publication, type Application } from '../check/application.js';
import { composeRelation, relationOf, type Relation } from '../relation.js';

type AnyTransformation = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;
type Refusal = 'ineligible' | 'rejected' | 'undecided';

export interface StepTerm {
  readonly kind: 'step';
  readonly id: string;
  readonly transformation: AnyTransformation;
  readonly relation: Relation;
  /** Checks in place of the transformation's own `ensures`; absent, its `ensures`, run by the runner. */
  readonly obligations?: readonly Check<Application<any, any>>[];
  /** Obligations of this step after its own (the runner's `TransformationOptions.ensures`). */
  readonly also: readonly Ensures<any, any, any>[];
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
  /** The refusals that leave the identity instead of ending the chain (default `['ineligible']`). */
  readonly tolerate: readonly Refusal[];
}
export type Term = StepTerm | SeqTerm | AttemptTerm;

export interface StepOptions {
  /** The step's relation; absent, the transformation's (`claimed`), or its spelling on `observe`. */
  readonly relation?: Relation;
  /** The observation the spelling is normalized on; absent, the transformation's own relation. */
  readonly observe?: string;
  /** Checks on the application in place of the transformation's `ensures`; absent, its `ensures`. */
  readonly obligations?: readonly Check<Application<any, any>>[];
  /** Obligations added after the step's own (e.g. Typed's meaning contract). */
  readonly also?: readonly Ensures<any, any, any>[];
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
    relation:
      options.relation ??
      (options.observe !== undefined || !t.claimed
        ? relationOf(t.relation, options.observe ?? outputIR(t))
        : t.claimed),
    ...(options.obligations !== undefined ? { obligations: options.obligations } : {}),
    also: options.also ?? [],
    ...(options.params !== undefined ? { params: options.params } : {}),
    ...(options.external !== undefined ? { external: options.external } : {}),
    ...(options.outputId !== undefined ? { outputId: options.outputId } : {}),
  };
}
const asTerm = (x: Term | AnyTransformation): Term => ('kind' in x ? x : step(x));

export function seq(...terms: readonly (Term | AnyTransformation)[]): SeqTerm {
  return { kind: 'seq', terms: terms.map(asTerm), spanning: [] };
}
/**
 * `try` on a step: the step, or the identity when it refuses in a way `tolerate` lists (default: only when it is
 * ineligible, so a failed check ends the chain in both modes unless the caller tolerates it).
 */
export function attemptStep(
  t: StepTerm | AnyTransformation,
  options: { readonly tolerate?: readonly Refusal[] } = {},
): AttemptTerm {
  const s = asTerm(t);
  if (s.kind !== 'step') throw new Error('attemptStep takes a step (an attempt of a sequence is not built)');
  return { kind: 'attempt', term: s, tolerate: options.tolerate ?? ['ineligible'] };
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
  /** IRWB-100-A: owe every step's obligations, with this reason; nothing is published (give no store). */
  readonly pending?: { readonly reason: string };
  readonly params?: unknown;
  /** Values today's checks read beside `origin` (e.g. Tix's `toleranceRule`). */
  readonly inputs?: ApplicationInputs;
}

export interface StepReport {
  readonly id: string;
  readonly status: Outcome<unknown>['status'];
  readonly evidence: Evidence;
  /** The step's application, as the runner's outcome (absent for a step prepared and never checked). */
  readonly outcome?: Outcome<any, any>;
  /** The step's correspondence (completed when first read in fused mode); absent when it made no candidate. */
  readonly correspondence?: EntityCorrespondence;
}
export interface Certificate {
  /** What `within` claims are anchored at (`RunContext.origin`, default the input). */
  readonly origin: RevisionRef;
  /** Where the chain started. */
  readonly input: RevisionRef;
  readonly result?: RevisionRef;
  /** Composed over the steps that contributed; undefined where the law is partial (different observations). */
  readonly relation: Relation | undefined;
  /** `all` over the evidence of the steps that contributed, then the spanning checks'. */
  readonly evidence: Evidence;
  /** Composed when first read; undefined when no step changed the input. */
  readonly correspondence: EntityCorrespondence | undefined;
  /** The contributing steps' correspondences, in order (each step's own). */
  readonly chain: readonly EntityCorrespondence[];
  readonly steps: readonly StepReport[];
}

const ref = (a: Artifact): RevisionRef => ({ artifact: a.id, revision: a.revision });
const flatten = (t: Term): { step: StepTerm; tolerate: readonly Refusal[] }[] =>
  t.kind === 'step'
    ? [{ step: t, tolerate: [] }]
    : t.kind === 'attempt'
      ? [{ step: t.term, tolerate: t.tolerate }]
      : t.terms.flatMap(flatten);
const compose = (chain: readonly EntityCorrespondence[]) => {
  let composed: EntityCorrespondence | undefined;
  return () =>
    (composed ??= chain.length
      ? chain
          .slice(1)
          .reduce((a, b) => composeCorrespondence(a, realize(b), { maxPairs: 10_000_000 }), realize(chain[0]))
      : undefined);
};
const composeAll = (rs: readonly Relation[]): Relation | undefined =>
  rs.length
    ? rs.slice(1).reduce<Relation | undefined>((r, s) => r && composeRelation(r, s), rs[0])
    : undefined;

function certificateOf(
  input: Artifact,
  origin: Artifact,
  result: Artifact | undefined,
  relations: readonly Relation[],
  evidence: Evidence,
  chain: readonly EntityCorrespondence[],
  steps: readonly StepReport[],
): Certificate {
  const composed = compose(chain);
  return {
    origin: ref(origin),
    input: ref(input),
    ...(result ? { result: ref(result) } : {}),
    relation: composeAll(relations),
    evidence,
    get correspondence() {
      return composed();
    },
    chain,
    steps,
  };
}

/**
 * The certificate of `a` followed by `b`: what `run(seq(a, b))` certifies, by `seq`'s associativity: the relations
 * composed, the evidence conjoined, the correspondences composed when read. Undefined unless `b` starts where `a`
 * ended, and, when `b` claims a `within` relation, unless `b` was anchored at `a`'s origin (a bound about another
 * anchor does not compose).
 */
export function composeCertificate(a: Certificate, b: Certificate): Certificate | undefined {
  const same = (x: RevisionRef, y: RevisionRef) => x.artifact === y.artifact && x.revision === y.revision;
  if (!same(a.result ?? a.input, b.input)) return undefined;
  if (b.relation?.kind === 'within' && !same(a.origin, b.origin)) return undefined;
  const chain = [...a.chain, ...b.chain],
    composed = compose(chain);
  return {
    origin: a.origin,
    input: a.input,
    ...((b.result ?? a.result) ? { result: b.result ?? a.result } : {}),
    relation: !a.chain.length
      ? b.relation
      : !b.chain.length
        ? a.relation
        : a.relation && b.relation && composeRelation(a.relation, b.relation),
    evidence: all('chain', ...(a.evidence.parts ?? [a.evidence]), ...(b.evidence.parts ?? [b.evidence])),
    get correspondence() {
      return composed();
    },
    chain,
    steps: [...a.steps, ...b.steps],
  };
}

/** A step the chain keeps: its prepared application, and the outcome its obligations gave. */
interface Kept {
  readonly step: StepTerm;
  readonly prepared: Prepared;
  outcome?: Outcome<any, any>;
  slot: number;
}

function* runChain(
  term: Term,
  input: Artifact,
  ctx: RunContext,
): Steps<Outcome<any, any> & { certificate: Certificate }> {
  const origin = (ctx.origin ?? input) as Artifact;
  const fused = ctx.mode === 'fused';
  const items = flatten(term);
  const spans = term.kind === 'seq' ? term.spanning : [];
  if (ctx.pending && ctx.store)
    throw new PassError('badResult', 'A pending chain publishes nothing; give it no store');
  const reports: StepReport[] = [];
  const kept: Kept[] = [];
  /** Every prepared step not yet published or released (fused: all of them until the one publication). */
  const open: Prepared[] = [];
  let spanHeld: Publication | undefined;
  let current = input,
    reason = 'the chain was abandoned at an asynchronous step',
    published = false;

  const certificate = (result: Artifact | undefined, extra: readonly Evidence[] = []): Certificate =>
    certificateOf(
      input,
      origin,
      result,
      kept.map(k => k.step.relation),
      all(
        'chain',
        ...kept.map(k => k.outcome?.evidence ?? declared(k.step.id, 'unknown', 'not checked')),
        ...extra,
      ),
      kept.map(k => k.prepared.app.correspondence),
      reports,
    );
  const obligationsOf = (): ObligationEvidence[] => kept.flatMap(k => k.outcome?.obligations ?? []);
  const report = (k: Kept, o: Outcome<any, any>) => {
    k.outcome = o;
    reports[k.slot] = {
      id: k.step.id,
      status: o.status,
      evidence: o.evidence,
      outcome: o,
      correspondence: k.prepared.app.correspondence,
    };
  };
  /** The chain's result: the runner's accepted outcome shape over the kept steps, or the pending one. */
  const resultOf = (
    artifact: Artifact,
    cert: Certificate,
    pending?: string,
  ): TransformationResult<any, any> => {
    const steps = kept.map(k => k.outcome!).filter(o => 'result' in o) as {
      result: TransformationResult<any, any>;
    }[];
    return {
      pass: { id: 'chain', version: '1' },
      before: input,
      artifact,
      changed: kept.length > 0,
      relation: kept.every(k => k.step.relation.kind === 'exact') ? 'exact' : 'tolerance',
      get correspondence() {
        return cert.correspondence;
      },
      edits: steps.reduce((n, o) => n + o.result.edits, 0),
      preserved: steps.flatMap(o => o.result.preserved),
      obligations: obligationsOf(),
      evidence: cert.evidence,
      ...(pending !== undefined ? { pending } : {}),
    } as TransformationResult<any, any>;
  };
  /** The chain ends at a refusal it does not tolerate: the step's own outcome, with the chain's certificate. */
  const refusedBy = (o: Outcome<any, any>, extra: readonly Evidence[] = []) => {
    const candidate = 'candidate' in o ? realize(o.candidate) : undefined;
    const cert = certificate(candidate, extra);
    return {
      ...o,
      ...(candidate ? { candidate } : {}),
      evidence: cert.evidence,
      obligations: obligationsOf(),
      certificate: cert,
    } as Outcome<any, any> & { certificate: Certificate };
  };
  const release = (why: string) => {
    for (const p of open.splice(0)) p.release(why);
  };

  try {
    for (const { step: s, tolerate } of items) {
      const owed = ctx.pending?.reason ?? (s.external && ctx.owed !== undefined ? ctx.owed : undefined);
      const p = yield* prepareSteps(s.transformation, current, {
        manager: ctx.manager,
        ...(fused || owed !== undefined ? {} : { store: ctx.store }),
        params: s.params ?? ctx.params,
        inputs: { ...(ctx.inputs ?? {}), origin },
        origin,
        ...(s.outputId !== undefined ? { outputId: s.outputId } : {}),
        ...(s.obligations ? { checks: s.obligations } : {}),
        ensures: s.also,
        claimed: s.relation,
        lazy: fused,
        ...(owed !== undefined ? { pending: { reason: owed } } : {}),
      });
      if ('status' in p) {
        reports.push({ id: s.id, status: p.status, evidence: p.evidence, outcome: p });
        if (p.status === 'unchanged' || tolerate.includes('ineligible')) continue;
        reason = `${s.id}: ${'reason' in p ? p.reason : p.status}`;
        const cert = certificate(undefined);
        return { ...p, obligations: [...obligationsOf(), ...p.obligations], certificate: cert };
      }
      open.push(p);
      const k: Kept = {
        step: s,
        prepared: p,
        slot:
          reports.push({
            id: s.id,
            status: 'undecided',
            evidence: declared(s.id, 'unknown', 'not checked'),
            correspondence: p.app.correspondence,
          }) - 1,
      };
      kept.push(k);
      if (owed !== undefined) {
        report(k, yield* dischargeSteps(p, { owed }));
        current = p.candidate;
        // an external step left owed ends the chain: nothing after it can be published
        if (!ctx.pending) break;
        continue;
      }
      if (!fused) {
        const o = yield* dischargeSteps(p);
        report(k, o);
        if (o.status !== 'accepted') {
          open
            .pop()!
            .release((reason = `Pass ${s.id} rejected: ${'error' in o ? o.error.message : o.status}`));
          kept.pop();
          if (tolerate.includes(o.status as Refusal)) continue;
          return refusedBy(o, [o.evidence]);
        }
        open.pop()!.publish();
      }
      current = p.candidate;
    }

    // fused: every candidate is made; now every step's obligations, in chain order
    if (fused)
      for (const k of kept) {
        if (k.outcome) continue; // owed
        const o = yield* dischargeSteps(k.prepared);
        report(k, o);
        if (o.status !== 'accepted') {
          reason = `Pass ${k.step.id} rejected: ${'error' in o ? o.error.message : o.status}`;
          // a refused step contributes nothing; the steps after it were never checked
          const at = kept.indexOf(k);
          kept.splice(at);
          return refusedBy(o, [o.evidence]);
        }
      }

    const owedStep = kept.find(k => k.outcome?.status === 'undecided');
    if (owedStep) {
      const cert = certificate(realize(current));
      const evidence = cert.evidence;
      if (ctx.pending)
        return {
          status: 'undecided',
          candidate: realize(current),
          result: resultOf(realize(current), cert, ctx.pending.reason),
          evidence,
          obligations: obligationsOf(),
          certificate: cert,
        };
      return {
        status: 'undecided',
        candidate: realize(current),
        evidence,
        obligations: obligationsOf(),
        error: new PassError('contractRejected', evidence.reason ?? 'owed'),
        certificate: cert,
      };
    }

    // the checks that span the chain, on its input and result
    const result = realize(current);
    let spanEvidence: Evidence[] = [];
    const held = kept.map(k => k.prepared.app.publication);
    if (spans.length && kept.length) {
      const publication = new Publication();
      const chain = kept.map(k => k.prepared.app.correspondence),
        composed = compose(chain);
      const app: Application<any, any> = {
        step: 'chain',
        before: input,
        candidate: result,
        origin,
        relation: composeAll(kept.map(k => k.step.relation)) ?? kept[0].step.relation,
        spelling: 'exact',
        get correspondence() {
          return composed()!;
        },
        params: ctx.params,
        inputs: { ...(ctx.inputs ?? {}), origin },
        facts: {},
        ...(ctx.manager ? { manager: ctx.manager } : {}),
        cross: input.id !== result.id,
        ports: () => ({ inputs: { input, origin }, outputs: { output: result } }),
        publication,
        chain,
      };
      held.push(publication);
      spanHeld = publication;
      const parts: Evidence[] = [];
      for (const c of spans) {
        const e = (yield c.run(app)) as Evidence;
        parts.push(e);
        if (e.verdict === 'fails') break;
      }
      const e = all('spanning', ...parts);
      spanEvidence = [e];
      if (e.verdict !== 'holds') {
        reason = `spanning: ${e.reason ?? e.verdict}`;
        const cert = certificate(result, spanEvidence);
        const error = new PassError('contractRejected', `spanning: ${e.reason ?? e.verdict}`);
        return {
          status: e.verdict === 'fails' ? 'rejected' : 'undecided',
          candidate: result,
          evidence: cert.evidence,
          obligations: obligationsOf(),
          error,
          refused: { phase: 'ensures', id: 'spanning' },
          certificate: cert,
        };
      }
      // stepwise: the steps are published; the spanning checks' records are committed now
      if (!fused) publication.commit();
    }
    if (fused && kept.length) kept[kept.length - 1].prepared.publish(held, { store: ctx.store, from: input });
    open.length = 0;
    published = true;
    const cert = certificate(result, spanEvidence);
    return {
      status: kept.length ? 'accepted' : 'unchanged',
      result: resultOf(result, cert),
      evidence: cert.evidence,
      obligations: obligationsOf(),
      certificate: cert,
    };
  } catch (error) {
    reason = `the chain failed: ${(error as Error).message}`;
    throw error;
  } finally {
    if (!published) {
      release(reason);
      spanHeld?.rollback(reason);
    }
  }
}

/** Run a term (or one transformation) under the asynchronous driver. */
export function run(
  term: Term | AnyTransformation,
  input: Artifact<any>,
  ctx: RunContext = {},
): Promise<Outcome<any, any> & { readonly certificate: Certificate }> {
  return driveAsync(runChain(asTerm(term), input, ctx));
}
/** The same steps under the synchronous driver; it throws when a step answers with a promise. */
export function runSync(
  term: Term | AnyTransformation,
  input: Artifact<any>,
  ctx: RunContext = {},
): Outcome<any, any> & { readonly certificate: Certificate } {
  return driveSync(runChain(asTerm(term), input, ctx), 'run');
}
