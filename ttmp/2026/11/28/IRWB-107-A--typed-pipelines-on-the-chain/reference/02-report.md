---
Title: Report
Ticket: IRWB-107-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: Ordered timing and report callback
    - Path: repo://src/typed/program.ts
      Note: Revision timeline
    - Path: repo://src/typed/project.ts
      Note: Checked attempts and artifact entry point
    - Path: repo://src/typed/sccp.ts
      Note: SSA resolver
    - Path: repo://src/workbench/programs.ts
      Note: Scratch Program pipeline
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T16:44:34.680312178-05:00
WhatFor: ""
WhenToUse: ""
---

# Typed pipelines on the chain

All four callers run the same checked sequence. The term tolerates rejected and undecided `ensures` outcomes. An ineligible step or a false preservation claim propagates the runner’s original error. The supplied manager sees each accepted step publish and close before the next prepare.

## Migration receipts

| Entry point | Commit | IRWB-039 check after build |
|---|---|---|
| runPipeline | cf46ccd | [no differences](baseline1.log) |
| Program.pipeline | 3f138f3 | [no differences](baseline2.log) |
| runPasses | 9566788 | [no differences](baseline3.log) |
| Workbench pipeline | 8bcebec | [no differences](baseline4.log) |

The check compared the RV32 images, instruction counts and revision census across r0, O2 and speed, plus the Tix source and revision baselines. The design was committed first at 0a61da4.

## Source changes

| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` | Added optional `RunContext.onStep(report, ms)`. It receives each completed step report, including a refusal. Stepwise notification follows individual publication and cleanup. Fused notification follows chain cleanup in term order, with preparation and discharge timed separately to exclude intervening steps. |
| `src/typed/project.ts` | Built `pipelineTerm` with `seq`, `step` and `attemptStep`. Kept the existing `runPipeline` signature, non-r0 start support, manager, origin and complete rejection messages. The certificate supplies its public step records. |
| `src/typed/program.ts` | Shared one meaning-contract constructor and revision writer between single applications and pipelines. The writer keeps edits, functions, correspondence, derivation, assumptions and rounded milliseconds. Its check string reads the `typed.optimization` evidence counts. Disabled entries retain their positions. |
| `src/typed/sccp.ts` | Delegated to the host’s pipeline with SSA name resolution. The compact result keeps the existing 300-character slice of the full rejection message. |
| `src/typed/strategy.ts` | Deleted the unused plan builder and registry. |
| `src/workbench/programs.ts` | Replaced both pipeline branches with scratch Program delegation, retaining cache keys, replay, gate options and the enable map. Removed the unused outcome import. |

This uses the framework's transformation, strategy, outcome, evidence and publication machinery directly. The observer is domain-independent. A tracing client can receive the same timed reports as a revision timeline. The implementation introduces no domain copy of a framework operation.

## Changed tests

| File | Change and reason |
|---|---|
| `tests/typed/outcome-consumers.test.mjs` | Added one test each for the artifact, Program, SSA and workbench entry points. Each checks a real meaning counterexample, a planted undecided ensures, an ineligible requirement, and an incorrect loops preservation claim. The tests exercise the original resolvers and scope the plants with cleanup. |
| `tests/typed/program.test.mjs` | Added a mixed accepted/ineligible/unchanged sequence checked in both modes under both drivers. It checks callback order, count, report identity and finite nonnegative time. A second test checks that the next step can already see a published revision and that it matches a single application on every field except elapsed time. |
| `tests/typed/passes.test.mjs` | Removed the one test tied to the deleted plan module. Workbench plan behavior remains covered by `tests/typed/strategies.test.mjs`. |
| `tests/workbench/outcome-consumers.test.mjs` | Removed an obsolete inline reference to the old loop. Added an unchecked object-form pipeline with a disabled repeated pass on each side of a deliberately wrong transformation. |

## Measurements

| Measure | Lane start (717f183) | Lane end | Delta |
|---|---:|---:|---:|
| Framework exported names | 384 | 384 | 0 |
| Framework TypeScript lines | 12,368 | 12,380 | +12 |
| Typed TypeScript lines | 24,666 | 24,601 | −65 |
| Tix TypeScript lines | 5,324 | 5,324 | 0 |
| Combined TypeScript lines | 42,358 | 42,305 | −53 |

The workbench saves another 29 lines outside the phase metric. The phase gate remains open here. To finish below p2-base the merged tree needs at least one fewer export and 86 fewer counted lines than this checkout. The checked source has no remaining Typed pipeline refusal classifiers or duplicate execution loops.

## Validation

npm run build and npm run check exited successfully. The site built 50 projects and 17 chapters. Prettier passed on all five surviving changed TypeScript files. The c0 law run reported 384 exports and its existing phase-5 TODO.

| CPU suite | Pass | Fail | Skip | TODO |
|---|---:|---:|---:|---:|
| Typed | 268 | 0 | 2 | 0 |
| Framework | 246 | 0 | 0 | 1 |
| Workbench | 35 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tix | 103 | 0 | 0 | 0 |
| **Total** | **745** | **0** | **3** | **1** |

All seven new tests passed. The three skips are existing opt-in Candela cases. Node prints the expected assertion for the framework surface TODO even though the framework suite has zero failures. [CPU suite command](../scripts/01-cpu-suites.sh) · [Suite counts](cpu.log)

For a separate manager-order check, first-steps O2 started with loops cached on r0. Repeated Program.apply and a single Program.pipeline produced identical sequences of 27 analysis calls, four contract verifications, 13 cache lookups and seven preservation calls, plus identical hashes for all five revisions. [Probe](../scripts/02-manager-order.mjs) · [Result](manager-order.log)

## Scope and review notes

- The term resolves enabled names before execution. For a list containing an unknown name this can surface the lookup error before an earlier valid step runs. All specified supported names follow the ordered execution policy.
- The SSA helper’s structural host now supplies `pipeline`. Its two repository callers pass Program. The three tools that call `runPipeline` keep their existing call shape.
- The stepwise duration measures the step’s own execution through publication. Single-application timing also includes contract setup. Fused per-step durations exclude the shared final publication.
- The timeline certificate is deferred under decision 2D-3. Undo and checkout would need a composition policy and the timeline currently has no certificate reader.
- GPU suites remain the coordinator’s merge-time check.
