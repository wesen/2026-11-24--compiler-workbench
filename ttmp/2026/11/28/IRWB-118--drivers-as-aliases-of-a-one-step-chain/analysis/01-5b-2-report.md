---
Title: 5B-2 report
Ticket: IRWB-118
Status: active
Topics:
    - framework
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:05:06.287718788-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-118 checkpoint

The design and expanded equivalence tests are committed. The framework move is saved as a draft patch while the call-site scope decision is pending. The checkout uses the original drivers.

## Scope conflict

Deleting the old exports exposes five unresolved imports across three files. `src/typed/program.ts` and `src/typed/backend/compile.ts` import the drivers directly from `passes/transformation.ts`. `src/framework/passes/bridge.ts` imports the generator `runTransformation` and uses it under the plan interpreter's synchronous and asynchronous drivers.

A complete move requires two import edits and one bridge call to `runSteps` wrapped in `orThrow`. These are outside the listed files. Keeping a re-export in the original implementation file would reverse the required dependency and keeping the deleted generator would retain an entry the brief removes. The compiler confirmed the three files account for all draft type errors.

## Changes

- `tests/framework/c2-chain.test.mjs` extends the existing nine cases to check the throwing aliases under both drivers and checks the exact pending-store diagnostic and null parameter forwarding.
- `scripts/01-framework-driver-move.patch` contains the draft for the four framework files. It moves the drivers and preserves overloads, removes both old generators, folds the duplicate check type into `Ensures`, and repoints the two barrels.
- `scripts/02-non-gpu-suites.mjs` runs the five requested groups and excludes GPU test files.

[Design](../design-doc/01-one-runner-behind-the-transformation-drivers.md) · [Diary](../reference/01-diary.md) · [Draft patch](../scripts/01-framework-driver-move.patch)

## Verification on the current source

The six driver files passed 66 tests with zero failures. The unchanged oracle printed `no differences` on the pre-move build. The post-move oracle and site checks remain pending because the draft cannot compile within the file scope.

| Measure | Before | Current source |
| --- | ---: | ---: |
| Framework declarations | 379 | 379 |
| Public barrel names | 186 | 186 |
| Framework lines | 13,404 | 13,404 |
| Typed lines | 27,886 | 27,886 |
| Tix lines | 5,336 | 5,336 |
| Total | 46,626 | 46,626 |
| TypeScript lines across the same trees | 42,620 | 42,620 |

The line totals count every file under the three roots. The TypeScript subtotal counts 12,921 framework, 24,363 Typed, and 5,336 Tix lines. The declaration and barrel sizes come from the existing `c0-laws` test.

| Suite | Pass | Fail | Skip | Todo |
| --- | ---: | ---: | ---: | ---: |
| Typed | 273 | 0 | 2 | 0 |
| Framework | 283 | 0 | 0 | 2 |
| Workbench | 35 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tensor without GPU files | 109 | 0 | 0 | 0 |

`npm run build`, `npm run check`, and `node tools/build-site.mjs` passed for the original source. The site build reported 50 projects and 17 chapters. The original six driver test files and extended table used the same compiled modules as these suites. The GPU files and remote CUDA command were excluded.

## Later

- Resolve the three caller edits, apply the draft and run the full acceptance on the moved runner.
- 5B-3 relocates the existing bridge and replaces the remaining outcome-driver callers.
