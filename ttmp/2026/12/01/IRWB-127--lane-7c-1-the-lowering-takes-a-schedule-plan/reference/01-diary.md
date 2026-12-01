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
