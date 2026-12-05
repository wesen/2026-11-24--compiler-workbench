/**
 * IRWB-137 (T7 lane 7T): the Tix autotuner. Node only, like cuda-runtime.ts: nothing the site bundles imports it.
 *
 * It chooses among checked lowerings of one Tix function by measured GPU time, with the framework's `choose` (T7
 * guide 6.2-6.5, 6.10). Every alternative is a complete pipeline ending at `tensor.lower-cuda` (law L5: a GPU time
 * exists only for a unit), so `choose` runs its `tensor.cuda-meaning` check before the cost sees it, and drops and
 * records a refused one (T7-1). The search (guide 6.10; T7-4 (a): the program's time only, no per-kernel timing):
 *
 *   stage S  schedules of the same program: today's default lowering (the incumbent), every statement in its own
 *            kernel with the contractions tiled, and up to `space.partitions` other contiguous fusion partitions;
 *   stage W  split widths, one reduction statement at a time (coordinate descent): `none` (the incumbent) or the
 *            statement split at each width below its extent, lowered under the split-aware rules;
 *   final    the stage W result (the incumbent) against stage S's winner, run from `program.current`, which also
 *            gives the certificate of the chosen path from the program.
 *
 * The cost, `gpuTime`, is a framework `sampledCost`: observations keyed by the unit (source and manifest) and the
 * device, sessions keyed by the workload, device and protocol, samples taken in interleaved rounds of one
 * `runCudaBatch` call per alternative with `casesPerCall` copies of the workload's case (T7-9).
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  AnalysisManager,
  type Alternative,
  type Artifact,
  canonical,
  type Certificate,
  type ChoiceRecord,
  choose,
  composeCertificate,
  type Cost,
  identityCertificate,
  reserveDifferentialReuse,
  run,
  sampledCost,
  seededRandom,
  seq,
  sha256Parts,
  step,
  type Term,
  wait,
} from '../framework/index.js';
import { fileStore } from '../framework/node.js';
import { cudaLowering, type CudaUnit, type SchedulePlan } from './cuda-contract.js';
import { encodeCudaCases, runCudaBatch, type CudaInputs } from './cuda-runtime.js';
import { fusionEligible, type FusionChoice } from './fusion.js';
import type { TixProgram } from './index.js';
import {
  plain,
  selectFunction,
  value,
  visit,
  type Affine,
  type Fn,
  type Module,
  type Statement,
} from './model.js';
import { TIX_OBSERVATION, tixStep } from './passes.js';
import { splitKPass, splitMaxPass } from './split-k.js';
import { chooseFusion } from './strategy.js';

/** What the search may try (guide 6.10). */
export interface SearchSpace {
  /** At most this many fusion partitions besides the default and `unfused+tiled` (default 8). */
  readonly partitions: number;
  /** Split widths tried per reduction statement, each only below the statement's extent (default [8, 32, 64, 256]). */
  readonly widths: readonly number[];
  /** `'none'` skips stage W. */
  readonly splitStatements: 'each' | 'none';
}

/** The workload and the device a GPU time is about. */
export interface GpuTimeOptions {
  /** The extents of every parameter of the function. */
  readonly shapes: Readonly<Record<string, readonly number[]>>;
  /** Given data for some parameters (e.g. layernorm's `eps`); the others are `seededRandom(seed)` in [-0.1, 0.1]. */
  readonly values?: Readonly<Record<string, Float32Array>>;
  readonly seed?: number;
  /** The GPU host (`tools/cuda-remote.mjs --host`); absent, the runner's default. */
  readonly host?: string;
  /** `describeDevice(host)`'s string. */
  readonly device: string;
  /** A directory for the framework's file store of observation sessions; absent, sessions live in memory. */
  readonly storeDir?: string;
  /** Copies of the case in one call; one call gives one sample per case (default 5, T7-9). */
  readonly casesPerCall?: number;
}

