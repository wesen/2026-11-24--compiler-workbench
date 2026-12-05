/**
 * IRWB-001 E6, IRWB-052, IRWB-119 (lane 5B-3): transformations and analyses as strategy plan leaves.
 *
 * A plan is data: its leaves name an algorithm by id and exact version, and something must map those names to code
 * (`strategy/registry.ts`). These two adapters are that mapping for the framework's own units of work. A plan leaf is
 * one application on the one runner loop: its `steps` yield `runSteps(step(t, …))` (`strategy/chain.ts`), so it runs
 * under whichever driver runs the plan (`execute`, `executeSync`) and its result is the runner's, with the pass's own
 * obligations and any added to it. The plan keeps the record (`ctx.record('pass', …)`); the results themselves are
 * reported through `onResult` so a host (the workbench's revision timeline, Tix's schedule) can keep them.
 *
 * What a plan sees of the application is decided by the outcome's status, not by the error's code: an obligation that
 * refused or could not decide (`rejected`, `undecided`) is a rejection a plan can recover from (`attempt`, `fork`,
 * `chooseBest` keep the candidate's input), while an `ineligible` input is a fault of the plan (decision 5B-5 (a):
 * Tix's `scheduleWith` relies on a refused decision failing the plan).
 */
import type { Artifact } from '../core/types.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import { driveAsync, type Steps } from '../core/steps.js';
import type { AnalysisDefinition } from '../contracts/types.js';
import type { IRStore } from '../ir/index.js';
import type { Needs } from '../passes/define-pass.js';
import type { Ensures, Transformation, TransformationResult } from '../passes/transformation.js';
import { runSteps, step } from './chain.js';
import type { AlgorithmContext, StrategyAlgorithm } from './ir.js';

export interface TransformationLeafOptions {
  /** Needed when a pass declares `needs` or `preserves`, or carries a v6 contract among its obligations. */
  readonly manager?: AnalysisManager;
  readonly store?: IRStore;
  /** The application's origin (r0), the anchor its obligations compare the candidate with; absent, the input. */
  readonly origin?: Artifact<any>;
  /** Added to the transformation's own `ensures` (not substituted): e.g. Typed's meaning check on every pass. */
  readonly also?: readonly Ensures<any, any, any>[];
  /** Every result the leaf produced, changed or not (a host's revision timeline). */
  readonly onResult?: (result: TransformationResult<any>) => void;
}

const isArtifact = (x: unknown): x is Artifact<any> =>
  !!x && typeof x === 'object' && typeof (x as Artifact).revision === 'string' && 'value' in (x as object);

/** One transformation as a `transform` leaf: a plan applies it to its current value and gets the next revision. */
export function passAlgorithm<S>(
  pass: Transformation<S, Needs, any>,
  options: TransformationLeafOptions = {},
): StrategyAlgorithm {
  function* steps(ctx: AlgorithmContext, input: unknown, args: unknown): Steps<unknown> {
    if (!isArtifact(input))
      ctx.reject('not-an-artifact', `${pass.id} needs an artifact as its current value`);
    const o = yield* runSteps(step(pass, { params: args, also: options.also }), input as Artifact<S>, {
      manager: options.manager,
      store: options.store,
      origin: options.origin,
    });
    if ('result' in o) {
      options.onResult?.(o.result);
      ctx.record('pass', {
        pass: pass.id,
        changed: o.result.changed,
        edits: o.result.edits,
        revision: o.result.artifact.revision,
      });
      return o.result.artifact;
    }
    // an obligation that failed or could not decide: a candidate a plan may discard, as a refusal always was
    if (o.status === 'rejected' || o.status === 'undecided')
      ctx.reject('contract-rejected', o.error.message, o.error.evidence);
    throw o.error; // ineligible: no candidate, so the plan fails (Tix's schedule reads that as a failed execution)
  }
  return {
    id: pass.id,
    version: pass.version,
    kind: 'transform',
    description: pass.description,
    steps,
    run: (ctx, input, args) => driveAsync(steps(ctx, input, args)),
  };
}

/** One analysis as an `analysis` leaf: its value is what a `require` node binds for a later step. */
export function analysisAlgorithm<S, R>(
  def: AnalysisDefinition<S, R>,
  options: { manager: AnalysisManager },
): StrategyAlgorithm {
  function* steps(ctx: AlgorithmContext, input: unknown): Steps<unknown> {
    if (!isArtifact(input)) ctx.reject('not-an-artifact', `${def.id} needs an artifact`);
    return (yield* options.manager.analyseSteps(def, input as Artifact<S>)).value;
  }
  return {
    id: def.id,
    version: def.version,
    kind: 'analysis',
    description: def.description,
    steps,
    run: (ctx, input) => driveAsync(steps(ctx, input)),
  };
}
