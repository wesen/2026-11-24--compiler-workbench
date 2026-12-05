---
Title: Report
Ticket: IRWB-091
Status: active
Topics:
    - compiler
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/analysis-manager.ts
      Note: Separable part queries
    - Path: repo://src/framework/core/runtime.ts
      Note: Query execution, replay and single-root traversal
    - Path: repo://src/framework/core/types.ts
      Note: Query body signatures
    - Path: repo://tests/framework/query-steps.test.mjs
      Note: Driver, replay and concurrency evidence
ExternalSources: []
Summary: "Driver parity, per-run pending sharing, phase sizes, corpus parity and CPU test results for IRWB-091."
LastUpdated: 2026-11-28T20:02:32.87408806-05:00
WhatFor: ""
WhenToUse: ""
---

# Query runtime steps and execution phases

The core declaration is now `QueryDefinition<P, T>`, and `QueryRuntime` owns its registry, cache and history. A definition supplies either `run(ctx, params)` or `*steps(ctx, params)`. For example, a steps body can read a child with `const a = yield* ctx.requireSteps<number>(child)`, suspend at `yield* wait(work)`, and then record a metric or derivation in the same invocation.

Both drivers use the same replay, policy, hook, dependency, canonicalization, derivation and storage functions. A sync caller can use a cached answer to an asynchronous computation. When actual work suspends, the synchronous driver closes the body. An asynchronous caller resumes it when the promise settles.

## What the tests establish

1. The same steps body executes cold twice, once per driver, with equal artifacts and dependency records. A subsequent warm request reuses it.
2. A first request enters the body and suspends on a gate. A second request for the same logical task arrives before release. Both receive the identical artifact object. The run has one invocation, one body entry and one recorded metric after resumption. The source of `CompilationRun.resolve`, including installation and removal of its pending promise, is byte-for-byte identical to the starting commit.
3. Synchronous refusal runs the body's `finally`, closes its context and publishes no result for the refused task.
4. Two calls to one analysis manager overlap on different revisions of the same subject. Releasing them in reverse order yields the correct values and reports for both. A further change to a part that computes the same output reuses the combined result.
5. Synchronous replay that encounters a newly asynchronous child can execute the parent's fallback. The child runs once, and the fallback remains ineligible for storage.
6. A refused part and a rejected promise leave failed invocation evidence. An async rejection reaches the caller as the original error object. A retry on the same manager succeeds.

7. A query explicitly launches a sibling with `ctx.require` and delegates another child with `yield* ctx.requireSteps`. Both branches need the same leaf. The enclosing traversal joins the existing scheduler, so the leaf executes once and the parent records both dependencies.

The existing runtime, policy, extension and conformance assertions are intact. For each of the five existing test files and both non-framework TypeScript importers, replacing the class identifier in the starting revision reproduces the working file byte for byte. The conformance test harness and existing separable-analysis tests are byte-identical.

## Phase sizes

Source lines are inclusive, from the declaration through its closing delimiter. For code that was inline, the base column gives the equivalent block at `88c1a88`. A parent includes its nested blocks on the base side, so the rows should not be added together. The measurement uses the TypeScript syntax tree. [Measurement script](../scripts/01-phase-sizes.mjs)

| Function | Base lines | Final lines |
|---|---:|---:|
| `executeSteps` | 446 | 45 |
| `beginInvocation` | 59 inline, 655–713 | 79 |
| `recordRequest` | 3 | 3 |
| `addDependency` | 11 | 11 |
| `withContext` | 127, including dependency methods | 76 |
| `dependencyContext` | 52 inline, 729–780 | 72 |
| `assertNoError` | 5 | 6 |
| `synchronous` (commit hook check) | 6 | 6 |
| `accept` | 10 | 14 |
| `checkReplay` | 153 inline, 869–1021 | 53 |
| `replayChanges` | 84 inline, 874–957 | 91 |
| `publishReplay` | 26 inline, 977–1002 | 24 |
| `canonicalize` | 14 inline, 1024–1037 | 22 |
| `storeResult` | 38 inline, 1040–1077 | 48 |
| `recordDerivations` | 22 | 22 |

The scheduling helpers measure 22 lines for the new single-root `CompilationRun.querySteps`, 25 for `resolveSerialSteps` (the original `resolveSync` occupied 19), and 5 for `resolveChild`. The full runtime grew from 1,122 to 1,270 lines. The framework export census is 459. Framework, Typed and tensor TypeScript total 42,674 lines, up 168 from the starting revision.

## Decisions and review boundaries