export interface AutotuneOptions extends Omit<GpuTimeOptions, 'device'> {
  /** Absent: `describeDevice(host)`, once per call. */
  readonly device?: string;
  readonly space?: Partial<SearchSpace>;
  /** `choose`'s policy (defaults T7-9: margin 0.02, looks [5, 10, 15], alpha 0.05); recorded in every choice. */
  readonly margin?: number;
  readonly looks?: readonly number[];
  readonly alpha?: number;
  /** The cost the choices use instead of `gpuTime` (a test's scripted cost). */
  readonly cost?: Cost<CudaUnit>;
  /** The lowering every alternative ends at instead of `tensor.lower-cuda`'s GPU-checked one (a test's engine). */
  readonly lowering?: typeof cudaLowering;
}

export interface Autotuned {
  /** The origin, and the chosen revision: `current`, or a split revision of it within its bound. */
  readonly program: TixProgram;
  readonly unit: Artifact<CudaUnit>;
  /** The chosen schedule plan; absent when today's default lowering was kept (absent is the rule). */
  readonly plan?: SchedulePlan;
  /** From `program.current` (after `program.certificate`, if any) to the unit, with every choice's record. */
  readonly certificate: Certificate;
  readonly choices: readonly ChoiceRecord[];
}

const exec = promisify(execFile);
const runner = fileURLToPath(new URL('../../tools/cuda-remote.mjs', import.meta.url));

/**
 * What a time is about besides the program: the host, its GPU and driver, the compiler and its flags, from one
 * `tools/cuda-remote.mjs --describe` call (one ssh connection).
 */
export async function describeDevice(host?: string): Promise<string> {
  const { stdout } = await exec(process.execPath, [
    runner,
    '--describe',
    ...(host !== undefined ? ['--host', host] : []),
  ]);
  const d = JSON.parse(stdout) as {
    host: string;
    gpus: { name: string; driver: string }[];
    nvcc: string;
    nvccRelease: string;
    flags: string[];
  };
  const gpus = d.gpus.map(g => `${g.name}, driver ${g.driver}`).join(' + ');
  return `${d.host}; ${gpus}; ${d.nvcc} ${d.nvccRelease} ${d.flags.join(' ')}`;
}

/** The symbols of the function's shapes, bound by the workload's extents. */
function dimsOf(f: Fn, shapes: GpuTimeOptions['shapes']): Map<string, number> {
  const dims = new Map<string, number>();
  for (const p of f.params)
    p.shape.forEach((d, i) => {
      const name = plain(d);
      if (name !== undefined && shapes[p.name]?.[i] !== undefined) dims.set(name, shapes[p.name][i]);
    });
  return dims;
}

/** The case every sample runs, and the session's workload string (shapes, generator, data hash). */
function workloadOf(f: Fn, { shapes, values = {}, seed = 20 }: GpuTimeOptions) {
  const random = seededRandom(seed);
  const inputs: CudaInputs = Object.fromEntries(
    f.params.map(p => {
      const shape = shapes[p.name];
      if (!shape) throw Error(`No workload shape for parameter ${p.name} of ${f.name}`);
      const n = shape.reduce((a, b) => a * b, 1);
      const data = values[p.name] ?? Float32Array.from({ length: n }, () => 0.2 * random() - 0.1);
      return [p.name, { shape: [...shape], data }];
    }),
  );
  // encodeCudaCases validates the shapes against the function's; the hash names the data exactly
  const data = createHash('sha256')
    .update(encodeCudaCases(f, [inputs]))
    .digest('hex');
  const generator =
    `seededRandom(${seed}) in [-0.1, 0.1]` +
    (Object.keys(values).length ? ', given: ' + Object.keys(values).sort().join(',') : '');
  const shapesOf = Object.fromEntries(f.params.map(p => [p.name, inputs[p.name].shape]));
  return {
    inputs,
    workload: canonical({ fn: f.name, shapes: shapesOf, data: `${generator}; sha256 ${data}` }),
    // the same facts as named fields, for the choice records (census F5)
    shapes: `${f.name} ${f.params.map(p => `${p.name}:[${shapesOf[p.name].join(',')}]`).join(' ')}`,
    data: `${generator}; sha256 ${data}`,
  };
}

