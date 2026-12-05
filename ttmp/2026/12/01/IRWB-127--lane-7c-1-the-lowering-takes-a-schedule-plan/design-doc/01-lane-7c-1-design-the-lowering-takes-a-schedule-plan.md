---
Title: 'Lane 7C-1 design: the lowering takes a schedule plan'
Ticket: IRWB-127
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/strategy.ts
      Note: SchedulePlan, scheduleWithPlan, the phases it runs, and the memo's key
    - Path: repo://src/tensor/cuda-contract.ts
      Note: CudaLoweringParams.schedule, the lowering's eligible, lowerTix
    - Path: repo://src/tensor/index.ts
      Note: LoweringOptions.schedule, checkLowering's params
    - Path: repo://src/tensor/split-lowering.ts
      Note: the split strategy passes its plan the same way
    - Path: repo://tests/tensor/schedule-plan.test.mjs
      Note: byte identity with no plan, unfused but tiled, ineligible
ExternalSources: []
Summary: 'IRWB-127 (lane 7C-1, wave 1): adds SchedulePlan to the Tix lowering so an autotuner can build a unit from a chosen fusion grouping, loop nests and warp lanes; no-plan behaviour is today''s. Records the scheduling-cost measurement behind decision T7-10 (keep the memo, key it by the plan).'
WhatFor: Reviewing lane 7C-1's interface before wave 3 (7C-2, 7T) builds on it.
WhenToUse: When reading or changing the Tix lowering's parameters, or before moving the schedule to a chain term (7C-2).
LastUpdated: 2026-12-01T00:00:00.000000000-05:00
---

# Lane 7C-1 design: the lowering takes a schedule plan

Ticket IRWB-127, lane 7C-1 of round 7 wave 1 (T7 guide §6.10, §7.4; finding 1; decision T7-10). This document
was written before any code changed. The guide is
`ttmp/2026/12/01/IRWB-122--*/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md`.

## The problem

`lowerTix` (`src/tensor/cuda-contract.ts:132-185`) always schedules a function with the hand-written rule:
`scheduleFunction(fn, fuse)` or `scheduleSplitFunction(fn, fuse)`. Its parameters say only `fuse` and `split`, and
`fuse: false` means stage 2 — **no fusion and no tiling** (`strategy.ts:285`). Finding 1: there is no way to ask for
"every statement in its own kernel, with the contractions tiled", which probe 03 measures at 0.4171 ms on attention
against stage 2's 1.0498 and the default's 0.1837. An autotuner therefore cannot build its candidates through the
lowering; it has to build units outside it and hand them to the check as supplied units, and then the certificate's
correspondence comes from the manifest rather than from the schedule chain.

## What this lane builds

1. **`SchedulePlan`, the lowering's schedule parameter** (T7 guide §6.10), in `src/tensor/strategy.ts`:

   ```ts
   interface SchedulePlan {
     readonly fusion?: FusionChoice | 'rule' | 'unfused';  // 'rule' is chooseFusion; 'unfused' is stage 2's one kernel per statement
     readonly loops?: 'rule' | 'none';                     // 'rule' is chooseLoops; 'none' leaves one thread per output
     readonly warps?: 'rule' | 'none';                     // 'rule' is chooseWarps
     readonly split?: boolean;                             // the split-aware decisions; absent: the lowering's `split`
   }
   ```

   Split widths are not in the plan: a width is a property of the *program* (`split-k`'s `SplitParams`, applied
   before lowering), not of the schedule of one program. The plan's `split` flag only selects the split-aware
   decisions, as the `splitSchedulePlan` strategy does today. That is where §6.10 puts them: stage W splits
   statements at widths, then lowers each candidate with the split-aware rules.

2. **`scheduleWithPlan(fn, plan, { split })`** in `strategy.ts`: the three decision phases applied directly to the
   initial schedule — `fusePass` with the plan's `FusionChoice` (or `chooseFusion(fn, { split })`, or
   `unfusedChoice(fn)`), then `loopsPass` with `chooseLoops(schedule, { split })` unless `loops: 'none'`, then
   `warpPass` with `chooseWarps(schedule)` unless `warps: 'none'`. It returns the same `Scheduled` shape the plan
   interpreter returns (`initial`, `schedule`, `results`), so `lowerTix`'s correspondence chain is unchanged.

3. **`CudaLoweringParams.schedule?: SchedulePlan`** (`cuda-contract.ts`), **`LoweringOptions.schedule`**
   (`index.ts`), and the same field on `split-lowering.ts`'s three functions. `lowerTix` uses
   `scheduleWithPlan` when a plan is given and today's `scheduleFunction`/`scheduleSplitFunction` when none is.
   `checkLowering`, `runTixCuda` and the split strategy's check pass the plan through to the lowering's parameters.

