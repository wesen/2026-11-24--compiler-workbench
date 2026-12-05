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

## Step 2: Implement and exercise observations

Implemented the portable cost and store interfaces and the separate Node file store, then tested the prescribed cases with a scripted sampler.

### Prompt Context
See step 1.

### What I did
Added observations, exact and sampled costs, deterministic interleaving and recorded round orders; implemented atomic file publication and the browser reachability rule. Added four measurement tests and one public API test.

### Why
Session-local measurements avoid pooling across drift; atomic rename prevents partial JSON when processes compete.

### What worked
`npm run check`, `npm run build`, `node tests/framework/c7-measure.test.mjs` (4 passed), and `node tests/framework/public-api.test.mjs` (5 passed). `node tools/build-site.mjs` built successfully. After census: 378 declarations and 192 public barrel names.

### What didn't work
The first design commit command failed with `fatal: Unable to create .../index.lock: Read-only file system`; escalation allowed the same commit, `defb55c`.

### What I learned
The default test runner hides per-test diagnostics when given files; direct execution exposes the census and individual cases.

### What was tricky
Resuming a session advances the deterministic shuffle stream by the recorded number of rounds. File store writers use unique temporary names and rename within the destination directory.

### What warrants a second pair of eyes
The public barrel has no new exports because the lane cannot add a domain importer within its specified scope. Consumers will need to expose names alongside their first domain import. The optional rounds field records ordering while allowing the guide's minimal session shape.

### Code review instructions
Read `measure/cost.ts` for interleaving, `measure/file-store.ts` for publication, then the scripted and concurrent tests.

## Step 3: Acceptance and report

The baseline oracle matched; the broad suite's four sandbox failures passed on an escalated rerun. The implementation commit is `e77d436`.

### Prompt Context
See step 1.

### What I did
Ran the CPU suites, baseline check, census, site build and formatting; reran four failures outside the sandbox and wrote the report.

### Why
The acceptance requires unchanged language output and all CPU suites, while subprocess tests need the documented sandbox exception.

### What worked
Baseline printed `no differences`. Broad run: 124 of 128 test files passed; the four rerun files passed 15 tests with one existing skip. Targeted measurement tests: 4 passed; public API: 5 passed.

### What didn't work
`node --test tests/typed/*.test.mjs ...` reported failures in `format`, `reference-check`, `candela`, and `site`. Direct reruns showed `spawnSync /home/manuel/.nvm/versions/node/v24.18.0/bin/node EPERM` in three; `reference-check` reported `SyntaxError: Unexpected end of JSON input` after its subprocess returned no output. Escalated `node --test tests/typed/format.test.mjs tests/typed/reference-check.test.mjs tests/workbench/candela.test.mjs tests/workbench/site.test.mjs` passed.

### What I learned
The sandbox's subprocess restriction can hide as a JSON parsing failure, so the escalated rerun was necessary to distinguish it from a regression.

### What was tricky
The test runner summarizes files rather than individual tests under the sandbox; the rerun uses individual test counts.

### What warrants a second pair of eyes
Review future barrel exposure when the first domain imports the library; the design specifies no concurrent session merging.

### Code review instructions
Read the report for the complete acceptance and size census, then inspect the implementation commit and test cases.
