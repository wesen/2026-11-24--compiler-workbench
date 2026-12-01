import {
  AnalysisManager,
  type Artifact,
  composeCertificate,
  composeCorrespondence,
  type Correspondence,
  type CorrespondenceEntry,
  createArtifact,
  createIRArtifact,
  type CrossResult,
  type Decided,
  defineAdapter,
  defineIR,
  defineType,
  differential,
  differentialCheck,
  type IREntity,
  makeCorrespondence,
  openIR,
  type Outcome,
  run,
  type RunContext,
  step,
  tallyOf,
  transformation,
} from '../framework/index.js';
import { coordinate, cudaCases, seed } from './contract.js';
import { runCudaBatch } from './cuda-runtime.js';
import { emitScheduleProgram, type CudaKernel } from './cuda-source.js';
import { fusionEligible } from './fusion.js';
import { scheduleFunction, scheduleSplitFunction, scheduleWithPlan, type SchedulePlan } from './strategy.js';
import type { BufferValue } from './evaluate.js';
import type { CudaRun, CudaRunOptions, LoweringOptions, TixProgram } from './index.js';
import { TixIR, adapter } from './ir.js';
import { selectFunction, type Module } from './model.js';
import { TIX_OBSERVATION } from './passes.js';
import { scheduleAdapter, type Schedule } from './schedule.js';

/** IRWB-127: a lowering's schedule plan, as `strategy.ts` builds it. */
export type { SchedulePlan } from './strategy.js';

export interface CudaUnit {
  fn: string;
  source: string;
  /**
   * The program's manifest (cuda-source.ts): which statements each kernel computes (IRWB-029-D), which kernels
   * have a gate (IRWB-030-E) and how many variants a contraction kernel has.
   */
  kernels: CudaKernel[];
}

export const CudaIR = defineIR<CudaUnit>({
  id: 'tensor.cuda-source',
  version: '3',
  description: "Standalone CUDA translation unit for a Tix function, with its kernels' statements",
  entities: unit => unit.kernels.map(k => k.name),
  validate(value) {
    const unit = value as Partial<CudaUnit> | null;
    if (typeof unit?.fn !== 'string' || !unit.fn || typeof unit.source !== 'string' || !unit.source)
      throw Error('Invalid CUDA translation unit');
    if (
      !Array.isArray(unit.kernels) ||
      unit.kernels.some(
        k =>
          typeof k?.name !== 'string' ||
          !['thread', 'block', 'tiled'].includes(k.mapping) ||
          !['boolean', 'undefined'].includes(typeof k.gated) ||
          !(k.variants === undefined || (Number.isSafeInteger(k.variants) && k.variants > 0)) ||
          !Array.isArray(k.statements) ||
          !k.statements.length ||
          k.statements.some(s => typeof s !== 'string'),
      )
    )
      throw Error('Invalid CUDA kernel list');
  },
});
const kernelEntities = (unit: CudaUnit): IREntity[] =>
  unit.kernels.map(({ name, ...attributes }) => ({ id: name, kind: 'kernel', attributes }));
/** IRWB-061: the unit as entities, one per kernel of its manifest, so the runner can build and relate it. */
export const cudaAdapter = defineAdapter<CudaUnit>({
  id: 'tensor.cuda.adapter',
  version: '1',
  description: 'The kernels of a CUDA translation unit, from its manifest',
  kind: CudaIR.id,
  schemaVersion: CudaIR.version,
  validate: value => CudaIR.validate(value),
  relationKinds: {},
  entities: kernelEntities,
  relations: () => [],
  resolve: (unit, id) => kernelEntities(unit).find(e => e.id === id),
  describe: (_, id) => ({ label: id }),
});
const FunctionName = defineType<string>({
  id: 'tensor.function-name',
  version: '1',
  description: 'Name of the Tix function to lower',
  validate(name) {
    if (typeof name !== 'string' || !name) throw Error('Invalid Tix function name');
  },
});

/**
 * IRWB-111: the computer the GPU batch is sent to; the empty string is the runner's own default host. A verdict is
 * about one host (`tensor.cuda-meaning`'s `subjectKey`), so a check must be told which one it is deciding for.
 */
const CudaHost = defineType<string>({
  id: 'tensor.cuda-host',
  version: '1',
  description: "The GPU the batch runs on; '' is the runner's default",
  validate(host) {
    if (typeof host !== 'string') throw Error('Invalid CUDA host');
  },
});

