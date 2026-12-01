---
Title: Physical operators and lowering
Ticket: IRWB-133
Status: active
Topics:
    - query
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:18:53.043367868-05:00
WhatFor: ""
WhenToUse: ""
---

# Physical operators and lowering

## Inputs and contracts

Accept Q1 bound logical modules and finite databases matching their catalog, including NULL, repeated rows, empty tables and integral FLOAT literals. Interpret all section 3.2 physical operators. Validate the physical graph by reusing logical typing and checking side-local join keys and the sorted-input requirements. A second independent relational type checker would duplicate Q0.

## Executor

Use the framework adapter to expose tables, queries, operators and ordered input edges. Materialize each physical operator in TypeScript. Implement both build sides of a hash join and sorted duplicate runs for merge joins. Keep strict errors. For arithmetic residuals evaluate the expression on all pairs, while total residuals need only be evaluated on matches. Count the extra pair visits. Restrict merge enforcers to keys that cannot raise when speculatively sorted. A nested loop everywhere is simpler but conceals the measured operator choice.

Use arrival-order addition over non-NULL FLOAT arguments of hash SUM/AVG, the library exact sum for sorted aggregation and exact INT totals in both. The naive planner uses sorted aggregation. The rule planner can keep exact grouping when a rounded result could change a filter. Comparing all floating results as exact would reject ordinary cancellation.

## Lowering and evidence

Validate named deterministic planner choices against the actual input in eligible. Emit the physical tree and explicit correspondence in one cross-IR prepare. Preserve node ids and mint distinct enforcer ids. Reuse compatible input sort prefixes. Use Q-B's origin differential, with exact or within selected from actual aggregation and static argument types. The framework declares a step's relation before execution. Specialize the step against the logical module and guard its relation at eligibility. A fixed within claim would weaken integer and sorted plans.

Use explicit correspondence because a framework derivation has one label and computes same-id survival. Record the planner and its choices in the pass report. The executor and validator will share physical column typing. The reference scalar evaluator is private to Q-B. Its extraction is a follow-up for the coordinator.

## Verification and later work

Compare both fixed planners on every corpus query on the requested 100 databases and exercise strict error witnesses, mixed directions, NULL groups, both summations, enforcer provenance and each operator mutant. Run the specified CPU suites and read-only oracle.

- Later, Q-E2 supplies the cost planner.
- Later, Q-F assembles strategy choice and Q-W renders the adapter.
