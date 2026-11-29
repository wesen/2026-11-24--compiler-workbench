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
