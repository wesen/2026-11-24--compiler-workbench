---
Title: Report
Ticket: IRWB-120
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/application.ts
      Note: Callback normalization
    - Path: repo://src/framework/passes/transformation.ts
      Note: Outcome and obligation construction
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Nine-case recursive shape check
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:44:52.504902282-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-120 delivery report

A hand-written callback may return `{ ok, reason?, evidence? }`. The runner normalizes it once with `evidenceOf`. A native evidence answer retains its claim, verdict, strength, premises, counts, witness and detail. Requires and eligibility use the normalized verdict before preparation. Function ensures become `Check<Application>` when the runner assembles its obligations. Discharge reads evidence, and each public obligation record contains exactly `phase`, `id` and `check`.

Design and before-fixture commit `64ec65c` precedes implementation commit `3d719de`. The implementation uses the existing checks, step drivers, differential tally, publication and strategy step. It introduces no domain copy of framework machinery.

## Acceptance on the committed implementation

| Suite | Passed | Failed | Skipped | TODO |
|---|---:|---:|---:|---:|
| Framework | 286 | 0 | 0 | 2 |
| Typed | 274 | 0 | 2 | 0 |
| Tensor CPU | 110 | 0 | 0 | 0 |
| Workbench | 35 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Total | 798 | 0 | 3 | 2 |

All five suite processes exited 0. The two framework TODOs belong to 5P-2. The three skips are existing opt-in Candela cases. Eight GPU test files were excluded by filename. The per-suite logs and suite-exits.log are beside this report.

All named acceptance files passed, including c1-evidence, c2-chain test 7, tensor evidence and tolerance, Typed outcome-consumers, backend-steps, lowering and regex-nfa, and workbench checked-lowering. The focused callback and shape regression run of c1-evidence, c2-chain and decision passed 44/44.

The unchanged `02-baselines.mjs check` printed **no differences** from IRWB-039's various/baselines/main.json. Its separate timing line reported 0.562 → 1.715 ms per application during the concurrent suite run. The oracle excludes timing from the comparison. [Full output](baseline.log)

`npm run build`, `npm run check`, the changed-source Prettier check and `node tools/build-site.mjs` all passed. The site packaged 50 projects, 17 chapters and 150 source files.

## Measurements

| Measure | Before | After | Change |
|---|---:|---:|---:|
| Framework declarations by c0-laws | 378 | 374 | −4 |
| Public barrel names by c0-laws | 187 | 186 | −1 |
| Framework lines, all tracked files | 13,392 | 13,323 | −69 |
| Typed lines, all tracked files | 27,813 | 27,784 | −29 |
| Tix lines, all tracked files | 5,274 | 5,254 | −20 |
| Three trees, all tracked files | 46,479 | 46,361 | −118 |
| Three trees, TypeScript | 42,473 | 42,355 | −118 |
| Barrel lines | 286 | 285 | −1 |
| Three trees excluding barrel, all tracked files | 46,193 | 46,076 | −117 |
| Three trees excluding barrel, TypeScript | 42,187 | 42,070 | −117 |

The public barrel removes `Pass`, `assuranceOf` and `toCheckResult`, adds `declared` for Tix and `Strength` for the workbench, and exports `CheckResultType` by its definition name. `applyOutcome` still has a Typed domain importer.

## Source changes

| File | Change |
|---|---|
| `src/framework/check/application.ts` | Normalizes shorthand in evidenceOf and lifts function ensures into versioned application checks. |
| `src/framework/check/evidence.ts` | Removes the boolean projection and verdict inference helpers. |
| `src/framework/contracts/types.ts` | Restricts CheckResult to ok, optional reason and optional evidence. |
| `src/framework/contracts/definitions.ts` | Names the existing property result validator CheckResultType, retaining its definition ID. |
| `src/framework/contracts/differential.ts` | Supplies the v6 invariant callback with ok, reason and the original tally. Removes the public assurance mapping. |
| `src/framework/contracts/analysis-manager.ts` | Uses the renamed value type and privately derives assurance for manager records. |
| `src/framework/passes/transformation.ts` | Normalizes requires, eligible and ensures, removes Pass, and records only evidence for checked and owed obligations. |
| `src/framework/passes/define-pass.ts` | Removes the optional contract field from the base result. |
| `src/framework/passes/decision.ts` | Accepts shorthand or evidence from both plan validation callbacks. |
| `src/framework/strategy/chain.ts` | Removes the copy of the single-step result's contract. |
| `src/framework/index.ts` | Updates the five public names and the value type's export. |
| `src/labs/contracts.ts` | Declares the property analysis output with CheckResultType. |
| `src/tensor/contract.ts` | Returns native evidence for signature, coverage and differential decisions, retaining case counts and the first counterexample diagnostic. |
| `src/tensor/passes.ts` | Documents the new three-valued meaning gate answer on tixMeaning. |
| `src/typed/backend/steps.ts` | Removes the equation, encoding and symbolic selection result projections. |
| `src/typed/backend/index.ts` | Removes the three projection exports. |
| `src/typed/passes.ts` | Uses Transformation as the base of TypedPass. |
| `src/workbench/checked.ts` | Runs the configured lowering step through run and reports evidence strength. A pre-check error receives declared strength. |

