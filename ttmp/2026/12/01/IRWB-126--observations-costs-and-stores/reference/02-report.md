---
Title: Report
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
LastUpdated: 2026-12-01T06:10:39.14027631-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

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

## Result

Implemented the portable measurement library and Node-only atomic JSON store. The public barrel remains unchanged: its rule requires a domain importer or domain test, and adding either is outside this lane's file scope. The first consumer must add its names to `src/framework/index.ts` together with its imports. The library's own tests import its sub-barrel. No GPU work was run.

## Files

- `src/framework/measure/observations.ts`: observation, session, memory store and deterministic session keys.
- `src/framework/measure/cost.ts`: synchronous/asynchronous exact costs and sampled session acquisition, deduplication and recorded interleaved rounds.
- `src/framework/measure/index.ts`: portable module exports.
- `src/framework/measure/file-store.ts`: atomic file-backed session store.
- `src/framework/node.ts`: Node-only file store entry.
- `tests/framework/public-api.test.mjs`: permits Node entry in approved Node-only modules and rejects browser-reachable imports.
- `tests/framework/c7-measure.test.mjs`: scripted and concurrent store tests.

## Tests and measurements

- Deduplication/reuse/append/key-set separation: verifies one sample per unique key, no extra sample on reuse, growth, and new sessions.
- Fresh: verifies repeated calls bypass the store.
- Exact cost: verifies synchronous values and candidate order.
- File store: verifies round-trip and two concurrent writers produce one complete session.
- Browser reachability: verifies site-reachable modules do not import the Node-only entry.
- `npm run check`, `npm run build`, Prettier on new TypeScript files, and `node tools/build-site.mjs`: passed.
- `c7-measure`: 4 passed; `public-api`: 5 passed.
- CPU suite: 128 files, 124 passed and 4 failed in sandbox. The four were rerun with escalation: 15 individual tests passed, 1 skipped, 0 failed. The first run's failures were child-process sandbox EPERM (one manifested as empty JSON).
- Baseline check: `no differences`; inline on attention timing 0.562 -> 1.191 ms per application (timing is diagnostic, not a baseline difference).
- Framework declarations 369 -> 378; public barrel names 192 -> 192. Query lines 322 -> 322. Framework file lines: index 304 -> 304; node 0 -> 2; cost 0 -> 118; file-store 0 -> 34; measure index 0 -> 4; observations 0 -> 39. Public API test 133 -> 154.

## Limitations and later

No new main-barrel names are added without an in-scope first domain importer. No per-kernel timing or real measurements were in scope. Concurrent file writes publish a complete winner; they do not merge independently extended sessions.
