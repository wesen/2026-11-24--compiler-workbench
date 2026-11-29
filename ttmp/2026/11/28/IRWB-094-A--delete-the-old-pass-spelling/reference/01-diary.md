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
