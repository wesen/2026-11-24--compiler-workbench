---
Title: Diary
Ticket: IRWB-089-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T20:02:36.460693991-05:00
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

## Step 1 — Inspect the adoption boundaries

I read the intern guide, the phase design, and the wave-one reports. The rules and backend form two
implementation cells. The ordinary runner and the chain expose different contexts to the selection check.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-083). Your step is one of them.
>
> Your ticket is IRWB-089-B. This is a **framework adoption lane with two cells**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md` explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane's section); the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory's block (term, graph, num), and have your new tests import your module's path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.
>
> **What wave 1 merged** (read its reports in `ttmp/2026/11/28/IRWB-084-*`, `IRWB-085-A-*`, `IRWB-086-*`, `IRWB-087-B-*`): 1A made evidence the framework's own (`src/framework/check/`, `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`; `ObligationEvidence.check` for every obligation; `DifferentialEvidence extends Evidence`; `CheckResult.verdict`; `toCheckResult`, `verdictOf`; the runner's `Application` carries `facts`); 4A' added `rewriteBottomUp` in `stdlib/term/rewrite.ts` and exported Tix's `exprSig`; 4B added SCC in `stdlib/graph` and one call graph in `typed/parts.ts`; 4C moved the error bound to `stdlib/num/error-bound.ts` with a `FloatFormat`.
>
> ## Your task: lane 1B, Typed adopts evidence (guide section 8.1; design 7.2)
> Typed has its own vocabularies for verdicts and strengths. This lane replaces them with the framework's `Evidence`, so that every Typed check says what it established and how strongly. Behaviour, images and every published revision stay unchanged.
>
> 1. **The rule verifier** (`typed/rules/verify.ts`):
>    - `MethodResult`'s verdicts `'pass' | 'fail' | 'n/a'` (`:59`) become `Verdict`.
>    - Its five-valued `Strength` (`:74`) maps onto the three strengths (D2): `reduced-width+argument` is `proved` with the width argument as a **premise**. State the whole mapping in your design note.
>    - `verifyAlgebraRule` (`decide.ts`) is a hand-written `firstDecided`: make it one.
>    - **The recorded evidence tables** (`typed/rules/evidence.json`, `evidence-algebra.json`) are **not regenerated** (the verifier takes over an hour). Read old records through the mapping, and keep the fingerprint tests passing unchanged.
> 2. **The backend's validators** report `proved`: `rv32.equations` and `rv32.decodes` (`typed/backend/steps.ts`), as function obligations whose evidence says so.
> 3. **J1's sampled fallback** repeats `firstDisagreement`'s loop (`steps.ts`, about `:1016`). Replace it with `byParts(firstDecided(symbolic, sampled))` over blocks, as the spike's `symbolicSelection` does (`typed/backend/chain.ts`). If the runner's `Application.facts` reach the check, drop the `selectedWith` `WeakMap` (`steps.ts`, about `:684`). If they do not, say why.
> 4. **The tallies:** `Program.check` (`typed/program.ts`) and `mutate.ts`'s `compareOn` use the differential's evidence and its `counts` instead of their own counts.
> 5. **Report:** each vocabulary you removed (name, file, its replacement); line and export counts before and after.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** tests that each Typed check reports the right verdict and strength (a proof, a sampled pass, a counterexample, an inconclusive case); the strength mapping; the rule-record fingerprint tests unchanged; the design note.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/typed/rules/verify.ts`, `src/typed/rules/decide.ts`, `src/typed/program.ts`, `src/typed/mutate.ts`, `src/typed/backend/steps.ts`, `src/typed/backend/chain.ts`, and new tests. Not `src/framework/` (if the framework is missing something you need, stop and report it), `src/tensor/`, `src/workbench/` or the evidence JSON files.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-089-B:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

The requested outcome is framework evidence in Typed while preserving compiler outputs.

### What I did

Read the intern guide sections 1–3 and 8.1, design sections 4.3 and 7.2, and wave-one reports.
Created IRWB-089-B and its three documents with docmgr. Read the six source files and their callers.

### Why

The adapter boundary determines whether the side table can be dropped, and the rule-record readers
determine whether the storage vocabulary can be removed under the six-file scope.

### What worked

The date-based ticket template created the requested path. Node reports v24.18.0.
`npm ci --offline --ignore-scripts` and `npm run build` succeeded in this worktree.

### What didn't work

`npm ci --offline` failed during esbuild's install hook with
`Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. Skipping install hooks sufficed for TypeScript.

### What I learned

The runner collects facts and the ordinary function adapter passes a smaller EnsuresContext to its
callback. Record loaders, the listing, and edit diagnostics depend on the old rule types.

### What was tricky

The rules' stored evidence is also presentation input. Reader edits need scope approval. The chain
can consume facts already, so it should share the selection algorithm without a second cache.

### What warrants a second pair of eyes

The boundaries of the old application and record interfaces, especially early failed validator paths.

### Code review instructions

Start with functionSteps and EnsuresContext, then inspect the two JSON loaders, the identities table,
and the listing before reviewing the design's read-time mapping.

## Step 2 — Record the design and starting surface

I wrote the evidence mapping and picked one selection check shared by the ordinary runner and the
chain. I measured the starting source surface at 88c1a88 before editing it.

### Prompt Context

See step 1. The design note must be committed before code changes.

### What I did

Wrote the design note and ran scripts/01-count-surface.mjs with the six scoped files.
Added tasks for the two cells and validation with docmgr.

### Why

Recording the method and premises preserves distinctions that disappear from the ordered strength
scale. A reproducible source count gives the report a common denominator.

### What worked

The script counted 459 framework exports and 42,506 aggregate lines in framework, Typed and Tix.
Typed had 790 exported names. Per-file results are in the final report.

### What didn't work

No failures at this step.

### What I learned

The mutation tool's early witness option needs a prefix of actual cases, and the program check still
needs to present agreeing traps and the diagnostic payload.

### What was tricky

The ordinary runner's function adapter reconstructs evidence from a CheckResult. It can report
exact method strength but does not pass through structured check parts or actual analysis facts.

### What warrants a second pair of eyes

How the stepped backend treats an inconclusive fallback while maintaining publication semantics.

### Code review instructions

Review the design alternatives and the count script against the framework diagnostic before looking
at the adoption patch.
