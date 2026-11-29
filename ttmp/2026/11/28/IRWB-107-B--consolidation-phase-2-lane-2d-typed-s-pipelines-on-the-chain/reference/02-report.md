---
Title: 'Report: Typed\'s pipelines on the chain'
Ticket: IRWB-107-B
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
      Note: RunContext.onStep
    - Path: repo://src/typed/project.ts
      Note: pipelineTerm and runPipeline
    - Path: repo://src/typed/program.ts
      Note: Program.pipeline and recordApplied
    - Path: repo://src/typed/sccp.ts
      Note: runPasses delegation
    - Path: repo://src/workbench/programs.ts
      Note: the workbench pipeline method
ExternalSources: []
Summary: "Typed's four pipeline loops are one chain run: pipelineTerm (tolerate rejected/undecided gate refusals, refuse everything else) plus RunContext.onStep; runPipeline, Program.pipeline, runPasses and the workbench's method keep their signatures and step records; typed/strategy.ts and the four lyingAboutPreservation copies are deleted; baselines no differences on every move; the lane's counted lines are -6 (42,358 -> 42,352), far short of the guide's estimate."
LastUpdated: 2026-11-29T23:40:00-05:00
WhatFor: "Reviewing lane 2D and merging phase 2."
WhenToUse: "When reviewing the four loops' replacement, or when a later lane builds on pipelineTerm or onStep."
---

# Report: Typed's pipelines on the chain

Base `717f183` (wave 1 merged). Design note: `design-doc/01-lane-2d-design.md` (committed first, `f957d60`);
diary: `reference/01-diary.md`. One commit per loop move, each with the baselines check in its message, in the
brief's order.

## What changed, file by file

| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` | `RunContext.onStep(report, ms)`: called once per step in `check()`, in term order in both modes, with the step's report (the certificate's own object) and its time (prepare plus discharge); `prepareMs` recorded around `prepareApplication`. The one framework addition; no new export. |
| `src/typed/project.ts` | `pipelineTerm(names, { contract, resolve })`: `seq` of `attemptStep(step(pass, { also: [contract] }), { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })`. `runPipeline` keeps its signature and `PipelineStep`s, runs the chain on `options.start ?? origin` with `{ manager, origin, onStep }`, and throws `outcome.error` when the run has no result; its loop and its `lyingAboutPreservation` copy are gone. |
| `src/typed/program.ts` | `Program.pipeline` gains `check` (the workbench's `checkEach: false`) and `resolve` (`runPasses`' `passNamed`), resolves enabled names up front, and runs the chain on `this.head`; `onStep` records each step and pushes each revision through the new shared `recordApplied` — the same recording `applyWithOutcome` uses — with the meaning count from `gateTally` (the sampled `ensures` obligation's own evidence, finding 24), not the contract's execution record. The loop and its refusal test are gone. |
| `src/typed/sccp.ts` | `runPasses` is one call of `program.pipeline(list, { resolve: passNamed })`, mapping steps back to `{ pass }` / `{ pass, rejected }`; its loop and refusal test are gone; the host interface is `Program` (every caller passes one). |
| `src/typed/strategy.ts` | Deleted (decision 2D-1): 61 lines, no caller in `src/`; the workbench's plan form is its own (`workbench.ts:657`), tested in `tests/typed/strategies.test.mjs`. |
| `src/workbench/programs.ts` | The `pipeline` method always calls `s.pipeline(...)` with `{ count, check: checkEach, enabled }`; its own loop (for `checkEach: false` and switched-off steps) and its `lyingAboutPreservation` copy are gone. Pass names are still pre-validated by `passKey`, so both paths keep the workbench's `unknownPass` error. |
| `tests/typed/pipeline-chain.test.mjs` | New: one test per loop on its reachable refusals (details below). |
| `tests/framework/c2-chain.test.mjs` | Item 12 added: `onStep` once per step, in order, in both modes, reports identical to `certificate.steps`, non-negative `ms`, and firing on a step the run then refuses. |
| `tests/typed/passes.test.mjs` | P2.6 deleted with `typed/strategy.ts`. |
| `tests/typed/outcome-consumers.test.mjs`, `tests/workbench/outcome-consumers.test.mjs` | Header/comment updates only (which loop runs the pipeline); every assertion unchanged. |

## Acceptance results (all on the last commit)

- **The baselines** (`02-baselines.mjs check`, after `npm run build`): `no differences from
  .../various/baselines/main.json` after every one of the four moves and on the last commit. The census (read
  from `p.revisions` after `Program.pipeline`), the image hashes, byte sizes and instruction counts are
  unchanged: the chain calls the analysis manager exactly as the loops did, through the runner's own
  `prepareApplication`/`discharge` with the same options.
- **The suites** (every file, run one by one, none skipped for time): `tests/typed/*.test.mjs` 271 tests:
  269 pass, 0 fail, 2 skipped (pre-existing candela/f32-backend skips; no `*-gpu` file exists there);
  `tests/framework/*.test.mjs` 248 tests: 247 pass, 0 fail, 1 todo (the round's surface target, `c0-laws`);
  `tests/stdlib/*.test.mjs` 93 tests: 93 pass, 0 fail; `tests/tensor/*.test.mjs` except the 8 `*-gpu` files:
  103 tests, 103 pass, 0 fail; `tests/workbench/*.test.mjs` 35 tests: 34 pass, 0 fail, 1 skipped
  (pre-existing). No `*-gpu` file was run.
- **`npm run check`** (tsc) clean; **`node tools/build-site.mjs`** builds (`dist/site built … 149 source
  files`), run because `src/framework/` and `src/workbench/` changed.
- **My tests**: `tests/typed/pipeline-chain.test.mjs` 4/4; `c2-chain` item 12 (12/12 in the file).
- **The numbers**: exported names in `src/framework` **384 before, 384 after** (`onStep` is a field of an
  existing interface); lines of `src/framework` + `src/typed` + `src/tensor` **42,358 before, 42,352 after**
  (−6; −33 in `src/` overall, the workbench's −27 not being in the counted measure). The guide estimated this
  lane at −190 to −140: two of the four loops collapse into one-line delegations, and the step records'
  fidelity (the revision push, `ms`, `kinds`, the gate's decided share) is the code the loops' records did not
  have. Read this before accepting the phase's stop-and-review rule: at the last commit the phase total is
  42,352 against p2-base's 42,220 — still above it; lanes 2B (−220 to −160 estimated), 2C-2 and the cleanup
  are what must take it below, and this lane reports its shortfall honestly.

## Every changed test, with what and why

| Test | Change | Why |
|---|---|---|
| `tests/typed/passes.test.mjs` P2.6 | Deleted | Decision 2D-1: it tested `typed/strategy.ts`'s plan form, deleted with the module; the workbench's plan form is tested in `tests/typed/strategies.test.mjs`. |
| `tests/framework/c2-chain.test.mjs` | Item 12 added | The lane's `onStep` acceptance: called once per step in order with the report and its time, in both modes, including on a refused step. Existing items untouched. |
| `tests/typed/pipeline-chain.test.mjs` | New (4 tests) | The lane's per-loop refusal acceptance, on what each loop can reach (below). |
| `tests/typed/outcome-consumers.test.mjs` | Header only | The header said `pipeline` runs over `applyWithOutcome`; it is now the chain run. No assertion changed — the file is this lane's refusal oracle and passed unedited. |
| `tests/workbench/outcome-consumers.test.mjs` | Two comments only | The test that forces `enabled: {}` now exercises `Program.pipeline`'s own run; the assertion is unchanged. |

No assertion was weakened. The per-loop refusal coverage: a meaning **rejection** (`div-to-shift`) recorded
and skipped, pinned for all four loops by `outcome-consumers` (typed and workbench) and `pipeline-chain`; a
meaning **undecided** gate (a one-statement `limit`: no decided case) recorded and skipped by `runPipeline`
(`count: 0` throws — `Differential check needs a positive case count`); **ineligible** and a **false
preservation claim** thrown by `Program.pipeline` with today's `illegal` / `preserveViolated` (planted user
passes). The classes a frozen `PASSES` keeps out of `runPipeline` and `runPasses` are pinned at the framework
level by `c2-chain` items 1 and 10, and the workbench handle cannot prime its kernel's analysis manager, so a
preservation lie is unreachable through it (as before).

## Deliberate behaviour changes (all small, none pinned)

- `runPasses`'s rejected record carries the error's first line (`Program.pipeline`'s truncation) where it
  carried `message.slice(0, 300)`; the first line carries the disagreement count the slice was cut from.
- An unknown pass name in a pipeline now fails before any pass runs (the term resolves up front), where the
  loops failed when they reached it. In the workbench both paths still pre-validate names, so only
  `Program.pipeline` with a bad name in a list changes timing, not message.
- Per-step `ms` in `Program.pipeline`'s steps and revisions now measures the step's prepare + discharge
  (publication excluded); today it wrapped the whole `applyOutcome`. Nothing asserts or baselines `ms`.

## Left out, and why

- **Decision 2D-3 (a `Program` timeline certificate): not built** — it is not free: `revisions` is
  undoable/checkout-able, so a per-run `composeCertificate` would need invalidation on `undo`/`checkout`, and
  nothing reads it. One line here; a later lane can add it when something wants it.
- The workbench's `unknownPass` did-you-mean for a bad pass name inside the *unchecked* path is unchanged
  (pass names are pre-validated by `passKey`); the design note's worry about it was moot.
- `tools/audit-preservation.mjs`'s per-revision audit loop is not a pipeline (each application is a
  standalone audited apply) and stays.

## What was wrong in the brief

- "Create your ticket under `ttmp/2026/11/28/`" — docmgr's date template puts tickets under today's date
  (`2026/11/29`); I moved the ticket directory to `11/28` as the brief asks (docmgr finds it there).
- The guide's 2D sketch has `runPasses`'s host passing `applyWithOutcome` and `pipelineTerm` taking
  `{ contract, resolve }` with the contract optional — both as implemented; nothing else differed materially.
- The guide's line estimate for the lane (−190 to −140) was optimistic by an order of magnitude for the
  counted measure; see the numbers above.
