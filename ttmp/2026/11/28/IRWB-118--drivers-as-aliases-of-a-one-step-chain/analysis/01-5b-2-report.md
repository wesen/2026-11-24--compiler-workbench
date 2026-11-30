---
Title: 5B-2 report
Ticket: IRWB-118
Status: active
Topics:
    - framework
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/bridge.ts
      Note: Plan adapter on the shared generator
    - Path: repo://src/framework/passes/transformation.ts
      Note: Shared application phases and Ensures
    - Path: repo://src/framework/strategy/chain.ts
      Note: Four driver aliases over runSteps
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Nine equivalence fixtures and option regressions
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:05:06.287718788-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-118 · one runner for the transformation drivers

The asynchronous and synchronous drivers now run bare steps through `runSteps`. The two outcome aliases return the step's outcome with the certificate removed. The throwing aliases apply `orThrow`. The plan bridge yields the same generator under the plan interpreter's driver.

## Implementation

| File | Change |
| --- | --- |
| `src/framework/strategy/chain.ts` | Defines the four aliases with their existing same-IR and cross-IR overloads. Forwards per-application obligations and the remaining options, including explicit null parameters, and retains the pending-store error text. |
| `src/framework/passes/transformation.ts` | Removes `runApplication` and `runTransformation`, uses `Ensures` in place of the redundant `ApplicationCheck`, and keeps the application phases. |
| `src/framework/passes/index.ts` | Re-exports all four drivers from the chain module. The oracle continues to load its driver from this barrel and its check still answers `CheckResult`. |
| `src/framework/index.ts` | Repoints the three existing public driver names to the chain. The removed generator and duplicate type were already absent here, and this lane introduces no public names. |
| `src/framework/passes/bridge.ts` | Uses `orThrow` over `runSteps` and retains its contract substitution, pass record, result callback and error mapping. |
| `src/typed/program.ts` | Moves the two driver imports to their defining module and combines them with the existing chain import. |
| `src/typed/backend/compile.ts` | Moves the two driver imports to their defining module. The 5E-2-owned `ensures` is untouched. |
| `tests/framework/c2-chain.test.mjs` | Extends the nine-case table to check the throwing aliases and exact outcome keys. Adds explicit null forwarding and the exact pending-store diagnostic. This is the only changed test file. |

The two Typed import lines use the chain directly, as approved in the continuation. The design note's tentative public barrel import would have started the domain import migration in this lane. The code move is in `be7b07d`.

[Design](../design-doc/01-one-runner-behind-the-transformation-drivers.md) · [Diary](../reference/01-diary.md) · [Saved draft](../scripts/01-framework-driver-move.patch)

## Measurements

| Measure | Before | After | Change |
| --- | ---: | ---: | ---: |
| Framework declarations | 379 | 378 | −1 |
| Public barrel names | 186 | 186 | 0 |
| Framework lines | 13,404 | 13,391 | −13 |
| Typed lines | 27,886 | 27,881 | −5 |
| Tix lines | 5,336 | 5,336 | 0 |
| Total lines | 46,626 | 46,608 | −18 |
| Total excluding the public barrel | 46,341 | 46,323 | −18 |
| TypeScript lines across the three trees | 42,620 | 42,602 | −18 |

The lines count tracked files. The TypeScript subtotal is 12,908 framework, 24,358 Typed, and 5,336 Tix lines after the move. The public barrel is 285 lines at both revisions. The existing `c0-laws` test reports the declaration and barrel counts and passed all 12 tests.

## Verification

- `npm run build`, `npm run check` and `node tools/build-site.mjs` passed. The site build included 50 projects and 17 chapters.
- The six requested driver test files passed 66 cases with zero failures, skips or todos. No existing assertion was weakened. The read-only guide probe matched all nine cases on the summarized fields, all manager records it compared, and the synchronous error text.
- Both the first post-move check and the final check after a fresh build printed `no differences` from the read-only IRWB-039 baseline. The informational timings were 0.562 → 0.874 and 0.562 → 0.819 ms per application.
- All changed source and test files passed Prettier. The repo-wide check reports five unchanged files with formatting warnings, listed in the diary.

The suite wrapper exited zero. It ran 121 files across the five groups.

| Suite | Pass | Fail | Skip | Todo |
| --- | ---: | ---: | ---: | ---: |
| Typed | 273 | 0 | 2 | 0 |
| Framework | 283 | 0 | 0 | 2 |
| Workbench | 35 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tensor excluding GPU files | 109 | 0 | 0 | 0 |
| Total | 793 | 0 | 3 | 2 |

## Later

- 5B-3 relocates the bridge and replaces the remaining outcome-driver callers. Two comments in `passes/outcome.ts` still name the deleted runners. That file was outside this lane's scope.
- 5P-2 migrates domain imports to the public barrel.
- The coordinator runs the GPU suites at merge.
