---
Title: Diary
Ticket: IRWB-106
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
LastUpdated: 2026-11-29T16:44:23.560657791-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Read the design and establish the starting point

The guide describes the prototype and the merged runner reports describe the code available to adopt. The worktree starts at `717f183`, with 384 framework exports and 42,358 TypeScript lines across framework, Typed, and Tix.

**Prompt Context**

> Your task: lane 2C-2, `optimizeTix` on the chain and a certificate on `CudaRun` (guide section 6.2)
>
> 1. **`optimizeTix` as a chain** (still synchronous, `runSync`): its steps built per tolerance rule (finding 12), `attemptStep` with `tolerate: ['rejected', 'undecided']` (today's plan tolerates both); `TixProgram.certificate` (how `current` was reached from `origin`), composed with `composeCertificate` when `optimizeTix` runs on a program that already has one; `TixStep` rebuilt from the step reports exactly as today's records (`accepted`, `changed`, the reason from the refusing check's first counterexample).
> 2. **Relations with their bound:** `inline` and `split-max` exact at the input; `split-sum`, `split-k` and `contract` `within` the rule's bound (named `tix.fixed/binary32` or `tix.running/binary32`); a pass declared alone keeps the spelling `'tolerance'`. `tensor/chain.ts`'s constants move to `passes.ts` or `index.ts`.
> 3. **Origin as a field:** `tixMeaning` reads `ctx.origin`, with `inputs.origin` as a fallback for one phase so `tixAlgorithm` (public API pinned by `tests/tensor/r3-tix-in-plans.test.mjs:27-33`) keeps working.
> 4. **`CudaRun.certificate`:** `runCudaUnit` checks the lowering as a one-step chain from `program.current` with `origin`, and `CudaRun.certificate` is the optimization certificate composed with the lowering's. `CudaRun.lowering` stays as it is (`run-checked-gpu.test.mjs` deep-equals it).
> 5. **Delete** the plan in `optimizeTix` and whatever the chain replaces.
>
> **Your tests first** (as `todo`, then passing): `optimizeTix(...).certificate` names the origin and `within` at the origin for a program with `split-sum`; `optimizeTix` applied twice composes certificates equal to one run over both pass lists (relation, evidence core, pairs); a CPU test of the composed certificate on a `CudaRun`-shaped result (the GPU file `run-checked-gpu.test.mjs` gets the field check too; do not run it, the coordinator does).

**What I did** — Read the guide, round design, merged reports and runner. Created the dated ticket with docmgr and probed the build and surface test on Node 24.18.0.

**Why** — The merged API defines which evidence is retained and which callers own refusal policy.

**What worked** — The escalated repeat of `npm ci --offline --no-audit --no-fund` and `npm run build` succeeded. `node --test tests/framework/c0-laws.test.mjs` passed 10 laws and reported 384 names and the existing phase-5 TODO.

**What didn't work** — Sandboxed `npm ci --offline --no-audit --no-fund` hit `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM` in esbuild's version probe. The escalated repeat exercised the same command.

**What I learned** — The runner resolves the old input bag's origin before invoking an ensure. Two earlier framework tests import `tensor/chain.ts`.

**What was tricky** — The lane starts above the combined phase gate and cannot reduce the framework export count within its file ownership.

**What warrants a second pair of eyes** — Check the treatment of a caller-supplied current revision with no optimization history.

**Code review instructions** — Read the design note and compare the planned data flow with `composeCertificate` and the current supplied CUDA transformation.

## 2. Commit the design and reproduce the missing behavior

The design was committed as `f29e18a`. Three CPU TODOs exercise certificate access, composition and the proposed supplied-unit checker entry point.

**Prompt Context** — See step 1.

**What I did** — Added the three TODOs and a GPU field assertion alongside the existing deep equality on `lowering`.

**Why** — These assertions specify the new results before the production paths change.

**What worked** — The resumed Git command staged and committed via escalation. The TODO run reported three TODOs and zero failures in the process summary, with a failing body for each case.

**What didn't work** — `git add <ticket> && git commit -m 'IRWB-106: document the Tix chain adoption'` first hit `fatal: Unable to create '…/.git/worktrees/p2-c2-sm-irwb-106/index.lock': Read-only file system`. The targeted command `node --test --test-name-pattern 'optimizeTix certifies|optimizing twice|CUDA run receipt' tests/tensor/chain.test.mjs` reported `TypeError: Cannot read properties of undefined (reading 'origin')` for both optimization tests and `TypeError: checker.certify is not a function` for the CUDA test.

**What I learned** — The CPU fake executor can exercise the real CUDA differential without making a GPU request. The GPU assertion remains for the coordinator.

**What was tricky** — The test compares correspondence pairs rather than the framework's entry grouping, as required by the chain law.

**What warrants a second pair of eyes** — Check that the accepted and pending CPU cases use the same unit and composition path.

**Code review instructions** — Read the new cases in `tests/tensor/chain.test.mjs` and compare their fields with the expected CUDA result shape.

## 3. Put optimization on the synchronous chain

The TODOs were committed in `6f3b8dd`. The optimization build now produces a certificate and still reaches the revisions recorded by IRWB-039.

**Prompt Context** — See step 1, items 1–3 and 5.

**What I did** — Replaced the plan, registry, accepted evidence queue, and record scan with a term and a projection of step outcomes. Moved the prototype constants and built rule-specific relations with the framework's `relationOf`. Read the origin in the ensure context.

**Why** — The chain already defines publication, refusal, correspondence and certificate composition. The legacy step view still needs the check's original tally.

**What worked** — `npm run build` and the focused chain, evidence and one-runner tests passed. IRWB-039's `02-baselines.mjs check` reported `no differences` and exited 0 after this step. The dedicated tmux session exited on its own. The oracle's timing field was informational.

**What didn't work** — The first attempt to list the dedicated tmux session via sandboxed `tmux -L irwb-106 list-sessions` returned `error connecting to /tmp/tmux-1000/irwb-106 (Operation not permitted)`. The escalated repeat confirmed the session had finished.

**What I learned** — A refused step's runner error carries the original tally. The chain's aggregate evidence tracks accepted changes and the step report still carries the skipped refusal.

**What was tricky** — Extra passes need the same relation constructor even though split-k and split-max require width parameters and have no optimizeTix call site.

**What warrants a second pair of eyes** — Check that both the named bound and the meaning gate receive the selected rule. The test now covers the running rule's unknown result as a skipped step.

**Code review instructions** — Read `optimizeTix` beside the pass-by-pass oracle in `one-runner.test.mjs`; compare revisions, step evidence, and refusal reasons.

## 4. Certify the supplied CUDA unit

The CUDA checker now uses a one-step chain. Its existing check-only view and the run's certificate are projections of that route.

**Prompt Context** — See step 1, item 4.

**What I did** — Added the supplied-unit certificate projection to the existing checker factory, threaded the origin and pending reason through the chain, and composed the certificate before running the CUDA batch. Kept the existing rejection and undecided messages and the legacy `lowering` fields. The CPU fake executor supplies evaluator results for the real differential.

**Why** — Lowering again would check a freshly generated artifact in place of the supplied unit.

**What worked** — `npm run build` and 33 focused CPU tests passed, including the checked and owed CUDA receipt, GPU error classification with fake engines, and the existing lowering correspondence checks. A subsequent `node --test tests/tensor/chain.test.mjs` passed all six tests with the expanded rule assertions.

**What didn't work** — No new command failures in this step.

**What I learned** — Pending supplied-unit lowering carries a result revision and unknown evidence, which composes with the earlier sampled optimization while retaining the old pending status view.

**What was tricky** — The runner's manager is required for a checked CUDA contract. The factory still creates one per invocation when a caller does not supply one.

**What warrants a second pair of eyes** — Review the compatibility of the legacy check result and the refusal reason when the executor fails or reports a counterexample.

**Code review instructions** — Follow `runCudaUnit` through the factory's supplied-unit prepare function and compare the CPU test and GPU field assertions with the projected result.

## 5. Run acceptance and report the phase gate

The implementation was committed in `db2121b`. Both corpus comparisons reported `no differences`. The acceptance suites returned 742 passes and zero failures.

**Prompt Context** — See step 1 and the lane's acceptance requirements.

**What I did** — Ran the eight named regression files directly, then ran the build, type check, formatting, oracle and five scoped CPU suites with the ticket's acceptance script in a dedicated tmux session. Counted source lines and framework exports. Published the report and linked it to the main implementation files.

**Why** — The corpus oracle checks the old revisions and output data independently of the new certificate assertions, and the phase gate needs comparable totals.

**What worked** — The eight named files passed 40 tests. The five suites passed 742 tests with three pre-existing skips and one pre-existing TODO. The final oracle exited 0. `docmgr doctor --ticket IRWB-106 --stale-after 30` passed.

**What didn't work** — The phase-wide size gate is still open. The worktree has 384 framework exports and 42,355 combined lines against the phase baseline of 384 and 42,220. No acceptance command failed.

**What I learned** — The lane shrank Tix by three net lines and was deliberately scoped away from the framework surface.

**What was tricky** — The oracle prints a timing sample as well as the structural comparison. Timing drift does not affect its comparison.

**What warrants a second pair of eyes** — Confirm the integrated phase totals after the other lanes and run the GPU-only field assertion.

**Code review instructions** — Check the per-file breakdown and test inventory in `report/01-implementation-and-acceptance.md` and use the recorded outputs under `scripts/` to verify the counts.

## 6. Verify the reporting commit

The report was committed in `b793e88`. The verification inputs are identical to the tested implementation commit. The final verification records its own shell exit result.

**Prompt Context** — See step 1 and the requirement to verify the last commit.

**What I did** — Ran `git diff --exit-code db2121b HEAD -- src tests corpus tools package.json package-lock.json`, then prepared a repeat of the acceptance runner for the final commit.

**Why** — The suites and oracle verify the code in the report. The final command also verifies the runner's exit result independently of its per-suite summaries.

**What worked** — The Git comparison exited 0. The prior acceptance log has completed summaries for each of the five suites.

**What didn't work** — The original tmux shell wrapper tried to assign the special zsh variable `status` after the runner finished, so it omitted the extra exit marker. The minimal probe `zsh -c 'status=$?; printf "%s\\n" "$status"'` emitted `zsh:1: read-only variable: status`. The repeat uses `acceptance_exit`.

**What I learned** — The validation script itself runs under Bash. The outer tmux command is parsed by zsh.

**What was tricky** — The shell marker is separate from each suite's zero-failure summary.

**What warrants a second pair of eyes** — Confirm the repeat's exit result before merging.

**Code review instructions** — Compare the repeat's summary with `scripts/03-final-acceptance.out.txt` and verify that the final commit touches only the ticket after `db2121b`.
