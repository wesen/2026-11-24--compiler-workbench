/**
 * IRWB-070 (F43): the checked Typed lowering as the workbench and the tools call it. `checkedImage` runs the same
 * application `lowerImageChecked` does — `typed.lower-rv32` (`imageLowering(check, 'needs')`) with its check — and
 * turns its outcome into a verdict a caller can show: accepted with the check's evidence, or rejected with its
 * counterexamples. Every default path that runs the check (the workbench's images, `tools/reference-check.mjs
 * --o2`, `tools/candela-render.mjs --engine image`) goes through it, so there is one checking path.
 *
 * IRWB-092-B (lane 1D): the application is read as an `Outcome`, so the checking seam (`CheckedLowering`) answers
 * with the outcome instead of a `Lowered`; a test plants one by applying a bugged transformation with `applyOutcome`.
 */
import type { Artifact } from '../framework/core/types.js';
import { AnalysisManager, assuranceOf, type DifferentialEvidence } from '../framework/contracts/index.js';
import { applyOutcome } from '../framework/passes/index.js';
import type { Evidence } from '../framework/check/evidence.js';
import type { Outcome } from '../framework/passes/outcome.js';
import {
  imageLowering,
  type BackendOptionsInput,
  type ImageCheckParams,
  type Lowered,
  type Rv32Image,
} from '../typed/backend/index.js';
import type { TypedBlocks } from '../typed/model.js';

/** `typed.lower-rv32`'s application as the workbench runs it: the outcome a caller shows. */
export type CheckedLowering = (
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput,
  opts: { readonly manager: AnalysisManager; readonly check?: ImageCheckParams; readonly id?: string },
) => Promise<Outcome<TypedBlocks, Rv32Image>>;

/** The checking path itself: the application `lowerImageChecked` runs, answering its outcome. */
const checkedLowering: CheckedLowering = (blocks, options, { manager, check, id }) =>
  applyOutcome(imageLowering(check, 'needs'), blocks, { manager, params: { options }, outputId: id });

/**
 * The differential tally behind an outcome's `rv32.image-agrees` evidence: the ensures obligation's check is the
 * contract's evidence, and the tally is the manager check record (`detail`) its one counted part carries — the
 * same `DifferentialEvidence` today's manager-record dig found, so its counts and assurance are unchanged.
 */
const tallyOf = (outcome: Outcome<TypedBlocks, Rv32Image>): DifferentialEvidence | undefined => {
  const check = outcome.obligations.find(o => o.phase === 'ensures')?.check as Evidence | undefined;
  return check?.parts
    ?.map(p => p.detail as DifferentialEvidence | undefined)
    .find(d => d && typeof d.agree === 'number');
};

/** The outcome of one checked lowering, with the evidence of `rv32.image-agrees`. */
export interface ImageVerdict {
  /** `error`: the check could not run (`reason` says why); only `verdictFor` reports it. */
  readonly status: 'accepted' | 'rejected' | 'error';
  readonly check: 'rv32.image-agrees';
  /** The revision of the image the check ran on. */
  readonly image: string | null;
  readonly assurance: string | null;
  readonly total: number;
  readonly agree: number;
  readonly disagree: number;
  readonly inconclusive: number;
  /** Up to five, as the check keeps them: the case (function, case number, arguments) and what differed. */
  readonly counterexamples: readonly { readonly case: unknown; readonly reason: string }[];
  /** Why the image was rejected or the check failed, in one line. */
  readonly reason?: string;
  readonly ms: number;
}

/** What a path knows about an image's check: a verdict, or why it was left pending. */
export type ImageCheck =
  | ImageVerdict
  | { readonly status: 'pending'; readonly check: 'rv32.image-agrees'; readonly reason: string };

/**
 * Lower `blocks` with its check run. Resolves to the lowering (null when rejected) and the verdict; an error
 * other than the check's rejection (bad options, a failing lowering) is thrown as the application throws it.
 */
export async function checkedImage(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: { readonly check?: ImageCheckParams; readonly id?: string; readonly lower?: CheckedLowering } = {},
): Promise<{ readonly lowered: Lowered | null; readonly verdict: ImageVerdict }> {
  const manager = new AnalysisManager(),
    lower = opts.lower ?? checkedLowering,
    t0 = performance.now();
  const outcome = await lower(blocks, options, { manager, check: opts.check, id: opts.id });
  const tally = tallyOf(outcome);
  // a result-carrying outcome (accepted, unchanged, or owed — a pending lowering) is today's returning lower
  let lowered: Lowered | null = null;
  if ('result' in outcome)
    lowered = { image: outcome.result.artifact, correspondence: outcome.result.correspondence! };
  else if (!tally) throw outcome.error; // not the image check's verdict (a correspondence refusal): today's rethrow
  return {
    lowered,
    verdict: {
      status: lowered ? 'accepted' : 'rejected',
      check: 'rv32.image-agrees',
      image: lowered?.image.revision ?? null,
      assurance: tally ? assuranceOf(tally) : null,
      total: tally?.total ?? 0,
      agree: tally?.agree ?? 0,
      disagree: tally?.disagree ?? 0,
      inconclusive: tally?.inconclusive ?? 0,
      counterexamples: tally?.counterexamples ?? [],
      ms: +(performance.now() - t0).toFixed(1),
    },
  };
}

/**
 * The verdict on an image a caller already holds, made by a pending lowering (`lowerToImage`) of `blocks` with
 * `options`: the checked lowering of the same blocks and options must accept, and must produce that very image
 * (the same revision); otherwise the image is rejected. Never throws: a check that cannot run is an `error`.
 * `lowerImageChecked` takes no supplied image (as `checkCudaLowering` takes a supplied unit), so the image is
 * lowered a second time; the revision comparison is what ties the verdict to the image the caller shows.
 */
export async function verdictFor(
  blocks: Artifact<TypedBlocks>,
  image: Artifact<Rv32Image>,
  options: BackendOptionsInput = {},
  opts: { readonly check?: ImageCheckParams; readonly id?: string; readonly lower?: CheckedLowering } = {},
): Promise<ImageVerdict> {
  const t0 = performance.now();
  try {
    const { verdict } = await checkedImage(blocks, options, { ...opts, id: opts.id ?? image.id });
    if (verdict.status !== 'accepted')
      return { ...verdict, reason: verdict.counterexamples[0]?.reason ?? 'rv32.image-agrees disagreed' };
    if (verdict.image !== image.revision)
      return {
        ...verdict,
        status: 'rejected',
        reason: `the checked lowering produced image ${verdict.image}, not ${image.revision}`,
      };
    return verdict;
  } catch (e) {
    return {
      status: 'error',
      check: 'rv32.image-agrees',
      image: null,
      assurance: null,
      total: 0,
      agree: 0,
      disagree: 0,
      inconclusive: 0,
      counterexamples: [],
      reason: e instanceof Error ? e.message : String(e),
      ms: +(performance.now() - t0).toFixed(1),
    };
  }
}
