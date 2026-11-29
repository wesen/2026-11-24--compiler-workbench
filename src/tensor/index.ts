import { all, type Evidence } from '../framework/check/index.js';
import type { Artifact } from '../framework/core/types.js';
import { createIRArtifact } from '../framework/ir/index.js';
import {
  applyTransformationSync,
  passAlgorithm,
  type PassLike,
  type TransformationResult,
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
  type CudaCheck,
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
/**
 * One step of an `optimizeTix` run (IRWB-090-B, IRWB-083 lane 1C). `accepted` says whether the step published a new
 * revision; `evidence` is what the step's meaning gate established: `holds` when it published, `fails` when the gate
 * refuted the candidate, `unknown` when the check could not decide. A step that is not accepted is therefore not a
 * rejection: read the verdict. A published step's evidence is the application's own (the `all` over its obligations),
 * an unpublished step's is the failing obligation's record, both under the step's claim.
 */
export interface TixStep {
  readonly pass: string;
  readonly accepted: boolean;
  readonly changed: boolean;
  /** Why the step did not publish: the first counterexample's coordinate, or the recorded error's message. */
  readonly reason?: string;
  readonly evidence?: Evidence;
}
/**
 * Apply the named passes in order. The list is a strategy plan: a sequence with one `attempt` per pass, whose
 * fallback keeps the program when the pass's meaning gate rejects the candidate. The plan runs under the
 * synchronous driver (`executeSync`), and each step's outcome is read from the plan's execution records, with the
 * evidence the runner produced: `onResult` for a published step (the framework's channel for a host that keeps pass
 * results) and the recorded `PassError` for one that was not published.
 */
export function optimizeTix(
  program: TixProgram,
  passes: string[],
): { program: TixProgram; steps: TixStep[] } {
  const { origin } = program;
  const registry = new AlgorithmRegistry().register(identityAlgorithm);
  // one result per published application, in the plan's order (it is a sequence, run under the synchronous driver)
  const results: TransformationResult<Module>[] = [];
  const definitions = passes.map(pass => {
    const definition = pass === 'inline' ? inlinePass : pass === 'split-sum' ? splitPass : undefined;
    if (!definition) throw Error('Unknown pass ' + pass);
    return definition;
  });
  const nodes = definitions.map((definition, i) => {
    if (!registry.has(definition))
      registry.register(tixAlgorithm(definition, { origin, onResult: result => results.push(result) }));
    return { id: `${i}`, algorithm: algorithm(definition.id, definition.version), tolerate: true };
  });
  const execution = executeSync(
    plan('tix.optimize', passSequence('passes', nodes)),
    registry,
    program.current,
  );
  if (execution.status !== 'succeeded') throw new StrategyExecutionError(execution);
  let published = 0;
  const steps = definitions.map((definition, i): TixStep => {
    const record = execution.records.find(r => r.nodeId === `${i}`)!;
    if (record.status === 'succeeded') {
      const { changed } = record.evidence.find(e => e.label === 'pass')!.data as { changed: boolean };
      const result = results[published++];
      return { pass: passes[i], accepted: true, changed, evidence: result?.evidence };
    }
    const failed = record.error!.evidence;
    const evidence = failureEvidence(failed);
    return {
      pass: passes[i],
      accepted: false,
      changed: false,
      reason: counterexample(failed) ?? record.error!.message,
      ...(evidence ? { evidence: all(definition.id, evidence) } : {}),
    };
  });
  if (published !== results.length)
    throw new Error(
      `optimizeTix: the plan published ${published} applications but the runner reported ${results.length}`,
    );
  return { program: { origin, current: execution.value as Artifact<Module> }, steps };
}
/** The failing obligation's evidence, as the plan recorded it: the payload `toCheckResult` produced. */
const failureEvidence = (x: unknown): Evidence | undefined => {
  const e = x as Partial<Evidence> | undefined;
  return e && typeof e.claim === 'string' && typeof e.verdict === 'string' && typeof e.method === 'string'
    ? (e as Evidence)
    : undefined;
};
/** The first counterexample's reason, from a differential's tally. */
const counterexample = (x: unknown): string | undefined =>
  (x as { counterexamples?: readonly { reason: string }[] } | undefined)?.counterexamples?.[0]?.reason;

/** A Tix pass as a strategy algorithm: the pass runner, with the origin its meaning gate compares against. */
export function tixAlgorithm(
  pass: PassLike<Module>,
  {
    origin,
    onResult,
  }: { origin: Artifact<Module>; onResult?: (result: TransformationResult<Module>) => void },
) {
  return passAlgorithm(pass, {
    contractInputs: () => ({ origin }),
    // the runner's result carries the application's evidence; `PassResult` is what the bridge announces
    ...(onResult ? { onResult: result => onResult(result as TransformationResult<Module>) } : {}),
  });
}

export interface LoweringOptions {
  /** Fuse statements into fewer kernels (stage 3, the default); `false` is stage 2's one kernel per statement. */
  fuse?: boolean;
}
/**
 * IRWB-061: the CUDA unit of a function, as a pending application of `tensor.lower-cuda` (cuda-contract.ts): the
 * same transformation `checkLowering` applies, with its GPU check recorded as owed instead of run. The result
 * carries the unit (source and manifest), the composed correspondence and the pending obligation.
 */
export function lowerTixCuda(program: TixProgram, fn: string, options?: LoweringOptions) {
  return applyTransformationSync(cudaLowering, program.current, {
    params: { fn, fuse: options?.fuse !== false },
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
 * output of a unit the check rejected: a rejection, or a check that could not run, throws with its reason (and the
 * two say which: IRWB-090-B). With `options.pending` the check is skipped and the result says why.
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
        verdict.status === 'rejected'
          ? `tensor.lower-cuda rejected the CUDA unit of ${fn}: ${verdict.reason}`
          : `tensor.lower-cuda could not check the CUDA unit of ${fn}: ${verdict.reason}`,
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

/** `checkCudaLowering` on the program's current revision (`CudaCheck`: `status` says refuted or could not run). */
export function checkLowering(
  program: TixProgram,
  fn: string,
  options?: LoweringOptions,
): Promise<CudaCheck> {
  return checkCudaLowering(program.current, fn, undefined, { fuse: options?.fuse !== false });
}
