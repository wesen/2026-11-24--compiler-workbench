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

## Step 2 — Extract phases and rename the core symbols

Moved the original blocks into beginInvocation, withContext, checkReplay, replayChanges, publishReplay, accept, canonicalize and storeResult. Retained the original dependency-set closures and recordDerivations. Renamed every reference to the two core declarations.

### Prompt Context

See step 1.

### What I did

Moved the original blocks into beginInvocation, withContext, checkReplay, replayChanges, publishReplay, accept, canonicalize and storeResult. Retained the original dependency-set closures and recordDerivations. Renamed every reference to the two core declarations.

### Why

A dedicated frame retains the observation arrays and policy state across suspension. Pulling each block out before extending query bodies isolates mechanical movement from new behavior.

### What worked

npm run check and npm run build passed. The six targeted runtime, policy, extension and conformance files passed all 48 cases with --test-isolation=none. The TypeScript source-file probe found 446 lines in the original executeSteps.

### What didn't work

The default node --test invocation in the sandbox displayed only six file-level passes. In-process execution exposed the individual test counts. The first size probe also included property accesses, so its declaration filter needs tightening.

### What I learned

Two additional test files import the class, pass-policy and run-extensions. The transformation Pass is an intentional separate declaration.

### What was tricky

The replay hit accepts policy before touching the cache or publishing. The miss validates the canonical copy before constructing its artifact.

### What warrants a second pair of eyes

Check that replayed and newly computed derivations are recorded only after policy acceptance.

### Code review instructions

Review git diff -w 755bb35 in runtime.ts. Compile and run the six existing test files without process isolation.

## Step 3 — Compose suspended parts under the caller’s driver

Introduced the steps body and tracked requireSteps dependency. A separable analysis delegates to a single-root traversal, with part state keyed by its run ID. Added gated regression tests covering cold execution, overlap, closure and early cutoff.

### Prompt Context

See step 1.

### What I did

Introduced the steps body and tracked requireSteps dependency. A separable analysis delegates to a single-root traversal, with part state keyed by its run ID. Added gated regression tests covering cold execution, overlap, closure and early cutoff.

### Why

Choosing the async runtime entry point unconditionally would cause synchronous transformations to refuse even pure analyses. Composing generators also lets cancellation unwind hook lifetimes.

### What worked

The Promise.withResolvers probe resumed with 17 on Node 24.18.0. All four new tests and the 14 existing runtime-sync, separable and conformance tests passed with --test-isolation=none.

### What didn't work

No command failed in this step. Source review found that moving driveSync outside the request's failure recorder can lose a synchronous refusal. Checking that edge before qualifying the code.

### What I learned

The per-run part map is request state. The runtime still owns every result cache, fingerprint check and early cutoff decision.

### What was tricky

The first revision can resume after the second has finished. Its input snapshot, second part content and report must all refer to its own run.

### What warrants a second pair of eyes

Review how the synchronous driver closes nested generators and how two requests share the same logical identity.

### Code review instructions

Start with tests/framework/query-steps.test.mjs. Compare resolveSync and replayChanges against commit 8b7dd23.

## Step 4 — Restore the child failure boundary and measure the split

Added a regression that warms a parent, changes its child to answer asynchronously, and asks the synchronous parent to use its fallback. Moved dependency context operations out of scoped hook execution and preserved failure memoization at the child boundary.

### Prompt Context

See step 1.

### What I did

Added a regression that warms a parent, changes its child to answer asynchronously, and asks the synchronous parent to use its fallback. Moved dependency context operations out of scoped hook execution and preserved failure memoization at the child boundary.

### Why

Replay must treat a refused old child as a miss, allowing the parent to execute and catch the same child failure. Closing the parent at the child’s promise would lose that behavior.

### What worked

The regression failed before the fix and passed afterward. The focused set now passes all 59 cases. executeSteps measures 45 lines after the split. The async resolve method still installs the same pending promise before scheduling work.

### What didn't work

`node --test --test-isolation=none --test-name-pattern='synchronous replay' tests/framework/query-steps.test.mjs` failed with `Error: Task fallback: a step answered asynchronously; use the asynchronous driver`. `node …/scripts/01-phase-sizes.mjs 88c1a88` hit `Error: spawnSync git EPERM`, and `tmux -L irwb091 -f /dev/null new-session -d -s probe 'true'` hit `error connecting to /tmp/tmux-1000/irwb091 (Operation not permitted)`. Both probes succeeded with escalation.

### What I learned

An independently driven synchronous child has its own refusal boundary. A sequential traversal owned by an enclosing generator must be closed with that generator instead.

### What was tricky

The enclosing, asynchronous and synchronous calls share one executeSteps. Only scheduling, child refusal boundaries and delegation differ.

### What warrants a second pair of eyes

Verify the child is called once in the second run, including both replay and the parent’s fallback attempt.

### Code review instructions

Run the five tests in query-steps.test.mjs and inspect dependencyContext, resolveSerialSteps and replayChanges.
