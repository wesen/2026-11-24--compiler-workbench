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

## Step 2. Commit the design before source edits

I recorded the numerical contract, its alternatives and the supported input domain. The design commit is `9eb3914`.

### Prompt Context

See Step 1.

### What I did

I checked the published null table against the guide and committed the ticket scaffolding and design with `git commit -m 'IRWB-125: Design measured comparison evidence'`.

### Why

Recording the intended rank and boundary conventions first makes it possible to review the implementation against a fixed design.

### What worked

The published tail table rounds the four-by-four U=0 entry to 0.014 and the five-by-five U=2 entry to 0.016, consistent with the guide's exact fractions.

### What didn't work

Sandboxed `git add "$t"` and `git commit -m 'IRWB-125: Design measured comparison evidence'` both returned `fatal: Unable to create '<repository>/.git/worktrees/r7-7a-sm-irwb-125/index.lock': Read-only file system`. Staging and committing succeeded under escalation.

### What I learned

The normal tail only needs evaluation at discrete candidate ranks. It can be inverted by an integer binary search with no numerical stopping tolerance.

### What was tricky

Confidence is the achieved two-sided coverage from the chosen rank, which can exceed the requested confidence with an exact discrete distribution.

### What warrants a second pair of eyes

Check the continuity correction's half-rank and the orientation of the two bounds.

### Code review instructions

Review the design note in `9eb3914` and Table I of Mann and Whitney (1947).

## Step 3. Implement the rank interval and the evidence producers

I added the four functions and the check sub-barrel entry. Both comparison functions emit existing framework evidence. The rank calculation is private to this module.

### Prompt Context

See Step 1.

### What I did

Implemented the memoized bigint recurrence, tie counts and variance, continuity-corrected normal rank, log-scale midpoint, and exact and sampled verdicts in `src/framework/check/compare.ts`. The TypeScript build also exercised bigint literals, the typed cache and relative module imports with the existing compiler settings.

### Why

A frequency for each rank makes the exact tail reproducible. Bigint preserves integer frequencies at the 30-by-30 boundary. Returning the original ratio at each selected endpoint avoids an extra log/exponential round trip at the decision boundary.

### What worked

`npm run build` passed. The functions are usable through `dist/framework/check/index.js`.

### What didn't work

The first `node tests/framework/c7-compare.test.mjs` run passed eight tests and flagged two fixture arithmetic errors. The Moses test got `1.5 !== 1.6`, and the normal test got `'0.9502' !== '0.9507'`. The sorted fixture has 6/4 at rank 3. For the normal fixture, the per-rank continuity correction yields z=1.9475778726318784 at rank 345, which is too small for 95% coverage. Rank 344 gives about 95.02% coverage. I corrected those expectations and kept the rank assertions.

### What I learned

Repeated pairwise ratios are possible even when the pooled timings are all distinct. The ties that select the normal approximation are repeated observation ranks.

### What was tricky

A cost ratio may overflow even when both inputs are finite. The midpoint uses the log shifts so intermediate ratio overflow does not create an indeterminate geometric mean.

### What warrants a second pair of eyes

Compare the shared-key point interval and exact strict comparison to the incumbent laws in T7 sections 6.3 and 6.4.

### Code review instructions

Review `uCounts`, `exactRank`, `normalRank` and `hodgesLehmann` in order, then review both evidence producers against `check/evidence.ts`. Run `npm run build` and the comparison test file.

## Step 4. Replay Probe 02 with the library

The 126 cells reproduce the original simulation's samples. The decision agrees to the original table's rounding precision away from the margin. The difference at exactly the margin is reproducible.

### Prompt Context

See Step 1.

### What I did

Wrote and ran `node "$t/scripts/01-separation.mjs" > "$t/scripts/01-separation.out.jsonl"`. The script uses the original seed, draw order, 2,000 trials per cell, measured pools, effect grid, 1% margin and 95% confidence. It reads the original MW column for context and recomputes the HL decision with the library.

### Why

Replaying the same draws distinguishes an implementation difference from Monte Carlo variation across independent simulations.

### What worked

The 105 cells away from effect 1% agreed within 0.05 percentage points (one trial at the displayed precision). At the 1% effect, the largest change was the 20-sample matmul cell, 3.5% to 6.0%. In that cell all 2,000 draws contained pooled ties and 100 interval lower bounds landed exactly on the margin. None of the three-sample cells held.

### What didn't work

The first run of `node "$t/scripts/01-separation.mjs"` failed with `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '<worktree>/ttmp/dist/framework/check/index.js'`. The relative import was one directory short. With six parent components it resolves to the build output. The replay also shows that the requested agreement within simulation error does not extend to the boundary cell.

### What I learned

Probe 02 uses an untied rank interval for HL throughout and an exclusive comparison of subtracted log costs with the log margin. The implementation uses the specified tied-sample approximation and compares the ratio inclusively. The agreement away from the margin confirms those convention differences are localized on this corpus.

### What was tricky

The old table rounds probabilities to three decimals. A delta of 0.0005 cannot distinguish an actual one-trial change from presentation rounding.

### What warrants a second pair of eyes

The tied and inclusive boundary is worth reviewing before setting a production policy for very noisy or heavily quantized costs. The reported trial frequencies apply to these resampled pools.

### Code review instructions