export function cudaArtifact(fn: string, source: string, kernels: CudaKernel[] = []): Artifact<CudaUnit> {
  return createArtifact(CudaIR, 'tix-cuda/' + fn, { fn, source, kernels });
}

/** The parameters of one lowering: the function, fusion choice, optional split-aware schedule and GPU host. */
export interface CudaLoweringParams {
  readonly fn: string;
  /**
   * Fuse statements into fewer kernels (the default); `false` is stage 2, one kernel per statement and no tiling.
   * Not consulted when `schedule` is given: the plan names the grouping (IRWB-127).
   */
  readonly fuse: boolean;
  readonly split?: boolean;
  /** IRWB-127 (7C-1): the schedule to build, instead of the rule; absent is today's rule, byte for byte. */
  readonly schedule?: SchedulePlan;
  /** The host the checked lowering's batch is sent to; absent is the runner's default (`''` in the ports). */
  readonly host?: string;
}
const ref = (a: Artifact) => ({ artifact: a.id, revision: a.revision });
const ids = (entities: readonly IREntity[]) => entities.map(e => e.id);
const scheduleIds = (s: Artifact<Schedule>) => ids(openIR(s, scheduleAdapter).graph().entities);
/**
 * IRWB-033-D, IRWB-061: Tix -> schedule IR (one pointwise kernel per statement, then the checked fusion and loop
 * passes) -> CUDA source; the schedule's kernels are the CUDA kernels. The correspondence from Tix entities to
 * CUDA kernels is composed from the schedule chain: statements to the initial kernels, each schedule pass's own
 * (from the runner), and schedule kernels to the emitted kernels of the same name.
 */
function lowerTix(
  baseline: Artifact<Module>,
  entities: readonly IREntity[],
  { fn, fuse, split, schedule }: CudaLoweringParams,
): CrossResult<CudaUnit> {
  const f = selectFunction(baseline.value, fn);
  const {
    initial,
    schedule: scheduled,
    results,
  } = schedule
    ? scheduleWithPlan(f, schedule, { split })
    : split
      ? scheduleSplitFunction(f, fuse)
      : scheduleFunction(f, fuse);
  const { source, kernels } = emitScheduleProgram(scheduled.value);
  const output = { fn, source, kernels },
    outputId = 'tix-cuda/' + fn;
  const unit = createIRArtifact(cudaAdapter, outputId, output);
  const chain = [
    makeCorrespondence(
      ref(baseline),
      ref(initial),
      ids(entities),
      scheduleIds(initial),
      initial.value.kernels.map(k => ({
        from: k.group.statements.map(s => fn + '/' + s),
        to: [k.name],
        relation: 'scheduled',
      })),
    ),
    ...results.flatMap(r => (r.changed ? [r.correspondence!] : [])),
    makeCorrespondence(
      ref(scheduled),
      ref(unit),
      scheduleIds(scheduled),
      kernels.map(k => k.name),
      kernels.map(k => ({ from: [k.name], to: [k.name], relation: 'emitted' })),
    ),
  ];
  const composed = chain.reduce((a, b) => composeCorrespondence(a, b));
  // The composed relation, written one entry per kernel (a grouped entry denotes every pair of its two sides, so
  // this is the same relation). The runner completes the rest: statements of other functions and parameters as
  // removed.
  const correspondence = kernels.flatMap(k => {
    const mapped = composed.entries.filter(e => e.from.length && e.to.includes(k.name));
    return mapped.length
      ? [
          {
            from: [...new Set(mapped.flatMap(e => e.from))],
            to: [k.name],
            relation: [...new Set(mapped.map(e => e.relation))].join(' | '),
          },
        ]
      : [];
  });
  return { output, outputId, correspondence, edits: kernels.length };
}
/** What a supplied unit's manifest claims: each kernel and the statements it computes. */
const manifestEntries = ({ fn, kernels }: CudaUnit): CorrespondenceEntry[] =>
  kernels.map(k => ({ from: k.statements.map(s => fn + '/' + s), to: [k.name], relation: 'emitted' }));

/** The lowering as a framework correspondence: each kernel and the Tix statement entities it computes. */
export function kernelCorrespondence(
  baseline: Artifact<Module>,
  subject: Artifact<CudaUnit>,
): Correspondence {
  const { fn, kernels } = subject.value;
  return {
    id: 'kernels',
    from: { artifact: baseline.id, revision: baseline.revision },
    to: { artifact: subject.id, revision: subject.revision },
    relation: 'statements-to-kernels',
    sourceEntities: baseline.value.functions.flatMap(f => f.statements.map(s => f.name + '/' + s.name)),
    targetEntities: kernels.map(k => k.name),
    entities: kernels.map(k => ({ from: k.statements.map(s => fn + '/' + s), to: [k.name] })),
    evidence: { mappings: kernels.map(k => k.mapping), gated: kernels.map(k => k.gated === true) },
  };
}

