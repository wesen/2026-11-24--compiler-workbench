import type { DifferentialEvidence } from '../framework/contracts/index.js';
import type { Evidence } from '../framework/check/evidence.js';
import type { Artifact } from '../framework/core/types.js';
import { createIRArtifact } from '../framework/ir/index.js';
import type { TransformationResult } from '../framework/passes/index.js';
import {
  applyTransformationSync,
  passAlgorithm,
  type Transformation,
  type PassResult,
} from '../framework/passes/index.js';
import {
  AlgorithmRegistry,
  algorithm,
  executeSync,
  identityAlgorithm,
  passSequence,
  plan,
  StrategyExecutionError,
} from '../framework/strategy/index.js';
import { evaluate, type Inputs, type Precision, type BufferValue } from './evaluate.js';
import { adapter } from './ir.js';
import { selectFunction, type Module } from './model.js';
import {
  checkCudaLowering,
  createCudaLowering,
  cudaLowering,
  type CudaCheckResult,
  type CudaUnit,
} from './cuda-contract.js';
import { runCudaBatch, type CudaInputs, type CudaResult } from './cuda-runtime.js';
import { parse } from './parser.js';
import { inlinePass, splitPass } from './passes.js';

export interface TixProgram {
  readonly origin: Artifact<Module>;
  readonly current: Artifact<Module>;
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
  /**
   * IRWB-090-A: the step's evidence. An accepted step carries its application's evidence (the `all` over its
   * obligations, `TransformationResult.evidence`); a refused step the failing check's own record (the gate's
   * tally: a `fails` with counterexamples, an `unknown` from the running rule's conclusive-case guard). Absent
   * when the step failed by a fault, not a check.
   */
  readonly evidence?: Evidence;
}

/**
 * Apply the named passes in order. The list is a strategy plan: a sequence with one `attempt` per pass, whose
 * fallback keeps the program when the pass's meaning gate rejects the candidate. The plan runs under the
 * synchronous driver (`executeSync`), and each step's outcome is read from the plan's execution records.
 */
export function optimizeTix(program: TixProgram, passes: string[]) {
  const { origin } = program;
  const registry = new AlgorithmRegistry().register(identityAlgorithm);
  // the evidence of each accepted application, in the order the plan completes them: a sequence runs its nodes
  // one after another, so the queue matches the succeeded records below (the bridge keeps only the error of a
  // refused step, whose evidence is the failing check's own record)
  const accepted: Evidence[] = [];
  const nodes = passes.map((pass, i) => {
    const definition = pass === 'inline' ? inlinePass : pass === 'split-sum' ? splitPass : undefined;
    if (!definition) throw Error('Unknown pass ' + pass);
    if (!registry.has(definition))
      registry.register(
        tixAlgorithm(definition, {
          origin,
          // the bridge hands the runner's full result (a TransformationResult), typed as its PassResult view
          onResult: result => accepted.push((result as TransformationResult<Module>).evidence),
        }),
      );
    return { id: `${i}`, algorithm: algorithm(definition.id, definition.version), tolerate: true };
  });
  const execution = executeSync(
    plan('tix.optimize', passSequence('passes', nodes)),
    registry,
    program.current,
  );
  if (execution.status !== 'succeeded') throw new StrategyExecutionError(execution);
  const steps: TixStep[] = passes.map((pass, i) => {
    const record = execution.records.find(r => r.nodeId === `${i}`)!;
    if (record.status === 'succeeded') {
      const { changed } = record.evidence.find(e => e.label === 'pass')!.data as { changed: boolean };
      return { pass, accepted: true, changed, evidence: accepted.shift() };
    }
    const evidence = record.error!.evidence as DifferentialEvidence | undefined;
    return {
      pass,
      accepted: false,
      changed: false,
      reason: evidence?.counterexamples?.[0]?.reason ?? record.error!.message,
      ...(evidence ? { evidence: evidence as Evidence } : {}),
    };
  });
  return { program: { origin, current: execution.value as Artifact<Module> }, steps };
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
  let lowering: CudaRun['lowering'];
  if (options?.pending) lowering = { status: 'pending', check: 'tensor.cuda-meaning', ...options.pending };
  else {
    const verdict = await checkerFor(options?.host)(program.current, fn, unit, {
      fuse: options?.fuse !== false,
    });
    if (!verdict.accepted)
      throw Error(
        verdict.status === 'undecided'
          ? `tensor.lower-cuda could not decide the CUDA unit of ${fn}: ${verdict.reason}`
          : `tensor.lower-cuda rejected the CUDA unit of ${fn}: ${verdict.reason}`,
      );
    lowering = { status: 'accepted', check: 'tensor.cuda-meaning', relation: verdict.relation };
  }
  const { source, kernels } = unit.value;
  // the unit's own manifest names the gate choices the program reports (no lookup by the source's hash)
  const [result] = await runCudaBatch(source, selectFunction(program.current.value, fn), [inputs], {
    host: options?.host,
    benchmark: options?.benchmark,
    kernels,
  });
  return { ...result, lowering };
}

export function checkLowering(
  program: TixProgram,
  fn: string,
  options?: LoweringOptions,
): Promise<CudaCheckResult> {
  return checkCudaLowering(program.current, fn, undefined, { fuse: options?.fuse !== false });
}