/**
 * The GPU time of a unit of `fn` at the workload, as a framework `sampledCost` (guide 6.5, 6.10). A sample is the
 * program's time on one case (`time_kernels`: CUDA events, one warm-up, the median of three launches); one call
 * gives `casesPerCall` of them. The framework orders each round (a seeded shuffle per session) and stores sessions.
 */
export function gpuTime(program: TixProgram, fn: string, options: GpuTimeOptions): Cost<CudaUnit> {
  const f = selectFunction(program.current.value, fn);
  const { inputs, workload, shapes, data } = workloadOf(f, options);
  const perCall = options.casesPerCall ?? 5;
  const cases = Array.from({ length: perCall }, () => inputs);
  const protocol =
    'tensor.gpu-time@1: time_kernels (CUDA events, 1 warm-up, median of 3 launches of the program); ' +
    `${perCall} cases per call; one call per alternative per round, in the session's shuffled order`;
  return sampledCost<CudaUnit>({
    id: 'tensor.gpu-time',
    version: '1',
    unit: 'ms',
    device: options.device,
    workload,
    protocol,
    provenance: { device: options.device, workload: shapes, data, protocol },
    key: unit => sha256Parts([unit.value.source, canonical(unit.value.kernels), options.device]),
    ...(options.storeDir !== undefined && { store: fileStore(options.storeDir) }),
    *sample(candidates, rounds) {
      const samples = candidates.map((): number[] => []);
      for (let r = 0; r < rounds; r++)
        for (const [i, unit] of candidates.entries()) {
          // one GPU job at a time: the calls are sequential, each under the runner's exclusive timed lock
          const results = yield* wait(
            runCudaBatch(unit.value.source, f, cases, {
              benchmark: true,
              kernels: unit.value.kernels,
              ...(options.host !== undefined && { host: options.host }),
            }),
          );
          samples[i].push(...results.map(result => result.gpuMs));
        }
      return samples;
    },
  });
}

/** The Tix revision a chosen pipeline lowered: the result of its last step before the lowering. */
const programOf = (certificate: Certificate): Artifact<Module> =>
  (certificate.steps.at(-2)!.outcome as { result: { artifact: Artifact<Module> } }).result.artifact;

const label = (choice: FusionChoice) => 'p:' + choice.groups.map(g => g.statements.join(',')).join('|');

/** The grouping with each group at its deepest eligible depth, or undefined when some group has none. */
function deepest(f: Fn, groups: readonly string[][]): FusionChoice | undefined {
  const choice: FusionChoice = { groups: [], refusals: [] };
  let at = 0;
  for (const statements of groups) {
    const members = f.statements.slice(at, (at += statements.length));
    const prefix = { ...f, statements: f.statements.slice(0, at) };
    const top = members.length === 1 ? members[0].axes.length : Math.min(...members.map(m => m.axes.length));
    let depth = top;
    const trial = (d: number) => ({
      groups: [...choice.groups, { statements, depth: d, reasons: [] }],
      refusals: [],
    });
    while (depth >= 1 && !fusionEligible(prefix, trial(depth)).ok) depth--;
    if (depth < 1) return undefined;
    choice.groups.push({ statements, depth, reasons: [] });
  }
  return fusionEligible(f, choice).ok ? choice : undefined;
}

/**
 * Up to `limit` contiguous partitions of the statements other than the rule's and the all-singletons one, fewest
 * kernels first (cut sets of size 1, 2, ... in lexicographic order): a partition with fewer kernels launches less and
 * keeps more data on chip, so it is the likelier competitor (guide probe 03: the best other partitions had two).
 */
