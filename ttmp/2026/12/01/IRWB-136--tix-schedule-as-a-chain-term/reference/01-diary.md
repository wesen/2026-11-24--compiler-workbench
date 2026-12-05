---
Title: Diary
Ticket: IRWB-136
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
Summary: ""
LastUpdated: 2026-12-01T08:59:11.440544923-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Trace the existing rules and decide which phases belong in the term

The T7 guide and the 7C-1, 7B and 7B-P reports establish two distinct warp defaults. I designed a term that omits the warp phase under the plain rule, while continuing to accept an explicit plan that enables warp lanes independently.

### Prompt Context

~~~text
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-122 (T7)). Your step is one of them.

Your ticket is IRWB-136. This is a **domain refactor lane with a byte-identity acceptance**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md` is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/` (run the CPU ones if useful; do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.

## Your task: lane 7C-2, Tix's schedule as a chain term (T7 guide sections 6.6, 6.7, 7.7; decision T7-6 (b); finding 15)
**`choose` and `bind` are merged and reviewed:** lane 7B (IRWB-131-B, chosen by a blind review, `ttmp/2026/12/01/IRWB-122--*/scripts/review-7b/90-review.md`) and its port 7B-P (IRWB-134): `choose(id, alternatives | proposer, cost, options?)`, `bind(decider, t)`, `ChoiceRecord` in `Certificate.choices`, `decide`/`rank` in `strategy/choose.ts`; a sampled `choose` runs under `run`, and under `runSync` only with `pending`. 7A's `compareSampled` and 7M's `sampledCost`, `memoryStore` and `fileStore` (`src/framework/node.ts`, Node-only) are in the framework; 7C-1 gave the lowering `CudaLoweringParams.schedule` (read its report: `{fusion, loops, warps: 'rule'}` equals today's source as written, not after `inline` + `split-sum`, where `warps: 'rule'` adds lanes today's plain strategy never asks for). Read the reports of IRWB-131-B, IRWB-134 and IRWB-127 first. **Wave 3b runs two lanes** (7C-2, 7T) that share no file except `src/framework/index.ts`; 7T calls the lowering only through `CudaLoweringParams.schedule`, which 7C-2 keeps. Write `scheduleTerm(plan?)` in `src/tensor/strategy.ts`: `seq(bind(fuseDecider(plan), fusePass), bind(loopsDecider(plan), loopsPass), bind(warpDecider(plan), warpPass))`, the deciders being today's rules (`chooseFusion`, `chooseLoops`, `chooseWarps`) or the plan's given values. `scheduleWith` runs it with `runSync`; `Scheduled.results` comes from the certificate's steps; `Scheduled.execution` goes. `lowerTix` (`src/tensor/cuda-contract.ts`) calls the term. Delete `schedulePlan`, `splitSchedulePlan`, `makeScheduleRegistry`, `scheduleRegistry`, the five decision algorithms and `Scheduled.execution`. **Today's schedules must come out byte for byte** (finding 15: every CUDA hash in the baselines depends on them): the plain strategy today never runs a warp decision where `schedulePlan` has no warp node, so the term must reproduce today's choice exactly in each case 7C-1's report describes, not 7C-1's independent knob. Keep the schedule memo keyed by the plan (7C-1 measured it worth keeping). Tests: `plans.test.mjs:198-214` (serializes `schedulePlan` and reruns it) and `:158-166` (reads decisions from the execution records) rewritten to assert the same schedules from `scheduleTerm`, or deleted with a line in your report saying why; `schedule.test.mjs:60-61`; `r3-tix-in-plans.test.mjs` (pins `tixAlgorithm`, which stays) unchanged.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** as above; every other tensor test unchanged.
- **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them: run the check after the change and at the end, and treat any difference as a bug in the lane.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/tensor/strategy.ts`, `src/tensor/cuda-contract.ts` (`lowerTix`'s call), `tests/tensor/plans.test.mjs`, `tests/tensor/schedule.test.mjs` (the lines named), `src/framework/index.ts` (only names you import). Not `src/tensor/index.ts`, not any `autotune` file.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-136:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
~~~

### What I did

Read the assigned T7 guide sections, coordinator decisions, blind review and lane reports. Traced the existing scheduler, its test consumers and lowerTix. Created the ticket and wrote the design note.

### Why

The default CUDA oracle covers the default and stage 2 source. The explicit plan and split strategy need additional comparisons to catch changes outside that oracle's CUDA cases.

### What worked

The framework barrel already exports bind, seq, runSync and orThrow. The existing CudaLoweringParams.schedule shape fits the term.

### What didn't work

No design blocker.

### What I learned

A split-sum artifact can qualify for warp lanes with a plain lowering when an explicit plan sets warps to rule. The plain default never enters that phase.

### What was tricky

Adding an unchanged warp or loop pass can preserve source while changing the reported pass sequence. Omission is observable in Scheduled.results.

### What warrants a second pair of eyes

Check the precedence of an explicit plan split field and the default assignment of warp policy.

### Code review instructions

Read the design note alongside the 7C-1 report, then compare the plain, split, unfused and explicit branches in the current scheduleWith.

## Step 2 — Build the starting revision and capture the census and identity digest

The first build provided a runnable framework probe and a digest of 2,640 schedule cases. The probe verifies that the empty chain is an identity and a bound unchanged step contributes its decision and result to the certificate.

### Prompt Context

See step 1.

### What I did

Ran npm ci, npm run build, the c0 census and the numbered schedule identity probe on d926d62. Counted tracked query source lines and the framework barrel.

### Why

The digest covers default and explicit schedules, original and split-sum corpus revisions, emitted source and manifest, and per-pass edit data unavailable from the old CUDA baseline alone.

### What worked

Node v24.18.0, build, c0 12/12. The census printed 393 declarations and 195 public barrel names. The barrel has 307 lines and query has 5,927 TypeScript lines or 6,205 with the evidence JSON. The probe printed digest 9d963c5d2edb85285c2cf99ddec350792f240a06584df220537879d07a11738f.

### What didn't work

- `npm ci --offline --ignore-scripts --no-audit --no-fund --cache /tmp/irwb-136-npm` gave `ENOTCACHED` for undici-types. Using npm's existing cache found the packages.
- Sandboxed `npm ci --offline --no-audit --no-fund` gave `spawnSync .../node_modules/esbuild/bin/esbuild EPERM`. The same command with escalation installed all six locked packages.
- `node ttmp/2026/12/01/IRWB-136--*/scripts/01-schedule-identity.mjs` initially gave `Error: IR data cannot contain undefined` because the probe set omitted optional fields to undefined. When editing the probe, unescaped ampersands in the sed replacement also produced `SyntaxError: Unexpected identifier 'correspondence'` at line 47. The final probe omits optional keys and formats and runs cleanly.

### What I learned

Canonical IR values require omitted fields to be structurally absent. The existing supported plan domain already follows that data convention.

### What was tricky

The probe must retain the same inputs and pass-result projection across the two builds. It avoids including the removed execution payload.

### What warrants a second pair of eyes

Review the case matrix and confirm it distinguishes explicit split false, omitted split and a split-aware caller.

### Code review instructions

Run the numbered probe after npm run build and compare the digest with this entry.

## Step 3 — Commit the design before editing TypeScript

The design checkpoint records the supported input domain, why disabled phases are omitted, and the pre-change probe.

### Prompt Context

See step 1.

### What I did

Staged the ticket and committed the design and probe before touching compiler or test sources.

### Why

A design-only commit gives reviewers a checkpoint before implementation.

### What worked

The ticket's files are local to this worktree and ready to stage together.

### What didn't work

Sandboxed `git add "$ticket"` and `git commit -m 'IRWB-136: design the Tix schedule chain migration'` both reported `fatal: Unable to create '.../.git/worktrees/r7-7c2-sm-irwb-136/index.lock': Read-only file system`. Retried the same scoped operation with escalation.

### What I learned

The linked worktree's Git index requires an escalated write in this session.

### What was tricky

The design must already be in history when any compiler source is edited.

### What warrants a second pair of eyes

Confirm that this commit contains ticket files only.

### Code review instructions

Inspect the design commit before following the implementation diff.

## Step 4 — Replace both schedule execution paths with one bound chain

The design checkpoint is 28a2892. I removed the Tix schedule plan builders and the registry, then made the named policy decisions the parameters of the existing checked transformations.

### Prompt Context

See step 1.

### What I did

Added scheduleTerm in strategy.ts. It binds fusion and adds loop and warp steps when enabled. scheduleWith uses the same runner for the rule, the supplied plan and the empty stage-2 sequence. The CUDA lowering calls that memoized entry. Checked step results come from certificate.steps through orThrow.

### Why

The loop and warp deciders must see the artifact after the previous phase. The framework bind handles that dependency and records exactly what each pass received.

### What worked

TypeScript built on the first compile. The certificate supplied the changed and unchanged per-pass outcomes, and each result carried the correspondence the lowering already composes.

### What didn't work

No compile or implementation failures.

### What I learned

The existing framework public barrel already exposes the operations and types this lane needs, so the lane can leave it alone.

### What was tricky

The plan's own split field can override a split-aware caller in either direction. A plan on a non-split caller can explicitly request warp lanes. The memo retains the raw plan and effective split in the planned key.

### What warrants a second pair of eyes

Look at the order of the enabled terms and the rule-versus-plan memo keys.

### Code review instructions

Read scheduleTerm and scheduleWith in strategy.ts and the lowerTix call in cuda-contract.ts. Trace the empty sequence and an explicit plan with loops disabled.

## Step 5 — Rewrite the scheduled-pass assertions and compare the case digest

Two existing tests now read the schedule term and its certificate. The stage-2 assertion checks the initial artifact and empty results, which directly tests the absence of scheduling work.

### Prompt Context

See step 1.

### What I did

Updated the three existing test cases in plans.test.mjs and schedule.test.mjs. Ran the four relevant CPU files, rebuilt, and repeated the numbered identity probe.

### Why

The certificate is the term's inspectable result. The fusion and loop decisions are still JSON data and can be independently applied to verify the revision.

### What worked

All 21 targeted tests passed across plans, schedule, schedule-plan and r3-tix-in-plans. The starting IRWB-039 check printed no differences. The post-change digest over 2,640 cases exactly matched the before digest in step 2.

### What didn't work

No targeted test failures.

### What I learned

The default CUDA baseline and the digest cover different parts of the surface. The latter checks split-aware and explicit configurations that the baseline's CUDA loop does not emit.

### What was tricky

The 7C-1 test still reads execution and asserts undefined for planned schedules. Removing the field satisfies that historical assertion, leaving the file unchanged as required.

### What warrants a second pair of eyes

Check the replacement for schedule-plan serialization. It asserts the certificate's pass ids and decision ids, while the neighboring test preserves JSON replay of the decision values themselves.

### Code review instructions

Read the two edited test files. Run the numbered identity probe against the built output and compare its digest with step 2.

## Step 6 — Commit the checked migration

The first post-change IRWB-039 run printed no differences. The changed files pass Prettier and npm run check passes.

### Prompt Context

See step 1.

### What I did

Reviewed the four source and test diffs, checked their formatting, and ran the CPU-only runner. Committed the implementation after the targeted checks and first post-change baseline.

### Why

This checkpoint isolates the production migration from the final acceptance report.

### What worked

The scoped source diff covers two production and two test files. The baseline command exited 0 with `no differences from …/various/baselines/main.json`. Its separate attention timing was 0.562 → 0.650 ms per application.

### What didn't work

The first escalated `bash ttmp/2026/12/01/IRWB-136--*/scripts/02-cpu-acceptance.sh` attempt reported `The automatic permission approval review did not finish before its deadline.` The identical CPU-only command was admitted on retry.

### What I learned

The schedule digest and the established oracle agree on the common domain. The query line count and framework barrel have no edits in this lane.

### What was tricky

The test runner passes explicit expanded paths to Node 24 and excludes GPU test files before starting a suite.

### What warrants a second pair of eyes

Check that the staged diff includes only the lane's two production files, two tests and ticket files.

### Code review instructions

Use git show on the implementation commit. Check that cuda-contract.ts retains the existing correspondence chain and version.

## Step 7 — Remove the two public exports that lost their final domain import

The framework suite caught an integration requirement the targeted tests did not exercise. The public barrel mirrors actual domain imports. The schedule migration removed the final domain uses of two old interpreter names.

### Prompt Context

See step 1.

### What I did

Inspected tests/framework/public-api.test.mjs and searched the worktree for executeSync and StrategyExecutionError. Removed just those two exports from src/framework/index.ts.

### Why

The public barrel is required to export exactly what domains import. Keeping synthetic imports would conceal the removal of the old domain dependency. The two definitions remain in the internal strategy module with their framework tests.

### What worked

The c0 census in the same run matched the starting counts before removal. The barrel diff is two deleted lines, both used by the old Tix scheduler.

### What didn't work

`bash ttmp/2026/12/01/IRWB-136--*/scripts/02-cpu-acceptance.sh` reported framework 338 passed and 1 failed. The failure was `the barrel exports exactly what domains import` at tests/framework/public-api.test.mjs:120. The asserted import list lacked `StrategyExecutionError` and `executeSync`, both still present in the export list.

### What I learned

A domain removal can shrink the public barrel even when every new import was already present.

### What was tricky

The lane owns only its barrel names. Searches confirmed the old imports were confined to Tix and that framework-only test consumers already import the internal module.

### What warrants a second pair of eyes

Confirm the workbench's remaining interpreter exports are intact and that the site build succeeds.

### Code review instructions

Review the two-line framework/index.ts diff and rerun public-api.test.mjs and c0-laws.test.mjs after a build.

## Step 8 — Record CPU acceptance and close the ticket

The framework rerun passed 339/339 after the barrel cleanup. The other six suites passed in the original sweep, with three existing opt-in skips.

### Prompt Context

See step 1.

### What I did

Rebuilt, ran the 17 targeted framework checks and the full framework suite, ran npm run check and built the site. Recorded the 1,034 passing CPU tests in the report and prepared the closing commit.

### Why

The framework changed at the public barrel, so the site bundle and the source import census are both part of acceptance.

### What worked

Framework declarations were 393 before and after. Public barrel names decreased from 195 to 193 and barrel lines from 307 to 305. The site built 50 projects, 17 chapters and 157 source files. The repeat oracle on the scheduling migration printed `no differences from …/various/baselines/main.json`, with attention inline timing 0.562 → 0.607 ms per application.

### What didn't work

An optional reporter invocation, `node --test --test-reporter=dot --test-reporter=spec --test-reporter-destination=/dev/null --test-reporter-destination=stdout tests/framework/*.test.mjs`, exited with `Error: EINVAL: invalid argument, fsync`. The same framework files under the default reporter passed.

### What I learned

The framework census counts declarations independently of the barrel. Removing the orphaned re-exports reduces the number of public names without changing the declaration count.

### What was tricky

The report records the tested CPU suites and the three existing skips. The final checkout receives a clean rebuild and a repeat of the acceptance commands after the commit.

### What warrants a second pair of eyes

Check the final diff against d926d62 for scope, in particular the two removed framework barrel exports and the read-only oracle.

### Code review instructions

Run npm run build, the numbered CPU and identity scripts, the IRWB-039 check and node tools/build-site.mjs from the worktree root.
