---
Title: Diary
Ticket: IRWB-097-B
Status: active
Topics:
    - compiler
    - ir
    - framework
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological record of lane K4 (IRWB-093 cleanup): the census and before numbers, the design note, the dead-export pass, the four renames, the shim deletion, the test updates and the verification."
LastUpdated: 2026-11-29
WhatFor: "Reconstructing how the lane was done, what failed, and what a reviewer should look at."
WhenToUse: "While reviewing IRWB-097-B, or before repeating a step of it."
---

# Diary

## Goal

Shrink `src/framework` in lane K4 of the IRWB-093 cleanup: remove the `export` of the names in `core/`, `ir/`,
`dataflow/` and `contracts/differential.ts` that nothing outside their file imports (and delete the ones nothing uses
at all), rename the four names this lane declares a second time, and delete the two dataflow re-export shims by
porting their importers to `src/stdlib` — with the compiler, the suites, the baselines oracle and the site build
unchanged.

## Step 1: read the brief's design, census the lane, measure the before numbers

### Prompt Context

> Your ticket is IRWB-097-B. This is a **sweep lane with two cells**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-093--…/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` is this cleanup's design (read sections 1-3 and your lane's part of section 4), with the census in its ticket's `various/`; the round's design is `ttmp/2026/11/28/IRWB-079--…/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a **short design note before you change code**, and end with a **report** in the ticket. **Write your design note before you change code** and commit it first.
>
> ## Your task: lane K4, dead exports, duplicate names and shims (design section 4, K4)
> In `src/framework/core/`, `ir/`, `dataflow/` and `contracts/differential.ts`:
> 1. **Dead exports:** remove the `export` of every name no file outside its module imports, and delete code nothing uses at all. Work from the census in the cleanup ticket's `various/02-census.json` (its "nobody" rows), and confirm each with `tsc` and the suites. A tests-only name that a test uses as real coverage stays (for example `differentialStats`).
> 2. **Duplicate names:** rename the copy in your files of the four names declared twice with different meanings: `Derivation` (`core/types.ts`; the other copy is `ir/derivation.ts`), `Dependency` (`core/records.ts`), `VersionRef` (`ir/types.ts`) and `TransformationResult` (`ir/types.ts`). Choose names that say what each is.
> 3. **The shims:** delete `src/framework/dataflow/lattices.ts` and `solver.ts`, porting their importers to `src/stdlib`.
>
> Scope: `src/framework/core/*`, `ir/*`, `dataflow/*`, `contracts/differential.ts`; the import lines of importers anywhere (import lines only). Not `src/framework/contracts/` (other files), `passes/`, `strategy/`, `check/`, `relation.ts`.

### What I did

