import type { DifferentialEvidence } from '../framework/contracts/index.js';
import type { Evidence } from '../framework/check/evidence.js';
import type { Artifact } from '../framework/core/types.js';
import { createIRArtifact } from '../framework/ir/index.js';
import {
  applyTransformationSync,
  orThrow,
  passAlgorithm,
  type Transformation,
  type PassResult,
} from '../framework/passes/index.js';
import {
  attemptStep,
  composeCertificate,
  runSync,
  seq,
  type Certificate,
} from '../framework/strategy/chain.js';
import { evaluate, type Inputs, type Precision, type BufferValue } from './evaluate.js';
import { adapter } from './ir.js';
import { selectFunction, type Module } from './model.js';
import {
  checkCudaLowering,
  createCudaLowering,
  cudaLowering,
  cudaLoweringStep,
  type CudaCheckResult,
  type CudaUnit,
} from './cuda-contract.js';
import { runCudaBatch, type CudaInputs, type CudaResult } from './cuda-runtime.js';
import { parse } from './parser.js';
import { inlinePass, splitPass, tixStep } from './passes.js';
import type { ToleranceRule } from './contract.js';

export interface TixProgram {
  readonly origin: Artifact<Module>;
  readonly current: Artifact<Module>;
  readonly certificate?: Certificate;
}
export function compileTix(source: string): TixProgram {
  const origin = createIRArtifact(adapter, 'tix', parse(source));
  return { origin, current: origin };
}
export function runTix(
  program: TixProgram,
  fn: string,
  inputs: Inputs,
  options?: { precision?: Precision },
): BufferValue {
  return evaluate(selectFunction(program.current.value, fn), inputs, options?.precision ?? 'f32');
}
/** One optimization step of `optimizeTix`, with its evidence (IRWB-090-A). */
export interface TixStep {
  readonly pass: string;
  readonly accepted: boolean;
  readonly changed: boolean;
  readonly reason?: string;
  /** Application evidence for a kept step and the refusing check's own evidence for a skipped step. */
  readonly evidence?: Evidence;
}

/** Apply the named passes synchronously, retaining the current revision when a meaning gate refuses. */
export function optimizeTix(
  program: TixProgram,
  passes: string[],
  { rule = 'fixed' }: { rule?: ToleranceRule } = {},
) {
  const { origin } = program;
  const terms = passes.map(pass => {
    const definition = pass === 'inline' ? inlinePass : pass === 'split-sum' ? splitPass : undefined;
    if (!definition) throw Error('Unknown pass ' + pass);
    return attemptStep(tixStep(definition, rule), {
      tolerate: ['rejected', 'undecided'],
      refusedBy: ['ensures'],
    });
  });
  const result = runSync(seq(...terms), program.current, { origin, inputs: { toleranceRule: rule } });
  const current: Artifact<Module> = orThrow(result).artifact;
  const certificate = program.certificate
    ? composeCertificate(program.certificate, result.certificate)!
    : result.certificate;
  const steps: TixStep[] = result.certificate.steps.map(({ outcome }, i) => {
    const pass = passes[i];
    if ('result' in outcome)
      return { pass, accepted: true, changed: outcome.result.changed, evidence: outcome.evidence };
    const evidence = outcome.error.evidence as DifferentialEvidence | undefined;
    return {
      pass,
      accepted: false,
      changed: false,
      reason: evidence?.counterexamples?.[0]?.reason ?? outcome.error.message,
      ...(evidence ? { evidence: evidence as Evidence } : {}),
    };
  });
  return { program: { origin, current, certificate }, steps, certificate };
}

/** A Tix pass as a strategy algorithm: the pass runner, with the origin its meaning gate compares against. */
export function tixAlgorithm(
  pass: Transformation<Module>,
  { origin, onResult }: { origin: Artifact<Module>; onResult?: (result: PassResult<Module>) => void },
) {
  return passAlgorithm(pass, { contractInputs: () => ({ origin }), onResult });
}

