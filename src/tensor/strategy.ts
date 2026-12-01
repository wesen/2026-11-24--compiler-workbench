// IRWB-033-D, IRWB-057: the rule that schedules a Tix function, as a strategy plan run under `executeSync`.
//
// The plan is four nodes: decide the fusion, apply it, decide the loop nests, apply them. Each decision is an
// analysis algorithm whose result, a serializable plan, is bound and handed to the transformation as its argument
// (K6: decisions as data). The decisions below are policy and are not trusted: `fusePass` and `loopsPass`
// (schedule.ts) check each plan with `eligible` before applying it, and the execution records hold both plans.
//
// IRWB-127 (7C-1): a caller may also give the schedule directly, as a `SchedulePlan` (T7 guide §6.10): the fusion
// grouping, the loop nests and the warp lanes, each as the rule's value or as a given value. `scheduleWithPlan`
// applies the same three decisions to the same initial schedule, so a plan that names the rules is today's schedule.
import {
  algorithm,
  AlgorithmRegistry,
  apply,
  applyTransformationSync,
  type Artifact,
  binding,
  canonical,
  executeSync,
  passAlgorithm,
  plan,
  require,
  sequence,
  type StrategyAlgorithm,
  type Transformation,
  type StrategyExecution,
  StrategyExecutionError,
  type TransformationResult,
} from '../framework/index.js';
import { decideFusion, fusionPlan, unfusedChoice, type FusionChoice } from './fusion.js';
import {
  contractionForm,
  contractionOf,
  dimsInOrder,
  fusePass,
  initialSchedule,
  loopsPass,
  warpPass,
  warpViolation,
  type Bind,
  type Dim,
  type KernelLoops,
  type Loop,
  type LoopPlan,
  type Schedule,
  type LaunchSelect,
  type VariantArm,
  type Variant,
} from './schedule.js';
import type { Expr, Fn } from './model.js';

/**
 * Tile configurations (probe 01, scripts/01-tile-probe.out.json: exact hand-written kernels of this form at the
 * brief's contraction shapes). 128 x 64 with 8 x 4 per thread was fastest at 4096^3 (15.7 ms against 16.8 to 33.8
 * for the others); 32 x 32 with 4 x 4 at 512^3, attention's score and mlp's y (0.044, 0.023, 0.086 ms); 32 x 32 with
 * 2 x 2 (four times the threads per block) when the grid is small, at attention's out (0.046 against 0.055).
 */
export const tiles = [
  { bm: 128, bn: 64, bk: 8, tm: 8, tn: 4 },
  { bm: 32, bn: 32, bk: 8, tm: 4, tn: 4 },
  { bm: 32, bn: 32, bk: 8, tm: 2, tn: 2 },
];
/**
 * Launch rule (script 03 --variants, scripts/03-variants.out.jsonl; medians of 5 benchmark calls per variant):
 *  - variant 1 (128 x 64) only with at least 16 blocks per SM (768 on the GB10): at 4096^3 (2,048 blocks) it was
 *    the fastest; with 128 blocks (mlp's h) it tied variant 2 and with 32 (512^3) it lost (0.062 against 0.046);
 *  - variant 2 (32 x 32, 4 x 4) with at least 2 blocks per SM and 256 terms: it won at 256 to 1,024 terms with 256
 *    to 1,024 blocks (512^3 0.046 against 0.066; mlp's h 0.079 against 0.110; mlp's y 0.085 against 0.127) and lost
 *    to variant 3 at 64 and 144 terms (attention's score 0.036 against 0.032; conv2d 0.110 against 0.100) and with
 *    64 blocks (attention's out 0.055 against 0.047). The thresholds are the smallest measured values at which it won;
 *    the ranges between (2 to 5 blocks per SM, 145 to 255 terms) are not measured;
 *  - variant 3 with at least 1 block per SM: with one block (a dot product, 1 x 1 x 4096) it took 1.62 times
 *    stage 2's time; with 64 blocks (256 x 256 x 1) 0.94 and with 128 (4096 x 1 x 1024) 0.59 (script 06);
 *  - variant 0 (one thread per output, stage 2's mapping) otherwise.
 */
export const selection: LaunchSelect<VariantArm> = [
  { variant: 1, minBlocks: 16 },
  { variant: 2, minBlocks: 2, minTerms: 256 },
  { variant: 3, minBlocks: 1 },
  { variant: 0, minBlocks: 0 },
];