// The relation is exact: the lowered function must give the current revision's f32 meaning bit for bit, signed
// zeros and infinities included (IRWB-019 F17). The emitter makes that possible: explicit round-to-nearest
// arithmetic, so nothing contracts, and exp, log and tanh in double, rounded, which equal Math.fround(Math.exp(x))
// and so on for all 2^32 f32 inputs on the GB10 (IRWB-019 diary step 23). NaN is compared as a class, because the
// GPU and V8 produce different NaN words (sqrt of -2^-149: 0x7fffffff against 0xffc00000).
function compare(expected: BufferValue, got: BufferValue) {
  if (expected.shape.length !== got.shape.length || expected.shape.some((n, i) => n !== got.shape[i]))
    return { ok: false, reason: 'Output shape differs' };
  if (expected.data.length !== got.data.length) return { ok: false, reason: 'Output length differs' };
  const f32 = (d: ArrayLike<number>) => (d instanceof Float32Array ? d : Float32Array.from(d));
  const a = f32(expected.data),
    b = f32(got.data);
  const wa = new Uint32Array(a.buffer, a.byteOffset, a.length),
    wb = new Uint32Array(b.buffer, b.byteOffset, b.length);
  const hex = (w: number) => '0x' + w.toString(16).padStart(8, '0');
  for (let i = 0; i < a.length; i++) {
    if (wa[i] === wb[i] || (Number.isNaN(a[i]) && Number.isNaN(b[i]))) continue;
    const at = coordinate(expected.shape, i);
    return { ok: false, reason: `At [${at}], expected ${a[i]} (${hex(wa[i])}), got ${b[i]} (${hex(wb[i])})` };
  }
  return { ok: true };
}

// A fused kernel in block mode has a gate: at launch the host runs it fused, or its statements one by one, by the
// shapes (fusion.ts). A contraction kernel (IRWB-033-D) has variants, one of which the host picks at launch. The
// recipe's shapes are small, so the rules alone would show little of most sides. Every sample is therefore a case in
// every mode: each variant forced in turn, paired alternately with the two gate sides when there is a gate; or the
// two gate sides; or, with neither, the sample once. The program is run once per mode from one compilation.
type Gate = 'fused' | 'unfused';
interface Mode {
  gate?: Gate;
  variant?: number;
}
function modesOf(kernels: readonly CudaKernel[]): Mode[] {
  const gates = new Set<NonNullable<Mode['gate']>>();
  const variants = new Set<number>();
  for (const kernel of kernels)
    for (const arm of kernel.select ?? []) {
      if ('gate' in arm) gates.add(arm.gate);
      else variants.add(arm.variant);
    }
  const gateModes = [...gates];
  const variantModes = [...variants].sort((a, b) => a - b);
  return Array.from({ length: Math.max(1, gateModes.length, variantModes.length) }, (_, i) => ({
    ...(gateModes.length && { gate: gateModes[i % gateModes.length] }),
    ...(variantModes.length && { variant: variantModes[i % variantModes.length] }),
  }));
}
type CudaSample = ReturnType<typeof cudaCases>[number] & Mode;

/** What `createCudaLowering`'s check answers: the relation is always `exact` (IRWB-019 F17). */
export interface CudaCheckResult {
  readonly accepted: boolean;
  readonly relation: 'exact' | 'tolerance';
  readonly reason?: string;
  /**
   * IRWB-090-A (D5): `rejected` the checks decided against the unit (a GPU counterexample, a correspondence its
   * manifest does not satisfy); `undecided` they could not run — no GPU, a transport failure, a fault — and
   * decided nothing. Absent on the accepted answer, whose shape is pinned by tests.
   */
  readonly status?: 'rejected' | 'undecided';
}

/** Today's undecided answer: the check could not run (D5: the unit was refused nothing that was decided against it). */
const cudaUndecided = (reason: string): CudaCheckResult => ({
  accepted: false,
  relation: 'exact',
  status: 'undecided',
  reason: 'CUDA evidence unavailable: ' + reason,
});