Build, rerun the CPU replay and inspect the entries where `effect` is 0.01 beside the recorded guide output. The old measurements and reference are read-only.

## Step 5. Review exactly representable boundaries

I reviewed the implementation at the point where the interval passes a cost into the verdict. The exact cost inequality now uses its multiplicative form.

### Prompt Context

See Step 1. The comparison implementation and first replay were committed in `6bffc17`.

### What I did

Changed the exact comparison to `a * (1 + margin) < b`, retained the original ratio when the two middle ratios coincide, and added a subnormal positive-cost fixture to the existing exact test.

### Why

Dividing the smallest positive cost by two underflows to zero and can incorrectly make a free option fail to beat it. Multiplying the candidate's cost preserves the distinction and tests the same strict inequality in real arithmetic. Returning a repeated middle ratio protects degenerate intervals from log round trips.

### What worked

The review identified two local arithmetic boundaries that do not require another comparison path.

### What didn't work

The initial division implementation gives `Number.MIN_VALUE / 2 === 0`, so its comparison for a zero candidate against that baseline at margin one was false. The test now pins the corrected result.

### What I learned

Even a deterministic cost can be zero or a tiny positive value. The uncertainty of the model is expressed in the premise rather than by widening its numeric interval.

### What was tricky

For positive sample costs, a raw ratio can overflow or underflow. Keeping log shifts alongside ratios preserves the midpoint across those cases while the returned endpoint uses the direct ratio.

### What warrants a second pair of eyes

Review whether the first exact-cost caller supplies a premise that names its model and version.

### Code review instructions

Read the final expressions in `compareExact` and `hodgesLehmann` and the last framework test.

## Step 6. Validate the CPU suites, census and site build

The comparison, the framework's API checks and every requested CPU suite passed. The final compiled comparator also reproduced the power artifact byte for byte.

### Prompt Context

See Step 1.

### What I did

Ran `npm run build`, `npm run check`, the focused comparison, census and API tests, and all seven requested CPU groups. For Tensor I first enumerated the glob `tests/tensor/*.test.mjs~*-gpu.test.mjs` with zsh extended globbing and verified 19 files and zero GPU test files. I also ran `node tools/build-site.mjs` and checked Prettier.

### Why

The new functions are framework library code. The CPU suites and site build check that they compile in the same framework and browser packaging used by existing domains.

### What worked

The suites reported 889 passes, zero failures and three existing skips. The framework census reported 374 declarations and 192 public names. The site build reported 50 projects, 17 chapters and 151 source files. The focused comparison, census and API run passed all 26 tests.

### What didn't work

No suite, build, or format check failed in this validation step.

### What I learned

The new declarations are the four functions and their structural sample input type. The public API count follows the explicit main barrel and excludes the check sub-barrel.

### What was tricky

The TypeScript build is required before the Node tests, which import emitted JavaScript. Shell exclusion was verified independently before relying on it for the GPU boundary.

### What warrants a second pair of eyes

The API histogram distinguishes sub-barrel and main-barrel names. The comparison tests currently establish the sub-barrel contract.

### Code review instructions

Run `node --test tests/framework/c0-laws.test.mjs tests/framework/c7-compare.test.mjs tests/framework/public-api.test.mjs` after building. Compare the per-suite results in the report.

## Step 7. Check corpus baselines and finish the handoff

The oracle found no differences. The main barrel is the sole unfinished implementation item because its required importer sits outside the authorized file scope.

### Prompt Context

See Step 1. I asked whether one domain test could be added to satisfy the importer rule while leaving the framework test in the requested location.

### What I did

Confirmed tmux 3.4 with `tmux -V`, ran the read-only baseline check in the dedicated `irwb-125-baselines` session, and retrieved the exit status and output. I added the inclusive sampled margin assertion to the existing margin test and reran the framework suite. The report records source lines, suite counts, all test cases, and the replay's boundary effect.

### Why

The corpus check catches any changes to code generation or edit correspondence even if a test does not pin that output. A direct test for the inclusive boundary separately checks the convention found in the replay.

### What worked

The baseline process exited 0 and printed `no differences from …/various/baselines/main.json`. The process finished and the dedicated tmux session closed.

### What didn't work

In the initial session-status command, `tmux has-session -t =irwb-125-baselines` triggered `zsh:2: irwb-125-baselines not found` because an unquoted leading equals sign invokes command-path expansion. The baseline had already started. Quoting the target allowed inspection. `tmux capture-pane -pt '=irwb-125-baselines' -S -3` returned `can't find pane: =irwb-125-baselines`. Listing panes by session and reading the captured output file supplied its status without restarting the process. The first format check after the final test assertion reported `[warn] Code style issues found in the above file. Run Prettier with --write to fix.` Formatting the test resolved it.

### What I learned

The recorded baseline tests default Typed and Tix behavior. It reported the attention timing separately from its comparison.

### What was tricky

The requested public surface and the allowed files conflict with the current importer census. A check sub-barrel export serves the framework consumer and preserves the suite while the recognized importer is pending.

### What warrants a second pair of eyes

Decide whether to publish with a small domain test or with the first production consumers. The main barrel needs an actual importer recognized by the unchanged API census.

### Code review instructions

Read the acceptance report, run the focused framework test and API census after building, and confirm the baseline command uses `check`. The baseline artifacts in IRWB-039 and the source pools in IRWB-122 were read in place.
