---
Title: Report
Ticket: IRWB-094-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://ttmp/2026/11/28/IRWB-094-A--delete-the-old-pass-spelling/reference/01-diary.md
      Note: Chronological execution and review evidence
    - Path: repo://ttmp/2026/11/28/IRWB-094-A--delete-the-old-pass-spelling/scripts/02-compare-evidence.mjs
      Note: Checks the mutation captures and summarizes the census
    - Path: repo://ttmp/2026/11/28/IRWB-094-A--delete-the-old-pass-spelling/scripts/04-baselines.mjs
      Note: Oracle copy with only the informational timing call ported
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T10:31:16.579251022-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Result

Removed the seven K1 names and the async wrapper's now-unused `ApplyOptions` type. The remaining callers use the existing transformation constructor and the current drivers. The implementation is in `0c02dae`. The design was committed first in `1e1263a`.

The old sync gate and async contract options replaced a transformation's existing ensures. The migrated overrides still replace those checks and carry the original requires and preservation declarations forward. The only spelling-specific assertion was the constructor diagnostic for a non-function `legal` field. It now checks the same invalid value through `eligible` and expects the current field name in the diagnostic.

The one runner and its drivers already expressed each operation. The bridge uses an inline copy of the obligations to retain its existing contract override. The application's existing ensures option appends checks, so it cannot express replacement. This required a small bridge body change in addition to the requested parameter type change.

## Production files

| File | Change |
|---|---|
| `src/framework/passes/define-pass.ts` | Deleted `PassSpec` and made write checking use `TransformationSpec`'s existing fields. Kept `publishAccepted`, `Held` and the runner's other helpers. |
| `src/framework/passes/transformation.ts` | Deleted the old constructor, wrappers, type adapters and gate helper. Declared the current spec's IR, adapter and writes directly. |
| `src/framework/passes/bridge.ts` | Switched to `Transformation` and expressed the existing replacement contract directly in `obligations.ensures`. |
| `src/framework/passes/index.ts` | The existing wildcard exports pick up the deleted declarations automatically. |
| `src/tensor/index.ts` | Typed the `tixAlgorithm` parameter as `Transformation<Module>`. |
| `tools/mutation-score.mjs` | Used `applyTransformation` to build each mutant. |
| `tools/mutation-score-candela.mjs` | Used `applyTransformation` for BCM and mutant applications. |

## Test migrations

All files below update the relevant driver or constructor imports. The entries name the changed tests or their shared fixtures and describe the call changes.

| File | Tests and call changes |
|---|---|
| `tests/framework/derivation.test.mjs` | Runner derivation and misplaced-step checks use `applyTransformation`. The shared derivation fixture uses `transformation` with exact relation and `prepare`. |
| `tests/framework/ext-e3-e6.test.mjs` | Native CSE, edit CSE, wrong-result and undeclared-write cases use `applyTransformation`. Those fixtures and the strategy tests that share them use exact transformations with `prepare` and explicit ensures. The preservation test sets preserves under obligations. |
| `tests/framework/identity-caches.test.mjs` | The no-op edit test uses `applyTransformation`. |
| `tests/framework/native-pass-sync.test.mjs` | Validation and identity use `applyTransformationSync` and explicit gate obligations. The lazy edit test uses `applyTransformation` and `prepare`. Eligibility uses both drivers, with `eligible` in the fixture and constructor diagnostic. |
| `tests/framework/r3-defects.test.mjs` | F33's rejected-publication case uses the async driver with a replacement contract, and the preservation case uses a transformation with ensures and preserves. F35's mapping test uses the sync driver with the original explicit Tix gate as its sole ensures. |
| `tests/framework/transformation-drivers.test.mjs` | Tix inline parity uses an explicit gate with the sync driver. Both Typed strength parity tests use the async replacement form with `inputs` through `threeWays`. Native/edit parity uses the async driver for the native check. |
| `tests/tensor/passes.test.mjs` | The split exact/tolerance, permuted inline, rejected step, coverage, signed zero, and distinct shape-symbol cases use the shared sync call with a replacement gate. Mutant and alias fixtures override `prepare`. |
| `tests/tensor/r3-tix-in-plans.test.mjs` | F27's wrong-pass fixture uses an exact transformation and `prepare`. |
| `tests/tensor/terms.test.mjs` | Recorded revisions, inline merges and split-sum elimination use the sync driver with inline and split fixtures that carry the same accepting gate. |
| `tests/tensor/tolerance.test.mjs` | F15, F22 and non-finite reference cases use the shared sync call with the same selected gate. Mutants override `prepare`. |
| `tests/typed/audit.test.mjs` | The DCE preservation-audit applications use the async driver. |
| `tests/typed/derivations.test.mjs` | F40's Tix inline and malformed derivation applications use the sync driver with the same explicit accepting gate. |
| `tests/typed/f32.test.mjs` | P4.2's unsound rewrite test uses the async driver with an explicit contract replacement and `inputs`. |
| `tests/typed/meaning-memo.test.mjs` | D1's memo reuse test builds the deliberately bad artifact with the async driver. |
| `tests/typed/mutate.test.mjs` | Mutant validity and application use the async driver. The strong-contract test sets explicit replacement ensures and supplies the origin via `inputs`. |
| `tests/typed/parallel.test.mjs` | F4's worker verdict comparison builds its bad artifact with the async driver. |
| `tests/typed/passes.test.mjs` | P2.4's wrong-pass case uses the async driver with a replacement gate and `inputs`. False preservation and transaction validation use the async driver with existing options. |
| `tests/typed/rules.test.mjs` | The B1 corpus parity and one-rule difference tests use the migrated async `compareOnCorpus` helper with a replacement gate and `inputs`. The rule citation test uses the async driver directly. |
| `tests/typed/ssa.test.mjs` | A2's SCCP test uses the async driver with a replacement contract and `inputs`. |

