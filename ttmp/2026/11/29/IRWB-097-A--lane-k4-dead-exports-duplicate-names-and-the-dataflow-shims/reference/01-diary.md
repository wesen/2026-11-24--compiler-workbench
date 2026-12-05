---
Title: "Diary: lane K4, dead exports, duplicate names and the dataflow shims"
Ticket: IRWB-097-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Four diary steps of lane K4: the census re-run and candidate verification, the dead exports and renames in core/ and ir/, the shim deletion and importer ports, and the evidence and acceptance run."
LastUpdated: 2026-11-29T11:25:00.000000000-05:00
WhatFor: "Resuming or reviewing the work of IRWB-097-A."
WhenToUse: "To check what the lane did, step by step, with the exact commands and failures."
---

# Diary — IRWB-097-A: lane K4, dead exports, duplicate names and the dataflow shims

## Step 1 — Orientation, census re-run, every candidate verified, design note

**Summary.** Read the intern guide (sections 1-3, section 4's K4), the round design's phases 5C context, and the coordinator's census. Re-ran the census into this ticket (`scripts/01-census.mjs`, output `various/02-census.json`) and confirmed it reproduces the coordinator's numbers exactly. Traced all 26 K4 "nobody" names to their internal users, checked the four duplicates' importers, and wrote the design note before touching code.

**Prompt Context.** The task, quoted once: "In `src/framework/core/`, `ir/`, `dataflow/` and `contracts/differential.ts`: 1. **Dead exports:** remove the `export` of every name no file outside its module imports, and delete code nothing uses at all. Work from the census in the cleanup ticket's `various/02-census.json` (its 'nobody' rows), and confirm each with `tsc` and the suites. A tests-only name that a test uses as real coverage stays (for example `differentialStats`). 2. **Duplicate names:** rename the copy in your files of the four names declared twice with different meanings: `Derivation` (`core/types.ts`; the other copy is `ir/derivation.ts`), `Dependency` (`core/records.ts`), `VersionRef` (`ir/types.ts`) and `TransformationResult` (`ir/types.ts`). Choose names that say what each is. 3. **The shims:** delete `src/framework/dataflow/lattices.ts` and `solver.ts`, porting their importers to `src/stdlib`."

**What I did.** Created the ticket with docmgr (it landed under `ttmp/2026/11/29/`, not the brief's `ttmp/2026/11/28/` — docmgr's date template keys on today; noted in the report). Copied the coordinator's `scripts/01-census.mjs` with only the output path changed and ran it on the built tree. Wrote `scripts/02-nobody-count.mjs` to count the nobody rows overall and per file. Ran `npm run build`, `tests/framework/c0-laws.test.mjs` (459 exported names reported), the baseline check (`no differences`) and captured `src/framework` `.ts` line count. Grepped each of the 26 names across `src`, `tests`, `tools` to find internal users, and each duplicate's importers. Wrote the design note and committed it first.

**Why.** The census is checker-based and resolves `dist/` imports to `src/`, so its "nobody" rows are the candidate list; but it counts a name used only by its own file as nobody, so each row needs its internal users found before deciding unexport vs delete, and declaration emit (`declaration: true`) constrains which unexports are legal.

**What worked.** The re-run matched the coordinator's census byte for byte at the summary level: 583 rows, 457 framework rows, 91 framework nobody, 26 K4 nobody (12 files). The baseline check printed `no differences` on the untouched tree. Only two names are dead code (`finite`, `positive` in `core/types.ts` — `positive` calls `finite`, nothing calls either); the other 24 all have same-file users, so they lose only their `export`.

**What didn't work.** One `node -e` census comparison failed with `Cannot find module` — `require` of a path without a `./` prefix from `[eval]`; fixed by putting the measurement in `scripts/02-nobody-count.mjs` instead. A first textual grep for `finite`/`positive`/`nonempty` produced dozens of false hits (other modules define their own `finite`, and the words appear in error strings); the checker-based census plus per-file import greps settled which are the core/ir copies.

**What I learned.** `tsc` with `declaration: true` can unexport a type a still-exported same-file declaration mentions — the type lands in the `.d.ts` unexported — but a *cross-file* private name in an exported signature breaks emit; `Dependency` (records → runtime) must stay exported under its new name. The two shim tests in `tests/stdlib/` assert the shims themselves (`assert.equal(frameworkSolve, solve)`), so they are removed with the shims, while `graph.test.mjs`'s `solverDepthFirst` use is real solver coverage and only changes its import path and name.

**What was tricky.** The brief's "import lines only" for importers cannot hold for a rename: `VersionRef` and `TransformationResult` occur in type positions throughout `src/labs`. Alias-importing the old names back would keep the ambiguity the rename exists to remove, so the design note decides: rename the type references in labs too (type positions only), report every one, and let `tsc` prove nothing behavioural moved. Also: `ir/derivation.ts` is in K4's file set but its `Derivation` is the one every domain imports — the rename falls on `core/types.ts`'s edge-shaped copy.

**What warrants a second pair of eyes.** The new names (`DerivationEdge`, `InvocationDependency`, `IRVersionRef`, `EditResult`) are my judgement calls; the design note's table gives the reason for each, and a reviewer should check the names read honestly in their uses. Also the decision to delete the two shim-equality tests rather than rewrite them.

**Code review instructions.** Read the design note's three sections against the later diffs; check that every name the census lists appears in the design's table with a verdict, and that no protected file changed.

## Step 2 — Dead exports and renames in core/ and ir/

**Summary.** Applied the design's table: deleted `finite` and `positive`, unexported the other 24 nobody-rows, and renamed the four duplicate declarations (`Derivation` → `DerivationEdge`, `Dependency` → `InvocationDependency`, `VersionRef` → `IRVersionRef`, `TransformationResult` → `EditResult`).

**What I did.** `core/types.ts`: deleted `finite`/`positive`, unexported `PassPolicyResult`/`PassPolicyCacheCandidate`/`PassPolicyReuse`, renamed `Derivation` with a doc comment saying what an edge is. `core/records.ts`: renamed `Dependency` to `InvocationDependency` (staying exported — `runtime.ts` imports it), unexported `InputDependency`/`TaskDependency`/`KindDescriptor`, `DerivationRecord extends DerivationEdge`. `core/runtime.ts`: imported `InvocationDependency`, unexported `artifactKey`/`CompilerOptions`/`RunOptions`. `core/sha256.ts`: unexported `Sha256`. `dataflow/analysis.ts`: unexported `DataflowSpec`/`ReadSet`/`readsTouched`/`RegionFacts`. `dataflow/scoped.ts`: unexported `Scope`. `ir/adapters.ts`: unexported `compareRelations`; `ir/attribution.ts`: the three `Credit*` types; `ir/common.ts`: `nonempty`; `ir/derivation.ts`: `DerivationRelation`/`LocalityPolicy`; `ir/traversal.ts`: `relationFilter`; `contracts/differential.ts`: `CaseComparison`. `ir/types.ts`: the two renames plus doc comments; `ir/transactions.ts` and the five labs files' type references followed.

**Why.** The census's nobody-rows with same-file users lose only their export; the two with none die; the renames put the disambiguating meaning in the framework, where the duplicates were declared.

**What worked.** `npm run check` was clean on the first full pass after all of step 2 and step 3's edits together — no importer had been missed: the census's resolution of `dist/` test imports to source held, and declaration emit accepted every same-file unexport (the `.d.ts`s now declare those types without `export`).

**What didn't work.** Two `sed` patterns in one command wrote nothing: I wrote `s/^export interface CreditLink(/.../` — a literal `(` where the source has `{`, so attribution.ts and differential.ts kept their exports until a second pass with the right brace; caught by a grep of the diff before continuing.

**What I learned.** `Dependency` had to stay exported (runtime.ts is a cross-file consumer), which is exactly the line where "remove the export" stops and "rename only" begins; the design's table had that verdict from the start.

**What was tricky.** `positive` is used by nothing, `finite` only by `positive` — a chain that only dies bottom-up; and `strategy/validation.ts`'s "Scope needs a nonempty name" is a message string that makes textual greps for `Scope`/`nonempty` lie.

**What warrants a second pair of eyes.** The new doc comments on `DerivationEdge`, `IRVersionRef` and `EditResult` state my reading of each type's meaning; a reviewer who knows the labs' rewrite rules should confirm the `IRVersionRef` wording.

**Code review instructions.** Diff each file against the design's table; every hunk must be an `export` keyword, a deleted declaration, a renamed type reference, or a comment.

## Step 3 — The shims deleted, importers ported

**Summary.** Deleted `dataflow/lattices.ts` and `solver.ts`, dropped their lines from `dataflow/index.ts`, and ported every importer to the standard library: `dataflow/analysis.ts`, `typed/analyses.ts`, `workbench/workbench.ts` and four test files.

**What I did.** Import paths only in the three source files (`stdlib/lattice/lattices.js`, `stdlib/flow/solve.js`). `tests/framework/ext-e4.test.mjs`'s one barrel import split into three (lattice names from the lattice library, `solve`/`DataflowError` from the solver library, `dataflow`/`flowGraphOf` staying on the dataflow barrel). `tests/stdlib/graph.test.mjs`'s `depthFirst` import moved to the solver library and the test renamed from "the framework solver walks the library order…" to "the solver walks the library order…". `tests/stdlib/solve.test.mjs` and `lattice.test.mjs`: removed the two tests that only asserted the shims (`assert.equal(frameworkSolve, solve)` and the fw-vs-library lattice comparison) with their imports and one header bullet; every other assertion in both files untouched.

**Why.** The shims existed so importers would not move at IRWB-048-B/053-A; this step is the move. The two equality tests guarded the shims' one-copy property, so they have no referent once the re-exports are gone — deleting them is the report-honestly option, not weakening coverage of the solver or the lattices, which keep their own full suites.

**What worked.** The suites confirmed no fifth importer existed: framework, typed, workbench, stdlib, labs (705 tests) and tensor (101) all green in one run each; the baselines printed `no differences` (import-path changes cannot reach image hashes, and the check proves it).

**What didn't work.** Nothing after the brace fix from step 2; the first combined `npm run check` run covered these edits too.

**What I learned.** `depthFirst` is exported by `stdlib/flow/solve.ts` itself (the solver's own schedule order), so `graph.test.mjs` needed only a path change, not a name one.

**What was tricky.** ext-e4 imports six names through one barrel line; two of them (`dataflow`, `flowGraphOf`) still live there, so the split had to keep the barrel import and not just re-point it.

**What warrants a second pair of eyes.** The deletion of the two shim-equality tests: they are the only assertions this step removes, and the design note §3 says why. If the coordinator prefers a rewritten "one copy" test against `dist/stdlib`, it can be re-added without touching source.

**Code review instructions.** `git show 0673c6d -- tests/` must show only import lines, the one test name, and the two removed shim tests; run `node --test tests/framework/ext-e4.test.mjs tests/stdlib/graph.test.mjs tests/stdlib/lattice.test.mjs tests/stdlib/solve.test.mjs`.

## Step 4 — Evidence, validation, commit

**Summary.** Collected the before/after evidence, ran every acceptance gate on the committed tree, and ran Prettier where it applied.

**What I did.** `npm run build`; `node --test tests/framework/c0-laws.test.mjs` (exported names 459 → **433**); re-ran the census (`scripts/01-census.mjs`) and `scripts/02-nobody-count.mjs`: K4 nobody 26 → **0**, framework nobody 91 → 65, framework rows 457 → 431; `src/framework` `.ts` lines 13,181 → **13,151**. Suites: framework+typed+workbench+stdlib+labs 705 tests / 701 pass / 0 fail / 4 todo; tensor non-GPU 101/101. Baselines: `no differences`. `npm run check` clean; `node tools/build-site.mjs` builds (688 ms, 150 source files). Prettier: the repo has eight pre-existing unformatted files (`data.ts`, `store.ts`, four in `typed/`); I checked each of my changed `.ts` files before and after and ran `prettier --write` on the two my edits had made drift (`ir/common.ts`, `ir/types.ts`); `prettier --check` on all 15 changed `.ts` files is clean. Committed as `0673c6d`.

**Why.** The acceptance list wants these numbers on the last commit, and Prettier's rule is "run it on files you changed that were formatted before" — the before-check per file separated my drift from the pre-existing eight.

**What worked.** Every gate green on the first committed tree; no EPERM from spawned-node tests in this worktree.

**What didn't work.** Nothing in this step. (Recorded from step 1: the brief's `ttmp/2026/11/28/` ticket path — docmgr's date template put the ticket under `ttmp/2026/11/29/`; the ticket ID and structure are unchanged.)

**What I learned.** Exported names fell 26 by the declaration probe (459→433) and framework census rows fell 26 (457→431) — the same 26 rows, from two different instruments, which is the cleanest cross-check this lane could ask for.

**What was tricky.** `c0-laws` prints a "failing tests" header that is the round-target todo (`exportedNames() <= 269`), not a regression; `fail 0` is the number to read.

**What warrants a second pair of eyes.** The labs file edits (type-name renames in `rewrites.ts`, `patterns.ts`, `types.ts`, `lab.ts`, `conformance/02`, `conformance/03`) go beyond the brief's "import lines only" — the design note §2 states the alias-vs-rename decision; if the coordinator wants aliases to shrink the merge surface with K2, it is a mechanical re-edit of those five files.

**Code review instructions.** Re-run `scripts/02-nobody-count.mjs various/02-census.json` (expect K4 nobody 0) and the baselines check on the last commit; then read the report (`report/01-report.md`).
