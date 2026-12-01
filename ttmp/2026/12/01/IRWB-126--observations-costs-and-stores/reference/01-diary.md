---
Title: Diary
Ticket: IRWB-126
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:38.479437739-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: Read the brief and design the measurement library

The lane adds shared observations and stores, with device sampling supplied by the caller. The design is committed before code.

### Prompt Context

> Your ticket is IRWB-126. This is a framework library lane ... observations, costs and stores ... Create `src/framework/measure/observations.ts`, `cost.ts`, `index.ts` ... and the Node-only entry ... Keep a detailed diary ... Write your design note before you change code and commit it first.

The complete task is the user message in this session; the quotation identifies its lane and sequencing requirements.

### What I did
Read the guide and coordinator reconciliation; created the ticket with docmgr; inspected Steps, the public API test, and census. Wrote the design note. Before: 369 framework declarations, 192 barrel names, framework index 304 lines, public API test 133 lines, query 322 lines.

### Why
The guide requires interleaving and cross-domain reuse while keeping Node code out of the browser.

### What worked
`npm run build` and `node tests/framework/c0-laws.test.mjs` passed; direct execution prints diagnostics.

### What didn't work
`node --test tests/framework/c0-laws.test.mjs` before build failed with `test failed`; after build it passed but Node's test runner suppressed child diagnostics. Direct execution printed the census.

### What I learned
The framework uses generator Steps for both synchronous and asynchronous execution, and the barrel only exposes names imported by domains.

### What was tricky
The specification asks to record shuffled order without naming a field; the design adds session rounds.

### What warrants a second pair of eyes
The chosen fresh semantics and per-round sampler calls should be checked against the future consumers.

### Code review instructions
Read the design note and guide sections 6.5 and 7.3 first.
