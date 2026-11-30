/**
 * IRWB-105 (IRWB-099 lane 2B): the four backend steps of steps.ts as one term on the strategy chain
 * (framework/strategy/chain.ts), and the two lowerings as its two modes:
 *
 *   backendTerm(o) = seq(select, attemptStep(coalesce), allocate, encode)       [, spanning rv32.image-agrees]
 *
 *   lowerImageStepped    stepwise: each step checked and published in turn (`validate: false`: every step pending)
 *   lowerImageValidated  fused: the stages made in memory, every step checked, the image published once; selection
 *                        has no check of its own ('elimination'), so a refusal of the spanning check blames it
 *
 * Every step's relation is exact on `typed.run` (the result, trap class and memory of each function on each input),
 * which the machine interpreter, the equation validator and the decoder each establish for their step. Coalescing
 * is attempted with the default tolerance: when no function chose it, it is skipped; when its check refuses, the run
 * is rejected in either mode. A refusal is `StepRejected`, read off the outcome and its certificate.
 */
import type { AnalysisManager } from '../../framework/contracts/analysis-manager.js';
import { contractCheck } from '../../framework/check/application.js';
import type { Artifact } from '../../framework/core/types.js';
import {
  makeCorrespondence,
  traceBack,
  type EntityCorrespondence,
  type IRStore,
} from '../../framework/ir/index.js';
import type { Outcome } from '../../framework/passes/outcome.js';
import type { TransformationResult } from '../../framework/passes/transformation.js';
import { exact } from '../../framework/relation.js';
import {
  attemptStep,
  run,
  seq,
  spanning,
  step,
  type Certificate,
  type SeqTerm,
} from '../../framework/strategy/chain.js';
import { storeOf } from '../ir.js';
import type { TypedBlocks } from '../model.js';
import type { Lowered } from './compile.js';
import { coverEntries, imageCorrespondence, type Rv32Image } from './image.js';
import type { Rv32Mach } from './mach.js';
import type { BackendOptionsInput } from './options.js';
import { loweringContract, type ImageCheckParams } from './run.js';
import {
  backendSteps,
  firstDisagreement,
  stepFunctions,
  type SelectionCheck,
  type StepFunctions,
  type StepProblem,
} from './steps.js';

/** The observation every backend step is exact on. */
export const TYPED_RUN = 'typed.run';

export interface BackendTermOptions {
  /** The backend's options (`BackendOptionsInput`); r0 lowerings use `{}`. */
  readonly options?: BackendOptionsInput;
  /** The cases of the sampled checks. */
  readonly check?: ImageCheckParams;
  readonly fns?: Partial<StepFunctions>;
  /**
   * Selection's check: `'sampled'` (default, `rv32.mach-agrees`), `'symbolic'` (J1, by blocks), or `'elimination'`
   * (none of its own: the spanning check's refusal is selection's).
   */
  readonly selection?: SelectionCheck | 'elimination';
  /** Also check the image against the revision on the emulator (`rv32.image-agrees`), spanning the chain. */
  readonly endToEnd?: boolean;
  /** The image's id (default `img:PROGRAM`). */
  readonly id?: string;
}

/** The backend as one term: select ; attemptStep(coalesce) ; allocate ; encode. */
export function backendTerm(o: BackendTermOptions = {}): SeqTerm {
  const steps = backendSteps(
    o.check,
    { ...stepFunctions, ...o.fns },
    o.selection === 'symbolic' ? 'symbolic' : 'sampled',
  );
  const params = { options: o.options ?? {} };
  const relation = exact(TYPED_RUN, 'input');
  const term = seq(
    step(steps.select, { relation, params, ...(o.selection === 'elimination' ? { obligations: [] } : {}) }),
    attemptStep(step(steps.coalesce, { relation, params })),
    step(steps.allocate, { relation, params }),
    step(steps.encode, { relation, params, outputId: o.id }),
  );
  return o.endToEnd
    ? spanning(term, {
        establishes: relation,
        ...contractCheck(loweringContract(o.check), {
          bind: app => ({ inputs: { program: app.before }, outputs: { image: app.candidate } }),
          // the image's `covers`, over the entity lists the first and last steps' correspondences already hold
          correspondence: app => {
            const blocks = app.before as Artifact<TypedBlocks>,
              image = app.candidate as Artifact<Rv32Image>,
              chain = app.chain!;
            return makeCorrespondence(
              { artifact: blocks.id, revision: blocks.revision },
              { artifact: image.id, revision: image.revision },
              chain[0].sourceEntities,
              chain[chain.length - 1].targetEntities,
              coverEntries(blocks, image.value, image.id),
            );
          },
        }),
      })
    : term;
}

