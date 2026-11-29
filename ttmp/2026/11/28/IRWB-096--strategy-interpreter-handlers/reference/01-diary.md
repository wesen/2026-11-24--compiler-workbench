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