- **Read the guide** (IRWB-093's design §1–§4) and the round's design's "name clashes" note (IRWB-079 §4, item 3),
  which names the same four duplicates plus `Pass` (not this lane's: `core/types.ts`'s `Pass` is already gone).
- **Created this ticket** with `docmgr ticket create --ticket IRWB-097-B --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`,
  then `docmgr doc add` for the design note (design-doc), the diary and the report (reference).
- **Made the census reproducible in this ticket**: copied IRWB-093's `scripts/01-census.mjs` to
  `scripts/01-census.mjs`, changing only its output path and adding a label argument, so the cleanup ticket's
  `various/` is not overwritten (`various/census-before.json`, `various/census-report-before.md`).
- **Wrote two more probes**: `scripts/02-surface.mjs` (exported names of `src/framework`, counted exactly as
  `tests/framework/c0-laws.test.mjs` counts them, and lines of `src/framework`) and `scripts/03-census-summary.mjs`
  (the lane's "nobody" rows with each name's occurrence count in its own file).
- **Measured the before numbers**: exported names **459**, lines **13181**, defining symbols in the lane's files 193,
  "nobody" rows **26**.
- **Confirmed the baselines oracle is clean at the branch head**: `npm run build` then
  `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` printed `no differences from …/various/baselines/main.json`.
- **Wrote the design note** (`design-doc/01-…`): the 26 names with their action, the four renames with the reason for
  each name and the other copy that keeps its own, the eight importers of the shims and the two tests that assert the
  shims exist, and what is left out.

### Why

- The design's rule 5 asks for two numbers before and after, and the brief asks for the census's "nobody" count for
  the lane's files; measuring before touching anything makes the after number a difference and not a claim.
- The census script had to be copied rather than run in place: it writes fixed paths inside another ticket, and the
  coordinator's ticket is read-only.
- The design note comes first because the two renames and the two test updates are decisions a reviewer may disagree
  with; stating them before the code makes the disagreement cheap.

### What worked

- Copying the census and re-running it: 583 defining symbols in the framework and library, 193 rows in this lane's
  files, 26 of them nobody — small enough to inspect by hand one by one.
- `npx tsc -p tsconfig.json --noEmit --noUnusedLocals` on the lane's directories: it reports exactly two findings in
  this lane's files (`runtime.ts(21,3) 'CacheExplanation' is declared but never used`; `runtime.ts(298,17) 'key' is
  declared but its value is never read`), which is a cheap independent check that there is little other dead code.
- The baselines oracle runs in about a minute and was clean at the head, so every later difference is mine.

### What didn't work

- Writing the copied census with shell redirection into a glob path:
  `... > ttmp/2026/11/28/IRWB-097-B*/scripts/01-census.mjs` failed with
  `/bin/bash: line 1: ttmp/2026/11/28/IRWB-097-B*/scripts/01-census.mjs: No such file or directory` — the *output*
  path's glob does not create the directory. Fixed by holding the directory in `T=…` and writing to `$T/scripts/01-census.mjs`.
- `runtime.ts(298,17) 'key' is declared but its value is never read` is a pre-existing unused parameter inside an
  object literal method, not dead code this lane created; `--noUnusedLocals` is not the project's setting, so it is
  left alone (it is a destructuring-shaped parameter that documents the callback's signature).

### What I learned

- The census's "nobody" (no importer anywhere) is much smaller than its "no external users" (no importer outside
  `src/framework`): 26 versus 98 rows in this lane's files. The design notes both, and the brief's rule is the first:
  a name other framework modules import is live code, so its `export` stays.
- Most of the 26 are shape types used in an exported signature (`RegionFacts`, `Scope`, `CreditGroup`, `RunOptions`,
  …). De-exporting them is still a real shrink of the surface: with `declaration: true` they are emitted into the
  `.d.ts` as local declarations, and a caller cannot name them at all.

### What was tricky

- Deciding which of the 26 keep code: the occurrence count distinguishes "declaration + one internal use" (de-export)
  from "declaration only" (delete). Only `finite`/`positive` are in the second class, and they are dead as a pair —
  `positive` calls `finite`, nothing calls `positive` — so both go.
- `ir/types.ts`'s `VersionRef` has four users: two framework declarations (`IRAdapter`, `AdapterDescriptor`) and two
  labs modules that use it for rewrite-rule and pattern-predicate identities. A name that suits the adapters
  (`AdapterVersionRef`) would misname the labs' use, so the general `NamedVersion` was chosen.

### What warrants a second pair of eyes

- The two test rewrites in §5 of the design note (`tests/stdlib/solve.test.mjs` and `tests/stdlib/lattice.test.mjs`):
  they assert the shims exist, so removing the shims changes what they assert. The design note says how they are
  turned around (the same "one copy, not two" claim, stated as "the framework layer exports neither"), but a reviewer
  should confirm that is an update and not a weakening.
- The six aliased import lines in `src/labs/`: K2 owns those files, and this lane's rule is import lines only.
- The stale comment in `src/stdlib/index.ts:44` ("stays reachable … through the framework dataflow layer"): left for
  the coordinator, since `src/stdlib/` is outside this lane's set.

### Code review instructions

- `git log --oneline` on the branch: every commit is `IRWB-097-B: …`; the design note is the first.
- Read `design-doc/01-design-note-…md` §2–§5 first; then diff `src/framework` against `git merge-base HEAD k-base`
  (or against the branch head) and check every change is one of: `export` removed, a name renamed, an import path
  changed, a deletion, or an aliased import line.
- Re-run the evidence: `node scripts/01-census.mjs after && node scripts/02-surface.mjs after && node scripts/03-census-summary.mjs after`.
- Re-run the oracle: `npm run build && node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`.

## Step 2: the dead-export pass and the four renames

**Summary.** The 26 "nobody" names of the lane's files lose their `export` (24) or are deleted (2), and the four
duplicate names are renamed in this lane's declarations; `tsc` is clean after each group.

### What I did

- **De-exported 24 names**, one line each, keeping the code and its doc comment: `core/types.ts`
  `PassPolicyCacheCandidate`, `PassPolicyResult`, `PassPolicyReuse`; `core/records.ts` `InputDependency`,
  `TaskDependency`, `KindDescriptor`; `core/runtime.ts` `artifactKey`, `CompilerOptions`, `RunOptions`;
  `core/sha256.ts` `Sha256`; `dataflow/analysis.ts` `DataflowSpec`, `ReadSet`, `RegionFacts`, `readsTouched`;
  `dataflow/scoped.ts` `Scope`; `ir/adapters.ts` `compareRelations`; `ir/attribution.ts` `CreditGroup`,
  `CreditLink`, `CreditSide`; `ir/common.ts` `nonempty`; `ir/derivation.ts` `DerivationRelation`,
  `LocalityPolicy`; `ir/traversal.ts` `relationFilter`; `contracts/differential.ts` `CaseComparison`.
- **Deleted the two names nothing uses at all**: `core/types.ts`'s `finite` and `positive` (the second calls the
  first and nothing calls either).
- **Removed a dead import** in `core/runtime.ts`: `CacheExplanation` was imported there and never used.
- **Renamed** `core/types.ts` `Derivation` → `DerivationEdge`, `core/records.ts` `Dependency` →
  `InvocationDependency`, `ir/types.ts` `VersionRef` → `NamedVersion` and `ir/types.ts` `TransformationResult` →
  `EditResult`, each with a doc comment naming the other copy it is now distinguishable from; `core/records.ts`,
  `core/runtime.ts` and `ir/transactions.ts` follow the new names.
- **Aliased the import lines** of the six labs files that imported the two renamed `ir/types.ts` names
  (`src/labs/{lab,patterns,rewrites,types}.ts`, `src/labs/conformance/{02-ir-manipulation,03-strategy-contracts}.ts`):
  `EditResult as TransformationResult`, `NamedVersion as VersionRef`.

### Why

- The brief's rule is the census's "nobody" row: a name no file outside its defining file imports. Most of the 24
  are shape types of an exported signature, which stay and only lose their name; `finite`/`positive` are the only
  ones with no use at all.
- The labs' bodies use the old spelling in many places and this lane may change import lines only, so an aliased
  import line keeps the labs compiling and their wording unchanged.

### What worked

- `npm run check` was clean after the renames and the aliases, in one pass, with no test changes: no test imports any
  of the four names.
- De-exporting a type an exported declaration mentions (for example `RegionFacts` in `DataflowResult.regions`) is
  fine with `declaration: true`: TypeScript emits it as a local declaration in the `.d.ts`.

### What didn't work

- **De-exporting `CacheExplanation`** (`core/records.ts`), the one row that *became* nobody when I removed its unused
  import from `core/runtime.ts`, fails the build:
  ```
  src/framework/core/query.ts(129,3): error TS4053: Return type of public method from exported class has or is using name 'CacheExplanation' from external module ".../src/framework/core/records" but cannot be named.
  src/framework/core/runtime.ts(604,3): error TS4053: Return type of public method from exported class has or is using name 'CacheExplanation' from external module ".../src/framework/core/records" but cannot be named.
  ```
  `Queries.compare` (`query.ts:129`) and `CompilationRun.explainCache` (`runtime.ts:598`) have no written return
  type, so their inferred type mentions the interface and the declaration emit has to name it. Fixed by keeping the
  `export` and writing the reason above the interface. The other two ways out — annotating both methods (which means
  writing `CacheExplanation` in their signatures, so they import it, so it must stay exported anyway; and `compare`
  returns it nested inside a `tasks` array) and inlining the shape into both methods — buy nothing.
- `assert s.count('VersionRef')==2` in my rewrite script failed with `AssertionError: 3`: the replacement text itself
  mentions `VersionRef` in the comment that says what the new name is not. The script's assertion was wrong, not the
  file; fixed by counting `extends VersionRef` instead. The same script then renamed the mention inside its own new
  comment (`'s EditResult`) and had to have it put back to `TransformationResult`.

### What I learned

- The census's "nobody" list is not stable under your own edits: removing a dead *import* turns the imported name
  into a nobody row, and the compiler then explains why the export must stay. That is the brief's "confirm each with
  `tsc`" step doing real work: 25 of 26 removals are dead, one is only apparently dead.
- An aliased import line is the cheapest way to rename a framework type that a non-lane file uses in its own public
  API without editing that file's body.

### What was tricky

- `EditResult` is only shorter than `TransformationResult`, so Prettier reflowed `EditOptions.verify` from three lines
  to one. That is the only formatting change inside the renames.

### What warrants a second pair of eyes

- The claim that `CacheExplanation` must stay exported: a reviewer who prefers explicit return types on
  `Queries.compare` and `CompilationRun.explainCache` over one exported name should say so, but it moves work into a
  later phase rather than into a cleanup lane.
- The six aliased import lines in `src/labs/` (K2's files).

### Code review instructions

- `git diff src/framework/core src/framework/ir src/framework/contracts/differential.ts src/framework/dataflow/scoped.ts`:
  every hunk should be an `export` removed, a deletion, or a rename — no logic.
- `git diff src/labs`: six import lines and nothing else.

## Step 3: delete the two dataflow shims and port their importers

**Summary.** `src/framework/dataflow/lattices.ts` and `solver.ts` are deleted; their two framework importers and two
domain importers name `src/stdlib` directly, and the four test files that imported through the shims follow.

### What I did

- `git rm src/framework/dataflow/lattices.ts src/framework/dataflow/solver.ts` (10 lines each).
- `src/framework/dataflow/index.ts` loses its two `export *` lines and keeps `analysis.js` and `scoped.js`.
- `src/framework/dataflow/analysis.ts` imports `Lattice` from `../../stdlib/lattice/lattices.js` and
  `solve`/`FlowGraph`/`Solution` from `../../stdlib/flow/solve.js`.
- `src/typed/analyses.ts` and `src/workbench/workbench.ts`: the same two imports, and its one import, now from `../stdlib/`.
- Tests: `tests/stdlib/graph.test.mjs` (`depthFirst as solverDepthFirst` from `dist/stdlib/flow/solve.js`);
  `tests/framework/ext-e4.test.mjs` (one import line becomes two: `dataflow`, `flowGraphOf` from the framework layer,
  `lattice`, `solve`, `DataflowError`, `I32_MAX` from `dist/stdlib/index.js`).
- The two tests that asserted the shims exist are turned around (see the report for the exact before/after):
  `tests/stdlib/solve.test.mjs` "solve: the framework dataflow layer re-exports the library solver, one copy not two"
  and `tests/stdlib/lattice.test.mjs` "the framework re-exports these lattices, so there is one copy".

### Why

- The two files are `export *` lines from the library with a paragraph of comment: the only indirection left from a
  move that finished in IRWB-048-B / IRWB-053-A. Their importers are four source files and four tests.

### What worked

- `npm run build` after the port was clean; the suites that touch dataflow (`tests/framework`, `tests/stdlib`) pass.

### What didn't work

- Prettier on the four test files reformatted them wholesale (the repository's `.prettierrc.json` is 110 columns and
  the test files were written at ~100, and `format:check` only covers `src/**/*.ts`). `tests/framework/ext-e4.test.mjs`
  showed a 140-line diff for a one-line change. Fixed by `git checkout HEAD --` on the four test files and re-applying
  only the intended lines, then leaving them unformatted, as they were.

### What I learned

- `tests/stdlib/graph.test.mjs` imported the solver's `depthFirst` through the shim because `src/stdlib/index.ts`
  does not re-export it (the graph module's `depthFirst` owns that name there). The import now names
  `dist/stdlib/flow/solve.js` directly, which is what that comment in `src/stdlib/index.ts` says the shim existed for;
  the comment is now stale and is reported, not edited (that file is outside the lane).

### What was tricky

- The two "one copy, not two" tests had to keep their claim while the object they compared disappeared. Both now
  assert that the framework dataflow layer exports none of the names and that the library exports them, which is the
  same claim with the second path gone.

### What warrants a second pair of eyes

- That the two turned-around tests are an update and not a weakening (see the report).

### Code review instructions

- `git diff --stat` should show the two deletions; check that nothing outside `src/framework/dataflow`,
  `src/typed/analyses.ts`, `src/workbench/workbench.ts` and the four test files mentions `lattices.js` or `solver.js`
  under `framework/dataflow`: `grep -rn "framework/dataflow/\(lattices\|solver\)" src tests tools`.

## Step 4: the after numbers, the oracle, formatting, the site build

### What I did

- `node scripts/01-census.mjs after && node scripts/02-surface.mjs after && node scripts/03-census-summary.mjs after`.
- `npm run build && node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`.
- `npm run format:check` (six warnings, all files already unformatted at the branch head and none touched here).
- `node tools/build-site.mjs`.
- The suites: `tests/framework` + `tests/stdlib` 340 tests / 339 pass / 0 fail / 1 todo; `tests/typed` 265 / 263 pass /
  0 fail / 2 skipped; `tests/workbench` 35 / 34 / 0 / 1 skipped; `tests/tensor` minus `*-gpu.test.mjs` 101 / 101 / 0.

### Why

- These are the brief's acceptance checks; each is run on the code that is committed last.

### What worked

- After: exported names **433** (from 459), lines **13158** (from 13181), the census's "nobody" rows in the lane's
  files **1** (from 26) — the one left is `CacheExplanation`, which step 2 explains. Baselines: `no differences`.
  Site: `dist/site built in 602 ms: app.js 3586 KiB, app.css 80 KiB, 50 projects, 17 chapters, 150 source files`.

### What didn't work

- `npm run format:check` still warns about `src/framework/core/data.ts`, `src/framework/ir/store.ts`,
  `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`. Each is
  unformatted at the branch head as well (`git show HEAD:<file> | npx prettier --check --config .prettierrc.json`
  is dirty for all six) and none is touched by this lane, so they are left alone rather than mixed into the diff.

### What I learned

- `npm run format:check` covers `src/**/*.ts` only; the test files are hand-formatted nearer 100 columns, and running
  Prettier on them creates a diff that hides the change. Format only the files that were formatted before, and only
  in `src/`.

### What warrants a second pair of eyes

- Nothing new in this step beyond steps 2 and 3.

### Code review instructions

- Re-run the three scripts and the oracle command above; compare the printed numbers with this step and with
  `reference/02-report.md`.

## Step 5: the report, the ticket's own bookkeeping, and the last commit

**Summary.** The report states the acceptance evidence, every changed file and every changed test, and what the lane
left out; `tasks.md` and `changelog.md` are filled in and `docmgr doctor` is run.

### What I did

- Wrote `reference/02-report.md`: the before/after numbers, the baselines and suite output, a table of every changed
  file, the four changed test files with their before/after import lines and test names, and seven notes on what was
  left out or is worth the coordinator's attention (the kept `CacheExplanation`, the stale comment in
  `src/stdlib/index.ts:44`, the aggregate's `depthFirst`, the census's instability under a dead-import removal, the
  `contracts/types.ts` merge hotspot, the labs aliases as K2's follow-up, and the one pre-existing unused parameter
  left alone).
- Filled `tasks.md` (every item checked) and `changelog.md`.
- `docmgr doctor --ticket IRWB-097-B`: first run had 3 findings — the topic `cleanup` is not in the ticket
  vocabulary (fixed: the four documents now say `framework`), and the two generated census reports in `various/`
  have no frontmatter. The last two are the same finding IRWB-093's own `various/03-census-report.md` produces, so
  they are the established shape of generated evidence in `various/`, not a defect of this ticket.

### Why

- The brief asks for a report in the ticket; the coordinator merges four lanes and needs the list of touched files and
  of changed tests without reading the diffs.

### What worked

- Everything in the report was re-run on the last code commit before it was written, so its numbers are that commit's.

### What didn't work

- `docmgr doctor` reads every `.md` under the ticket, including generated evidence, so `various/` reports always show
  as invalid frontmatter. Nothing to fix; noted rather than papered over with fake frontmatter on a generated file.

### What I learned

- The ticket vocabulary is checked per document: adding a topic the vocabulary does not have is a doctor finding, and
  the build's own topics (`compiler`, `ir`, `framework`, `typescript`) cover this lane's subject.

### What warrants a second pair of eyes

- The report's §3, "what I left out, and what I think is wrong or missing in the brief": those seven notes are the
  lane's honest edges, and a reviewer may disagree with the disposition of any of them.

### Code review instructions

- Read `reference/02-report.md` §1 (acceptance) and §2.4 (the four changed tests) against the diff; then run the three
  evidence scripts and the baselines check once yourself.
