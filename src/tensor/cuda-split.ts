import { applyTransformationSync } from '../framework/passes/index.js';
import { checkCudaLowering, cudaArtifact, kernelCorrespondence } from './cuda-contract.js';
import { emitScheduleProgram } from './cuda-source.js';
import type { TixProgram } from './index.js';
import { selectFunction } from './model.js';
import { splitK } from './split-k.js';
import { scheduleParallelSums } from './strategy.js';

/** Apply the running-bound split and retain the pass record with the new Tix revision. */
export function splitTix(program: TixProgram, width: number) {
  const split = applyTransformationSync(splitK(width), program.current, {
    inputs: { origin: program.origin },
  });
  return { program: { origin: program.origin, current: split.artifact }, split };
}

/** Opt-in lowering entry. Check against this program's current split revision before using the unit. */
export function lowerParallelSums(program: TixProgram, fn: string) {
  const scheduled = scheduleParallelSums(selectFunction(program.current.value, fn));
  const { source, kernels } = emitScheduleProgram(scheduled.schedule.value);
  const unit = cudaArtifact(fn, source, kernels);
  return {
    scheduled,
    unit,
    correspondence: kernelCorrespondence(program.current, unit),
    check: () => checkCudaLowering(program.current, fn, unit, { fuse: false }),
  };
}