/** A blamed instruction traced to the typed.blocks revision. */
export interface StepTrace {
  readonly problem: StepProblem;
  /** The statements the instruction came from, through the correspondences of the steps before the rejected one. */
  readonly statements: readonly string[];
  /** Every typed.blocks entity it came from. */
  readonly entities: readonly string[];
}
/** A step's check rejected its candidate: which step, what it blames, and where that came from in the source. */
export class StepRejected extends Error {
  constructor(
    readonly step: string,
    readonly check: string,
    readonly traces: readonly StepTrace[],
    readonly evidence: unknown,
    cause: unknown,
  ) {
    super(
      `${step} rejected by ${check}: ${(cause as Error).message}` +
        (traces[0]?.statements.length ? ` [from ${traces[0].statements.join(', ')}]` : ''),
    );
    this.name = 'StepRejected';
    this.cause = cause;
  }
}

type Refused = Extract<Outcome<any, any>, { readonly error: unknown }> & {
  readonly certificate: Certificate;
};

/**
 * A refused run as `StepRejected` (an ineligible step's error is rethrown). The step is the refused step, or
 * `spanned` when the spanning check refused; the check is the refusing obligation (a v6 contract by its failing
 * check); the problems are that obligation's, or, when selection is blamed without any, its first disagreeing case
 * located on the selected stage the outcome holds. Each problem is traced back through the correspondences of the
 * steps before the refused one (the certificate's chain; none before selection).
 */
function rejection(
  o: Refused,
  blocks: Artifact<TypedBlocks>,
  check: ImageCheckParams | undefined,
  spanned: string,
) {
  if (o.status === 'ineligible') return o.error;
  const cert = o.certificate;
  const refused = cert.steps.find(s => s.status === 'rejected' || s.status === 'undecided');
  const stepId = refused?.id ?? spanned;
  const evidence = o.obligations.findLast(x => x.phase === 'ensures' && x.id === o.refused?.id)?.check;
  const checkId =
    evidence?.method === 'contract'
      ? (evidence.parts?.find(p => p.verdict !== 'holds')?.claim ?? evidence.claim)
      : (o.refused?.id ?? stepId);
  let problems = (evidence?.detail as { problems?: StepProblem[] } | undefined)?.problems ?? [];
  if (!problems.length && stepId === 'rv32.select') {
    const made = cert.steps[0].outcome;
    const mach = 'result' in made ? made.result.artifact : 'candidate' in made ? made.candidate : undefined;
    if (mach) problems = firstDisagreement(blocks, (mach as Artifact<Rv32Mach>).value, check);
  }
  const chain = refused ? cert.chain : [];
  const st = storeOf(blocks.value);
  const traces = problems.slice(0, 8).map((problem): StepTrace => {
    let entities: string[] = [];
    try {
      entities = chain.length && problem.input ? traceBack(chain, problem.input) : [];
    } catch {
      // an entity the chain does not have (the witness named none): the covers below still say where it came from
    }
    if (!entities.length) entities = [...(problem.covers ?? [])];
    else if (stepId === 'rv32.select')
      for (const c of problem.covers ?? []) if (!entities.includes(c)) entities.push(c);
    return { problem, entities, statements: entities.filter(e => st.get(e)?.kind === 'stmt') };
  });
  return new StepRejected(stepId, checkId, traces, { ...(o.error.evidence as object), problems }, o.error);
}