/**
 * IRWB-077-A: the launch rule of a split kernel's variants (IRWB-077-A scripts/05-attention-out-*.out.jsonl, attention's
 * out, 1024 x 64 x 1024, medians of 5 benchmark calls per forced variant). A split kernel's term count is its lanes
 * per chunk (the width), and variant 2 won at 64, 128 and 256 lanes with 1,024, 512 and 256 blocks (0.0321 against
 * 0.0382, 0.0300 against 0.0363, 0.0301 against 0.0383 for variant 3), so its least term count is 64, the smallest
 * measured width; at 512 lanes and 128 blocks variant 3 was faster by 3% (0.0410 against 0.0423). The other arms are
 * today's `selection`.
 */
export const splitSelection: LaunchSelect<VariantArm> = [
  { variant: 1, minBlocks: 16 },
  { variant: 2, minBlocks: 2, minTerms: 64 },
  { variant: 3, minBlocks: 1 },
  { variant: 0, minBlocks: 0 },
];

/**
 * The fusion decision: the greedy grouping; when it puts a tileable contraction in a block-mode kernel, the
 * grouping in which every tileable contraction starts its own kernel and stays in thread mode (fission, so that
 * the contraction can be tiled).
 */
export function chooseFusion(fn: Fn, options: { split?: boolean } = {}): FusionChoice {
  const greedy = decideFusion(fn);
  const tileable = new Set(
    fn.statements
      .filter(s => typeof contractionForm(s, new Set([s.name]), options) !== 'string')
      .map(s => s.name),
  );
  const blocked = fusionPlan(fn, greedy).groups.some(
    g => g.mapping === 'block' && g.statements.some(n => tileable.has(n)),
  );
  return blocked ? decideFusion(fn, { noBlock: tileable }) : greedy;
}

/** The dim whose innermost axis the operand's last index steps by 1: consecutive threads copy along it. */
function fastDim(
  fn: Fn,
  contraction: string,
  dims: Record<Dim, string[]>,
  tensor: string,
  operand: 'm' | 'n',
): Dim {
  const s = fn.statements.find(t => t.name === contraction)!;
  let load: Extract<Expr, { kind: 'load' }> | undefined;
  const find = (e: Expr) => {
    if (e.kind === 'load' && e.name === tensor && !load) load = e;
    if (e.kind === 'op') e.args.forEach(find);
    if (e.kind === 'reduce') find(e.body);
  };
  find(s.expr);
  const last = load!.indices.at(-1)!;
  const unit = (d: Dim) => last.terms.some(([n, c]) => n === dims[d].at(-1) && c === 1);
  return unit(operand) ? operand : unit('r') ? 'r' : operand;
}

const loop = (dim: Dim, level: number, factor: number | null, bind: Bind): Loop => ({
  id: `${dim}.${level}`,
  dim,
  level,
  factor,
  bind,
});
/**
 * The loop decision: every pointwise kernel with a tileable contraction gets variant 0 (one thread per output,
 * stage 2's mapping) and one tiled variant per entry of `tiles`, with the launch rule `selection`. A tiled variant
 * is a grid of bm x bn output tiles (m tiles on blockIdx.y, n tiles on blockIdx.x), tm x tn outputs per thread, and
 * the reduction in steps of bk terms, with both operand tiles staged in shared memory at each step.
 */
export function chooseLoops(s: Schedule, options: { split?: boolean } = {}): LoopPlan {
  const kernels: KernelLoops[] = [];
  for (const k of s.kernels) {
    const found = contractionOf(s, k.name, options);
    if (typeof found === 'string') continue;
    const { statement, form } = found;
    const plainVariant: Variant = {
      loops: dimsInOrder.map(dim => loop(dim, 0, null, dim === 'r' ? 'serial' : 'thread')),
      stages: [],
    };
    const tiled = tiles.map(
      (t): Variant => ({
        loops: [
          loop('b', 0, null, 'block.z'),
          // n tiles on blockIdx.x, so consecutive blocks share the m operand's tile row (probe 04 at 512^3: 0.050
          // to 0.044 ms for variant 2; blockIdx.y also bounds the m tiles at 65,535, past which the host takes
          // variant 0)
          loop('m', 0, null, 'block.y'),
          loop('n', 0, null, 'block.x'),
          loop('m', 1, t.bm / t.tm, 'thread.y'),
          loop('n', 1, t.bn / t.tn, 'thread.x'),
          loop('r', 0, null, 'serial'),
          loop('r', 1, t.bk, 'unroll'),
          loop('m', 2, t.tm, 'unroll'),
          loop('n', 2, t.tn, 'unroll'),
        ],
        stages: (['m', 'n'] as const).map(operand => ({
          operand,
          at: 'r.0',
          scope: 'shared' as const,
          fast: fastDim(s.fn, statement, form.dims, form.operands[operand], operand),
        })),
      }),
    );
    kernels.push({
      kernel: k.name,
      variants: [plainVariant, ...tiled],
      select: form.split ? splitSelection : selection,
      ...(form.split && { split: true }),
    });
  }
  return { kernels };
}

