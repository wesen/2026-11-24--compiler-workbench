---
Title: C2 cleanup design
Ticket: IRWB-141
Status: active
Topics:
    - compiler
    - ir
    - framework
    - query
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T10:23:19.099311036-05:00
WhatFor: ""
WhenToUse: ""
---

# C2 cleanup design

The supported inputs are bound logical and physical Q1 plans, the planner's connected breadth-first numbered undirected graphs encoded as 32-bit adjacency masks, rule semantics with explicit finite domains and at least one admissible assignment at level zero, and workbench certificates and row estimates produced by Q1. The existing query pipeline and framework contracts serve these inputs.

- **D4.** Put scalar type inference and operand validation in `ir.ts`. Begin by comparing all three existing functions on every scalar expression and subexpression in the bound SQL corpus. Keep a per-expression corpus fixture derived from that comparison. Using the validator's type switch as the shared function keeps the existing validation checks and lets its caller supply the node-specific diagnostic.
- **D1.** Export the order transfer through one logical operator from `normal-form.ts`. A precomputed map would be convenient for both clients, but the normal-form skeleton also visits leaves of bag blocks with order disabled and retains that local context. The shared transfer keeps both traversal policies.
- **D2.** Move planner inputs into one query module. It holds operator selection helpers and SPJ block analysis, independent of the transformations that consume it. Combining the passes and the planner would also remove module cycles but would mix proposal, validation and lowering. Check both source structure and emitted runtime imports with a local dependency-graph probe.
- **S1.** Move DPccp connected-subgraph/complement enumeration to the graph library. Keep the order of enumeration, since it breaks equal-cost ties in the planner. The planner and the moved brute-force fixture exercise the graph primitive directly. A second production use would be enumerating factorizations of connected tensor contraction graphs.
- **F8.** Prepare the finite differential from `CaseSemantics` next to the library's other case campaigns, using its Cartesian product. Inject execution at the boundary. Importing the framework runner from the stdlib would invert the tested layering, while using `enumerateCases` alone would stop after the first disagreement and change the evidence counts. Keep Q1's evidence adaptation and the existing differential execution. A second use is a finite Typed rule campaign that needs all comparison counts.
- **W1, W2, W4.** Prepare estimate text and comparison labels in the workbench projection. Keep numeric attributes and original choice records available to API clients. Formatting in the template would be simple for estimates, but resolving comparison names there would couple the renderer to evidence key syntax. Bound the table's scrollport to the certificate panel and allow long claims to wrap.

## Later

Per-query strategy choice and the C1 framework changes remain outside this lane. GPU checks belong to merge acceptance.
