---
Title: 'Report: lane 7C-1'
Ticket: IRWB-127
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/strategy.ts
      Note: SchedulePlan, scheduleWithPlan and the memo key
    - Path: repo://src/tensor/cuda-contract.ts
      Note: CudaLoweringParams.schedule, the lowering's eligible, lowerTix
    - Path: repo://src/tensor/index.ts
      Note: LoweringOptions.schedule
    - Path: repo://src/tensor/split-lowering.ts
      Note: the split strategy passes the plan the same way
    - Path: repo://tests/tensor/schedule-plan.test.mjs
      Note: the seven tests and what each checks
ExternalSources: []
Summary: 'Lane 7C-1 done: the Tix lowering takes a SchedulePlan (fusion grouping, loop nests, warp lanes, split-aware decisions), today''s call unchanged when no plan is given, an illegal FusionChoice an ineligible outcome, the memo kept and keyed by the plan (scheduling costs 0.5-12 ms per corpus function), seven tests; acceptance green, baselines no differences.'
WhatFor: 'Reviewing lane 7C-1 and handing its interface to 7C-2 and 7T.'
WhenToUse: 'Before wave 2/3 lanes build on CudaLoweringParams.schedule; when a plan in a lowering behaves unexpectedly.'
LastUpdated: 2026-12-01T06:39:36.729951-05:00
---

# Report: lane 7C-1 — the lowering takes a schedule plan

Ticket IRWB-127, round 7 wave 1 (T7 guide §6.10, §7.4; finding 1; decision T7-10). Design note:
`design-doc/01-lane-7c-1-design-the-lowering-takes-a-schedule-plan.md`. Diary: `reference/01-diary.md`.
Probe: `scripts/01-schedule-cost.mjs` with `01-schedule-cost.out.txt`. Tests: `tests/tensor/schedule-plan.test.mjs`.

## What the lane delivers

`lowerTix` can be told the schedule to build instead of running the rule. A `SchedulePlan` names the fusion
grouping (`'rule'`, `'unfused'`, or a given `FusionChoice`), the loop nests (`'rule'` or `'none'`), the warp lanes
(`'rule'` or `'none'`) and whether the split-aware decisions run. A plan left out is today's call, byte for byte.
That closes finding 1: "every statement in its own kernel, with the contractions tiled" — 0.4171 ms on attention
against stage 2's 1.0498 in probe 03 of the T7 guide — is now `{ fusion: 'unfused', loops: 'rule' }` handed to the
lowering, so a unit built for a candidate carries the lowering's own correspondence and can be checked as the
lowering's application, not as a supplied unit.

## File by file

