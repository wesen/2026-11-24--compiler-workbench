import type { Artifact } from '../framework/index.js';
import { checkCudaLowering, type CudaUnit } from './cuda-contract.js';
import type { CudaInputs } from './cuda-runtime.js';
import {
  lowerTixCuda,
  runTixCuda,
  type CudaRun,
  type CudaRunOptions,
  type LoweringOptions,
  type TixProgram,
} from './index.js';

/**
 * The CUDA unit of `fn` under the split strategy (fused; unfused it is today's stage 2 unit). IRWB-127: a
 * `schedule` plan is passed through as `lowerTixCuda` passes it, so a split unit is built from a chosen schedule.
 */
export function lowerSplitCuda(
  program: TixProgram,
  fn: string,
  options?: LoweringOptions,
): Artifact<CudaUnit> {
  return lowerTixCuda(program, fn, { ...options, split: true }).artifact;
}

/** `tensor.lower-cuda` on the split unit: exact against the program's current revision, on the GPU. */
export function checkSplitLowering(program: TixProgram, fn: string, options?: LoweringOptions) {
  return checkCudaLowering(program.current, fn, undefined, { ...options, split: true });
}

/** Run `fn` on the GPU with the split unit, checked first unless `options.pending` says why not (`runCudaUnit`). */
export function runSplitCuda(
  program: TixProgram,
  fn: string,
  inputs: CudaInputs,
  options?: CudaRunOptions,
): Promise<CudaRun> {
  return runTixCuda(program, fn, inputs, { ...options, split: true });
}
