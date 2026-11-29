/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): the four backend steps of steps.ts as one term, beside
 * `lowerImageStepped` and `lowerImageValidated`, which it does not change.
 *
 *   backendChain(o) = seq(select, attemptStep(coalesce), allocate, encode)       [, spanning rv32.image-agrees]
 *
 * `run(backendChain(o), blocks, { mode: 'stepwise' })` checks and publishes step by step, as `lowerImageStepped`;
 * `{ mode: 'fused' }` makes the four stages in memory, checks each on its own stage, and publishes the image once,
 * as `lowerImageValidated` (framework/strategy/chain.ts). Every step's relation is exact on `typed.run` (the
 * result, trap class and memory of each function on each input), which the machine interpreter, the equation
 * validator and the decoder each establish for their step.
 *
 * With `selection: 'symbolic'` (IRWB-075-A), selection's obligation is J1's check as the core's combinators:
 * `byParts` over the blocks, each block `firstDecided(symbolic, sampled)`. The symbolic part reads the block's
 * outcome from one `validateSelection` of the selected code; the sampled part is `rv32.mach-agrees`' own
 * differential on the cases of the block's function, run once per function. The facts are the step's `needs`,
 * given to the check by the application (no side table).
 */
import type { Check } from '../../framework/check/evidence.js';
import { contractCheck, type Application } from '../../framework/check/application.js';
import type { Artifact } from '../../framework/core/types.js';
import { makeCorrespondence } from '../../framework/ir/index.js';
import { exact } from '../../framework/relation.js';
import { attemptStep, seq, spanning, step, type SeqTerm } from '../../framework/strategy/chain.js';
import type { TypedBlocks } from '../model.js';
import { coverEntries, type Rv32Image } from './image.js';
import type { Rv32Mach } from './mach.js';
import type { BackendOptionsInput } from './options.js';
import { loweringContract, type ImageCheckParams } from './run.js';
import type { SelectionFacts } from './select-check.js';
import {
  backendSteps,
  selectionEvidence,
  stepFunctions,
  type SelectionCheck,
  type StepFunctions,
} from './steps.js';

/** The observation every backend step is exact on. */
export const TYPED_RUN = 'typed.run';

export interface BackendChainOptions {
  /** The backend's options (`BackendOptionsInput`); r0 lowerings use `{}`. */
  readonly options?: BackendOptionsInput;
  /** The cases of the sampled checks. */
  readonly check?: ImageCheckParams;
  readonly fns?: Partial<StepFunctions>;
  /** Selection's check: `'sampled'` (default, `rv32.mach-agrees`) or `'symbolic'` (J1, by blocks). */
  readonly selection?: SelectionCheck;
  /** Also check the image against the revision on the emulator (`rv32.image-agrees`), spanning the chain. */
  readonly endToEnd?: boolean;
}

type SelectionApp = Application<TypedBlocks, Rv32Mach>;

/** J1's selection check on the analyses the application resolved for selection. */
export function symbolicSelection(check: ImageCheckParams = {}): Check<SelectionApp> {
  return {
    id: 'rv32.select',
    version: '1',
    run: app => selectionEvidence(app.before, app.candidate, app.facts as unknown as SelectionFacts, check),
  };
}

/**
 * The image's `covers` as the program-to-image correspondence (the composed chain relates the same pairs), over the
 * entity lists the first and last steps' correspondences already hold: no projection is computed again.
 */
function covered(app: Application<any, any>) {
  const blocks = app.before as Artifact<TypedBlocks>,
    image = app.candidate as Artifact<Rv32Image>;
  const chain = app.chain!;
  return makeCorrespondence(
    { artifact: blocks.id, revision: blocks.revision },
    { artifact: image.id, revision: image.revision },
    chain[0].sourceEntities,
    chain[chain.length - 1].targetEntities,
    coverEntries(blocks, image.value, image.id),
  );
}

/** The backend as one term: select ; attemptStep(coalesce) ; allocate ; encode. */
export function backendChain(o: BackendChainOptions = {}): SeqTerm {
  const steps = backendSteps(o.check, { ...stepFunctions, ...o.fns }, 'sampled');
  const params = { options: o.options ?? {} };
  const relation = exact(TYPED_RUN, 'input');
  const chain = seq(
    step(steps.select, {
      relation,
      params,
      ...(o.selection === 'symbolic'
        ? { obligations: [symbolicSelection(o.check) as Check<Application<any, any>>] }
        : {}),
    }),
    attemptStep(step(steps.coalesce, { relation, params })),
    step(steps.allocate, { relation, params }),
    step(steps.encode, { relation, params }),
  );
  return o.endToEnd
    ? spanning(
        chain,
        contractCheck(loweringContract(o.check), {
          bind: app => ({ inputs: { program: app.before }, outputs: { image: app.candidate } }),
          correspondence: covered,
        }),
      )
    : chain;
}
