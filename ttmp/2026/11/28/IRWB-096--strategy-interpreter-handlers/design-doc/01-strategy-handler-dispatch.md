---
Title: Strategy handler dispatch
Ticket: IRWB-096
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T10:31:08.281851994-05:00
WhatFor: ""
WhenToUse: ""
---

# Strategy handler dispatch

The input is a formatVersion 1 strategy plan, validated against pinned algorithms and run through the existing generator drivers. The dispatcher in this checkout has 13 arms. Seven have domain builders. Labs build two leaf operations, verify and checkpoint. Four composite operations have test callers alone.

Extract one generator per kind and pass its invocation state explicitly. Keep creation of records, depth and step budgets, scoped bindings, cancellation, skip traversal, and algorithm scheduling in the common interpreter. Delegate with yield* so moving a case introduces no scheduling point. A switch with smaller case functions would preserve narrowing but would leave extension dispatch as a second path.

First run the existing strategy tests against the whole table. Then remove the four test-only kinds and keep the two lab leaves in a labs module. Let that module contribute the leaf shapes, field checks and handlers to the tables. Use the existing validator, serializer and editor on the resulting plain plans. A separate lab interpreter would duplicate validation and execution. Do not encode executable callbacks in JSON. Keep domain imports independent of labs. Moving the two builders requires changing two existing lab imports, beyond the stated path list. Obtain a scope decision before that edit.

Measure inclusive lines from the original case labels and the new handler declarations, the c0 surface, framework TypeScript lines and census rows without importers. Compare the corpus receipts and run the CPU suites. Later phase 2 owns chain and runner consolidation.
