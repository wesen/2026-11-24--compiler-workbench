---
Title: Report
Ticket: IRWB-136
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contract.ts
      Note: CUDA lowering enters the memoized schedule term
    - Path: repo://src/tensor/strategy.ts
      Note: Bound schedule decisions and plan-aware memo
    - Path: repo://tests/tensor/plans.test.mjs
      Note: Certificate decisions and replayed schedules
    - Path: repo://tests/tensor/schedule.test.mjs
      Note: Stage-2 identity
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:05:52.19469349-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

The Tix CUDA lowering now runs a single checked schedule term. The plain fused rule binds fusion and loop tiling. The split fused rule also binds warp selection. Legacy stage 2 runs an empty sequence, leaving the initial schedule intact. A supplied plan still controls each phase and can explicitly enable warp selection on a plain lowering.

The design was committed first in `28a2892`. The migration is `684092b`. See the [design note](../design-doc/01-schedule-term-design.md) and [implementation diary](01-diary.md).

## Source and tests

| File | Change |
| --- | --- |
| `src/tensor/strategy.ts` | Replaced the plan interpreter and direct-application paths with `scheduleTerm` and `runSync`. Kept the canonical plan-aware memo and read `Scheduled.results` from the certificate. Removed `Scheduled.execution`, the two plans, the registry and its five algorithms. |
| `src/tensor/cuda-contract.ts` | Routed `lowerTix` through memoized `scheduleWith`, which runs the term. The public schedule parameter, eligibility predicate and correspondence composition use the existing API. |
| `tests/tensor/plans.test.mjs` | Read fusion and loop parameters from the certificate and kept the independent JSON round-trip and reapplication checks. Replaced schedule-plan serialization with a check of ordered pass and decider IDs and corpus schedule revisions because a term contains code. |
| `tests/tensor/schedule.test.mjs` | Replaced the stage-2 execution-field assertion with identity of the initial and final artifacts and zero step results. Kept the kernel summary assertion. |
| `src/framework/index.ts` | Removed the barrel exports of `executeSync` and `StrategyExecutionError` after the schedule migration removed their final domain imports. |

No new test cases were added. The four targeted files passed 21/21, including the existing 7C-1 plan tests and the existing `tixAlgorithm` test. Every tensor test file outside the two listed above was left as-is.

## Census

| Measure | Before | After |
| --- | ---: | ---: |
| Framework declarations | 393 | 393 |
| Public framework barrel names | 195 | 193 |
| `src/framework/index.ts` lines | 307 | 305 |
| `src/query` TypeScript lines | 5,927 | 5,927 |
| `src/query` including rules evidence JSON | 6,205 | 6,205 |
| `src/tensor/strategy.ts` lines | 368 | 277 |

The framework census comes from `c0-laws.test.mjs`. The existing barrel supplied `bind`, `seq`, `runSync` and `orThrow`. The migration adds no framework declarations or framework-equivalent execution machinery in the domain. The framework suite caught the two orphaned barrel exports, and its public API test passed after their removal.

## Byte identity

The IRWB-039 baseline passed on the starting revision and after the migration, each time printing `no differences from …/various/baselines/main.json`. This checks Typed RV32 images, counts and edit records, plus Tix default CUDA output and optimization revisions.

The [schedule identity probe](../scripts/01-schedule-identity.mjs) compares 2,640 cases across the corpus as written and after `inline` + `split-sum`. It covers legacy fused and unfused calls, split-aware calls, explicit fusion groupings, and combinations of omitted and supplied plan fields. It hashes schedule revisions, full CUDA text and manifests, pass edit counts and correspondences. Both builds produced SHA-256 `9d963c5d2edb85285c2cf99ddec350792f240a06584df220537879d07a11738f`.

## Later

- The merge coordinator owns GPU execution and the 7T tuning integration.
- Per-kernel timing and changes to the Typed workbench's plan interpreter are outside this lane.
- The schedule memo remains unbounded, as in 7C-1. Its canonical keys and reuse behavior have been preserved.

## CPU acceptance

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 339 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 98 | 0 | 0 |
| Tensor CPU | 117 | 0 | 0 |
| **Total** | **1,034** | **0** | **3** |

The three skips are existing opt-in cases. The [CPU runner](../scripts/02-cpu-acceptance.sh) supplies explicit test files and excludes every GPU file. The c0 census and public API tests passed 17/17 together after the barrel cleanup. `npm run build`, `npm run check` and Prettier on the changed files passed. `node tools/build-site.mjs` built 50 projects, 17 chapters and 157 source files.
