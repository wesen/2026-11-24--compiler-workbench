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

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-083). Your step is one of them.
>
> Your ticket is IRWB-091. This is a **framework runtime lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md` explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane's section); the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory's block (term, graph, num), and have your new tests import your module's path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.
>
> **What wave 1 merged** (read its reports in `ttmp/2026/11/28/IRWB-084-*`, `IRWB-085-A-*`, `IRWB-086-*`, `IRWB-087-B-*`): 1A made evidence the framework's own (`src/framework/check/`, `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`; `ObligationEvidence.check` for every obligation; `DifferentialEvidence extends Evidence`; `CheckResult.verdict`; `toCheckResult`, `verdictOf`; the runner's `Application` carries `facts`); 4A' added `rewriteBottomUp` in `stdlib/term/rewrite.ts` and exported Tix's `exprSig`; 4B added SCC in `stdlib/graph` and one call graph in `typed/parts.ts`; 4C moved the error bound to `stdlib/num/error-bound.ts` with a `FloatFormat`.
>
> ## Your task: lane 3A, runtime additions and renames, with S4's phase split (guide section 8.4; design 4.2, 7.2, 12.3; D8)
> The core runtime (`src/framework/core/runtime.ts`) caches tasks with early cutoff. Phase 3 will put every cache of the meaning check on it (3B). This lane prepares the runtime for that, and cleans it up.
>
> 1. **A query body as steps:** a task's body may be written as a `Steps` generator (`core/steps.ts`) and run under both drivers, as the transformation runner already does. Today an asynchronous part is refused (`analysis-manager.ts`, about `:288-294`, the `separable` path). Test a steps-bodied task under the synchronous and the asynchronous driver.
> 2. **One evaluation in flight per key** already exists (`runtime.ts:595-615`, guide finding 16). Verify it with a test of concurrent requests; do not rebuild it.
> 3. **The renames (D8):** `Pass` → `QueryDefinition` and `Compiler` → `QueryRuntime`, in `core/`. `Pass` is also declared in `passes/transformation.ts` with another meaning, which is the clash this removes. Update every importer: `analysis-manager.ts:3`, `src/labs/lab.ts`, `src/conformance/01-runtime.ts`, and the test files. Do not keep the old names as aliases.
> 4. **S4, the phase split:** the runtime's `executeSteps` is 446 lines doing every phase of running a task. Split it into named phase functions: replay check, policy, hooks, dependencies, canonicalization, derivations, storage. It is a move, not a rewrite: the runtime's tests and the conformance check pass unchanged.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** the steps-bodied task under both drivers; the in-flight test; the renames complete (`grep` for the old names in `src/` and `tests/` finds none outside comments that explain the history); the runtime and conformance tests unchanged; the length of `executeSteps` and of each phase function before and after.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/core/*`, `src/framework/contracts/analysis-manager.ts` (the import line and the `separable` path only), `src/labs/lab.ts` and `src/conformance/01-runtime.ts` (the renames only), the test files that name the old types (the renames only), and new tests. Not `src/framework/check/`, `src/framework/passes/`, `src/typed/` or `src/tensor/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-091:`, as you go, so that your last commit always holds working code. Do not push.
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

## Step 5 — Keep refusal evidence on the part invocation

Exercised the existing separable refusal through the manager and inspected the run and invocation records, then retried through the asynchronous driver. Moved the refusal diagnostic to the suspended part so the runtime records it before it unwinds.

### Prompt Context

See step 1.

### What I did

Exercised the existing separable refusal through the manager and inspected the run and invocation records, then retried through the asynchronous driver. Moved the refusal diagnostic to the suspended part so the runtime records it before it unwinds.

### Why

The synchronous caller already received the correct ContractError, but the run itself lacked the reason. This lane promises the same inspection evidence for the old synchronous case.

### What worked

The sixth regression passes. It checks the synchronous error code, failed run and invocation diagnostics, original exception identity on asynchronous rejection, zero published artifacts and a successful retry. The six new cases all pass.

### What didn't work

`node --test --test-isolation=none --test-name-pattern='failure evidence' tests/framework/query-steps.test.mjs` first exposed a fixture mistake, `Error: Expected type type with runtime validator`. Using defineType for the result then exposed the actual regression, `The "string" argument must be of type string. Received type undefined (undefined)`, from the absent run.error.

### What I learned

Closing a generator at a promise differs from throwing at that promise. Giving the part its own refusal lets the normal query failure path retain both levels of evidence.

### What was tricky

The pending part's result is never published after refusal. A detached asynchronous dependency, if already started, must finish before the run releases its registry snapshot.

### What warrants a second pair of eyes

Review the part query's finally and CompilationRun.querySteps' pending-work cleanup.

### Code review instructions

Run query-steps.test.mjs and compare the separable refusal message in the original separable-analysis.test.mjs.

## Step 6 — Use the existing scheduler when a serial traversal meets parallel work

Exercised an explicitly launched dependency beside a delegated steps dependency. The enclosing traversal now hands requests to the existing concurrent resolver whenever parallel work is already pending.

### Prompt Context

See step 1.

### What I did

Exercised an explicitly launched dependency beside a delegated steps dependency. The enclosing traversal now hands requests to the existing concurrent resolver whenever parallel work is already pending.

### Why

A part-by-part traversal is sequential until a query explicitly launches work with ctx.require. At that point all branches need the same pending table.

### What worked

The seven new tests pass. The sibling case runs a shared leaf once and records both parent dependencies. The original async resolve method remains byte-identical to 88c1a88. The first broad run completed with zero failures, three opt-in skips, one round-level TODO and a matching corpus.

### What didn't work

`node --test --test-isolation=none --test-name-pattern='already requested' tests/framework/query-steps.test.mjs` first reported `CompileError: root: Task leaf is being computed asynchronously; await it`. Delegating to resolve when the enclosing traversal has parallel work fixed it. The previous `git add src/framework/contracts/analysis-manager.ts src/framework/core/runtime.ts tests/framework/query-steps.test.mjs …/reference/01-diary.md` hit `index.lock': Read-only file system`; escalated staging succeeded and the refusal fix was committed at 915509d.

### What I learned

The existing pending table handles a diamond as well as repeated roots. Sharing the scheduler at the point a query forks avoids another promise registry.

### What was tricky

A pending sibling can request the same leaf even when the leaf itself has no pending entry yet.

### What warrants a second pair of eyes

Check that an explicitly synchronous request still refuses pending work, and that the delegated path routes through resolve before admitting the child a second time.

### Code review instructions

Run the new sibling test and compare the complete private async resolve method with 88c1a88.
