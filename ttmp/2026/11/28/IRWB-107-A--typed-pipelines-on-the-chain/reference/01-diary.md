---
Title: Diary
Ticket: IRWB-107-A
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
LastUpdated: 2026-11-29T16:44:33.959282059-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Establish the migration boundary

Read the phase guide, round design, merged chain and port reports, then traced the four entry points. The branch starts at 717f183.

**Prompt Context** > Replace them with one term builder and one runner, as guide 7.1 sketches:

**What I did** Created this dated ticket with docmgr and recorded the design before editing source.

**Why** Baseline checks must isolate the change made by each migration.

**What worked** Node v24.18.0, npm run build and the c0 census worked. The start is 384 framework names and 42,358 combined lines.

**What didn’t work** npm ci --offline --no-audit --no-fund initially failed with “spawnSync …/node_modules/esbuild/bin/esbuild EPERM”. The approved offline retry installed six packages.

**What I learned** The merged outcome uses result.artifact. The SSA loop preserves 300 characters of raw error text.

**What was tricky** Fused prepares and checks can finish out of order. Stepwise revisions need immediate publication.

**What warrants a second pair of eyes** Review callback order and timestamps with unchanged or ineligible steps between deferred steps.

**Code review instructions** Read the design alongside runChain and the original entry points.

## 2. Move the artifact entry point

runPipeline now builds a sequence of checked attempts and projects the certificate into its existing public step records. Deleted the unused plan module and its sole test.

**Prompt Context** Step 1, migration one.

**What I did** Used the merged strategy API and orThrow, retaining the supplied start, origin, manager and raw rejection text.

**Why** The runner already handles analysis needs, publication and the refusal phase filter.

**What worked** The build passed. Four refusal-matrix tests ran at this boundary, including the three entry points still on their original loops. All seven outcome-consumer tests passed.

**What didn’t work** git rm src/typed/strategy.ts initially reported “index.lock: Read-only file system”. The authorized retry staged the deletion. tmux -L irwb107a new-session initially reported “Operation not permitted”; the approved dedicated session ran the oracle.

**What I learned** The frozen pass registries still permit scoped test plants in the nested obligations.

**What was tricky** An unchanged or refused step must report the preceding revision, including a non-r0 start.

**What warrants a second pair of eyes** Inspect the no-result projection and the preservation plant, which computes loops before applying lvn.

**Code review instructions** Compare each PipelineStep field with the old loop and run tests/typed/outcome-consumers.test.mjs.