export interface LoweringOptions {
  /** Fuse statements into fewer kernels (stage 3, the default); `false` is stage 2's one kernel per statement. */
  fuse?: boolean;
  /** Use the split-aware schedule for chunked reductions. */
  split?: boolean;
}
export const lowerStep = cudaLoweringStep(cudaLowering);

/**
 * IRWB-061: the CUDA unit of a function, as a pending application of `tensor.lower-cuda` (cuda-contract.ts): the
 * same transformation `checkLowering` applies, with its GPU check recorded as owed instead of run. The result
 * carries the unit (source and manifest), the composed correspondence and the pending obligation.
 */
export function lowerTixCuda(program: TixProgram, fn: string, options?: LoweringOptions) {
  return applyTransformationSync(cudaLowering, program.current, {
    params: { fn, fuse: options?.fuse !== false, split: options?.split },
    pending: { reason: 'the unit only; tensor.cuda-meaning runs on the GPU in checkLowering' },
  });
}

export function cudaSource(program: TixProgram, fn: string, options?: LoweringOptions): string {
  return lowerTixCuda(program, fn, options).artifact.value.source;
}

export interface CudaRunOptions extends LoweringOptions {
  host?: string;
  benchmark?: boolean;
  /**
   * IRWB-070 (F43): run the unit without its check, `tensor.cuda-meaning` left owed for this reason (as the
   * runner's `pending` option). By default the unit is checked on the GPU before it runs.
   */
  pending?: { readonly reason: string };
}
/** A GPU run, with what was established about the unit it ran. */
export interface CudaRun extends CudaResult {
  readonly certificate: Certificate;
  readonly lowering:
    | {
        readonly status: 'accepted';
        readonly check: 'tensor.cuda-meaning';
        readonly relation: 'exact' | 'tolerance';
      }
    | { readonly status: 'pending'; readonly check: 'tensor.cuda-meaning'; readonly reason: string };
}

/**
 * Run a function on the GPU: its unit is the pending lowering (`lowerTixCuda`), checked against the program by
 * `tensor.lower-cuda`'s `ensures` before it runs (`runCudaUnit`).
 */
export async function runTixCuda(
  program: TixProgram,
  fn: string,
  inputs: CudaInputs,
  options?: CudaRunOptions,
): Promise<CudaRun> {
  return runCudaUnit(program, fn, lowerTixCuda(program, fn, options).artifact, inputs, options);
}

// one checked lowering per host the GPU work is sent to (the default host is checkCudaLowering's)
const checkers = new Map<string, typeof checkCudaLowering>();
const checkerFor = (host: string | undefined): typeof checkCudaLowering => {
  if (host === undefined) return checkCudaLowering;
  let c = checkers.get(host);
  if (!c)
    checkers.set(
      host,
      (c = createCudaLowering('cuda-remote:sm_121:-O3', (source, f, cases, o) =>
        runCudaBatch(source, f, cases, { ...o, host }),
      )),
    );
  return c;
};

/**
 * IRWB-070 (F43): run `unit` on `inputs` after checking it, as `tensor.lower-cuda` applied to the program's
 * current revision with `unit` as its candidate (`checkCudaLowering`'s supplied unit), so a run never returns the
 * output of a unit the check rejected: a rejection, or a check that cannot run, throws with its reason. With
 * `options.pending` the check is skipped and the result says why.
 */
export async function runCudaUnit(
  program: TixProgram,
  fn: string,
  unit: Artifact<CudaUnit>,
  inputs: CudaInputs,
  options?: CudaRunOptions,
): Promise<CudaRun> {
  const checked = await checkerFor(options?.host).certify(program, fn, unit, options);
  const { source, kernels } = unit.value;
  // the unit's own manifest names the gate choices the program reports (no lookup by the source's hash)
  const [result] = await runCudaBatch(source, selectFunction(program.current.value, fn), [inputs], {
    host: options?.host,
    benchmark: options?.benchmark,
    kernels,
  });
  return { ...result, ...checked };
}

export function checkLowering(
  program: TixProgram,
  fn: string,
  options?: LoweringOptions,
): Promise<CudaCheckResult> {
  return checkCudaLowering(program.current, fn, undefined, {
    fuse: options?.fuse !== false,
    split: options?.split,
  });
}