function partitions(f: Fn, limit: number): { name: string; choice: FusionChoice }[] {
  const names = f.statements.map(s => s.name);
  const rule = label(chooseFusion(f));
  const found: { name: string; choice: FusionChoice }[] = [];
  const cutSets = function* (k: number, from: number, picked: number[]): Generator<number[]> {
    if (picked.length === k) yield picked;
    else for (let c = from; c < names.length; c++) yield* cutSets(k, c + 1, [...picked, c]);
  };
  for (let k = 1; k < names.length - 1 && found.length < limit; k++)
    for (const cuts of cutSets(k, 1, [])) {
      const bounds = [0, ...cuts, names.length];
      const choice = deepest(
        f,
        bounds.slice(1).map((end, i) => names.slice(bounds[i], end)),
      );
      if (!choice || label(choice) === rule) continue;
      found.push({ name: label(choice), choice });
      if (found.length === limit) break;
    }
  return found;
}

/** The statement's one-axis reductions over a `dim` extent (what split-k and split-max split). */
function splittable(s: Statement) {
  const ops = new Set<'sum' | 'max'>();
  const extents: Affine[] = [];
  visit(s.expr, e => {
    if (e.kind === 'reduce' && e.axes.length === 1 && e.axes[0].extent.kind === 'dim') {
      ops.add(e.op);
      extents.push(e.axes[0].extent.dim);
    }
  });
  return { ops, extents };
}

/**
 * Autotune `fn` at the workload: stage S, stage W and the final choice (module comment), each a framework `choose`.
 * Every move away from an incumbent needs a `holds` comparison by at least the margin (law L2). A final choice with
 * no usable alternative (every one refused: no GPU, a check that cannot run) is an error naming the refusal.
 */
