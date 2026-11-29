---
Title: "Report: lane K4 — dead exports, duplicate names and the dataflow shims"
Ticket: IRWB-097-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: report
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "What lane K4 changed, file by file; the before/after evidence (exported names, lines, the census's nobody count); the acceptance results (suites, baselines, tsc, build-site); and the two deviations from the brief, both reasoned in the design note."
LastUpdated: 2026-11-29T11:20:00.000000000-05:00
WhatFor: "Reviewing what IRWB-097-A did and checking it against the acceptance list."
WhenToUse: "After the lane's last commit, to review or merge it."
---

# Lane K4 report (IRWB-097-A)

The design note is `design-doc/01-design-k4-s-dead-exports-duplicate-names-and-the-dataflow-shims.md`, the diary `reference/01-diary.md` (4 steps). Design note committed first (`e73d3c9`), the sweep second (`0673c6d`).

## What changed, file by file

Framework (in scope):

- `src/framework/core/types.ts` — deleted `finite` and `positive` (nothing calls either); unexported `PassPolicyResult`, `PassPolicyCacheCandidate`, `PassPolicyReuse`; renamed `Derivation` → **`DerivationEdge`** (doc comment added).
- `src/framework/core/records.ts` — renamed `Dependency` → **`InvocationDependency`** (still exported; the runtime imports it); unexported `InputDependency`, `TaskDependency`, `KindDescriptor`; `DerivationRecord extends DerivationEdge`.
- `src/framework/core/runtime.ts` — imports `InvocationDependency`; unexported `artifactKey`, `CompilerOptions`, `RunOptions`.
- `src/framework/core/sha256.ts` — unexported `Sha256`.
- `src/framework/dataflow/analysis.ts` — unexported `DataflowSpec`, `ReadSet`, `readsTouched`, `RegionFacts`; `Lattice`/`solve` now imported from `src/stdlib` directly.
- `src/framework/dataflow/scoped.ts` — unexported `Scope`.
- `src/framework/dataflow/index.ts` — dropped the two shim re-export lines.
- `src/framework/dataflow/lattices.ts`, `solver.ts` — **deleted** (the shims).
- `src/framework/ir/adapters.ts` — unexported `compareRelations`.
- `src/framework/ir/attribution.ts` — unexported `CreditLink`, `CreditSide`, `CreditGroup`.
- `src/framework/ir/common.ts` — unexported `nonempty`.
- `src/framework/ir/derivation.ts` — unexported `DerivationRelation`, `LocalityPolicy`.
- `src/framework/ir/traversal.ts` — unexported `relationFilter`.
- `src/framework/ir/types.ts` — renamed `VersionRef` → **`IRVersionRef`**, `TransformationResult` → **`EditResult`** (doc comments added).
- `src/framework/ir/transactions.ts` — type references followed the `EditResult` rename.
- `src/framework/contracts/differential.ts` — unexported `CaseComparison`.

Importers (import paths and, where a rename reached them, type-name references only):

- `src/typed/analyses.ts` — lattices and `FlowGraph` imported from `src/stdlib`.
- `src/workbench/workbench.ts` — lattices imported from `src/stdlib`.
- `src/labs/rewrites.ts`, `patterns.ts` — `IRVersionRef` / `EditResult` type references.
- `src/labs/types.ts`, `lab.ts`, `conformance/02-ir-manipulation.ts`, `conformance/03-strategy-contracts.ts` — `EditResult` type references.

Tests (every change listed):

- `tests/framework/ext-e4.test.mjs` — **imports only**: the one dataflow-barrel import split into lattice-library, solver-library and barrel imports. No assertion touched.
- `tests/stdlib/graph.test.mjs` — `depthFirst` import re-pointed to `dist/stdlib/flow/solve.js`; one test **name** changed ("the framework solver walks the library order…" → "the solver walks the library order…"). Its assertions are byte-identical.
- `tests/stdlib/solve.test.mjs` — **removed the test** "solve: the framework dataflow layer re-exports the library solver, one copy not two" and its import, and the header bullet promising it. That test asserted the shim this step deletes (`assert.equal(frameworkSolve, solve)`); nothing else in the file changed.
- `tests/stdlib/lattice.test.mjs` — **removed the test** "the framework re-exports these lattices, so there is one copy", for the same reason. Nothing else in the file changed.

## Evidence, before → after (last commit `0673c6d`)

| Measure | Before | After |
|---|---|---|
| Exported names in `src/framework` (`tests/framework/c0-laws.test.mjs` reports) | 459 | **433** |
| `.ts` lines in `src/framework` | 13,181 | **13,151** |
| Census rows for `src/framework` | 457 | 431 |
| Census "nobody" rows, all framework | 91 | 65 |
| Census "nobody" rows in K4's files (`scripts/02-nobody-count.mjs`) | **26** | **0** |

The two instruments agree: the 26 K4 nobody-rows are the 26 names the declaration probe no longer counts.

## Acceptance results

- `npm run build` and `npm run check` (tsc): **clean**.
- Baselines: `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` → **`no differences`** (run before the change and on the last commit; the timing line is its own diagnostic).
- Suites (all run on the committed tree, GPU files excluded): framework + typed + workbench + stdlib + labs → **705 tests, 701 pass, 0 fail, 4 todo** (the todos are other lanes'); tensor non-GPU → **101 tests, 101 pass, 0 fail**. `c0-laws`' "failing tests" header is the round-target todo (`exportedNames() <= 269`), not a regression.
- `node tools/build-site.mjs` builds (688 ms, 150 source files, 50 projects).
- Prettier: `format:check` flags eight files that were unformatted before this lane; my changed `.ts` files were checked before and after, two were re-formatted because my edits introduced drift, and all 15 are clean now.

## Deviations from the brief, both decided in the design note

1. **"Import lines only" cannot hold for a rename.** `VersionRef` and `TransformationResult` occur in type positions throughout `src/labs`. Aliasing the old names back would keep the ambiguity the rename removes, so the type references in labs were renamed too (tsc proves they are type-only). The labs files also overlap K2's territory; the coordinator resolves textual conflicts at merge per the design §4.
2. **The ticket lives under `ttmp/2026/11/29/`, not the brief's `ttmp/2026/11/28/`**: docmgr's date template keys on creation day. Same ticket ID, same structure.

## What was left out

- Nothing in K4's brief. Two names the census could yet flag outside K4's files (in `passes/`, `strategy/`, `contracts/` beyond `differential.ts`) are other lanes' or phase 2's, and untouched — as were the protected files (`strategy/chain.ts`, `relation.ts`, `check/*`, `passes/outcome.ts`).
- The two deleted shim-equality tests are the only assertions this lane removes; if a one-copy test against `dist/stdlib` is wanted instead, it can be added without touching source.