/**
 * A refused application's answer, by its status (IRWB-117). `undecided`: the GPU check could not decide (no GPU, a
 * transport failure: `differentialCheck`'s `onUnavailable: 'unknown'`), and the reason is the tally's (the
 * executor's error). `rejected`: it decided against the unit, and the reason is its first counterexample (the case,
 * then what differed), else the tally's reason. Both read the tally in the outcome's evidence; without one, the
 * refusal's own message. `ineligible` is undecided with the refusal's message, as before.
 */
const refusal = (o: Exclude<Outcome<Module, CudaUnit>, { readonly result: unknown }>): CudaCheckResult => {
  if (o.status === 'ineligible') return cudaUndecided(o.error.message);
  const tally = tallyOf(o.evidence);
  const reason = tally?.reason ?? o.error.message;
  if (o.status === 'undecided') return cudaUndecided(reason);
  const first = tally?.counterexamples[0];
  return {
    accepted: false,
    relation: 'exact',
    status: 'rejected',
    reason: first ? `${JSON.stringify(first.case)}: ${first.reason}` : reason,
  };
};

export function cudaLoweringStep(lowering: Parameters<typeof step>[0]) {
  return step(lowering, { observe: TIX_OBSERVATION, external: 'gpu' });
}

export function createCudaLowering(profile: string, executeBatch: typeof runCudaBatch = runCudaBatch) {
  const ports = { baseline: TixIR, fn: FunctionName, host: CudaHost, subject: CudaIR };
  const invariant = differential<typeof ports, CudaSample, BufferValue>({
    id: 'tensor.cuda-meaning',
    version: '3',
    description:
      'Compare the lowered CUDA function to its current Tix f32 meaning, bit for bit (NaN as a class)',
    inputs: ports,
    baseline: 'baseline',
    subject: 'subject',
    // The recipe is shape-dependent and supplies its whole eligible case set.
    count: 1,
    seed,
    cases: ({ baseline, fn, subject }, random): CudaSample[] => {
      const samples = cudaCases(selectFunction(baseline.value, fn), random);
      if (!samples.length) throw Error('No eligible CUDA check cases for ' + fn);
      return samples.flatMap(s => modesOf(subject.value.kernels).map(mode => ({ ...s, ...mode })));
    },
    run: (side, _artifact, sample) => {
      if (side === 'baseline') return sample.reference;
      throw Error('CUDA checks require the batch executor');
    },
    compare,
    describeCase: ({ fn, shapeValues, stream, gate, variant }) => ({
      fn,
      shapeValues,
      stream,
      seed,
      ...(gate && { gate }),
      ...(variant !== undefined && { variant }),
    }),
    // The case list depends on the subject only through its modes.
    baselineKey: ({ baseline, fn, subject }) =>
      JSON.stringify([baseline.revision, fn, modesOf(subject.value.kernels)]),
    // IRWB-111: a verdict is about one host as well as one unit; the baseline's outcomes are host-independent.
    subjectKey: (_artifact, _case, { subject, host }) => JSON.stringify([subject.revision, profile, host]),
    async decide({ baseline, fn, subject, host }, cases, todo) {
      if (subject.value.fn !== fn)
        return todo.map(() => ({ v: 'disagree', reason: 'CUDA function differs' }));
      const pending = todo.map(i => cases[i]);
      const f = selectFunction(baseline.value, fn);
      const { source, kernels } = subject.value;
      const results = new Map<CudaSample, BufferValue>();
      const run = async (batch: CudaSample[], mode: Mode) => {
        if (!batch.length) return;
        const out = await executeBatch(
          source,
          f,
          batch.map(c => c.inputs),
          { ...mode, kernels, ...(host ? { host } : {}) },
        );
        if (out.length !== batch.length) throw Error('Wrong CUDA response case count');
        batch.forEach((c, i) => results.set(c, out[i]));
      };
      await Promise.all(
        modesOf(kernels).map(mode =>
          run(
            pending.filter(c => c.gate === mode.gate && c.variant === mode.variant),
            mode,
          ),
        ),
      );
      return pending.map((sample): Decided => {
        const result = compare(sample.reference, results.get(sample)!);
        return result.ok ? { v: 'agree' } : { v: 'disagree', reason: result.reason! };
      });
    },
  });
  // The GPU check, as the lowering's obligation (IRWB-117: a `differentialCheck` in place of the v6 contract
  // `tensor.lower-cuda`, whose id is its claim; the contract's `kernels` requirement is dropped, since a
  // runner-built correspondence always satisfies it). Its ports: the input, the function and host of the
  // application's parameters, and the candidate unit.
  const gpuCheck = differentialCheck(
    invariant,
    app => {
      const params = app.params as CudaLoweringParams;
      return { baseline: app.before, fn: params.fn, host: params.host ?? '', subject: app.candidate };
    },
    { claim: 'tensor.lower-cuda' },
  );
  /**
   * `tensor.lower-cuda` as a transformation from `tensor.tix` to `tensor.cuda-source`. Its `ensures` answers from
   * the GPU, so a checked application runs under the asynchronous driver; a pending one (`cudaSource`, index.ts)
   * runs synchronously and leaves the check owed.
   */
  const lowering = transformation<Module, CudaUnit, {}, CudaLoweringParams>({
    id: 'tensor.lower-cuda',
    version: '5',
    description: 'Lower a Tix function to CUDA, fused or one kernel per statement, and check it on the GPU',
    from: { ir: TixIR, adapter },
    to: { ir: CudaIR, adapter: cudaAdapter },
    relation: 'exact',
    // IRWB-127: a given fusion grouping is untrusted plan data, checked here so that an illegal one is the
    // `ineligible` outcome with `fusionEligible`'s reason, not a fault thrown out of `prepare` (where the schedule
    // is built). The other fields are words (`'rule'`, `'none'`) or a flag, and the rules' own plans are eligible.
    // A function this module does not define is left to `prepare`'s `selectFunction`, which throws as before.
    eligible: ({ before, params }) => {
      const fn = params.schedule?.fusion,
        found = before.value.functions.find(f => f.name === params.fn);
      return !found || !fn || typeof fn === 'string' ? { ok: true } : fusionEligible(found, fn);
    },
    prepare: ({ before, view, params }) => lowerTix(before, view.graph().entities, params),
    obligations: { ensures: [gpuCheck] },
  });
  /** The same transformation for a unit the caller supplies: the candidate is that unit, as its manifest says. */
  const supplied = (candidate: Artifact<CudaUnit>): typeof lowering => ({
    ...lowering,
    prepare: () => ({
      output: candidate.value,
      outputId: candidate.id,
      correspondence: manifestEntries(candidate.value),
    }),
  });

  const verify = async (
    baseline: Artifact<Module>,
    fn: string,
    candidate?: Artifact<CudaUnit>,
    {
      fuse = true,
      split,
      schedule,
      host,
      ...ctx
    }: LoweringOptions & Pick<RunContext, 'origin' | 'manager' | 'pending'> & { host?: string } = {},
  ) => {
    try {
      const o = await run(cudaLoweringStep(candidate ? supplied(candidate) : lowering), baseline, {
        ...ctx,
        manager: ctx.manager ?? new AnalysisManager(),
        params: { fn, fuse, split, schedule, host },
      });
      const verdict: CudaCheckResult = 'result' in o ? { accepted: true, relation: 'exact' } : refusal(o);
      return { verdict, certificate: o.certificate };
    } catch (thrown) {
      // a fault (in the cases, the comparison, the lowering): no evidence was produced
      return { verdict: cudaUndecided(thrown instanceof Error ? thrown.message : String(thrown)) };
    }
  };
  const check = async (
    baseline: Artifact<Module>,
    fn: string,
    candidate?: Artifact<CudaUnit>,
    options?: LoweringOptions & { manager?: AnalysisManager; host?: string },
  ): Promise<CudaCheckResult> => (await verify(baseline, fn, candidate, options)).verdict;
  const certify = async (
    program: TixProgram,
    fn: string,
    candidate: Artifact<CudaUnit>,
    options?: CudaRunOptions,
  ): Promise<Pick<CudaRun, 'lowering' | 'certificate'>> => {
    const { verdict, certificate } = await verify(program.current, fn, candidate, {
      ...options,
      origin: program.origin,
    });
    if (!verdict.accepted || !certificate) {
      const action = verdict.status === 'undecided' ? 'could not decide' : 'rejected';
      throw Error(`tensor.lower-cuda ${action} the CUDA unit of ${fn}: ${verdict.reason}`);
    }
    return {
      lowering: options?.pending
        ? { status: 'pending', check: 'tensor.cuda-meaning', ...options.pending }
        : { status: 'accepted', check: 'tensor.cuda-meaning', relation: verdict.relation },
      certificate: program.certificate ? composeCertificate(program.certificate, certificate)! : certificate,
    };
  };
  return Object.assign(check, { lowering, certify });
}

export const checkCudaLowering = createCudaLowering('cuda-remote:sm_121:-O3');
/** `tensor.lower-cuda`, the transformation every lowering of a Tix function is an application of. */
export const cudaLowering = checkCudaLowering.lowering;
