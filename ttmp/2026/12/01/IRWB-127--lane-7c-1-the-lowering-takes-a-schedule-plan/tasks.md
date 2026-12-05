# Tasks

## TODO (later lanes)

- [ ] 7C-2: the schedule as a chain term (`bind`); deletes `schedulePlan`, `splitSchedulePlan`, `makeScheduleRegistry`, `scheduleRegistry`, the five decision algorithms and `Scheduled.execution`, and with them `scheduleWithPlan`
- [ ] 7T: the autotuner proposes `SchedulePlan`s and builds its candidates through `CudaLoweringParams.schedule`
- [ ] Decide whether the plain strategy should run the warp decision for a program with split reductions (this lane's deviation, report §"One deviation")
- [ ] Widen `CudaCheckResult` to carry `ineligible`, so a caller of `checkLowering` with an illegal plan is not told the GPU was unavailable

## DONE

- [x] Ticket, design note, probe 01 (scheduling cost per corpus function) — commit `152ecf5`
- [x] `SchedulePlan`, `scheduleWithPlan`, the plan through `CudaLoweringParams`/`LoweringOptions`/`split-lowering.ts` — commit `2f11d32`
- [x] The lowering's `eligible` for a given `FusionChoice`: an `ineligible` outcome with `fusionEligible`'s reason — commit `2f11d32`
- [x] The memo kept (scheduling is 0.47–12.1 ms per corpus function) and keyed by `canonical([fn, plan])` (T7-10) — commit `2f11d32`
- [x] `tests/tensor/schedule-plan.test.mjs`: seven tests — commit `2f11d32`
- [x] Acceptance: baselines `no differences`, every non-GPU suite green, `npm run check` clean, framework declarations 369 and barrel names 192 unchanged
- [x] Report `reference/02-report-lane-7c-1.md`, diary `reference/01-diary.md`
