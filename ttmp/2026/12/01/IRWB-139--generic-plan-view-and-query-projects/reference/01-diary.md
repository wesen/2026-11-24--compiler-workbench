---
Title: Diary
Ticket: IRWB-139
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:51:28.238073413-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Establish the lane and baseline

The Q1 adapters expose operator inputs as dependencies and keep module membership as separate relations. The existing site and compiler build in this worktree with the locked dependencies.

**Prompt Context** — “The view is generic, not a query view.” “Add `V.plan` to `site-src/views.js`: it renders any IR artifact through its adapter, with no knowledge of `src/query`”. The lane also requires SQL projects, four examples, sample results, evidence, tests and an acceptance report.

**What I did** — Read the Q1 guide, coordinator decision and Q-F report, inspected both adapters, project lifecycle, certificate and dock. Created this ticket using docmgr. Ran all five coordinator probes unmodified and built the base with Node 24.18.0.

**Why** — Record the starting measurements and identify the boundary between language compilation and the view before implementation.

**What worked** — Base app.js measures 3,677,946 bytes. The census reports 393 framework declarations and 202 barrel names. Query TypeScript occupies 6,211 lines. Probe 03 composed four pairs with holds/sampled evidence. Probe 04 found the NULL counterexample.

**What didn't work** — `npm ci --offline` failed with `spawnSync .../node_modules/esbuild/bin/esbuild EPERM`. The approved offline retry installed six packages. `node ttmp/2026/12/01/IRWB-123--*/scripts/02-relations.mjs` stopped with `Error: Pass probe.reverse must declare its relation`. It probes an older framework which still accepted unknown relations. In the sandbox the default test runner reported only one file-level result. `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` exposed both census diagnostics.

**What I learned** — Q-F measures costs per module. A query selector can narrow the plans and sample while preserving the certificate’s module scope.

**What was tricky** — The adapter lists table entities first. Visiting in enumeration order alone would put dependencies before the operators that consume them.

**What warrants a second pair of eyes** — Mapping endpoints when unchanged steps occur, and leaving a SQL project for a Typed one.

**Code review instructions** — Read the sibling design note and compare its forest to the input/reads relations in src/query/ir.ts.
