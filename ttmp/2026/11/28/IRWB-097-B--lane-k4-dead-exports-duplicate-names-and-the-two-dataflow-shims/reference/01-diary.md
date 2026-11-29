---
Title: Diary
Ticket: IRWB-097-B
Status: active
Topics:
    - compiler
    - ir
    - cleanup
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