const decision = (id: string, description: string, decide: (s: Schedule) => unknown): StrategyAlgorithm => ({
  id,
  version: '1',
  kind: 'analysis',
  description,
  run: (_ctx, input) => decide((input as Artifact<Schedule>).value),
});
const fuseDecision = decision('tensor.schedule.decide-fuse', 'Choose the fusion grouping', s =>
    chooseFusion(s.fn),
  ),
  loopsDecision = decision('tensor.schedule.decide-loops', 'Choose the loop nests', chooseLoops);
// IRWB-077-A: the split strategy's decisions: the same rules over the split-aware contraction form, under their own ids
const splitFuseDecision = decision(
    'tensor.schedule.decide-fuse-split',
    'Choose the fusion grouping, a split contraction counting as tileable',
    s => chooseFusion(s.fn, { split: true }),
  ),
  splitLoopsDecision = decision(
    'tensor.schedule.decide-loops-split',
    'Choose the loop nests, split contractions in two phases',
    s => chooseLoops(s, { split: true }),
  );
/** IRWB-077-A: every one-statement kernel with an outermost split reduction gets warp lanes. */
export const chooseWarps = (s: Schedule) => ({
  kernels: s.kernels.filter(k => warpViolation(s, k.name) === undefined).map(k => k.name),
});
const warpDecision = decision(
  'tensor.schedule.decide-warp',
  'Choose the one-statement kernels whose split reductions run on warp lanes',
  chooseWarps,
);
const makeScheduleRegistry = (onResult?: (result: TransformationResult<Schedule>) => void) =>
  new AlgorithmRegistry()
    .register(fuseDecision)
    .register(passAlgorithm(fusePass, { onResult }))
    .register(loopsDecision)
    .register(passAlgorithm(loopsPass, { onResult }))
    .register(splitFuseDecision)
    .register(splitLoopsDecision)
    .register(warpDecision)
    .register(passAlgorithm(warpPass, { onResult }));
export const scheduleRegistry = makeScheduleRegistry();
const ref = (a: { id: string; version: string }) => algorithm(a.id, a.version);
/** The scheduling rule: each decision is bound, then applied by the transformation that checks it. */
export const schedulePlan = plan(
  'tix.schedule',
  sequence(
    'schedule',
    require('decide-fuse', ref(fuseDecision), 'fusion'),
    apply('fuse', ref(fusePass), { args: binding('fusion') }),
    require('decide-loops', ref(loopsDecision), 'loops'),
    apply('loops', ref(loopsPass), { args: binding('loops') }),
  ),
  'Fuse statements into kernels, then tile the contraction kernels',
);
/**
 * IRWB-077-A: the split strategy. The same four nodes, with decisions that read the split-aware contraction form:
 * a split contraction (split-k.ts) is tiled as phase 1 (chunk partials in parallel) and folded in chunk order as
 * phase 2. The transformations are the same `fusePass` and `loopsPass`, so the same checks decide each plan.
 */
export const splitSchedulePlan = plan(
  'tix.schedule.split',
  sequence(
    'schedule',
    require('decide-fuse', ref(splitFuseDecision), 'fusion'),
    apply('fuse', ref(fusePass), { args: binding('fusion') }),
    require('decide-loops', ref(splitLoopsDecision), 'loops'),
    apply('loops', ref(loopsPass), { args: binding('loops') }),
    require('decide-warp', ref(warpDecision), 'warps'),
    apply('warp', ref(warpPass), { args: binding('warps') }),
  ),
  'Fuse statements into kernels, tile the contraction kernels (split ones in two phases), give warp lanes to the split reductions of one-statement kernels',
);

export interface Scheduled {
  initial: Artifact<Schedule>;
  schedule: Artifact<Schedule>;
  results: readonly TransformationResult<Schedule>[];
  /**
   * The plan's execution, with both decisions in its records; undefined for the unfused schedule and for a
   * schedule built from a `SchedulePlan` (IRWB-127), which runs the decisions directly.
   */
  execution?: StrategyExecution;
}
/**
 * IRWB-127 (7C-1, T7 guide §6.10): the schedule a lowering is given. Each field names the decision's value or its
 * rule; a field left out takes the strategy's rule (see `scheduleWithPlan`). Split widths are not here: a width is
 * a property of the program (`split-k`), applied before the lowering, and the plan's `split` only selects the
 * split-aware decisions that schedule it.
 */
