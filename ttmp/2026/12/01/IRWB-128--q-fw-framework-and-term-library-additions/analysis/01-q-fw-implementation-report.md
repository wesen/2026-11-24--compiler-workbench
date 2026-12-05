---
Title: Q-FW implementation report
Ticket: IRWB-128
Status: active
Topics:
    - framework
    - compiler
    - query
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/differential.ts
      Note: Promotes opted-in differential evidence
    - Path: repo://src/framework/relation.ts
      Note: Rejects unknown operands during composition
    - Path: repo://src/stdlib/term/rewrite.ts
      Note: Implements bounded innermost term normalization
    - Path: repo://tests/framework/c7-relations.test.mjs
      Note: Composition regression and table coverage
    - Path: repo://tests/framework/ext-e5.test.mjs
      Note: Differential strength and byte stability
    - Path: repo://tests/stdlib/rewrite-innermost.test.mjs
      Note: Scheduling and exhaustion coverage
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:54.92706884-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-FW implementation report

## Changes

| File | Change |
| --- | --- |
| `src/framework/relation.ts` | Reject an unrecognized kind on either side of composition. Known combinations keep the same identity, observation and bound behavior. |
| `src/framework/contracts/differential.ts` | Add opt-in proof strength to the shared tally. Exhaustive agreement cites the named bounded domain. A sound disagreement keeps its witness even with a zero counterexample list cap. |
| `src/stdlib/term/rewrite.ts` | Add innermost normalization with a firing budget, a partial term on exhaustion and an explicit traversal stack. Share rule application with the bottom-up driver. |
| `src/stdlib/index.ts` | Export `rewriteInnermost` and `InnermostResult`. |
| `tests/framework/c7-relations.test.mjs` | Cover both unknown operands and the existing composition table. |
| `tests/framework/ext-e5.test.mjs` | Cover exhaustive and sound comparison options and compare legacy tallies byte for byte. |
| `tests/stdlib/rewrite-innermost.test.mjs` | Cover scheduling, fixpoint, budgets and exhaustion through the stdlib entry point. |
| `scripts/01-legacy-tallies.mjs` in this ticket | Reproduce the serialized differential bytes captured from the original build. |

Partial agreement with inconclusive cases retains sampled strength. The differential's sampled method and reason strings continue to describe case execution. The options strengthen the final verdict, using the enumerator and comparison guarantees supplied by the caller.

An innermost run that finishes in exactly its budget reports a normal form. Exhaustion requires reaching a match that would exceed the budget. The explicit stack handled 10,000 depth-increasing firings in about 69 ms in the focused run. This measurement validates the default budget on the growth fixture and does not bound traversal time for arbitrary programs.

## Before and after

The declaration counts came from `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` on the starting and final source. The isolation flag exposes the census diagnostics in this sandbox. Source lines use `wc -l`.

| Measure | Before | After |
| --- | ---: | ---: |
| Framework declarations | 369 | 369 |
| Framework public barrel names | 192 | 192 |
| `src/query/` total | 322 | 322 |
| `src/query/ir.ts` | 224 | 224 |
| `src/query/model.ts` | 98 | 98 |
| `src/framework/relation.ts` | 55 | 57 |
| `src/framework/contracts/differential.ts` | 499 | 509 |
| `src/framework/index.ts` | 304 | 304 |
| `src/stdlib/term/rewrite.ts` | 72 | 126 |
| `src/stdlib/index.ts` | 136 | 136 |

## New tests

| Test | Checks |
| --- | --- |
| Composition refuses an unknown kind on either side | Unknown with exact, within or another unknown in either operand. |
| Known relation combinations preserve the established anchors and bounds | All four known-kind pairings and undefined across observations. |
| E5 exhaustive agreement is proved only when every case agrees | Complete agreement has the domain premise. Partial agreement and disagreement without a soundness declaration remain sampled. |
| E5 a sound disagreement is proved and keeps its witness even with a zero list cap | Failure and first witness with zero or one saved example. Sound comparison alone does not promote agreement. |
| E5 omitted strength options preserve the serialized tally bytes | Byte equality against the original build for partial agreement, disagreement and all-inconclusive runs. |
| Innermost normalizes new children before the replacement root and reaches a fixpoint | Template and function rules, guarded precedence, callback order, identity, and an exact-budget normal form. |
| Exhaustion keeps completed firings and leaves later siblings intact | Partial reconstruction, untouched sibling identity, firing cap, callback count and zero-budget outcomes. |
| The default bound stops a rule that grows the traversal depth at every firing | 10,000 firings, exhaustion, full explicit-stack unwind and final tree shape. |

## Scope

The eight new tests passed without altering any existing assertions. Existing framework abstractions supply both the tally and rule machinery. The term traversal belongs in the standard library and uses indexed matching and shared rule application. It can also normalize nested arithmetic identities when a Typed pass needs to revisit replacements.

### Later

- IRWB-122 lane 7B owns chain override validation.
- Query lanes own the first imports and corresponding framework barrel exports. Q-D consumes the new stdlib driver.
- The coordinator runs the GPU suites at merge.

## Acceptance

- `npm run build` and `npm run check` passed. Prettier passed for all four changed TypeScript files.
- `node tools/build-site.mjs` built `dist/site` with a 3,537 KiB app bundle.
- The focused test run passed 15 tests, including all eight new tests.
- The IRWB-039 oracle ran once in check mode against the rebuilt source and printed `no differences` for `various/baselines/main.json` with exit 0. The timing line was `timing: inline on attention 0.562 -> 2.67 ms per application`. The oracle excludes timing from comparison, and this observation was taken while the other suites were running.
- All five Q1 guide probes ran before the edit. The relation probe ran again after the edit and returned `undefined` in both previously failing operand orders.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 296 | 0 | 0 |
| Workbench | 36 | 0 | 0 |
| Stdlib | 96 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 3 | 0 | 0 |
| Tensor, non-GPU | 110 | 0 | 0 |
| **Total** | **888** | **0** | **2** |

These are distinct test cases across the acceptance runs. Typed's sandboxed invocation passed 272, skipped two and failed two subprocess-dependent cases. An escalated rerun of the two affected files passed all six tests, recovering both fails. The two existing `IRWB_CANDELA=1` Typed tests remained gated in the normal suite. The escalated workbench run passed 35 and skipped one. Its separately enabled `IRWB_FULL=1` Candela case passed, bringing workbench coverage to 36.

The implementation is in `c639fd2`, following the design-only checkpoint `2776d49`. The report commit changes ticket documentation only.