- `src/tensor/strategy.ts` — `SchedulePlan`; `scheduleWithPlan(fn, plan, { split })` applying `fusePass`, `loopsPass`
  and `warpPass` directly (each decision's plan then the transformation that checks it), returning the same
  `Scheduled` shape the plan interpreter returns; `scheduleWith` takes the plan and its memo key is
  `canonical(['plan', [fn, split, plan]])` (or `canonical(['rule', [fn, fuse, split]])` with no plan);
  `Scheduled.execution` is documented absent for a planned schedule.
- `src/tensor/cuda-contract.ts` — `CudaLoweringParams.schedule?: SchedulePlan` (and `fuse` documented as not consulted
  with a plan); `lowerTix` uses `scheduleWithPlan` or today's `scheduleFunction`/`scheduleSplitFunction`;
  `tensor.lower-cuda` gains an `eligible` that refuses an ineligible given `FusionChoice` with `fusionEligible`'s
  reason (so the outcome is `ineligible`, not a fault); `verify` passes `schedule` to the application; `SchedulePlan`
  re-exported. The lowering's `version` stays `'5'`.
- `src/tensor/index.ts` — `LoweringOptions.schedule`, threaded through `lowerTixCuda` and `checkLowering`.
- `src/tensor/split-lowering.ts` — the three split functions take `LoweringOptions`/`CudaRunOptions`, so a plan reaches
  the split lowering the same way (and `split: true` is added in one place).
- `tests/tensor/schedule-plan.test.mjs` — new, seven tests.
- `tests/tensor/cuda-outcome.test.mjs` — one header sentence: `ineligible` used to be unreachable for the lowering and
  no longer is. Assertions untouched.

## Decision T7-10: the memo stays, keyed by the plan

`scripts/01-schedule-cost.mjs` times, per corpus program (r0 and after `inline` + `split-sum`), per function, per
strategy, one schedule built without the memo (the three phases applied with `applyTransformationSync`) and one memo
hit, three rounds each and the least loaded round reported:

| | median | min | max |
|---|---:|---:|---:|
| one schedule, no memo (24 lowerings) | 2.43 ms | 0.47 ms | 12.1 ms |
| one memo hit | 0.019 ms | 0.011 ms | 0.046 ms |

A later run under other agents' load gave a median of 9.2 ms and a minimum of 1.32 ms; the decision does not depend
on which run is read, since the guide's threshold is 1 ms and *every* observation is above 0.4 ms. So the memo is not
deleted: it is keyed by `canonical([fn, plan])`, which is what decision T7-10 asks for otherwise. The memo remains
unbounded; keying it by the plan makes that worse, and 7C-2 (the schedule as a chain term) is where it can go.

## The tests, and what each checks

1. **a plan that names today’s decisions prints today’s source byte for byte, on every corpus program** — for the six
   corpus programs × r0 and after `inline` + `split-sum` × each function: `{ fusion: 'rule', loops: 'rule' }` equals
   `cudaSource` (today's fused lowering), `{ fusion: 'unfused', loops: 'none' }` equals `cudaSource({ fuse: false })`
   (stage 2), and `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` with `split: true` equals
   `cudaSource({ split: true })`. 36 lowerings, checked by content, not by hash.
2. **the brief’s plan — all three rules — is today’s fused source on every corpus program as written** — r0 programs
   with `{ fusion: 'rule', loops: 'rule', warps: 'rule' }`, plus the documented difference after `split-sum` (below).
3. **`{ fusion: 'unfused', loops: 'rule' }` tiles the contractions and keeps every statement in its own kernel** — one
   kernel per statement on every corpus function; the contraction kernels have more than one variant and the unit is
   not stage 2 where a contraction exists (matmul, attention, mlp, conv2d) and is stage 2 exactly where none does
   (softmax, layernorm); after `split-sum` the contraction is a split one, which the same plan tiles only with
   `split: true`.
4. **an ineligible `FusionChoice` is an ineligible outcome with `fusionEligible`’s reason, not a throw** — the
   plans-test counterexample program (`s,y,z` in one kernel, `z` reading `y` transposed): `runSync` and `run` both
   return `status: 'ineligible'`, no `result`, a reason matching `^Pass tensor.lower-cuda: ` and containing
   `fusionEligible`'s own reason, and the rule's plan on the same program lowers.
5. **the memo is keyed by the plan** — equal plans share one schedule object, a plan written with another key order is
   the same entry, another plan is not; the rule's plan is `scheduleFunction`'s revision; `execution` is absent;
   the two pass results are `[unchanged, changed]` with a correspondence where changed; an unfused untitled plan is the
   initial schedule.
6. **the split strategy is a plan too** — `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` with `split: true` is
   `scheduleSplitFunction(f, true)`'s revision on all 12 corpus functions; `{ fusion: 'rule', loops: 'rule' }` (and the
   `warps: 'none'` spelling) is `scheduleFunction(f, true)`'s; the plan's own `split` wins over the caller's.
7. **`split-lowering.ts` passes the plan the same way** — `lowerSplitCuda` with the rules equals `cudaSource({ split:
   true })` on attention, its two contractions are tiled, and an untiled plan is another unit equal to the plain
   lowering with the same plan.

## One deviation from the brief, with the reason

The brief's test says `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` gives today's source byte for byte "for
every corpus program". It does, for every corpus program *as written* (test 2). It does not for a corpus program
after `inline` + `split-sum`, and the difference is real: `split-sum` regroups a sum into `blocks`/`tail` extents,
`isSplitReduce` matches that, so `chooseWarps` names the kernel and `warpPass` prints lanes
(`base_i2 += 32` with `__shfl_sync`) where today's plain strategy prints a serial loop — today's `schedulePlan` has no
warp node at all.

I kept `warps: 'rule'` meaning `chooseWarps` (the T7 guide §7.4 words: "then `warpPass` with `chooseWarps` or
nothing"), because the alternative — `warps: 'rule'` resolving to "whatever the strategy's rule is", i.e. no lanes
under the plain strategy — would make the field unable to ask for lanes without also switching tiling on with
`split`. The cost of my choice is that the brief's sentence needs the qualifier "as written"; the benefit is that the
autotuner keeps three independent knobs. A reviewer who prefers the other reading changes one line of
`plannedSchedule` and test 2's second half.

## What I left out, and what I think is worth a follow-up

- **Plan validation beyond fusion.** Only a given `FusionChoice` can be illegal, and only it is checked. `loops` and
  `warps` are words compared by equality (an unknown word behaves as the default, `'rule'`). A full schema for plans
  would be a plan-language feature, not this lane's; today the plan is untrusted data and `fusePass`/`loopsPass`/
  `warpPass` decide.
- **`CudaCheckResult` has no `ineligible`.** A caller of `checkLowering`/`checkCudaLowering` with an illegal plan gets
  `status: 'undecided'` with the refusal's message in the reason (`refusal` maps `ineligible` to undecided, as it did
  before this lane for an ineligible lowering). The framework outcome, which is what `choose` will read, is
  `ineligible`. Widening `CudaCheckResult` touches its pinned shape; a later round's question.
- **The memo is unbounded and now has more keys.** Reported, not fixed (finding 10 of the guide; 7C-2's territory).
- **Whether the plain strategy should run the warp decision** for a program with split reductions (the deviation
  above). Not this lane's: it would change today's source for such programs and so the baselines' domain.
- **7K (per-kernel timing)** is not built: decision T7-4 (a).
