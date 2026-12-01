# Changelog

## 2026-12-01

- Initial workspace created

## 2026-12-01

Lane 7C-1 built: SchedulePlan on the Tix lowering (strategy.ts, cuda-contract.ts, index.ts, split-lowering.ts), the memo kept and keyed by the plan, tests/tensor/schedule-plan.test.mjs, acceptance green

### Related Files

- src/tensor/cuda-contract.ts — CudaLoweringParams.schedule, the lowering's eligible for a plan's fusion grouping
- src/tensor/index.ts — LoweringOptions.schedule
- src/tensor/split-lowering.ts — the split strategy passes the plan the same way
- src/tensor/strategy.ts — SchedulePlan, scheduleWithPlan, the memo key
- tests/tensor/schedule-plan.test.mjs — seven tests, byte identity, unfused-but-tiled, ineligible
