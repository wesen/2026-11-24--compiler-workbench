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
import { byParts, firstDecided, type Check, type Evidence } from '../../framework/check/evidence.js';
import { contractCheck, fromDifferential, type Application } from '../../framework/check/application.js';
import {
  differentialSpec,
  runDifferential,
  type DifferentialInvariant,
  type DifferentialSpec,
} from '../../framework/contracts/differential.js';
import type { Artifact } from '../../framework/core/types.js';
import { makeCorrespondence } from '../../framework/ir/index.js';
import { exact } from '../../framework/relation.js';
import { attemptStep, seq, spanning, step, type SeqTerm } from '../../framework/strategy/chain.js';
import { casesFrom, type Case } from '../evaluate.js';
import { storeOf } from '../ir.js';
import type { TypedBlocks } from '../model.js';
import { coverEntries, type Rv32Image } from './image.js';
import { machId, showInsn, type Rv32Mach } from './mach.js';
import type { BackendOptionsInput } from './options.js';
import { loweringContract, type ImageCheckParams } from './run.js';
import { validateSelection, type BlockOutcome, type SelectionFacts } from './select-check.js';
import {
  backendSteps,
  locateSelection,
  selectionContract,
  stepFunctions,
  type SelectionCheck,
  type StepFunctions,
  type StepProblem,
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
type Part = readonly [SelectionApp, BlockOutcome];

/** J1's selection check: by blocks, each the symbolic decision or, failing that, its function's sampled cases. */
export function symbolicSelection(check: ImageCheckParams = {}): Check<SelectionApp> {
  const contract = selectionContract(check);
  const spec = differentialSpec(
    (contract.ensures[0] as unknown as { invariant: DifferentialInvariant<any> }).invariant,
  ) as DifferentialSpec<any, Case, unknown>;
  const count = check.count ?? 40,
    seed = check.seed ?? 7;
  // one validation, and one sampled run per function, per application
  const validations = new WeakMap<SelectionApp, ReturnType<typeof validateSelection>>();
  const sampledRuns = new WeakMap<SelectionApp, Map<string, Evidence>>();
  const validation = (app: SelectionApp) => {
    let v = validations.get(app);
    if (!v)
      validations.set(
        app,
        (v = validateSelection(app.before, app.candidate.value, app.facts as unknown as SelectionFacts)),
      );
    return v;
  };
  const symbolic: Check<Part> = {
    id: 'rv32.select-symbolic',
    version: '1',
    run: ([app, o]): Evidence => {
      const claim = `${o.fn}/${o.block}`;
      if (o.outcome === 'equal')
        return { claim, verdict: 'holds', strength: 'proved', method: 'symbolic', premises: o.premises };
      if (o.outcome === 'inconclusive')
        return {
          claim,
          verdict: 'unknown',
          strength: 'proved',
          method: 'symbolic',
          premises: [],
          reason: o.reason,
        };
      const mach = app.candidate.value,
        f = mach.fns.find(x => x.name === o.fn)!,
        m = f.code[o.at];
      const problem: StepProblem = {
        fn: o.fn,
        message: `block ${o.block}: ${m ? `\`${showInsn(m, f.fregs)}\`: ` : ''}${o.message}`,
        output: machId(mach.stage, o.fn, o.at),
        covers: o.covers,
      };
      return {
        claim,
        verdict: 'fails',
        strength: 'proved',
        method: 'symbolic',
        premises: [],
        witness: problem,
        reason: `${o.fn}: ${problem.message}`,
      };
    },
  };
  const sampled: Check<Part> = {
    id: 'rv32.mach-agrees',
    version: spec.version,
    run: ([app, o]): Evidence => {
      let runs = sampledRuns.get(app);
      if (!runs) sampledRuns.set(app, (runs = new Map()));
      let e = runs.get(o.fn);
      if (!e) {
        const st = storeOf(app.before.value);
        const cases = casesFrom(st, o.fn, { count, seed, inputs: check.inputs?.[o.fn] ?? {} });
        const tally = runDifferential(
          { ...spec, id: `${spec.id}/${o.fn}`, cases: () => cases },
          { program: app.before, mach: app.candidate },
        );
        e = fromDifferential('rv32.mach-agrees', tally);
        if (e.verdict === 'fails') {
          const n = (tally.counterexamples[0]?.case as { n?: number } | undefined)?.n;
          const c = cases.find(x => x.n === n);
          const located = c && locateSelection(app.before, app.candidate.value, c, check);
          if (located) e = { ...e, witness: located };
        }
        runs.set(o.fn, e);
      }
      return { ...e, claim: `${o.fn}/${o.block}` };
    },
  };
  return byParts<SelectionApp, BlockOutcome>(
    'rv32.select',
    app => validation(app).blocks,
    firstDecided('rv32.select.block', symbolic, sampled),
    'block',
  );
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
