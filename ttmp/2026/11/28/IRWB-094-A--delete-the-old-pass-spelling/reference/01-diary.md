---
Title: Diary
Ticket: IRWB-094-A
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
LastUpdated: 2026-11-29T10:31:15.808755785-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1 — Bound the deletion to K1

I read the cleanup design through K1, checked its census and read the round sections on transformations, migration and phase 5. The adapters delegate to today's runner. The gate replacement and constructor diagnostic need special care during the migration.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-093). Your step is one of them.
>
> Your ticket is IRWB-094-A. This is a **deletion lane with two cells**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-093--consolidation-cleanup-shrink-the-framework-now-old-pass-spelling-labs-only-surface-dead-exports-duplicate-names-without-waiting-for-phases-2-4/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` is this cleanup's design (read sections 1-3 and your lane's part of section 4), with the census in its ticket's `various/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **Protected:** `src/framework/strategy/chain.ts`, `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` are phase 2's inputs: do not delete from them or remove their exports.
>
> ## Your task: lane K1, delete the old pass spelling (design section 4, K1)
> Delete `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync` and `gatedBy`, and port their users to `transformation` and `applyTransformation`/`applyTransformationSync`:
> - **One source caller:** `src/tensor/index.ts:76`, `tixAlgorithm(pass: PassLike<Module>)`.
> - **Two tools:** `tools/mutation-score.mjs` and `tools/mutation-score-candela.mjs`. Their output must stay identical: show it on a sample before and after.
> - **Tests:** about 107 mentions in 27 files (`definePass` 19 in 5 files, `applyPass` 59 in 14, `applyNativePassSync` 29 in 8). Rewrite each mention, keeping what the test asserts.
>
> `define-pass.ts`'s `publishAccepted` and `Held` stay, because the runner uses them. The bridge (`passes/bridge.ts`) takes a `Transformation` instead of a `PassLike`. If a test exercises behaviour that only the old spelling has, say so and keep it working under the new spelling. If that is impossible, stop and report.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` reports it); lines of `src/framework` before and after; for your files, the census's "nobody" count before and after (re-run the ticket's `scripts/01-census.mjs` into your own ticket); every changed test listed with what changed (names, imports and call shapes only, never what it asserts).
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/passes/define-pass.ts`, `transformation.ts` (the old spelling only), `index.ts`, `bridge.ts` (the parameter type only); `src/tensor/index.ts` (`tixAlgorithm` only); the two tools (the call sites only); the test files that mention the old names (those mentions only). Not `src/framework/contracts/`, `strategy/`, `core/`, `ir/` or `dataflow/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-094-A:`, as you go, so that your last commit always holds working code. Do not push.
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

I created the dated workspace and the three documents with docmgr and wrote the design note from the call-site inventory.

### Why

Delete the translation at each caller and keep one runner. An appended check would change the behavior of a replacement gate.

### What worked

`docmgr ticket create` with a fixed date path and `docmgr doc add` created the intended workspace. `node -v` reported v24.18.0.

### What didn't work

No failures in ticket creation or design inspection.

### What I learned

The current constructor's required relation was implicit in the old spelling. The throw test for invalid eligibility uses the diagnostic's field name.

### What was tricky

The bridge still has a production contract override, and the old helper is its implementation. Deleting the helper requires expressing that override in the bridge.

### What warrants a second pair of eyes

Check replacement gates for preservation of requires and preservation obligations, especially where Tensor passes supply their own default check.

### Code review instructions

Compare the design note to IRWB-093 sections 1–4 K1 and to the old wrappers at the bottom of `transformation.ts`.

## Step 2 — Build the pre-change worktree

The clean checkout needed the locked Node dependencies before the before measurements could run.

### Prompt Context

Step 1, before evidence and sandbox escalation.

### What I did

Ran `npm ci`, retried with escalation, then ran `npm run build`.

### Why

The JavaScript suites and tools load the emitted TypeScript files from `dist/`.

### What worked

Escalated `npm ci` installed six packages, and the pre-change build exited zero.

### What didn't work

Sandboxed `npm ci` failed in esbuild's postinstall with `Error: spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-sm-irwb-094-a/node_modules/esbuild/bin/esbuild EPERM`. Retrying the same command with subprocess permission worked.

### What I learned

The locked esbuild binary reports its version but sandbox process restrictions can still cause its installation check to fail.

### What was tricky

Measure against the existing emitted code before any source edit or rebuild.

### What warrants a second pair of eyes

Keep generated dependencies and distribution files outside the commits.

### Code review instructions

The design commit should contain only ticket files.

## Step 3 — Commit the design and capture the before state

Commit `1e1263a` records the K1 design ahead of source edits. The before commands ran against the pre-change build. The census counted 108 mentions across 19 test files, including comments, and the C0 diagnostic reported 459 exported names over 13,181 framework source lines.

### Prompt Context

Step 1, design-first commit and before measurements.

### What I did

Ran C0 and the IRWB-093 census, counted TypeScript lines and recorded all old-name test hits. Ran `node tools/mutation-score.mjs --projects strength --base r0 --max-sites 3 --gates default,default80 --no-classify` and `node --max-old-space-size=6144 --expose-gc tools/mutation-score-candela.mjs --count 1 --bcm 0 --gates default --no-classify` with JSON and JSONL captures. Candela ran in tmux.

### Why

The strength sample runs the first three sites, bounding the tool probe while exercising mutation and multiple gates. Candela chooses the first eligible function with sites and runs every site for it, bounding the sample to one function while exercising both changed call sites.

### What worked

The strength sample killed all three default-gate mutants. Candela selected `acosf`, judged 60 sites, killed 48, and skipped zero.

### What didn't work

Sandboxed `git add` and `git commit -m 'IRWB-094-A: design the old pass spelling deletion'` each failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/k-k1-sm-irwb-094-a/index.lock': Read-only file system`. The escalated Git commands succeeded.

### What I learned

The brief's counts are approximate. The current checkout has 19 constructor mentions, 60 async mentions and 29 sync mentions. The inherited census hardcodes its output path, so the ticket's copy takes an output directory argument.

### What was tricky

Compare diagnostics and artifact-level tool data independently of run-dependent time and memory values. Retain raw captures for inspection.

### What warrants a second pair of eyes

Check that the before and after inventories use the same regex and the census uses the same scope and resolution.

### Code review instructions

See the design commit and the captures under `various/before/`.

## Step 4 — Delete the forwarding API and port production callers

I removed the old constructor, drivers and their input adapters. The production call sites already held transformations, and the bridge still supports choosing a replacement contract.

### Prompt Context

Step 1, K1 production file scope.

### What I did

Changed `TransformationSpec` to declare its IR, adapter and writes fields directly. Write checking uses that writes type. Removed the async wrapper's now-unused options interface. Used `Transformation` in the bridge and Tix registry, and replaced the async driver name at the tools' imports and calls.

### Why

The core runner already implements both drivers. The bridge must replace the original gate while retaining the other obligations, so the small spread now sits at that call site.

### What worked

Prettier ran on the four touched TypeScript files. The passes barrel already re-exports declarations with wildcards, so the declarations' removal also removes their barrel exports.

### What didn't work

No failures in the source edit or formatter command.

### What I learned

`isTransformation` still has callers in existing tests. `PassError`, write and correspondence helpers, and publication helpers are runner dependencies.

### What was tricky

The dependency on `TransformationSpec` in the write helpers is type-only. The runtime dependency still runs from the transformation runner to those helpers.

### What warrants a second pair of eyes

Confirm that the bridge preserves the pass's requires and preserves obligations when it replaces ensures.

### Code review instructions

Start at `passAlgorithm` and the deletion hunks in `transformation.ts`. Check `publishAccepted` and `Held` in `define-pass.ts`.

## Step 5 — Port the 19 test files

The test migrations preserve each assertion. Fixtures that override a gate now set `obligations.ensures` explicitly. Constructor fixtures declare their previously implicit relation. The old constructor's field validation now exercises `eligible`.

### Prompt Context

Step 1, port the old names while preserving the tests' coverage.

### What I did

Replaced the imports and calls, converted `run` and `legal` fields in fixtures to `prepare` and `eligible`, and moved gate and preservation settings under obligations. Used `inputs` for the existing input bindings. Kept the direct Tix gate as a replacement to preserve tests that deliberately compare a tolerance pass under exact equality. Ran `node --check` against each changed test file.

### Why

Some tests construct a temporary transformation that overrides both the body and the gate. Changing the call name alone would leave the override fields unused. Using the application's additive ensures option would run extra checks.

### What worked

`npm run build` succeeded. The 19-file run `node --test --test-concurrency=2 $(cat <ticket>/various/before/test-files.txt)` reported 107 passing tests and zero failures. No retired name remains in `src/`, `tests/` or `tools/`.

### What didn't work

No test failures. The Prettier discovery check reported pre-existing style issues in 14 of the 19 tests and both tools. Applying the formatter to those files would have introduced unrelated changes, so the formatter ran on the five previously formatted tests and the touched TypeScript files only.

### What I learned

The old diagnostic reported `legal must be a function`. The existing current constructor rejects the renamed field with `eligible must be a function`. The test retains the same invalid value and assertion kind.

### What was tricky

The identity test's `assert.fail` must stay attached to an obligation. Removing it would lose the test's check that identity skips the gate.

### What warrants a second pair of eyes

Check the alternate Tensor gates and both variants of `strength` in the driver tests. Their replacement behavior is distinct from appending an application check.

### Code review instructions

Use the migrated test inventory in the report and review `git diff -- tests`. The negative assertions for preserved facts, gate failure and malformed derivations deserve particular attention.

## Step 6 — Compare both mutation samples and measure the surface

The post-change tool captures agree with the before samples for every stable output field. The framework dropped eight exported names and 128 TypeScript lines.

### Prompt Context

Step 1, before/after measurements and tool output equivalence.

### What I did

Reran the same sample commands, the C0 law file and the exact census algorithm with a new output directory. Compared stdout, stderr, JSON and JSONL with `node <ticket>/scripts/02-compare-evidence.mjs`. Compared physical lines via `find src/framework -type f -name '*.ts' -print0 | xargs -0 wc -l`.

### Why

Raw timing and memory readings vary by run. The comparator removes those telemetry fields while comparing all stable text and serialized data.

### What worked

C0 reported 459 then 451 exported names. Framework lines were 13,181 then 13,053. The four pass files' combined unused count fell from 14 to 12. The strength sample stayed at 3 default-gate kills from 3 sites and Candela stayed at 48 from 60, with zero skipped.

### What didn't work

No sample or census failures.

### What I learned

The census counts defining symbols. It sees `TransformationSpec` gain a cross-file reference, and `ApplyOptions` is removed. The wildcard passes barrel contributes no defining symbols.

### What was tricky

Console diagnostics and machine-readable records use different telemetry shapes. The comparison handles each stream and preserves all original captures.

### What warrants a second pair of eyes

Review the comparator's telemetry filters against both tools' output code. The two tool edits are import and invocation changes.

### Code review instructions

Start with `various/comparison.txt` and the raw `various/before/` and `various/after/` captures.

## Step 7 — Commit the migration

The changed tests passed before the code and probe scripts were committed in `0c02dae`. Broad validation is gathering the independent suite counts.

### Prompt Context

Step 1, incremental commits with the ticket prefix.

### What I did

Staged the four source files, the 19 test files, the two tool files and this ticket's scripts and diary. Ran `git diff --cached --check` before committing.

### Why

The code commit contains a complete migration and separates it from final acceptance documentation.

### What worked

The commit succeeded on the current worktree branch. `npm run check` and `node tools/build-site.mjs` both exited zero. Prettier passed for the touched TypeScript sources and the five previously formatted tests.

### What didn't work

`npm run format:check` exited 1 with `[warn] Code style issues found in 6 files. Run Prettier with --write to fix.` It reported `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts` and `src/typed/model.ts`. All six are outside this lane and match the starting commit.

### What I learned

Source-wide formatting and changed-file formatting give different results on this checkout.

### What was tricky

The scope permits existing assertions to move with their calls, and permits formatting on files that were already formatted. Whole-file formatting on other tests would hide the migration in unrelated changes.

### What warrants a second pair of eyes

Confirm the former gate id `gate` and its callback input conversion where the old sync driver supplied them.

### Code review instructions

Review `git show 0c02dae -- src tests tools` and `various/after/changed-format.log`.

## Step 8 — Find the read-only oracle's hidden caller

The exact acceptance command recomputed the corpora but stopped in its informational timing loop before the comparison. That loop still imports the retired sync name.

### Prompt Context

Step 1, corpus acceptance and coordinator-owned files.

### What I did

Ran `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` after the new build. Read the failure site and made `scripts/04-baselines.mjs`, a copy that ports only the timing call. Ran the copy in check mode with the coordinator's original baseline JSON path passed explicitly. Used `git diff --no-index` to compare the verifier source with the oracle.

### Why

The request protects the oracle and removes the runtime entry point that its timing loop calls. The check-mode copy compares the same output fields to the same frozen data.

### What worked

The copy's diff contains its provenance comment and the isolated timing-call migration. Neither the checked measurements nor the comparison walker changed.

### What didn't work

The exact command exited 1 with `TypeError: applyNativePassSync is not a function` at `02-baselines.mjs:71:32`. Its full output is in `various/after/baselines.log`.

### What I learned

The guide's caller inventory covered `src/`, `tools/` and `tests/`. The oracle's timing probe is an additional caller outside that census.

### What was tricky

The oracle collects data before running its timing loop, but the uncaught exception prevents it from reaching the comparison. A successful comparison requires the copy or a coordinator change.

### What warrants a second pair of eyes

Check the oracle diff and the baseline path passed to the copy. The oracle's comparison skips `timing`.

### Code review instructions

Compare the oracle to `scripts/04-baselines.mjs` and read the original and ported logs side by side.

## Step 9 — Compare against the frozen corpus oracle

The ported timing copy reached the verifier and reported `no differences` against the coordinator's recorded JSON. The exact original command still has the timing failure described in Step 8.

### Prompt Context

Step 1, preserving the Typed and Tensor baselines.

### What I did

Read the ported run's exit status and captured the result in the report. Diffed the protected framework files, the original oracle ticket and the six formatting-warning sources against the starting revision `5d0b369`.

### Why

To demonstrate corpus equivalence and confirm that the verifier uses the original data without edits to the protected scope.

### What worked

The ticket-local verifier exited zero and printed `no differences from ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/various/baselines/main.json`. The protected-file diff was empty.

### What didn't work

No new failure. The exact-command failure is recorded in Step 8.

### What I learned

The corpus preserves all recorded RV32 hashes, instruction counts and edits as well as Tix CUDA source hashes and optimization revisions.

### What was tricky

The timing line compares separate measurements under different runtime conditions. The oracle excludes timing from equality.

### What warrants a second pair of eyes

Consider porting the timing call in the coordinator-owned script at merge so the shared exact command works again.

### Code review instructions

Compare `various/after/baselines-ported.log` and `various/after/baselines.log`, then review the isolated timing diff.

## Step 10 — Verify all CPU suites and the final build

All five requested CPU suites and the labs suite exited zero. The final source correction changes a comment that still named `run` as the body field.

### Prompt Context

Step 1, full CPU validation and the final commit.

### What I did

Ran `node <ticket>/scripts/03-run-suite.mjs <suite>` for typed, framework, workbench, stdlib, tensor and labs in tmux. The runner enumerates files and excludes `*-gpu.test.mjs`. Rebuilt after changing the comment to `prepare` and compared SHA-256 digests over emitted JavaScript outside `dist/site`. Rebuilt the site and reran type and changed-file format checks. Recorded suite counts in the report and checked that no ticket tmux job remained.

### Why

Independently validate the migration and establish that the final build runs exactly the JavaScript covered by the suites and baseline comparison.

### What worked

Typed passed 263, Framework 246, Workbench 34, Stdlib 93, Tensor CPU 101 and Labs 67. Each suite reported zero failures. The final build, type check and site build exited zero. The emitted JavaScript digests matched.

### What didn't work

The final `npm run check` wrapper first tried to capture the result with `status=$?` and zsh returned `zsh:3: read-only variable: status`. The wrapper reran with `irwb_check_status=$?` to record the actual command status. The framework reporter printed the existing TODO assertion `assert.ok(exportedNames() <= 269)` under its failing-test appendix, while recording `fail 0`, `todo 1` and exit 0. Two Typed Candela tests and one Workbench Candela test reported `# SKIP` with their existing opt-in flags.

### What I learned

K1 passes every active CPU test on the default suite configuration. The round's open export target is independent of this lane.

### What was tricky

Distinguish an existing TODO diagnostic from a suite failure. Check exit status and the reporter's counts.

### What warrants a second pair of eyes

Confirm the suite file filters cover all requested test directories, and compare final and earlier emitted digests if reconstructing the validation.

### Code review instructions

Start at the report's CPU table, then consult the six linked logs and the two emitted JavaScript digest records.

## Step 11 — Record the acceptance evidence

The final commit records the evidence and the scoped baseline-command blocker. The original oracle path remains available for the coordinator's timing fix.

### Prompt Context

Step 1, final ticket report and commit.

### What I did

Linked the design, diary and report from the ticket index, checked the docmgr tasks, staged the evidence, and used `git diff --cached --check` before the acceptance commit.

### Why

Keep reproducible commands, outcome counts and the call-site ledger alongside the work.

### What worked

The report ties every changed test file to the migrated tests or fixtures and links both baseline logs. The raw tool captures support the stable-output comparison.

### What didn't work

`git diff --cached --check` first reported `new blank line at EOF.` for `various/after/build.log:4` and `various/after/check.log:4`. I removed the trailing blank line from each log and staged them again.

### What I learned

The shared baseline command needs its own timing migration at merge. The frozen measurements already compare equal.

### What was tricky

The test reporter pads blank lines in the existing TODO diagnostic. The saved C0 and framework test logs strip trailing padding for Git's whitespace check.

### What warrants a second pair of eyes

Check the report's disposition of the exact baseline command and the unchanged protected files.

### Code review instructions

Read `reference/02-report.md` and the final commit titled `IRWB-094-A: record acceptance evidence and the oracle timing blocker`.