4. **An `eligible` on `tensor.lower-cuda`** that refuses a plan whose `fusion` is a `FusionChoice` that
   `fusionEligible` rejects, so the outcome is `ineligible` with that reason rather than a fault thrown out of
   `prepare` (the brief's requirement). No other plan field can be illegal: the rules produce eligible plans, and
   `loops`/`warps` are words, not plans.

5. **`tests/tensor/schedule-plan.test.mjs`** with the three checks §7.4 lists, plus the memo's behaviour on plans.

## Decisions, with the simplest alternative each time

- **The plan's phases are applied directly (`applyTransformationSync`), not through the plan interpreter with
  literal arguments.** The alternative — synthesise a `plan(...)` whose `apply` nodes carry the plan as a literal —
  reuses `executeSync` and would also record a `StrategyExecution` for a planned schedule. It falls short because
  the run plan's arguments are *bound names* (`binding('fusion')`), not values; a literal-value argument would be a
  new plan-language feature, built for one caller and deleted by 7C-2, which replaces both mechanisms with a chain
  term. Direct application is 15 lines, uses the framework's transformation runner and its checks, and leaves
  `Scheduled.execution` absent for a planned schedule (nothing reads it — 7C-2 deletes it).
- **With a plan, `fuse` is not consulted.** The plan says the grouping; `{ fusion: 'unfused', loops: 'none' }` is
  stage 2. The alternative — `fuse: false` overriding the plan — would keep two knobs for one choice and make
  `{ fusion: 'rule', loops: 'rule' }` mean one thing with `fuse: true` and another with `fuse: false`. The brief's
  finding 1 asks that fusion and tiling be independent, which the plan's fields state directly.
- **Defaults inside a plan are today's strategy:** `fusion: 'rule'`, `loops: 'rule'`, `warps: 'rule'` when the
  strategy is split and `'none'` when it is not (today `schedulePlan` runs no warp pass), `split` = the lowering's
  `split`. So `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` is today's split schedule and
  `{ fusion: 'rule', loops: 'rule' }` is today's fused schedule; an absent plan is today's call, byte for byte. A
  `warps` given explicitly runs (or skips) the warp decision whatever the strategy: that is what makes the field a
  knob, and its consequence is that after `split-sum` a program's reductions are split ones, so an explicit
  `warps: 'rule'` on the plain strategy prints warp lanes today's plain strategy never asks for (the same source as
  the split strategy's plan, whose loops and fusion happen to agree on such a program). The test states both: the
  brief's plan is today's source on every corpus program *as written*, and is a different unit after `split-sum`.
- **The memo stays, keyed by the plan (T7-10: `canonical([fn, plan])`).** Measured, `scripts/01-schedule-cost.mjs`:
  one schedule without the memo costs 0.47–12.1 ms per corpus function (median 2.43 ms over 24 lowerings, 12
  programs × functions × fusion × strategy, in the quietest of three rounds); a memo hit costs 0.02–0.05 ms. That
  is above the guide's 1 ms threshold in every observation, so the memo is not deleted. Its key becomes
  `canonical(['plan', fn, split, plan])` for a planned schedule and `canonical(['rule', fn, fuse, split])` for
  today's; `canonical` (not `JSON.stringify`) so that equal plans written with different key order are one entry.
  The alternative — deleting it — would pay 0.5–12 ms per lowering and change `lowering.test.mjs`'s identity
  assertions for nothing.

## Input domain

- **Functions parse from Tix source** (`parse`, `compileTix`); their statement extents and shapes are the parser's.
  The lane adds no new syntax and no new pass.
- **A plan is a plain JSON value.** `fusion` is `'rule'`, `'unfused'`, or a `FusionChoice` in the shape
  `fusePass` consumes (`groups[{statements, depth, reasons}], refusals`). Any other value is not a plan this lane
  handles: `loops`/`warps` are matched by equality to `'rule'`/`'none'` (an unknown word behaves as its default),
  and a malformed `fusion` object reaches `fusionEligible`, which refuses it with "the plan is not a list of
  groups" as the `ineligible` outcome. There is no schema validation of plans beyond that, as today: the plan is
  untrusted data and the decision's `eligible` is what decides.
- **A `FusionChoice` in a plan is about the function being lowered.** It is checked against that function
  (`fusionEligible`) whatever it was computed from.
- **The plan names a schedule of one program revision.** Widths belong to the program (`split-k`), before lowering.

## Later (not built here)

- 7C-2: the schedule as a chain term (`bind`), which deletes `schedulePlan`, `splitSchedulePlan`, the registry, the
  decision algorithms and `Scheduled.execution`; `scheduleWithPlan` is what it replaces.
- Warp lanes for a program the plain strategy lowers: today no plain lowering asks for them, and only an explicit
  `warps: 'rule'` in a plan does. Whether the plain strategy should run the warp decision at all (its source would
  change for split programs, so it is a baselines question) is not this lane's to decide.
- 7T: the autotuner that proposes plans and measures units; 7K: per-kernel timing (decision T7-4 (a): not this
  round).
- The memo is unbounded, and keying it by the plan makes that worse (each tried plan is an entry). A bounded cache
  or the query runtime is a framework question (design §4.2), not this lane's; 7C-2 removes the memo with the plan
  interpreter only if it replaces `scheduleWith` altogether.

## Alternatives for the interface that 7C-2 and 7T will rely on

`SchedulePlan` lives in `strategy.ts` (where the scheduling is) and is re-exported by `cuda-contract.ts` (where the
lowering's parameters are), so 7T imports one module for the parameter and its type. The alternative — a new
`src/tensor/schedule-plan.ts` — is a file for one interface that 7C-2 rewrites; not worth a module boundary now.

## Acceptance

As the brief: `tests/tensor/schedule-plan.test.mjs`; every existing tensor test unchanged; the baselines
(`02-baselines.mjs check` after `npm run build`) print `no differences` — they record `cudaSource` with no plan, so
they cannot move; `npm run check` clean; the CPU suites green; the framework barrel untouched (this lane adds no
framework name), so `tests/framework/c0-laws.test.mjs`'s declaration and barrel counts do not change.