- A separate `steps` field follows the strategy algorithm convention and makes the two body forms exclusive in TypeScript. Detecting iterators returned by `run` would mix body selection with validation of caller-owned output.
- A single-root query can be delegated to an enclosing generator. This lets a transformation, manager or the adaptive `drive` helper retain control across actual suspension. Starting a promise for every query makes a pure synchronous caller fail. Running an adaptive job independently and handing its promise to a synchronous driver would let the refused job continue.
- The map in the manager holds part content and reporting state only for a live request. Its run ID is separate from the cache key. Keeping the old manager-wide slot across an await would make independent analyses interfere. The runtime still owns all cached artifacts.
- Reuse of in-flight work is scoped to one compilation run. The differential's module-level `IN_FLIGHT` has a wider scope. The gate probe measured two evaluations for two overlapping runs with the same key and the same inputs, with result caching disabled. Lane 3B must arrange a shared run for requests intended to join the same evaluation. [Scope probe](../scripts/02-gates.mjs)
- The guide lists three runtime tests, and the class is also imported by `pass-policy.test.mjs` and `run-extensions.test.mjs`. The rename applies to the two core identifiers. A literal text search still finds the transformation `Pass`, its Typed importer, diagnostic strings and the product name “Compiler Workbench”. Removing those matches would break the requested scope or alter observable messages.

## File inventory

| File | Change |
|---|---|
| `src/framework/core/types.ts` | Defines the two query body forms and the tracked steps dependency operation. |
| `src/framework/core/runtime.ts` | Renames the runtime, splits execution into phases, and composes a generator body within the invocation's hook lifetime. |
| `src/framework/contracts/analysis-manager.ts` | Drives part and combining queries as steps and isolates overlapping requests by run ID. |
| `src/labs/lab.ts` | Uses the renamed runtime class. |
| `src/conformance/01-runtime.ts` | Uses the renamed runtime class. |
| `tests/framework/pass-policy.test.mjs` | Renames the runtime import and constructor. |
| `tests/framework/run-extensions.test.mjs` | Renames the runtime import and constructors. |
| `tests/framework/runtime-review.test.mjs` | Renames the runtime import and constructor. |
| `tests/framework/runtime-sync.test.mjs` | Renames the runtime import and constructors. |
| `tests/framework/runtime.test.mjs` | Renames the runtime import and constructor. |
| `tests/framework/query-steps.test.mjs` | Adds the seven driver, concurrency, replay and refusal cases above. |

| Ticket file | Purpose |
|---|---|
| `index.md` | Links the implementation, verification and review documents. |
| `README.md` | Provides the docmgr workspace guide. |
| `tasks.md` | Tracks the four delivery milestones. |
| `changelog.md` | Records the design, implementation and review checkpoints. |
| `design-doc/01-query-bodies-and-runtime-phases.md` | Defines the supported bodies, scheduling choices and phase split before implementation. |
| `reference/01-diary.md` | Records the investigation, failures, fixes, measurements and review instructions. |
| `reference/02-report.md` | Presents results and scope for the coordinator. |
| `scripts/01-phase-sizes.mjs` | Measures source spans from the TypeScript syntax tree. |
| `scripts/02-gates.mjs` | Checks the promise gate and measures overlapping requests in separate runs. |
| `scripts/03-acceptance.sh` | Runs the CPU acceptance checks one file per process. |
| `scripts/03-acceptance.out.txt` | Captures the build, oracle, per-file counts and suite totals. |

## Acceptance

The build, `npm run check` and the site build succeeded. The site contains 50 projects, 17 chapters and 152 source files. The IRWB-039 oracle printed `no differences from …/various/baselines/main.json` for the Typed RV32 images, instruction counts and edit records and the Tix CUDA source and optimization revisions. [Full receipt](../scripts/03-acceptance.out.txt)

| CPU suite | Pass | Fail | Skip | TODO |
|---|---:|---:|---:|---:|
| Framework (includes all seven lane tests) | 246 | 0 | 0 | 1 |
| Typed | 250 | 0 | 2 | 0 |
| Workbench | 31 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tensor, excluding GPU files | 95 | 0 | 0 | 0 |
| Labs (additional guide suite) | 67 | 0 | 0 | 0 |
| **Total** | **782** | **0** | **3** | **1** |

The skips are the two opt-in Typed Candela checks and the opt-in Workbench Candela check. The framework TODO is the round's phase-5 export-count target. The suite ran one file per Node process with test isolation disabled inside that process. The receipt omits volatile timings. The direct oracle command prints the informational timing as usual.

All changed TypeScript files and the new test pass Prettier. The repository-wide `npm run format:check` flags six files that are byte-identical to the base commit: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, and `src/typed/{candela-render,evaluate,ir,model}.ts`. Docmgr doctor passed for IRWB-091.

## Later

3B migrates the differential's caches to the query runtime. This lane introduced no domain IR, compiler pass, cache implementation or duplicated domain machinery.
