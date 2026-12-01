---
Title: Diary
Ticket: IRWB-129
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:38.696722042-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Read the brief and create the ticket

I read Q1 §§1–2, 3.1–3.2, 4–5 and the decision table, the coordinator's D6 entry, and Q0's model, validator and report before designing the front end.

### Prompt Context

Recorded launch brief (verbatim from the coordinator's prompt file).

> ## Coordinator's note (before launch)
> Q0's report notes that an integral FLOAT literal (`3.0`) is the JavaScript number `3` in `Value`, so a bare literal's type cannot be read from the value. Type literals in the binder from their source spelling and context (the parser sees `3.0`). If a literal's type must be carried in the logical IR (for example for `SELECT 3.0 AS x`, whose output column is FLOAT), report it in your report with the case; do not change `model.ts`. The coordinator decides whether `lit` gains a type.

### What I did

Created IRWB-129 with `docmgr ticket create` and the diary and design with `docmgr doc add`. Checked the toolchain and starting line counts.

### Why

The Q0 validator and shared model define the exact data this lane may emit. Separate parser and binder stages follow the guide and preserve the ability to report positioned name/type errors.

### What worked

Docmgr created the ticket under `2026/12/01`. Node reported v24.18.0. Offline dependency installation succeeded with escalation.

### What didn't work

`npm ci --offline --no-audit --no-fund` failed in the sandbox with `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. The same command succeeded with escalation and installed six packages.

### What I learned

The validator permits output FLOAT over an inferred INT, but integral float spelling is absent in the IR. No front-end step requires a new framework export.

### What was tricky

Sort and output must retain separate scopes. A sort without DISTINCT can read input columns absent from the visible output.

### What warrants a second pair of eyes

Check sort scope, DISTINCT identity, and the limit of what integral floats can communicate through the fixed model.

### Code review instructions

Read the design beside Q1 §§2.3 and 3.1 and compare it with `src/query/model.ts` and `src/query/ir.ts`.