export interface SchedulePlan {
  /** The fusion grouping: `'rule'` is `chooseFusion`, `'unfused'` is one kernel per statement, or a grouping. */
  readonly fusion?: FusionChoice | 'rule' | 'unfused';
  /** The loop nests: `'rule'` is `chooseLoops`; `'none'` leaves every kernel one thread per output element. */
  readonly loops?: 'rule' | 'none';
  /** Warp lanes for split reductions: `'rule'` is `chooseWarps`; `'none'` prints none. */
  readonly warps?: 'rule' | 'none';
  /** The split-aware decisions; left out, the lowering's own `split` decides. */
  readonly split?: boolean;
}
const memo = new Map<string, Scheduled>();
/**
 * The scheduled function: fused (`schedulePlan`), or stage 2's one kernel per statement. The same function always
 * gives the same schedule, so it is computed once.
 */
export function scheduleFunction(fn: Fn, fuse: boolean): Scheduled {
  return scheduleWith(fn, fuse, false);
}
/** IRWB-077-A: `scheduleFunction` under the split strategy (`splitSchedulePlan`); unfused, the same schedule. */
export function scheduleSplitFunction(fn: Fn, fuse: boolean): Scheduled {
  return scheduleWith(fn, fuse, true);
}
function scheduleWith(fn: Fn, fuse: boolean, split: boolean, plan?: SchedulePlan): Scheduled {
  // IRWB-127 (T7-10): keyed by the plan as well, since the schedule now depends on it; `canonical` so that equal
  // plans written with a different key order are one entry. One schedule of a corpus function costs 0.5 to 12 ms
  // (scripts/01-schedule-cost.mjs in IRWB-127), so the memo is worth its key.
  const key = plan
    ? canonical(['plan', [fn, plan.split ?? split, plan]])
    : canonical(['rule', [fn, fuse, split]]);
  let result = memo.get(key);
  if (!result) {
    const initial = initialSchedule(fn);
    if (plan) result = plannedSchedule(initial, fn, plan, split);
    else if (!fuse) result = { initial, schedule: initial, results: [] };
    else {
      const results: TransformationResult<Schedule>[] = [];
      const registry = makeScheduleRegistry(r => results.push(r));
      const execution = executeSync(split ? splitSchedulePlan : schedulePlan, registry, initial);
      if (execution.status !== 'succeeded') throw new StrategyExecutionError(execution);
      result = { initial, schedule: execution.value as Artifact<Schedule>, results, execution };
    }
    memo.set(key, result);
  }
  return result;
}

/** The schedule of a Tix function: fused and tiled, or stage 2's one kernel per statement. */
export function lowerSchedule(fn: Fn, fuse: boolean): Artifact<Schedule> {
  return scheduleFunction(fn, fuse).schedule;
}

/**
 * IRWB-127 (7C-1): the schedule of `fn` from a `SchedulePlan`, or today's rule when the plan is absent. The three
 * decisions are applied in the order the plan interpreter applies them (fuse, loops, warp), on the same initial
 * schedule and with the same checks, so a plan that names the rules is the rule's schedule. A field left out takes
 * the strategy's value: `fusion: 'rule'`, `loops: 'rule'`, `warps: 'rule'` under the split strategy (which runs the
 * warp decision) and `'none'` otherwise (which does not), and `split`, the caller's own `split`.
 *
 * `fuse` is not a parameter: the plan says the grouping, so "fusion off, tiling on" is `{ fusion: 'unfused' }`.
 * Absent, the caller keeps today's `scheduleFunction`/`scheduleSplitFunction` (`fuse: false` is stage 2).
 */
export function scheduleWithPlan(fn: Fn, plan: SchedulePlan, options: { split?: boolean } = {}): Scheduled {
  return scheduleWith(fn, true, options.split === true, plan);
}

/** The plan's phases, applied directly: each decision's plan, then the transformation that checks and applies it. */
function plannedSchedule(initial: Artifact<Schedule>, fn: Fn, plan: SchedulePlan, split: boolean): Scheduled {
  const results: TransformationResult<Schedule>[] = [];
  let current = initial;
  const phase = <P>(pass: Transformation<Schedule, {}, P>, params: P) => {
    const result = applyTransformationSync(pass, current, { params });
    results.push(result);
    current = result.artifact;
  };
  const options = { split: plan.split ?? split };
  const fusion = plan.fusion ?? 'rule';
  phase(
    fusePass,
    fusion === 'rule' ? chooseFusion(fn, options) : fusion === 'unfused' ? unfusedChoice(fn) : fusion,
  );
  if ((plan.loops ?? 'rule') === 'rule') phase(loopsPass, chooseLoops(current.value, options));
  if ((plan.warps ?? (options.split ? 'rule' : 'none')) === 'rule')
    phase(warpPass, chooseWarps(current.value));
  return { initial, schedule: current, results };
}
