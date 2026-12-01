---
Title: Query pipeline and corpus design
Ticket: IRWB-138
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:01:07.626780603-05:00
WhatFor: ""
WhenToUse: ""
---

# Query pipeline and corpus design

The supported inputs are Q1 SQL modules accepted by the existing parser and binder, the logical origin artifacts compiled from them, and databases that satisfy the declared catalogs. The cost modes are estimate and work. The CLI accepts a SQL file, an optional cost mode, an optional declared query name and an optional nonnegative row display count.

Compile to a logical artifact. Run one framework sequence of attempted rewrites and a checked choice on the rewritten module. The proposer builds optimizer, syntactic and naive alternatives in that order. It supplies the rewritten module to lowering, which determines the relation from its existing float policy. Running separate chains and composing their certificates would require assembling publication and choice records across runs. The existing proposer and bound join step provide those records in one run. The result carries the origin, physical artifact and certificate. Explain walks the published revisions in the certificate and uses the algebra printer. An adapter-only rendering would lose the expression details the CLI needs.

The default exact cost sums the physical-plan estimates for the entire module. The work cost sums executor work on a fixed seeded database with the catalog's row counts, shared across the alternatives. Existing correctness generators draw small random tables. Extend the query generator with a catalog-sized sample rather than use small-case sizes or encode data generation in the strategy. Test and report each chosen module strategy's costs per query. For large measurement cases, report an explicitly scaled catalog and run both choices against it. Wall-clock cost stays outside this lane because the guide's timing probe found wide variation.

Add statistics to the university schema and a snowflake with a large fact and selective dimension predicates. Keep the corpus independent of optimizer internals. Compare join-tree shape by scan alias to verify reordering, since node IDs and moved predicates alone can change under rewrites. Check the chosen physical plan against the origin outside the chain, using the existing observation and certificate relation. The bounded small-database test projects each query to its referenced tables before enumeration.

## Later

- Generic plan view in Q-W.
- Framework support for deciders to declare analyses in the runner's analysis manager, as described by Q-E2.
