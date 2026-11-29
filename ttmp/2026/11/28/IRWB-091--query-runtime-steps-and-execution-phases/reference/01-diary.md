---
Title: Diary
Ticket: IRWB-091
Status: active
Topics:
    - compiler
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T20:02:32.228449136-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Trace the two evaluation paths and commit the design

I followed a task through admission, replay, scoped hooks, validation and publication, then followed a separable analysis from the manager into a nested run. The second path uses synchronous resolution even when the caller can wait.

### Prompt Context

> 1. **A query body as steps:** a task's body may be written as a `Steps` generator (`core/steps.ts`) and run under both drivers, as the transformation runner already does. Today an asynchronous part is refused (`analysis-manager.ts`, about `:288-294`, the `separable` path). Test a steps-bodied task under the synchronous and the asynchronous driver.
> 2. **One evaluation in flight per key** already exists (`runtime.ts:595-615`, guide finding 16). Verify it with a test of concurrent requests; do not rebuild it.
> 3. **The renames (D8):** `Pass` → `QueryDefinition` and `Compiler` → `QueryRuntime`, in `core/`. `Pass` is also declared in `passes/transformation.ts` with another meaning, which is the clash this removes. Update every importer: `analysis-manager.ts:3`, `src/labs/lab.ts`, `src/conformance/01-runtime.ts`, and the test files. Do not keep the old names as aliases.
> 4. **S4, the phase split:** the runtime's `executeSteps` is 446 lines doing every phase of running a task. Split it into named phase functions: replay check, policy, hooks, dependencies, canonicalization, derivations, storage. It is a move, not a rewrite: the runtime's tests and the conformance check pass unchanged.

### What I did

Read the guide, design and wave reports named in the brief. Enumerated importers, reviewed both drivers and created this worktree's ticket with docmgr. Probed the Node version (v24.18.0), docmgr create help and the locked install. Wrote the design before changing code.

### Why

A mechanical split must preserve rejection and commit order. A change to the part callback alone cannot allow asynchronous parts through a synchronous whole query.

### What worked

The worktree started clean at 88c1a88. docmgr accepted a date-specific path template. The offline install completed with six packages when permitted to run esbuild's installation check.

### What didn't work

`ls node_modules/.bin` reported `ls: cannot access 'node_modules/.bin': No such file or directory`. `npm ci --offline --no-audit --no-fund` failed in postinstall with `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. Repeating the same command with escalation succeeded. `cat src/framework/contracts/separable.ts` reported `No such file or directory`. The definitions live in analysis-manager.ts.

### What I learned

The source range of executeSteps is 653–1098 inclusive. Derivation emission already has its own method. The existing separable synchronous test pins the wording of its refusal.

### What was tricky

The async pending map is per run. The differential's module-scoped promise map has a wider lifetime. A second request is proof of sharing only if the first is demonstrably still suspended.

### What warrants a second pair of eyes

The whole query revalidates child tasks even on hits. Every child needs the correct run-local part state during replay as well as during fresh evaluation.

### Code review instructions

Start at CompilationRun.resolve, then executeSteps and AnalysisManager.answerByParts. Compare the new phase boundaries with the original sequence at 88c1a88.
