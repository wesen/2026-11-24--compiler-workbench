// IRWB-077-A (T10): the CUDA unit of a function under the split strategy (`scheduleSplitFunction`, strategy.ts), and
// its check. A split contraction becomes split-K: phase 1 computes every chunk's partial with the tiled kernel (the
// chunk is a batch dim), phase 2 folds the partials in chunk order. A split row reduction needs nothing new: block
// mode's term pass already computes the chunk partials with all threads and folds them in order (fusion.ts).
//
// The unit is checked by today's `tensor.lower-cuda` with this unit as its candidate (`checkCudaLowering`'s supplied
// unit): `tensor.cuda-meaning`, exact, against the current revision's f32 meaning, every variant forced in turn. The
// option belongs on `tensor.lower-cuda`'s params (cuda-contract.ts); until then this module is the entry point.
import type { Artifact } from '../framework/core/types.js';
import { checkCudaLowering, cudaArtifact, type CudaUnit } from './cuda-contract.js';
import type { CudaInputs } from './cuda-runtime.js';
import { emitScheduleProgram } from './cuda-source.js';
import { runCudaUnit, type CudaRun, type CudaRunOptions, type TixProgram } from './index.js';
import { selectFunction } from './model.js';
import { scheduleSplitFunction } from './strategy.js';

/** The CUDA unit of `fn` under the split strategy (fused; unfused it is today's stage 2 unit). */
export function lowerSplitCuda(
  program: TixProgram,
  fn: string,
  options?: { fuse?: boolean },
): Artifact<CudaUnit> {
  const { schedule } = scheduleSplitFunction(
    selectFunction(program.current.value, fn),
    options?.fuse !== false,
  );
  const { source, kernels } = emitScheduleProgram(schedule.value);
  return cudaArtifact(fn, source, kernels);
}

/** `tensor.lower-cuda` on the split unit: exact against the program's current revision, on the GPU. */
export function checkSplitLowering(program: TixProgram, fn: string, options?: { fuse?: boolean }) {
  return checkCudaLowering(program.current, fn, lowerSplitCuda(program, fn, options), {
    fuse: options?.fuse !== false,
  });
}

/** Run `fn` on the GPU with the split unit, checked first unless `options.pending` says why not (`runCudaUnit`). */
export function runSplitCuda(
  program: TixProgram,
  fn: string,
  inputs: CudaInputs,
  options?: CudaRunOptions,
): Promise<CudaRun> {
  return runCudaUnit(program, fn, lowerSplitCuda(program, fn, options), inputs, options);
}