## Before and after

| Measurement | Before | After |
|---|---:|---:|
| Framework exported names, C0 diagnostic | 459 | 451 |
| Framework TypeScript lines | 13,181 | 13,053 |
| Test mentions of the seven K1 names, including comments | 108 across 19 files | 0 |
| Census `nobody` in `define-pass.ts` | 2 of 17 | 2 of 16 |
| Census `nobody` in `transformation.ts` | 10 of 34 | 8 of 27 |
| Census `nobody` in `bridge.ts` | 2 of 4 | 2 of 4 |
| Census `nobody` in `passes/index.ts` | 0 of 0 | 0 of 0 |
| Census `nobody` total across K1 framework files | 14 of 55 | 12 of 47 |

The census counts symbols at their defining file and includes type-only references. `ApplyOptions` was unused and removed. `TransformationSpec` now has a type-only importer in `define-pass.ts`. The C0 law test reported 10 passes, zero failures and one existing phase-5 TODO on both revisions. [Census and mutation comparison](../various/comparison.txt)

| Mutation-score sample | Before | After |
|---|---:|---:|
| `strength` at r0, first three sites | 3 of 3 default-gate kills | 3 of 3 |
| Candela `acosf`, every site of the first eligible function | 48 of 60 default-gate kills | 48 of 60 |

`scripts/02-compare-evidence.mjs` checks both tools' complete stdout, stderr, JSON and JSONL after removing run-dependent elapsed time and memory telemetry. The raw streams are available in [before](../various/before/) and [after](../various/after/). The diary records the exact sample flags.

## Baseline check

The exact requested command exited 1. The read-only IRWB-039 script imports the retired `applyNativePassSync` name and calls it at line 71 in a timing probe. It fails with `TypeError: applyNativePassSync is not a function` before reaching its comparison. [Original command log](../various/after/baselines.log)

The ticket-local copy ports the timing probe to `applyTransformationSync` with the same accepting check. The original measurements and comparison code are unchanged in the copy, and the frozen oracle JSON was read in place. The check reported:

```text
no differences from ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/various/baselines/main.json
```

Reproduce from the worktree root after `npm run build`:

```sh
node ttmp/2026/11/28/IRWB-094-A--delete-the-old-pass-spelling/scripts/04-baselines.mjs check \
  ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/various/baselines/main.json
```

[Ticket-local verifier](../scripts/04-baselines.mjs) · [Successful comparison log](../various/after/baselines-ported.log)

## Build and checks

- `npm run build` and `npm run check` exited zero with Node 24.18.0.
- `node tools/build-site.mjs` built `dist/site` with 50 projects and 17 chapters.
- All touched TypeScript files and all five changed test files that were previously formatted pass Prettier. The source-wide check flags six files identical to the starting revision, including `core/data.ts`, `ir/store.ts`, `candela-render.ts`, `evaluate.ts`, `ir.ts` and `model.ts`. [Changed-file check](../various/after/changed-format.log) · [Source-wide check](../various/after/format.log)
- The 19 migrated test files passed 107 tests, with zero failures. [Focused test log](../various/after/changed-tests.log)

## CPU suite results

Each command used Node 24 with explicit file arguments through `scripts/03-run-suite.mjs`. All six commands exited zero.

| Suite | Passed | Failed | Skipped | TODO |
|---|---:|---:|---:|---:|
| [Typed](../various/after/typed.log) | 263 | 0 | 2 | 0 |
| [Framework](../various/after/framework.log) | 246 | 0 | 0 | 1 |
| [Workbench](../various/after/workbench.log) | 34 | 0 | 1 | 0 |
| [Standard library](../various/after/stdlib.log) | 93 | 0 | 0 | 0 |
| [Tensor CPU](../various/after/tensor.log) | 101 | 0 | 0 | 0 |
| [Labs](../various/after/labs.log) | 67 | 0 | 0 | 0 |

The three skips are existing opt-in Candela tests. The framework TODO is the end-of-round export target of 269 names. The runner reports its failing assertion separately and exits zero. GPU tests were excluded.

The final source correction updates a stale comment referring to `run`. The final build's emitted JavaScript hashes match the build exercised by the suites and baseline comparison. [Final build](../various/after/build.log) · [Emitted JavaScript digest](../various/after/emitted-final.sha256)

## Later

Port the timing call in the coordinator's read-only script at merge to restore the exact baseline command.
