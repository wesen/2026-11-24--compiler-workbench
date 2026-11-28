---
Title: Diary
Ticket: IRWB-070
Status: active
Topics:
    - framework
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of F43: measuring the checked Typed lowering, switching default paths to it, checking Tix GPU runs."
LastUpdated: 2026-11-28T09:49:22.103427636-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

One step per significant action. Each step: summary; Prompt Context; What I did; Why; What worked; What didn't work; What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions.

## Step 1: read the brief, the guide and the callers; create the ticket

I read the brief (`ttmp/2026/11/27/IRWB-039--…/various/prompts/f43/claude/IRWB-070.md`), the intern guide's sections 0, 1, 3 (F43), 7, 8, 9 and 10, and every caller of the two default entry points. I created this ticket with docmgr.

**Prompt Context.** The task, quoted from the brief:

> ## Your task: F43, the checked lowering on default paths
> Since IRWB-061 both lowerings are cross-IR transformations on the runner, but their default entry points are *pending* applications: `lowerToImage` (`src/typed/backend/compile.ts`) records `rv32.image-agrees` as owed and `cudaSource()` (`src/tensor/index.ts`) records `tensor.cuda-meaning` as owed. `lowerImageChecked` exists and is tested, but nothing in `src/` calls it. The user approved running the check by default.
>
> 1. **Measure the cost** of `lowerImageChecked` against `lowerToImage` per corpus project at r0, O2 and `speed`.
> 2. **Choose the default paths** where the check runs, from the measurement. The callers of `lowerToImage` are `src/workbench/programs.ts` (around line 453), `src/workbench/candela.ts` (around 157), `tools/reference-check.mjs` (around 17; its `--o2` mode already checks with 100 cases by another route: unify it) and `tools/candela-render.mjs` (around 57); `src/typed/program.ts` and `project.ts` do not lower to images. The research tools `src/typed/attribute.ts`, `missed.ts` and `strategies.ts` also call it; leave them pending and say why in their record (other lanes own nearby files). `runTixCuda` (`src/tensor/index.ts`) runs on the GPU anyway and can check what it runs. Where the check is too slow for an interactive path, keep it pending there and say so. The guide's probe (`scripts/01-checked-lowering-cost.mjs` in the IRWB-068 ticket) measured, once on a loaded machine, 6.4 → 8.0 ms (first-steps) up to 342 → 737 ms (chess-search) after O2.
> 3. **Record it:** a checked lowering publishes its evidence; a path that stays pending says why in its record.
>
> Acceptance: the cost table; a planted wrong image caught on each default path switched; the paths left pending and why; `02-baselines.mjs check` prints `no differences`; the typed, framework, workbench, stdlib and tensor (non-GPU) suites pass; `npm run check` clean; the site builds if `src/workbench/` changed. Scope: `src/workbench/`, `tools/`, `src/tensor/index.ts`, tests. Not `src/typed/backend/`, `attribute.ts`, `missed.ts`, `strategies.ts`, `src/framework/`, `analyses.ts`, `passes.ts`, `src/tensor/contract.ts`. Only this cell runs the `*-gpu` tests, one at a time.

**What I did.** Read `src/typed/backend/compile.ts` (`imageLowering`, `lowerToImage`, `lowerImageChecked`), `run.ts` (`imageAgrees`, `loweringContract`), `tests/typed/lowering.test.mjs` (the planted dropped spill reload), `src/tensor/index.ts` and `cuda-contract.ts` (`checkCudaLowering(baseline, fn, candidate?, {fuse, manager})`, the `supplied` candidate route), the callers in `src/workbench/programs.ts` (`WbProgram.compile`), `candela.ts` (`imageEngine`), `tools/reference-check.mjs`, `tools/candela-render.mjs` (`engineFor`), and the site callers of those (`site-src/views.js`, `candela.js`, `engine-worker.js`). `docmgr ticket create-ticket --ticket IRWB-070 …` created `ttmp/2026/11/28/IRWB-070--f43-the-checked-lowering-on-default-paths/`.

**Why.** The choice of paths depends on two facts I had to establish first: which callers are synchronous, and what each caller does with the image.

**What worked.** The callers are few and each is easy to place:
- `WbProgram.compile` is **synchronous** and is called synchronously by the site (`views.js`: `p.compile(opts)`, then `.id`), by `exec`, `check` and `asmDiff`. `lowerImageChecked` returns a Promise. So the workbench cannot simply await it inside `compile`.
- `imageEngine` (Candela) is synchronous too and runs in the site's engine worker, which renders on the same thread.
- `tools/reference-check.mjs` and `tools/candela-render.mjs` are command-line tools with top-level `await`: they can await the check.
- `runTixCuda` is async and already talks to the GPU.

**What didn't work.** Nothing yet.

**What I learned.** `checkCudaLowering` already takes a *supplied* candidate unit and checks it under the same transformation; `lowerImageChecked` has no such parameter, so a caller that already holds a pending image cannot have *that* image checked, only a fresh lowering of the same blocks. That decides how a planted wrong image can reach a default path (see the design note).

**What was tricky.** `lowerImageChecked` is the contract between this lane and R-A (who may rebuild it from checked steps), so I call it and not `applyTransformationSync(imageLowering(check, 'needs'))`, which would run synchronously today but would bypass whatever R-A puts behind `lowerImageChecked`.

**What warrants a second pair of eyes.** Whether calling `lowerImageChecked` (async, re-lowering) from a synchronous workbench path in the background is acceptable, versus a synchronous checked entry point the backend could export (proposed, not built: `src/typed/backend/` is R-A's).

**Code review instructions.** No code yet.

