import type { Artifact } from '../framework/core/types.js';
import { checkCudaLowering, type CudaUnit } from './cuda-contract.js';
import type { CudaInputs } from './cuda-runtime.js';
import { lowerTixCuda, runTixCuda, type CudaRun, type CudaRunOptions, type TixProgram } from './index.js';

/** The CUDA unit of `fn` under the split strategy (fused; unfused it is today's stage 2 unit). */
export function lowerSplitCuda(
  program: TixProgram,
  fn: string,
  options?: { fuse?: boolean },
): Artifact<CudaUnit> {
  return lowerTixCuda(program, fn, { ...options, split: true }).artifact;
}

/** `tensor.lower-cuda` on the split unit: exact against the program's current revision, on the GPU. */
export function checkSplitLowering(program: TixProgram, fn: string, options?: { fuse?: boolean }) {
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
