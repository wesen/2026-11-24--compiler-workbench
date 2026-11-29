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

**Prompt Context** — “Your task: lane K3, the strategy interpreter as a handler table, without the unused kinds (design section 4, K3; split S3)”. The request requires design-first commits, explicit shared state, preservation of corpus evidence, deletion of unsupported kinds, a per-kind measurement and CPU-only acceptance.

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
