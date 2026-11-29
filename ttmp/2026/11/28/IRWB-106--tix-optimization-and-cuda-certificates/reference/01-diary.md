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