export async function autotuneTix(
  program: TixProgram,
  fn: string,
  options: AutotuneOptions,
): Promise<Autotuned> {
  const f = selectFunction(program.current.value, fn);
  const space: SearchSpace = {
    partitions: 8,
    widths: [8, 32, 64, 256],
    splitStatements: 'each',
    ...options.space,
  };
  const cost =
    options.cost ??
    gpuTime(program, fn, { ...options, device: options.device ?? (await describeDevice(options.host)) });
  const lowering = options.lowering ?? cudaLowering;
  const policy = {
    margin: options.margin ?? 0.02,
    looks: [...(options.looks ?? [5, 10, 15])],
    alpha: options.alpha ?? 0.05,
  };
  const ctx = {
    origin: program.origin,
    inputs: { toleranceRule: 'running' },
    manager: new AnalysisManager(),
  };
  const lower = (plan: SchedulePlan | undefined) =>
    step(lowering, {
      observe: TIX_OBSERVATION,
      external: 'gpu',
      params: {
        fn,
        fuse: true,
        ...(plan && { schedule: plan }),
        ...(options.host !== undefined && { host: options.host }),
      },
    });
  const records: ChoiceRecord[] = [];
  // Every alternative ends at one lowering, whose GPU check keeps one baseline key (the program, the function and
  // the unit's launch modes) in the differential's verdict reuse; the CUDA check is the only reuse-keyed check on
  // these paths. Keeping as many keys as alternatives proposed so far lets the final stage, and a second run on the
  // same store, replay every verdict instead of re-running the GPU check (census F6).
  let proposed = 0;
  const stage = async (id: string, alternatives: readonly Alternative[], input: Artifact<Module>) => {
    reserveDifferentialReuse((proposed += alternatives.length));
    const outcome = await run(choose(`tix.autotune.${fn}.${id}`, alternatives, cost, policy), input, ctx);
    const record = outcome.certificate.choices!.at(-1)!;
    if (outcome.status !== 'accepted' && outcome.status !== 'unchanged') {
      const refused = record.alternatives.find(a => a.name === record.chosen);
      throw Error(
        `autotuneTix: ${record.id} has no checked alternative: ${refused?.refusal ?? outcome.status}`,
      );
    }
    return { outcome, record };
  };

  // Stage S: schedules of the same program.
  const schedules: { name: string; plan?: SchedulePlan }[] = [
    { name: 'default' },
    { name: 'unfused+tiled', plan: { fusion: 'unfused', loops: 'rule' } },
    ...partitions(f, space.partitions).map(p => ({
      name: p.name,
      plan: { fusion: p.choice, loops: 'rule' as const },
    })),
  ];
  const s = await stage(
    'schedule',
    schedules.map(a => ({ name: a.name, term: lower(a.plan) })),
    program.current,
  );
  records.push(s.record);
  const scheduled = schedules.find(a => a.name === s.record.chosen)!;
  const splitPlan: SchedulePlan = {
    fusion: scheduled.plan?.fusion ?? 'rule',
    loops: 'rule',
    warps: 'rule',
    split: true,
  };

  // Stage W: one split width per reduction statement, in statement order, from the current best program.
  const dims = dimsOf(f, options.shapes);
  const chosen: { name: string; steps: Term[] }[] = [];
  let best = { program: program.current, plan: scheduled.plan };
  if (space.splitStatements === 'each')
    for (const statement of f.statements) {
      const current = selectFunction(best.program.value, fn).statements.find(t => t.name === statement.name)!;
      const { ops, extents } = splittable(current);
      const extent = Math.min(...extents.map(e => value(e, dims)));
      const widths = space.widths.filter(w => w < extent);
      if (!ops.size || !widths.length) continue;
      const splits = widths.map(width => {
        const params = { width, statements: [statement.name] };
        return {
          name: `${statement.name}${ops.has('sum') ? '=' : '^'}${width}`,
          steps: [
            ...(ops.has('sum') ? [tixStep(splitKPass, 'running', params)] : []),
            ...(ops.has('max') ? [tixStep(splitMaxPass, 'running', params)] : []),
          ],
        };
      });
      const w = await stage(
        `width.${statement.name}`,
        [
          { name: 'none', term: lower(best.plan) },
          ...splits.map(a => ({ name: a.name, term: seq(...a.steps, lower(splitPlan)) })),
        ],
        best.program,
      );
      records.push(w.record);
      const split = splits.find(a => a.name === w.record.chosen);
      if (!split) continue;
      chosen.push(split);
      best = { program: programOf(w.outcome.certificate), plan: splitPlan };
    }

  // Final: the stage W result (incumbent) against stage S's winner, from program.current.
  const tuned = chosen.length ? `${scheduled.name}+${chosen.map(c => c.name).join(',')}` : scheduled.name;
  const final = await stage(
    'final',
    [
      { name: tuned, term: seq(...chosen.flatMap(c => c.steps), lower(best.plan)) },
      ...(chosen.length ? [{ name: scheduled.name, term: lower(scheduled.plan) }] : []),
    ],
    program.current,
  );
  const keptTuned = final.record.chosen === tuned && chosen.length > 0;
  const own = final.outcome.certificate;
  const choices = [...records, ...(own.choices ?? [])];
  // the stages' records enter by composition: an identity certificate at program.current carries them, then the
  // final run's certificate follows (its correspondence stays computed when first read)
  const before = program.certificate ?? identityCertificate(program.current, { origin: program.origin });
  const staged = composeCertificate(
    before,
    identityCertificate(program.current, { origin: program.origin, choices: records }),
  );
  const certificate = staged && composeCertificate(staged, own);
  if (!certificate) throw Error('autotuneTix: the program certificate does not end at program.current');
  return {
    program: {
      origin: program.origin,
      current: keptTuned ? programOf(own) : program.current,
      ...(!keptTuned && program.certificate && { certificate: program.certificate }),
    },
    unit: (final.outcome as { result: { artifact: Artifact<CudaUnit> } }).result.artifact,
    ...((keptTuned ? best.plan : scheduled.plan) && { plan: keptTuned ? best.plan : scheduled.plan }),
    certificate,
    choices,
  };
}