export interface SteppedLowering extends Lowered {
  /** Each step that made a stage, in order, with its result (candidate, correspondence, obligations). */
  readonly steps: readonly { readonly id: string; readonly result: TransformationResult<any, any> }[];
  /** The correspondences of the steps, typed.blocks first; `correspondence` is their composition. */
  readonly chain: readonly EntityCorrespondence[];
  readonly certificate: Certificate;
}

/**
 * The lowering as checked steps (the term, stepwise): select, coalesce (when chosen), allocate, encode, each applied
 * by the runner with its `ensures` and published to `store` when given. The image is `compileImage`'s; the
 * correspondence is the composition of the steps', computed when first read. With `validate: false` every step is
 * pending: the same image, no check, nothing published.
 */
export async function lowerImageStepped(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly store?: IRStore;
    readonly id?: string;
    readonly fns?: Partial<StepFunctions>;
    readonly validate?: boolean;
    /** IRWB-075-A: selection's check, `'sampled'` (default) or `'symbolic'` (`rv32.select-symbolic`). */
    readonly selection?: SelectionCheck;
    /**
     * Also run today's end-to-end check, `rv32.image-agrees`, on the finished image against the revision: the
     * emulator on the bytes, independent of the machine interpreter and its arithmetic.
     */
    readonly endToEnd?: boolean;
  },
): Promise<SteppedLowering> {
  const { manager, check, fns, selection = 'sampled', endToEnd, id } = opts;
  const o = await run(backendTerm({ options, check, fns, selection, endToEnd, id }), blocks, {
    manager,
    ...(opts.validate === false
      ? { pending: { reason: 'lowerImageStepped: validate is off' } }
      : { store: opts.store }),
  });
  if (!('result' in o)) throw rejection(o, blocks, check, 'rv32.end-to-end');
  const certificate = o.certificate;
  return {
    image: o.result.artifact,
    get correspondence() {
      return certificate.correspondence!;
    },
    steps: certificate.steps.flatMap(s =>
      'result' in s.outcome ? [{ id: s.id, result: s.outcome.result }] : [],
    ),
    chain: certificate.chain,
    certificate,
  };
}

/**
 * The same checks without publishing the stages (the term, fused): its stages are made in memory, coalescing and
 * allocation proved by `rv32.equations`, the encoding checked word by word (`rv32.decodes`), and then, spanning the
 * chain, the lowering's own contract, `rv32.image-agrees`, on the finished image.
 *
 * Selection has no check of its own here unless `selection: 'symbolic'`; it is found by elimination. An image that
 * passes the static validators and disagrees with the evaluator was selected wrongly (or breaks an assumption the
 * validators state); the disagreeing case is located to a statement on the selected stage (`locateSelection`).
 * Nothing is published unless every check passes.
 */
export async function lowerImageValidated(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly store?: IRStore;
    readonly id?: string;
    readonly fns?: Partial<StepFunctions>;
    /** Run `rv32.image-agrees` after the static validators (default true). */
    readonly endToEnd?: boolean;
    /** IRWB-075-A: `'symbolic'` gives selection `rv32.select-symbolic`, before the other checks. */
    readonly selection?: SelectionCheck;
  },
): Promise<
  Lowered & {
    readonly result: TransformationResult<TypedBlocks, Rv32Image>;
    readonly certificate: Certificate;
  }
> {
  const { manager, store, check, fns, id } = opts;
  const selection = opts.selection === 'symbolic' ? 'symbolic' : 'elimination';
  const term = backendTerm({ options, check, fns, selection, endToEnd: opts.endToEnd !== false, id });
  const o = await run(term, blocks, { manager, store, mode: 'fused' });
  if (!('result' in o)) throw rejection(o, blocks, check, 'rv32.select');
  const image = o.result.artifact as Artifact<Rv32Image>;
  let correspondence: EntityCorrespondence | undefined;
  return {
    image,
    // the image's `covers`, as the lowering `typed.lower-rv32` declares them (the chain relates the same pairs)
    get correspondence() {
      return (correspondence ??= imageCorrespondence(blocks, image));
    },
    result: o.result,
    certificate: o.certificate,
  };
}
