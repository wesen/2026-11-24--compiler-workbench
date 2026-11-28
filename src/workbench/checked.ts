/**
 * IRWB-070 (F43): the checked Typed lowering as the workbench and the tools call it. `checkedImage` applies
 * `lowerImageChecked` (`typed.lower-rv32` with `rv32.image-agrees` run) and turns its outcome into a verdict a
 * caller can show: accepted with the check's evidence, or rejected with its counterexamples. Every default path
 * that runs the check (the workbench's images, `tools/reference-check.mjs --o2`, `tools/candela-render.mjs
 * --engine image`) goes through it, so there is one checking path.
 */
import type { Artifact } from '../framework/core/types.js';
import { AnalysisManager, assuranceOf, type DifferentialEvidence } from '../framework/contracts/index.js';
import { PassError } from '../framework/passes/index.js';
import {
  lowerImageChecked,
  type BackendOptionsInput,
  type ImageCheckParams,
  type Lowered,
  type Rv32Image,
} from '../typed/backend/index.js';
import type { TypedBlocks } from '../typed/model.js';

/** `lowerImageChecked`'s signature: what a path runs. A test passes a planted one. */
export type CheckedLowering = (
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput,
  opts: { readonly manager: AnalysisManager; readonly check?: ImageCheckParams; readonly id?: string },
) => Promise<Lowered>;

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
 * other than the check's rejection (bad options, a failing lowering) is thrown as `lowerImageChecked` throws it.
 */
export async function checkedImage(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: { readonly check?: ImageCheckParams; readonly id?: string; readonly lower?: CheckedLowering } = {},
): Promise<{ readonly lowered: Lowered | null; readonly verdict: ImageVerdict }> {
  const manager = new AnalysisManager(),
    lower = opts.lower ?? lowerImageChecked,
    t0 = performance.now();
  let lowered: Lowered | null = null;
  try {
    lowered = await lower(blocks, options, { manager, check: opts.check, id: opts.id });
  } catch (e) {
    const rejected =
      e instanceof PassError &&
      e.code === 'contractRejected' &&
      (e.cause as { code?: string } | undefined)?.code === 'postcondition';
    if (!rejected) throw e;
  }
  const record = manager
    .snapshot()
    .executions.filter(x => x.transformation?.id === 'typed.lower-rv32')
    .at(-1);
  const ensures = record?.checks.find(c => c.phase === 'ensures');
  const ev = ensures?.evidence as DifferentialEvidence | undefined;
  return {
    lowered,
    verdict: {
      status: lowered ? 'accepted' : 'rejected',
      check: 'rv32.image-agrees',
      image: lowered?.image.revision ?? null,
      assurance: ev ? assuranceOf(ev) : null,
      total: ev?.total ?? 0,
      agree: ev?.agree ?? 0,
      disagree: ev?.disagree ?? 0,
      inconclusive: ev?.inconclusive ?? 0,
      counterexamples: ev?.counterexamples ?? [],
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