## Changed tests

| Test file under `tests/` | What changed and why |
|---|---|
| `framework/c1-evidence.test.mjs` | Exercises evidenceOf on direct, missing and inconclusive answers, inspects evidence and manager records at their owners, and compares complete outcomes for boolean and evidence answers to requires, eligible and ensures. |
| `framework/c2-chain.test.mjs` | Reads owed reasons, checks the exact keys and premises in test 7, and recursively checks both outcomes including the certificate across all nine probe cases. Removes obsolete special handling for prepared contract closures. |
| `framework/contracts.test.mjs` | Property, cycle, proof and in-flight fixtures use the renamed value type. All manager assertions still exercise the original records. |
| `framework/cross-transformation.test.mjs` | Checks the exact same-IR result fields, the cross-IR obligation detail and the owed reason under both IR forms. |
| `framework/decision.test.mjs` | Compares success and refusal for both answer forms at decision eligibility and conformance. |
| `framework/ext-e5.test.mjs` | Checks the sampled assurance actually recorded by the manager. |
| `framework/one-runner.test.mjs` | Compares both drivers' optimization check methods and the underlying tally status. |
| `framework/r3-defects.test.mjs` | Measures F34 assurance via actual manager invariant executions for exact, missing and unrecognized methods, and renames the property fixture's output type. |
| `framework/transformation-drivers.test.mjs` | Reads the Tix gate's tally status from the obligation's evidence detail. |
| `tensor/evidence.test.mjs` | Checks all three Tix verdicts directly, including top-level unknown counts and the fixed and running rules' detailed tallies. |
| `tensor/lowering.test.mjs` | Asserts the CUDA obligation's owed reason and its checked verdict. |
| `typed/backend-chain.test.mjs` | Compares chain evidence to symbolicSelection run directly on the actual selection artifact. |
| `typed/backend-steps.test.mjs` | Checks recorded allocation, encoding and selection strengths and details, and tests the encoding validator's direct verdicts. |
| `typed/c1-typed-evidence.test.mjs` | Tests equation, encoding and symbolic verdicts, diagnostics and counterexamples on native evidence. Removes assertions specific to duplicate views. |
| `typed/lowering.test.mjs` | Checks sampled tally strength and the exact owed reason for image lowering. |
| `typed/outcome-consumers.test.mjs` | Pins the optimization differential's ordinary PassError with absent cause on the wrong-shift fixture. |
| `typed/regex-nfa.test.mjs` | Reads total, agreement and inconclusive counts directly from the typed.optimization tally. |
| `typed/select-symbolic.test.mjs` | Checks proved and sampled strength on the symbolic obligation and looks up its per-block explanation in detail. |
| `workbench/checked-lowering.test.mjs` | Checks sampled strength for checked images and declared strength for an error before the check. |
| `workbench/outcome-consumers.test.mjs` | Checks the owed image verdict's declared strength. |

The suites include direct consumers of removed fields beyond the short test list in the brief. Those files required the same migration to make the full-suite acceptance meaningful. The nine cases already existed in c2-chain. Under the synchronous driver the promise case throws before creating an outcome. Its asynchronous outcome and its exact synchronous exception are both covered.

## Scope and evidence

The baseline's unchanged timing gate still supplies a function returning `{ ok: true }` to `applyTransformationSync`. The immutable oracle checks RV32 hashes, instruction counts, edits, CUDA source and Tix revisions. The Candela reporter hard-codes its gallery module, so the numbered blend hook substitutes only that module's source and project inputs. All sixteen step reports, six agreement markers and the 100/100 final tally matched, comparing all JSON fields except elapsed time. The raw before and after results are adjacent to this report.

The v6 manager still owns its property, assurance and contract execution records. A paired compiler differential refusal has no ContractError cause. A legacy v6 contract may still attach its manager error. The workbench uses step options for params and outputId because RunContext has no outputId.

## Later

- The coordinator removes PassResult after its live bridge, Typed and Tix importers move in 5B-3.
- The coordinator runs the GPU suites at merge.
- The wave 4 barrel migration owns the two existing public API TODO tests.
