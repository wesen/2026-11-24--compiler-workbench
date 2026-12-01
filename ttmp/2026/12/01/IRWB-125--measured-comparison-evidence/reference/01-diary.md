---
Title: Diary
Ticket: IRWB-125
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:11:24.283911905-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Read the brief and establish the pre-change census

I read the T7 guide, including the comparison design and wave ownership, and the coordinator's reconciliation with Q1. The comparison should produce evidence for a numeric cost choice, independently of a chain or any compiler domain.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-122 (T7)). Your step is one of them.
>
> Your ticket is IRWB-125. This is a **framework library lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md` is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/` (run the CPU ones if useful; do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane 7A, the measured comparison (T7 guide sections 6.4, 6.11, 7.2)
> **Round 7, wave 1** runs six lanes at once (T7: 7A, 7M, 7C-1; Q1: Q-FW, Q-A, Q-B); they share only `src/framework/index.ts`, where each lane adds exactly the names it exports or imports, one per line (the public-API test requires every barrel name to be imported somewhere outside the framework, or used by a domain test, so add a name only together with its first importer or its test, and say which). Create `src/framework/check/compare.ts`: `compareSampled`, `compareExact`, `hodgesLehmann` (the speedup estimate with Moses' interval), `mannWhitneyCounts`, the exact Mann–Whitney null distribution for up to 30 samples per side (the recursion of 7.2; probe 02's `uCounts` is a reference) and the normal approximation with tie correction above; results as framework `Evidence` (`claim`, `verdict`, strength `sampled` for a sampled comparison, `proved` with the cost model as premise for an exact one, `counts`, `detail` with the estimate, interval, margin and confidence). Export through `src/framework/check/index.ts` and the barrel. Tests `tests/framework/c7-compare.test.mjs` as listed in 7.2 (published table values; Moses' k; `compareSampled(x, x)` fails with speedup [1, 1]; a 20 % shift holds; a 1 % shift under a 2 % margin fails; interleaved samples unknown; ties; `compareExact`). Rerun probe 02's power table against your function in a script in your ticket's `scripts/` and report the comparison.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** `tests/framework/c7-compare.test.mjs`.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. A new module with no caller cannot change them; run the check once at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/check/compare.ts` (new), `src/framework/check/index.ts`, `src/framework/index.ts` (your names), `tests/framework/c7-compare.test.mjs` (new). Nothing else.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-125:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

### What I did

- Opened IRWB-125 and created its design note, diary and acceptance report with docmgr.
- Established the baseline census using Node 24.18.0, `npm ci`, `npm run build` and `node --test tests/framework/c0-laws.test.mjs`.

### Why

The declaration and line counts must come from the base before any source edits.

### What worked

The build succeeded and all 12 census tests passed. The census printed 369 framework declarations and 192 public barrel names. `src/query` had 322 lines, the check barrel 3 lines and the framework barrel 304 lines.

### What didn't work

The initial sandboxed `npm ci` failed in esbuild postinstall with `Error: spawnSync <worktree>/node_modules/esbuild/bin/esbuild EPERM`. Escalated `npm ci` installed the six locked packages. Sandboxed `node --test tests/framework/c0-laws.test.mjs` emitted a file-level `ERR_TEST_FAILURE` without the underlying child diagnostic. The escalated command passed after the build.

### What I learned

`public-api.test.mjs` excludes `tests/framework/` from its importer census. It includes `tests/labs/` and other domain tests. The requested file list and the requested simultaneous barrel publication conflict against that census.

### What was tricky

The guide describes strict pair wins and also calls that number U. With ties the mid-rank statistic is wins plus half the ties. The separate pair counts preserve both quantities.

### What warrants a second pair of eyes

The cross-lane barrel policy and the exact-cost convention at zero should be reviewed with the first chain caller.

### Code review instructions

Read the design note, T7 sections 6.4 and 7.2, and the existing importer census. Run the baseline census command above to reproduce the starting numbers.
