---
Title: Diary
Ticket: IRWB-107-A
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
Summary: ""
LastUpdated: 2026-11-29T16:44:33.959282059-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Establish the migration boundary

Read the phase guide, round design, merged chain and port reports, then traced the four entry points. The branch starts at 717f183.

**Prompt Context**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-099). Your step is one of them.
>
> Your ticket is IRWB-107-A. This is a **domain adoption lane with the phase's largest baseline exposure, with two cells**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/design-doc/01-phase-2-intern-guide-relations-seq-and-the-certificate-and-the-four-adoptions.md` is phase 2's intern guide: read sections 1-3, section 9 (file ownership), section 10 (findings) and your lane's section in full; its probes are in `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-099 ticket (the guide and its probes; you may run the probes).
>
> ## Your task: lane 2D, Typed's pipelines on the chain (guide section 7)
> **The chain API as merged** (wave 1: IRWB-100-B, the Sol cell, plus the port IRWB-104; read `src/framework/strategy/chain.ts` and their reports in `ttmp/2026/11/28/IRWB-100-B--chain-on-the-runner/` and `ttmp/2026/11/29/IRWB-104--*/`). It differs from the guide's proposal in places; the code is authoritative: `step(t, { relation, obligations, also, params, external })`; `seq(...)`; `attemptStep(step, { tolerate, refusedBy })` with default `tolerate: ['ineligible']` (fused mode tolerates only `ineligible`); `spanning(term, ...checks)`; `run`/`runSync(term, input, RunContext)` with `RunContext { origin, manager, store, mode, owed, pending, params, inputs }` (a `pending` run given a store throws); the result is the runner's `Outcome` plus `certificate`, the artifact at `result.artifact`; `Outcome.refused: { phase: 'eligible' | 'requires' | 'ensures' | 'preserves', id }`; `Certificate { origin, input, result, relation, evidence, correspondence, chain, steps }`; `StepReport { id, status, evidence, outcome, correspondence }`; `composeCertificate(a, b)` (defined when `b.input` is `a.result ?? a.input`, and a `within` b is anchored at `a.origin`). `EnsuresContext` has `origin`, `facts`, `correspondence` and `claimed`; an `ensures` may answer `Evidence` and keeps its premises. **There is no `onStep`** in `RunContext` (lane 2D adds it).
>
> Four loops run Typed's passes, each with its own refusal test and step record: `runPipeline` (`typed/project.ts`), `Program.pipeline` (`typed/program.ts`), `runPasses` (`typed/sccp.ts`), and the workbench's `pipeline` method (`src/workbench/programs.ts:694-748`). Replace them with one term builder and one runner, as guide 7.1 sketches:
> - `pipelineTerm(names, { contract, resolve })`: `seq` of `attemptStep(step(pass, { also: [contract] }), { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })`, so a rejected or undecided meaning check skips the pass as today, while `ineligible` and a false preservation claim still throw as today;
> - **`RunContext.onStep(report)`** (decision 2D-2): add it to `src/framework/strategy/chain.ts` (called once per step, in order, with the step report and the step's time), the one framework addition of this lane; `Program.pipeline` records its revisions from it exactly as `applyWithOutcome` does (`ms`, `report.edits`, `report.fns`, `correspondence`, `derivation`, `assumptions`);
> - `program.ts:335-340` reads the meaning check's count from the step's evidence (`counts`), not the contract's execution record; the four `lyingAboutPreservation` copies go (use `Outcome.refused`);
> - **decision 2D-1:** delete `typed/strategy.ts` (no caller in `src/`) and the test of it in `tests/typed/passes.test.mjs:104-118`; the workbench's plan form is tested in `tests/typed/strategies.test.mjs`;
> - decision 2D-3: a `Program` timeline certificate may wait; do not add it unless it is free.
> The chain must call the analysis manager exactly as each loop does: order matters (a fact cached on the input is checked for preservation; a transferred fact changes what later passes find cached). **Move the loops in this order and run the baselines check after each one:** `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's. Commit after each with the check's output in the message.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** one test per loop that its refusal behaviour (meaning rejected, meaning undecided, ineligible, false preservation claim) is unchanged, through the chain; `onStep` is called once per step in order.
> - `tests/typed/outcome-consumers.test.mjs`, `passes.test.mjs`, `ssa.test.mjs`, `program.test.mjs`, `tests/workbench/outcome-consumers.test.mjs` and every test that calls `runPipeline` pass with only call shapes changed; the tools that call `runPipeline` (`candela-o2.mjs`, `audit-preservation.mjs`, `parity.mjs`) keep its signature.
> - **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it), and lines of `src/framework` + `src/typed` + `src/tensor` before and after. Every changed test listed with what changed and why. Phase 2 must end with both numbers lower than at `p2-base` (384 names, 42,220 lines) or the round stops for review (design section 8): **this lane is a deletion lane as much as an adoption,** so delete every hand composition, loop and helper the chain replaces.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them, and it is the lane most able to: the census is read from `p.revisions`, and the images are of the artifact the pipeline ends at. Any difference means the chain called the manager differently from the loop: find it, do not re-record.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/typed/project.ts`, `program.ts`, `sccp.ts`, `strategy.ts` (deleted), `src/workbench/programs.ts` (the `pipeline` method only); `src/framework/strategy/chain.ts` (`RunContext.onStep` only); the tests named above. Not `src/typed/backend/`, `src/tensor/`, other `src/framework/` files.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-107-A:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did** Created this dated ticket with docmgr and recorded the design before editing source.

**Why** Baseline checks must isolate the change made by each migration.

**What worked** Node v24.18.0, npm run build and the c0 census worked. The start is 384 framework names and 42,358 combined lines.

**What didn’t work** npm ci --offline --no-audit --no-fund initially failed with “spawnSync …/node_modules/esbuild/bin/esbuild EPERM”. The approved offline retry installed six packages.

**What I learned** The merged outcome uses result.artifact. The SSA loop preserves 300 characters of raw error text.

**What was tricky** Fused prepares and checks can finish out of order. Stepwise revisions need immediate publication.

**What warrants a second pair of eyes** Review callback order and timestamps with unchanged or ineligible steps between deferred steps.

**Code review instructions** Read the design alongside runChain and the original entry points.

## 2. Move the artifact entry point

runPipeline now builds a sequence of checked attempts and projects the certificate into its existing public step records. Deleted the unused plan module and its sole test.

**Prompt Context** Step 1, migration one.

**What I did** Used the merged strategy API and orThrow, retaining the supplied start, origin, manager and raw rejection text.

**Why** The runner already handles analysis needs, publication and the refusal phase filter.

**What worked** The build passed. Four refusal-matrix tests ran at this boundary, including the three entry points still on their original loops. All seven outcome-consumer tests passed.

**What didn’t work** git rm src/typed/strategy.ts initially reported “index.lock: Read-only file system”. The authorized retry staged the deletion. tmux -L irwb107a new-session initially reported “Operation not permitted”; the approved dedicated session ran the oracle.

**What I learned** The frozen pass registries still permit scoped test plants in the nested obligations.

**What was tricky** An unchanged or refused step must report the preceding revision, including a non-r0 start.

**What warrants a second pair of eyes** Inspect the no-result projection and the preservation plant, which computes loops before applying lvn.

**Code review instructions** Compare each PipelineStep field with the old loop and run tests/typed/outcome-consumers.test.mjs.

## 3. Deliver completed step reports

The framework now times a step and sends its certificate report to an optional observer. The project migration was committed at cf46ccd after baseline1.log recorded no differences.

**Prompt Context** Step 1, decision 2D-2.

**What I did** In stepwise mode the callback runs after publication and cleanup. In fused mode the runner buffers durations and delivers completed reports in term order during final cleanup.

**Why** In fused mode unchanged or ineligible results may arrive before an earlier prepared step discharges.

**What worked** The callback test observed accepted, ineligible, unchanged, accepted under both modes and both drivers. Every callback received the original certificate report.

**What didn’t work** No callback test failed.

**What I learned** Preparation and discharge need separate timing intervals in fused mode to exclude time spent on other candidates.

**What was tricky** The default path should avoid clock reads when nobody subscribes.

**What warrants a second pair of eyes** Fused timing measures each step’s work and excludes the shared final publication.

**Code review instructions** Review the three timing points in runChain and the mixed-status test in program.test.mjs.

## 4. Record Program revisions from the chain

Program.pipeline shares the single-application revision writer, with timing from the chain and check counts from the typed.optimization evidence part.

**Prompt Context** Step 1, migration two.

**What I did** Built enabled entries with their original positions and resolved transformations. Added the gate switch and resolver used by the remaining hosts. Shared the meaning contract between application and pipeline construction.

**Why** An observer writes the accepted prefix immediately, even if another step refuses. Mapping the certificate after the run could lose the prefix on a fault.

**What worked** The eight Program tests passed, including complete revision equality with a single apply apart from ms, and 40/40 counts.

**What didn’t work** npm run build initially reported TS1345: An expression of type 'void' cannot be tested for truthiness and TS2322: Type 'void' is not assignable. A newline after return in meaningContract triggered automatic semicolon insertion. Putting the expression on the return line fixed the build.

**What I learned** The count belongs to the contract evidence part, which carries counts for its single counted invariant.

**What was tricky** Skipped entries occupy public result positions but never reach name resolution or the runner.

**What warrants a second pair of eyes** Inspect the snapshots of assumptions and correspondence when reviewing the shared writer.

**Code review instructions** Compare recordStep with the former applyWithOutcome body and run the two outcome and Program test files.

## 5. Delegate the SSA entry point

runPasses now asks the Program host to run its list with passNamed. Program migration commit 3f138f3 had no corpus differences.

**Prompt Context** Step 1, migration three.

**What I did** Kept the SSA pipeline lookup, selected its resolver and projected the public steps to pass and optional rejected.

**Why** SSA supplies transformations and a compact result format. The chain already owns execution and refusal handling.

**What worked** The SSA and outcome files passed 14 tests. The third oracle printed no differences.

**What didn’t work** No failures in this migration.

**What I learned** The old SSA result includes up to 300 characters of the complete error. Truncating the Program first-line summary would change multiline messages.

**What was tricky** The structural host surface now takes a pipeline method. Every in-tree caller supplies Program.

**What warrants a second pair of eyes** Review the optional rejection formatter and passNamed lookup.

**Code review instructions** Run the SSA tests, including O2-sccp, and compare the runPasses projection.

## 6. Remove the workbench fallback loop

The workbench sends its parsed list, gate flag and enabled map through the scratch Program. The SSA delegation was committed at 9566788.

**Prompt Context** Step 1, migration four.

**What I did** Retained passKey validation, the mutation cache key, scratch execution and replay. Removed the fallback loop and its unused Outcome import. Added coverage for an unchecked wrong pass between two disabled steps.

**Why** The scratch kernel already provides the publication boundary for a workbench mutation. Step processing belongs to its Program.

**What worked** All 11 outcome-consumer tests passed together, including the matrix through the workbench. The site built with 50 projects and 17 chapters.

**What didn’t work** No failures at this boundary.

**What I learned** Program and WbProgram derive the same prog: id from the kernel name. The named and adhoc labels can pass through directly.

**What was tricky** The inputs to the mutation cache still include gate settings and user pass keys.

**What warrants a second pair of eyes** Review disabled duplicate positions and scratch publication on refusal.

**Code review instructions** Check the reduced pipeline method and tests/workbench/outcome-consumers.test.mjs.

## 7. Measure the completed adoption

The workbench migration commit 8bcebec includes the fourth no-differences result. The final code builds, type-checks and bundles in the site.

**Prompt Context** Step 1, acceptance and stop-and-review rule.

**What I did** Counted TypeScript lines with the guide’s three-directory scope, ran c0-laws, checked formatting on the five surviving changed source files and inspected the diff.

**Why** The round’s line count excludes the workbench, even though this migration deletes its longest remaining duplicate.

**What worked** 384 exported names before and after. Combined lines fell from 42,358 to 42,305. The site contains 50 projects. All four oracle logs match their commit messages.

**What didn’t work** The phase-wide target is still open in this checkout. Compared to p2-base it has 85 more lines and the same number of names.

**What I learned** The workbench file removes another 29 net lines outside the phase metric. The single framework addition is a RunContext member, so it adds no exported name.

**What was tricky** Stepwise typed pipelines remain on existing runner and manager mechanisms. The remaining Typed code constructs terms and presents domain-specific step records.

**What warrants a second pair of eyes** At integration, measure the merged tree against p2-base before moving the round forward.

**Code review instructions** Inspect the four baseline logs and compare the reported sizes with the guide’s commands.

## 8. Compare the manager call order directly

Compared repeated single applications with one Program pipeline on fresh, identically primed managers. Both produced the same ordered record and the same revisions.

**Prompt Context** Step 1, analysis cache and preservation order.

**What I did** Instrumented the four public manager operations the transformation runner calls. Recorded definition IDs, revision hashes and cache lookup answers, then compared the complete sequences.

**Why** The corpus oracle pins generated output. A call trace tests the manager ordering itself.

**What worked** first-steps O2 produced 27 analyses, four contract checks, 13 cache queries and seven preservation calls, in identical order. All five revision hashes matched.

**What didn’t work** The first run of node scripts/02-manager-order.mjs on Blend O2 matched but made zero preserveSteps calls. Its first changed step did not keep the primed loops fact. Switched to first-steps and asserted that preservation ran.

**What I learned** Choosing a project whose first changed pass has a live cached preservation claim makes the trace discriminate the manager behavior the brief identifies.

**What was tricky** The oracle is repeated Program.apply on another Program with its own manager. The trace records calls at entry before nested manager work.

**What warrants a second pair of eyes** This is a sampled call-order comparison on one project. Full-corpus equivalence is measured independently by IRWB-039.

**Code review instructions** Run scripts/02-manager-order.mjs from the worktree root and compare reference/manager-order.log.

## 9. Close acceptance

The five CPU suites finished with 745 passes, zero failures, three existing skips and one existing TODO. The worktree’s dedicated tmux server exited.

**Prompt Context** Step 1, final acceptance.

**What I did** Reviewed the suite counts, ticket report, four baseline outputs, manager-order comparison and final diff.

**Why** All measurements must describe the code being handed to the coordinator.

**What worked** Typed 268, framework 246, workbench 35, stdlib 93 and Tix 103 passed. Type-check, build, changed-source formatting and site build passed.

**What didn’t work** No acceptance command failed. Node printed the pre-existing phase-5 TODO assertion in c0-laws; the framework suite reports fail 0. tmux -L irwb107a list-sessions reported “no server running on /tmp/tmux-1000/irwb107a” after completion.

**What I learned** The requested public behavior is covered by seven added tests; the only removed test targets the deleted module.

**What was tricky** Separate the integrated phase size decision from the lane’s measured delta.

**What warrants a second pair of eyes** Recheck the two phase measures after merging all lanes.

**Code review instructions** Read reference/02-report.md and the suite log. Reproduce the baseline in check mode only.
