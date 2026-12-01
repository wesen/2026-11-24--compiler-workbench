---
Title: Diary
Ticket: IRWB-127
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Chronological implementation diary of lane 7C-1 (the Tix lowering takes a schedule plan): the scheduling-cost measurement behind decision T7-10, the interface, the tests, and the acceptance runs.'
LastUpdated: 2026-12-01T06:16:56.963668-05:00
WhatFor: 'Reviewing how lane 7C-1 was built and what it measured.'
WhenToUse: 'Before changing the Tix lowering parameters or the schedule memo; when reviewing IRWB-127.'
---

# Diary

IRWB-127, lane 7C-1 (round 7, wave 1): the Tix lowering takes a schedule plan. One step per significant action,
more often than I commit.

## Step 1: the ticket, the reading, the baselines, and the scheduling-cost measurement that settles T7-10

### Prompt Context
> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages
> on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated
> cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small
> steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`,
> design doc `design-doc/01-...md`; this round is ticket IRWB-122 (T7)). Your step is one of them.
>
> Your ticket is IRWB-127. This is a **domain lane with a byte-identity acceptance**, in one session of up to three
> hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** […] is T7's intern
> guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework):
> read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8
> (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no
> per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, […] step 2);
> its probes are in […] `scripts/` (run the CPU ones if useful; do not edit them). Keep a **detailed diary** in your
> ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a
> failure and its fix, a measurement, a commit), more often than you commit. […] Write a short design note before you
> change code, and end with a report in the ticket. **Write your design note before you change code** and commit it
> first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`).
> **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the
> exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run
> `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for
> you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets […]
> **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane 7C-1, the lowering takes a schedule plan (T7 guide sections 6.10, 7.4; finding 1; decision T7-10)
> […] Add `CudaLoweringParams.schedule?: SchedulePlan` (`src/tensor/cuda-contract.ts`) and `LoweringOptions.schedule`
> (`src/tensor/index.ts`), with `SchedulePlan` as 6.10 defines it (the fusion choice: the rule, unfused, or a given
> `FusionChoice`; loops: the rule or none; warps: the rule or none; split widths per statement where 6.10 says).
> `lowerTix` builds the schedule from the plan when one is given and calls `scheduleFunction` exactly as today when
> none is (finding 1: today `fuse: false` also turns tiling off, `strategy.ts:285`; with a plan the two are
> independent). An ineligible `FusionChoice` is an `ineligible` outcome with `fusionEligible`'s reason, not a throw.
> `split-lowering.ts` passes its plan the same way. Measure scheduling time per corpus function (a script in your
> ticket's `scripts/`): under 1 ms, delete the schedule memo (`strategy.ts:268`); otherwise key it by
> `canonical([fn, plan])` (decision T7-10). The lowering's version stays `'5'` (no plan is today's behaviour). Tests
> `tests/tensor/schedule-plan.test.mjs` as 7.4 lists […] Acceptance (all of these, checked on your last commit) […]
> Final message: the ticket and report paths; what you changed, file by file, in one line each; the acceptance
> results […] the last commit hash.

### What I did
- Created the ticket: `docmgr ticket create --ticket IRWB-127 --title "Lane 7C-1: the lowering takes a schedule plan" --topics compiler,tensor,autotuning`; then `docmgr doc add` for the design note (`design-doc/01-...`) and this diary (`reference/01-diary.md`).
- Read the T7 guide in full for the parts the brief names: §1–3 (T7's purpose, Tix end to end, the framework concepts), §6 (the design; 6.10 for the autotuner's `SchedulePlan`, 6.11 for the API in one place), §7 (lanes and ownership, 7.4 for this lane, 7.10 for the decisions) and §8 (the 18 findings), plus the coordinator's diary step 2 for the reconciled interface. Read the code the lane touches end to end: `src/tensor/strategy.ts`, `cuda-contract.ts`, `index.ts`, `split-lowering.ts`, the `fusePass`/`loopsPass`/`warpPass` decisions in `schedule.ts`, `fusion.ts`'s `fusionEligible`/`unfusedChoice`, and the existing tests that pin them (`lowering.test.mjs`, `plans.test.mjs`, `schedule.test.mjs`).
- **Recorded the before-numbers** the acceptance asks for: `node --test tests/framework/c0-laws.test.mjs` prints `framework declarations: 369` and `public barrel names: 192`; `src/query` is 322 lines (`ir.ts` 224, `model.ts` 98); `src/framework/index.ts` is 304 lines. (This lane adds no framework name, so these must not move.)
- **The baselines, before the change** (after `npm run build`): `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` → `no differences from …/various/baselines/main.json`, `timing: inline on attention 0.562 -> 0.651 ms per application`, 58 s wall.
- **Probe 01** (`scripts/01-schedule-cost.mjs`, output `scripts/01-schedule-cost.out.txt`): per corpus program (r0 and after `inline` + `split-sum`), per function, per strategy, the cost of one schedule with no memo (the three phases applied with `applyTransformationSync`), of a memo hit, and of the emission.
- Wrote the design note (design-doc/01), before any `src/` change.

### Why
- The lane's whole point is finding 1 (the lowering cannot be given a schedule) and it must not move a byte of today's output, so the first thing worth knowing was whether the oracle agrees today. It does.
- T7-10 is a measurement decision: "delete the memo if scheduling is under 1 ms per corpus function". Measuring it before designing keeps the design note honest about which branch it takes.

### What worked
- The baselines check runs on the CPU side in under a minute, so it is cheap to run before and after.
- Probe 01 needed no `src/` change: `initialSchedule` + `applyTransformationSync(fusePass, …)` + `loopsPass` + `warpPass` is exactly what the plan path will do, so it measures the thing I am about to build.

### What didn't work
- The probe's first relative imports were wrong (`'../../../dist/framework/index.js'` from `ttmp/2026/12/01/IRWB-127--*/scripts/`): `ERR_MODULE_NOT_FOUND … /ttmp/2026/12/dist/framework/index.js`, then `/ttmp/dist/framework/index.js`. The ticket's `scripts/` is six levels below the repo root, so it is `'../../../../../../dist/…'`. Fixed with `sed`.
- The second and third runs of probe 01 came out much slower than the first (median 12.1 ms and 9.2 ms against 2.4 ms): other agents share this machine. I made the probe take three rounds per lowering and report the least loaded one; the outliers were then per-lowering, not per-run.

### What I learned
- **The numbers (T7-10).** One schedule of a corpus function without the memo costs 0.47–12.1 ms (median 2.43 ms over 24 lowerings; the quiet run), and a memo hit costs 0.01–0.05 ms. Even the cheapest corpus function is 0.47 ms, so the guide's "under 1 ms ⇒ delete the memo" branch is **not** taken: the memo stays and gains the plan in its key.
- `Scheduled.results` is what `lowerTix` composes its correspondence from, so a plan-built schedule must return the same three-field shape the interpreter returns, or the correspondence changes.
- `lowerTix`'s `prepare` cannot report `ineligible`; only the transformation's `eligible` phase can. So the plan's `FusionChoice` has to be checked there, with `fusionEligible`, to satisfy "an `ineligible` outcome, not a throw".
- `fuse: false` today skips the whole plan (`strategy.ts:285`) — that is why "fusion off" is stage 2 rather than "unfused, still tiled".

### What was tricky
- Distinguishing "the plan is absent" (today's call, byte for byte, memo key unchanged in meaning) from "the plan is present with default fields" (the same schedule, built by the other path). Both must print the same source; only the first must keep the plan interpreter's `execution` record, which `plans.test.mjs:161-214` reads.
- Choosing what `warps` defaults to. Today the non-split strategy runs no warp pass at all, so the default has to be `'none'` there and `'rule'` for the split strategy, or `{fusion:'rule', loops:'rule'}` would stop being today's schedule for a program whose split reductions are in one-statement kernels.

### What warrants a second pair of eyes
- That `fuse` being ignored when a plan is given is the right reading of "with a plan the two are independent" (design note, "Decisions").
- The memo key: `canonical(['plan', fn, split, plan])` for a planned schedule, `canonical(['rule', fn, fuse, split])` for today's. Equal plans with different key order must be one entry; two plans that differ only in `reasons` (which no pass reads, only `fusionEligible`'s input shape carries) get two entries — wasteful but correct.

### Code review instructions
- Start with `design-doc/01-lane-7c-1-design-the-lowering-takes-a-schedule-plan.md`: the interface, the decisions with their alternatives, and the input domain.
- Then `scripts/01-schedule-cost.mjs` and its `.out.txt`: the 24 lowerings and the summary lines are what T7-10 rests on.
- Nothing under `src/` has changed yet in this step.

## Step 2: the plan and the lowering's parameter, in code

Commit `2f11d32` (with step 3's tests in the same commit).

### What I did
- `src/tensor/strategy.ts`: `SchedulePlan` (`fusion?: FusionChoice | 'rule' | 'unfused'`, `loops?: 'rule' | 'none'`, `warps?: 'rule' | 'none'`, `split?: boolean`), `scheduleWithPlan(fn, plan, { split })`, and `plannedSchedule(initial, fn, plan, split)` — the three decision phases applied directly with `applyTransformationSync` (`fusePass`, `loopsPass`, `warpPass`), collecting the `TransformationResult`s that `lowerTix` composes its correspondence from. `scheduleWith` takes the optional plan; its memo key became `canonical(['plan', [fn, plan.split ?? split, plan]])` for a planned schedule and `canonical(['rule', [fn, fuse, split]])` for today's. `Scheduled.execution`'s comment now says when it is absent.
- `src/tensor/cuda-contract.ts`: `CudaLoweringParams.schedule?: SchedulePlan` (and `fuse`'s comment says it is not consulted with a plan), `lowerTix` chooses `scheduleWithPlan` or today's `scheduleFunction`/`scheduleSplitFunction`, `tensor.lower-cuda` gains an `eligible` that runs `fusionEligible` on a given `FusionChoice`, `verify` passes `schedule` through to the application's params, and `SchedulePlan` is re-exported.
- `src/tensor/index.ts`: `LoweringOptions.schedule`, threaded through `lowerTixCuda` and `checkLowering`; `LoweringOptions` is now the parameter type of the split strategy as well.
- `src/tensor/split-lowering.ts`: `lowerSplitCuda`, `checkSplitLowering` and `runSplitCuda` take `LoweringOptions`/`CudaRunOptions`, so a plan reaches the split lowering the same way.
- The lowering's `version` stays `'5'`: no record of an existing application changes.

### Why
- Direct phase application (not the plan interpreter with literal arguments) because the plan language's `apply` takes *bound* names, not values: a literal-value argument would be a new planner feature for one caller, and 7C-2 deletes both mechanisms anyway. 15 lines, same checks, same order, same initial schedule.
- `eligible` rather than catching a refusal in `prepare`: a `prepare` throw is a fault, and the brief wants an `ineligible` outcome carrying `fusionEligible`'s reason. `prepare` cannot return an outcome; `eligible` can produce one.

### What worked
- `npm run check` clean on the first build; `npx prettier --write` on `strategy.ts` and `split-lowering.ts` (the other two files were already formatted).
- The byte-identity test passed on the first run for `{ fusion: 'rule', loops: 'rule' }`, stage 2 and the split strategy's plan on all 12 corpus functions, r0 and after `inline` + `split-sum`.

### What didn't work
- First attempt imported nothing for `canonical`, `Transformation` and used `Needs` in the helper's signature; `Transformation<Schedule, Needs, P>` does not accept a decision (`decision` returns `Transformation<S, {}, P>`). Fixed to `Transformation<Schedule, {}, P>` and a local `phase` helper (the name `apply` would shadow the plan builder imported from the framework).
- First memo-key draft used `plan.split ?? split` twice and `JSON.stringify`; changed to `canonical` so a plan written with its keys in another order is one entry (a test asserts it).
- I built with `npm run check` before `npm run build`, and a test run then imported the *old* `dist/`; the plan tests failed with "`schedule` is not a function of the lowering". Fixed by `npm run build` before testing. Worth remembering: tests read `dist/`, not `src/`.

### What I learned
- `fusePass`'s `eligible` also refuses a schedule that already has a contraction kernel; on the initial schedule there are none, so `fusionEligible` is exactly the condition the lowering's `eligible` needs — and if the two ever diverged, `applyTransformationSync` inside `prepare` would throw a fault, which the plan path must not do.
- `chooseLoops` reads the *fused* schedule's value (`current.value`), as the interpreter's second `require` does; the order of the phases matters for that, not for anything else.

### What was tricky
- The lambda in `plannedSchedule` returns the first `TransformationResult` even when a phase changed nothing (`changed: false`), and `lowerTix` filters those out of the correspondence chain — so an extra no-op phase (a warp plan with no kernels) cannot change the unit.
- `{ fusion: 'unfused', loops: 'none' }` must be the *initial* schedule's revision, not a re-derived one, or the `diff`/correspondence parents would differ from stage 2's. It is: the fusion pass with `unfusedChoice` on the initial schedule yields an unchanged result, and the `initial` artifact is returned as `schedule`.

### What warrants a second pair of eyes
- `plannedSchedule` applying passes with `applyTransformationSync` and no `origin`/`store`: the schedule chain is not published anywhere today either (the interpreter path also runs without a store), but a reviewer should confirm nothing expected a `StrategyExecution` for a planned schedule.
- The memo now has two key shapes in one map. `canonical(['rule', …])` vs `canonical(['plan', …])` cannot collide, since the first element is a different string.

### Code review instructions
- `git show 2f11d32 -- src/tensor/strategy.ts`: `SchedulePlan`, `scheduleWithPlan`, `plannedSchedule`, the memo key.
- `git show 2f11d32 -- src/tensor/cuda-contract.ts`: the `eligible`, `lowerTix`'s choice, `verify`'s params.
- `git show 2f11d32 -- src/tensor/index.ts src/tensor/split-lowering.ts`: the parameter threading.

## Step 3: the tests, and the two claims my first draft got wrong

### What I did
- Wrote `tests/tensor/schedule-plan.test.mjs`, seven tests (listed in the report). Byte comparisons go through `sameBytes`/`otherBytes`, which report SHA-256 prefixes instead of printing a whole CUDA unit into an assertion message.

### What didn't work
- **Draft 1** asserted, for every corpus program, `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` == today's `cudaSource`. It failed on `matmul optimized` (after `split-sum`) with the source differing in the reduction's kernel: today's plain strategy printed
  `for (I i2 = 0; i2 < end_i2; ++i2)` and the plan printed `base_i2 += 32` with `__shfl_sync` — warp lanes. Cause: `split-sum` regroups a sum into `blocks`/`tail` extents, `isSplitReduce` matches exactly that, and `chooseWarps` therefore names the kernel; today's `schedulePlan` has no warp node at all. So `warps: 'rule'` is *not* a no-op for a program after `split-sum`.
- **Draft 2** asserted `{ fusion: 'unfused', loops: 'rule' }` differs from stage 2 for every corpus program. It failed on `layernorm` and `softmax`: they have no tileable contraction (row reductions, not products of two loads), so unfused-and-tiled *is* stage 2. The test now asserts the equality there and the difference where a contraction exists.
- **Draft 3** asserted `scheduleWithPlan(f, { fusion: 'rule', loops: 'rule' })` equals `scheduleFunction(f, true)` for after-`split-sum` programs; it failed for the warp reason again. It now asserts it for every program (it does hold there, since `warps` is left out) and asserts the `warps: 'none'` spelling too.
- A `SyntaxError: Identifier 'tiled' has already been declared` in my own edit (a `const tiled` inside the test's outer scope and a new one inside the loop); renamed to `splitTiled`.

### Why this shape
- The brief's sentence ("`{ fusion: 'rule', loops: 'rule', warps: 'rule' }` gives today's source byte for byte, for every corpus program") is true of the corpus as written, and false of the same programs after an `inline` + `split-sum` pass, for the reason above. Rather than change `warps`'s meaning to make the sentence true everywhere (which would remove the only way to ask for lanes on a split program without also changing tiling), I test both facts and name the difference in the test and the report. What a reviewer should decide: whether the plain strategy should run the warp decision at all.

### What I learned
- `split-sum` is not "a pass that changes the schedule": it changes the *program* into one whose reductions are split ones, and the warp decision — which today only the split strategy runs — then applies. That is a second, cheaper example of finding 1 (a knob the plain path cannot reach).
- `warpPass` with an empty `kernels` list is a no-op *result* (`changed: false`), which is why `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` is byte-identical on r0 programs: the phase runs and changes nothing.

### What was tricky
- The memo makes tests order-dependent: `scheduleWithPlan(f, { fusion: 'unfused', loops: 'rule', split: true })` and `scheduleWithPlan(f, { …same… }, { split: true })` are the same key, so an assertion that "without `split` nothing is tiled" has to pass a plan *without* `split` and no `split` option, not the same plan with the option — my first version measured the cached split schedule.

### What warrants a second pair of eyes
- The three-way restriction of the byte-identity claims (all corpus programs for the plan that names today's decisions; r0-only for the brief's literal plan). Is the split-sum case worth a follow-up ticket (a plain lowering with lanes), or is `split: true` the right answer for such a program?

### Code review instructions
- `tests/tensor/schedule-plan.test.mjs`: the header comment says which claim each test pins; the two `otherBytes` assertions are the deviations, and each has the reason in a comment above it.
- `tests/tensor/cuda-outcome.test.mjs`: its header comment said "`ineligible` is unreachable: the lowering declares no `requires` or `eligible`", which this lane makes false (the lowering now has an `eligible` for a plan's fusion grouping). I changed only that sentence; its assertions are untouched, and `schedule-plan.test.mjs` covers the `ineligible` outcome.

## Step 4: the acceptance runs — numbers, baselines, suites

### What I did
- Rebuilt (`npm run build`), then ran the acceptance in the brief's order and recorded every count.
- **The numbers the acceptance asks for, before → after:** `node --test tests/framework/c0-laws.test.mjs` prints `framework declarations: 369` and `public barrel names: 192` — **unchanged** (this lane adds no framework name; `git diff 152ecf5 HEAD --stat -- src/framework src/query` is empty). `src/query` is **322 lines** (`ir.ts` 224, `model.ts` 98) — unchanged. `src/framework/index.ts` is 304 lines — unchanged. The two framework files `format:check` warns about (`src/framework/core/data.ts`, `src/framework/ir/store.ts`) and `src/typed/candela-render.ts` are not mine and not modified.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` after `npm run build` → `no differences from …/various/baselines/main.json` (before the change, after step 2's commit, and at the end; three runs, 58–75 s each). The oracle records `cudaSource` with no plan, so this lane cannot move it — the check confirms it did not.
- **The suites** (non-GPU, one invocation per directory, Node 24, files not directories):

| Suite | Tests | Pass | Skip |
|---|---:|---:|---:|
| `tests/tensor/*.test.mjs` (no `*-gpu`) | 117 | 117 | 0 |
| `tests/framework/*.test.mjs` | 291 | 291 | 0 |
| `tests/typed/*.test.mjs` | 276 | 274 | 2 (Candela, `IRWB_CANDELA=1`) |
| `tests/workbench/*.test.mjs` | 36 | 35 | 1 (env-gated) |
| `tests/stdlib/*.test.mjs` | 93 | 93 | 0 |
| `tests/labs/*.test.mjs` | 73 | 73 | 0 |
| `tests/query/*.test.mjs` | 3 | 3 | 0 |

- `npm run check` (tsc) clean; `npx prettier --check` clean on the four files I changed.
- `node tools/build-site.mjs` not run: nothing under `src/framework/`, `src/stdlib/` or `src/workbench/` changed.

### What worked
- The tensor suite's existing tests all pass unchanged, including `lowering.test.mjs`'s memo test ("schedule memo retains pass results and separates changed functions and fusion choices", `:236-250`): the memo's key format changed but its behaviour — same function and choices give the same object, a renamed function or another fusion choice does not — did not, so the test needed no edit.
- `plans.test.mjs` (which reads `Scheduled.execution` from the interpreter path) passes unchanged: the plan path leaves `execution` absent and nothing asserts on it.

### What didn't work
- Nothing in the acceptance failed. The one test file I touched for a *comment* is `tests/tensor/cuda-outcome.test.mjs`, whose header said `ineligible` was unreachable for the lowering; it is reachable now (step 2's `eligible`), so the sentence changed and the test's assertions did not.

### What I learned
- The GPU tests are 31 files at this revision and none of them may be run here; the coordinator runs them at merge. Nothing in this lane changes a default unit, so their risk is the same as the baselines' (none by construction) — but `schedule-gpu.test.mjs`, `split-k-gpu.test.mjs`, `fusion-gpu.test.mjs` and `terms-gpu.test.mjs` all lower with no plan, i.e. through the path this lane only touched by moving the memo key.
- The timing line the baselines script prints (`inline on attention 0.562 -> 0.869 ms`) varies with the machine's load, not with anything in this lane.

### What was tricky
- Running one directory per `node --test` invocation: a bare directory would have globbed the `*-gpu.test.mjs` files in, which this lane must not run.

### What warrants a second pair of eyes
- The skipped tests: `tests/typed` skips two Candela tests by environment variable (pre-existing), `tests/workbench` skips one. Neither is mine; a reviewer should confirm they were already skipped before this lane (they are gated on `IRWB_CANDELA=1` / an environment flag, and no env var was set here).

### Code review instructions
- Re-run the four commands: `npm run build`; `node --test tests/tensor/schedule-plan.test.mjs`; the baselines `check`; `npm run check`.
- The report is `reference/02-report-lane-7c-1.md`; this diary's steps 2–3 say what changed and which two claims the tests had to correct.

## Step 5: a tidy-up commit, re-verified

`export type { SchedulePlan } from './strategy.js'` had landed *between* the import lines of `src/tensor/cuda-contract.ts`
when I added the re-export; moved it below the imports with its doc comment (commit `8907cc0`). Re-verified after it:
`npm run check` clean, `npx prettier --check src/tensor/cuda-contract.ts` clean, `node --test` on
`schedule-plan`, `lowering` and `cuda-outcome` (15 tests, 15 pass), and the baselines `check` again → `no differences`.
Nothing else changed; the working tree is clean and `8907cc0` is the last commit.
