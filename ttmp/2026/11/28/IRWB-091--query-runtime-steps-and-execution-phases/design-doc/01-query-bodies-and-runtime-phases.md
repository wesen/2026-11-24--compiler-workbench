---
Title: Query bodies and runtime phases
Ticket: IRWB-091
Status: active
Topics:
    - compiler
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Supported query body forms, scoped part evaluation, reuse and the boundaries of the phase split."
LastUpdated: 2026-11-28T20:02:31.633299704-05:00
WhatFor: ""
WhenToUse: ""
---

# Query bodies and runtime phases

A registered query consumes canonical task parameters, named inputs and artifacts from tracked requests. Its final value must be finite acyclic data accepted by the registered kind. Replay may skip the body when its recorded reads still match. A steps body can suspend between those reads. The synchronous driver accepts a body whose steps answer immediately. The asynchronous driver also accepts promises.

## Decisions

- Give the existing query definition a generator-body form. Compose its generator inside the lifetime of the invocation context. A separate body field distinguishes code from result data and avoids inspecting arbitrary output objects for iterator properties. Keep one execution and replay path.
- The manager already runs one combining root per analysis. Compose that single traversal as steps so a caller driving a transformation can also drive the analysis and its parts. Starting an asynchronous run for every request would make synchronous analyses unusable. Track part content and accounting per run so overlapping revisions see their own input snapshots.
- Keep the pending map at its present scope. A gated test puts two requests for one logical task in flight in the same run. Sharing across runs would require identifying compatible input snapshots and policies.
- Extract the existing blocks into named functions. Keep invocation observations local, keep policy observations separate from replayable evidence, and retain the order of validation, acceptance and storage. Replacing the evaluator with a new state machine would make replay parity harder to review.
- Rename the two exported core symbols and their uses. The transformation type and the persisted protocol have separate callers and meanings.

## Verification

Measure functions from declaration through closing brace. Exercise both cold drivers, suspension, a real separable analysis, and pending overlap. Run the unmodified runtime and conformance assertions, the CPU suites, the pinned corpus comparison, type checking and the site build.

## Later

3B migrates the differential's caches and decides how its callers share a run. Definition interning and domain cache migration belong to other lanes.
