---
Title: Diary
Ticket: IRWB-096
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
LastUpdated: 2026-11-29T10:31:09.024960863-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Establish the contract and the starting surface

I read the intern guide and S3, checked the executable switch against the census and created this ticket before editing source.

**Prompt Context** — The task as assigned:

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-093). Your step is one of them.
>
> Your ticket is IRWB-096. This is a **interpreter refactor and deletion lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-093--consolidation-cleanup-shrink-the-framework-now-old-pass-spelling-labs-only-surface-dead-exports-duplicate-names-without-waiting-for-phases-2-4/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` is this cleanup's design (read sections 1-3 and your lane's part of section 4), with the census in its ticket's `various/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **Protected:** `src/framework/strategy/chain.ts`, `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` are phase 2's inputs: do not delete from them or remove their exports.
>
> ## Your task: lane K3, the strategy interpreter as a handler table, without the unused kinds (design section 4, K3; split S3)
> `src/framework/strategy/interpreter.ts`'s `executeSteps` is 737 lines dispatching over 19 plan node kinds. Six have no domain builder: `conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint`. Their builders are used by tests and labs only (the census in the cleanup ticket's `various/`).
>
> 1. **A handler table:** turn the dispatch into a table of handlers, one function per kind, with the shared state passed explicitly. Every existing plan runs exactly as before; the strategy tests pass unchanged.
> 2. **The six kinds:** move their handlers, builders, IR types and validation to `src/labs/`, as an extension the interpreter accepts through the table. If labs do not use a kind, delete it with its tests.
> 3. **The unused types:** remove the `export` of `strategy/ir.ts`'s unused types wherever `tsc` allows. The census lists 19 with no user.
> 4. **Report** `executeSteps`' length and each handler's, before and after.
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
> - **Scope:** `src/framework/strategy/interpreter.ts`, `ir.ts`, `builders.ts`, `validation.ts`, `editing.ts`, `index.ts` (not `chain.ts`, which is protected); new files under `src/labs/`; the strategy tests. Not `src/framework/contracts/`, `passes/`, `core/`, `ir/`, `dataflow/`, `check/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-096:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did** — Created the ticket with docmgr's path template for November 28. Installed the locked dependencies with npm ci --offline --ignore-scripts and built the starting sources with Node v24.18.0. Copied the coordinator's census script changing only its output directory. Ran it at 5d0b369.

**Why** — Imports and actual dispatch arms determine what can move and what coverage must survive.

**What worked** — The build passed. There are 13,181 framework TypeScript lines, 459 exported names and 23 nobody symbols across the six owned files, including 19 in ir.ts. The census inspected 352 files.

**What didn't work** — `ls -d node_modules dist` reported “ls: cannot access 'node_modules': No such file or directory” and the same for dist. The offline install and build supplied both. `node --test tests/framework/c0-laws.test.mjs` reported only “tests 1” at file granularity. Adding --test-isolation=none exposed 10 passing tests, one expected TODO and the 459-name diagnostic.

**What I learned** — The tests count 13 kinds. Labs import verify and checkpoint from the framework in two files. Import-only edits there need a path-scope decision.

**What was tricky** — Several ordinary method names resemble these builders. The symbol-resolved census distinguishes them. one-runner.test.mjs exercises two composite builders in a driver parity test.

**What warrants a second pair of eyes** — Deleting the all-kinds test wholesale could lose unrelated coverage. Preserve coverage of bindings, trace budgets, failure handling and concurrent scheduling during fixture changes.

**Code review instructions** — Compare the StrategyNode union with the table in the design and the original case labels. Inspect the strategy builder call sites in the census.

## Step 2 — Extract the case handlers and test them before pruning

The design and starting census are committed in 809eb64. I moved the switch arms to contextually typed generator methods and kept the original drivers and node lifecycle.

**Prompt Context** — Step 1, handler extraction and unchanged strategy behavior.

**What I did** — Replayed the arm extraction with scripts/02-extract-handlers.py. Each handler receives a node and its invocation state. The visit wrapper still checks cancellation around the call, freezes the output, binds it and closes the trace. Added scripts/03-lengths.mjs for inclusive case/function measurements.

**Why** — Testing the move before changing fixtures isolates dispatch mistakes from deletion effects. Returning directly from a generator uses the existing scheduling boundaries.

**What worked** — npm run check and npm run build passed. The unchanged strategy and one-runner files passed all 43 tests under node --test --test-isolation=none.

**What didn't work** — The first git add and commit returned “fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/k-k3-am-irwb-096/index.lock': Read-only file system”. Retrying those Git operations with sandbox escalation committed the design.

**What I learned** — The mapped handler type checks every discriminant when the table is defined. Its dynamic lookup needs the node/key correlation restored at one invocation site.

**What was tricky** — An attempt records its skipped fallback after its body returns. Returning directly from the body would skip that evidence. The extracted function stores the successful result across the skip call.

**What warrants a second pair of eyes** — The worker semaphore and yield boundaries inside the shared call implementation are observable in cancellation tests.

**Code review instructions** — Compare the handler bodies against their original case clauses and the common completion path after dispatch. Review the AST line probe separately from the extraction script.

The first historical measurement, `node scripts/03-lengths.mjs 5d0b369` (ticket-relative script path), failed with “Error: spawnSync git EPERM”. The probe now reads historical source from standard input. Piping git show into it avoids needing a child process and makes the input revision visible.

## Step 3 — Prune the independent composite kinds and check consumers

Committed the tested handler extraction in c7c7ebf. I then removed the conditional, forEach and scope arms, their types and builders, validator cases and child traversal. I also tried the parallel deletion against the full TypeScript program.

**Prompt Context** — Step 1, delete kinds without lab users and privatize the census candidates.

**What I did** — Removed all 19 unused IR exports. Deleted the two unused selection-report types and the item/index reference implementation attached to forEach. Ported mixed fixtures to sequence, repeat or attempt for the same child-slot, lexical-scope and skipped-trace coverage. Deleted the dedicated forEach test and the deleted-kind portions of mixed tests.

**Why** — The compiler checks type consumers outside the builder census. The existing one-runner parity test can still calculate the same two numbers from its selected branch input.

**What worked** — With parallel retained, npm run build and the 42 surviving targeted tests passed. The mixed all-kinds test exercises every remaining kind.

**What didn't work** — Removing all four composite kinds and running `npm run check` produced “src/workbench/workbench.ts(797,14): error TS2678: Type '\"parallel\"' is not comparable to type ...”. The explainPlan printer shares that case with sequence. I restored parallel pending permission for the workbench edit instead of widening StrategyNode.

**What I learned** — Zero domain builder calls and zero domain consumers are different. The TypeScript workbench explains persisted plans too.

**What was tricky** — The one-runner file includes unrelated compiler tests. Only the strategy plan fixture needs editing.

**What warrants a second pair of eyes** — The all-kinds cardinality follows the actual union size. The deleted item/index assertions had no surviving execution context.

**Code review instructions** — Look at the deletions in ir.ts alongside validation.ts and editing.ts. Diff the strategy tests against 5d0b369, especially the retained [2, 13] driver result and the skipped-record budget.

## Step 4 — Give leaf extensions the same validator and execution path

The three independent deletions and export cleanup are in 9cdcb11. I added a leaf extension API while the two labs imports and the workbench printer remained pending. Both remaining lab-built operations are leaves.

**Prompt Context** — Step 1, accept extensions through the interpreter's table.

**What I did** — Added a TypeScript node map open to module augmentation. Each registered leaf supplies allowed fields, a validator and a generator. The generator receives current, evaluation, algorithm-call and evidence operations bound to its visit. The same table dispatches core and extension handlers. The two existing observation schemas now use the leaf validator. Registration is additive and rejects duplicate kinds.

**Why** — All plan APIs reach the same validator, including direct serialization and editing calls. Leaves have no child slots. Keeping their functions outside the plan preserves fingerprints and JSON round trips. Exposing a separate raw schema installer through the public barrel could allow validation without execution, so the barrel exports only the normal validation operations.

**What worked** — scripts/05-extension.mts compiled in strict NodeNext mode against the built declarations. Node 24 ran that TypeScript file directly. Its fresh kind started unknown, then composed with a core sequence, validation, insertAfter, serialize, deserialize and walk. Both drivers produced the same value and evidence.

**What didn't work** — No failure in the external leaf probe. The real builder imports still point at the framework from two existing labs files. Adding a reverse framework-to-labs import would violate the repository layering test.

**What I learned** — Binding the trace record in the visit wrapper also shortens ordinary handlers. For example the apply handler can use one call expression while the algorithm semaphore and evidence records stay in the invocation.

**What was tricky** — chooseBest evaluates metric arguments against a candidate's value, so bound template evaluation still takes an optional current value. A fork's skipped branch needs its own frame and slot.

**What warrants a second pair of eyes** — Installed definitions last for the module's lifetime. A kind cannot replace another kind. The extension is for leaves only, which lets the existing child traversal and edit functions serve them without callbacks.

**Code review instructions** — Trace registerStrategyLeaf through schema registration and generator dispatch. Compare the input to the metrics call and the slot passed to skip against the original case. Run scripts/05-extension.mts after npm run build.

## Step 5 — Start the CPU oracle and capture suite evidence

I ran an intermediate acceptance pass and prepared the same command list for the final sources. Each test directory gets an isolated TAP receipt. The suite loop filters GPU filenames before launching Node.

**Prompt Context** — Step 1, acceptance and reproducible evidence on the final source tree.

**What I did** — Added scripts/04-acceptance.sh with the build, typecheck, site, immutable baseline check and per-directory test commands. Started it in a private tmux session. The script runs one test file at a time to limit contention on this machine.

**Why** — The isolated runner emits test counts and the c0 metric. A separate session socket keeps this work independent of other sessions.

**What worked** — The intermediate baseline printed “no differences from” the coordinator's main.json. The intermediate framework suite passed 245 with zero failures and one expected phase-5 TODO.

**What didn't work** — `tmux -L irwb096-acceptance new-session -d -s gates "bash …/scripts/04-acceptance.sh"` reported “error connecting to /tmp/tmux-1000/irwb096-acceptance (Operation not permitted)”. Sandbox escalation for that session succeeded.

**What I learned** — A plain test run inside the restricted shell can report one summary per file. Normal tmux execution with process isolation gives individual test counts.

**What was tricky** — Some Typed corpus tests take substantially longer than the targeted strategy tests. The final evidence must come from a run after the last source edit.

**What warrants a second pair of eyes** — The c0 size target is already a TODO at the starting revision. Its expected failure is distinct from the suite failure count.

**Code review instructions** — Audit the filename filter and baseline check mode in the script. Review the final counts in the report against the TAP summaries.

## Step 6 — Measure the committed sources and review every changed test

I committed the extension interface in 6ea45f5 and reran the census against that source. I also reviewed every changed test hunk against 5d0b369 for the report.

**Prompt Context** — Step 1, per-file census, handler lengths, test inventory and final gates.

**What I did** — Ran scripts/01-census.mjs and 03-lengths.mjs, counted tracked framework lines, ran c0-laws and checked the extension probe against the emitted declarations. Started a fresh acceptance run from the committed sources after stopping the private intermediate job by its recorded PIDs.

**Why** — The initial suite run overlapped later source work. The final run needs a single source revision. The pre-edit census remains retrievable at the design commit.

**What worked** — c0 reported 443 names. The TypeScript tree has 13,029 lines. The owned census fell from 23 to 5, and ir.ts fell from 19 to zero. The AST gave 369 lines for executeSteps and the per-kind values in the report. The targeted suites passed 42 tests, and the strictly typechecked external leaf ran under both drivers.

**What didn't work** — A sandboxed `pstree -p 1629159` had no output for the escalated tmux job. Running the inspection with escalation identified its exact acceptance shell and Node runner. The stop targeted the dedicated session's parent-checked PIDs. No process-name signal was used.

**What I learned** — The new exported registrar is counted as nobody because the census excludes ticket probes. The pre-existing four other empty rows are interpreter entry points or exception types.

**What was tricky** — The report distinguishes deleted behavior from assertions about surviving behavior, and records both TypeScript-only and all-file denominators for the line measurement.

**What warrants a second pair of eyes** — The requested leaf relocation and the fourth composite deletion still need the three caller-file edits described in the report.

**Code review instructions** — Compare the report to the c0 diagnostics and the census's empty users maps. Check the per-test inventory with git diff 5d0b369 -- tests/framework/strategy.test.mjs tests/framework/one-runner.test.mjs.

## Step 7 — Finish the CPU gates and publish the receipts

The final acceptance script reached its completion marker. All six directories have complete TAP plans, and the oracle compared the existing coordinator baseline successfully.

**Prompt Context** — Step 1, final report, commit and acceptance.

**What I did** — Captured the six TAP files, check, build, site and baseline logs. Recorded the exact pass/skip/TODO breakdown and per-file changes in the report. Verified formatting for all six framework sources. Added a receipt-directory argument so the exact final commit can be checked separately.

**Why** — Test counts distinguish optional cases from failures and the existing surface target. A cleanly exited acceptance command checks the baseline script's status as well as its text.

**What worked** — 803 passed, zero failed, three skipped and one TODO. The corpus oracle printed “no differences from” main.json. The site build and both tsc commands succeeded. Labs passed 67 tests with their existing import paths.

**What didn't work** — No acceptance gate failed. The scope requests for the two labs import locations and the workbench renderer remain outstanding.

**What I learned** — The receipts corroborate a behavior-preserving handler split for retained operations. The difference between a domain builder and a domain reader matters for the remaining deletion.

**What was tricky** — The isolated test runner labels its expected TODO as a TAP “not ok” line while reporting fail 0 and todo 1. The report gives both counts.

**What warrants a second pair of eyes** — Compare every named pending file to the explicit lane boundary before migrating the remaining kinds.

**Code review instructions** — Start with the report and the six TAP footers. Use scripts/04-acceptance.sh from the worktree root for the full gate, or build and run scripts/05-extension.mts for the short external-extension example.
