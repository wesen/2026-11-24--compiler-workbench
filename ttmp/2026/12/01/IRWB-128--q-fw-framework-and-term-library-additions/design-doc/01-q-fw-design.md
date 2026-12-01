---
Title: Q-FW design
Ticket: IRWB-128
Status: active
Topics:
    - framework
    - compiler
    - query
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:53.936498375-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-FW design

## Composition

Given two relation records, check that both kinds are supported before applying the existing exact/within table for one observation. Checking only the second kind would still allow an unknown first kind to survive or be overwritten by a later bound. Observation names and anchors retain their current interpretation.

## Differential evidence

Use the shared tally for synchronous, invariant and delegated checks. The caller declares that the generated cases cover the named finite domain and, separately, whether a disagreement soundly refutes the claim. Complete agreement with exhaustive coverage gives a proof with that domain as the premise. Partial agreement keeps its current sampled verdict, including when some cases are inconclusive. A sound disagreement gives a proved failure independently of enumeration, and the first case remains available as the witness even when the counterexample list is capped at zero. Delegated disagreements carry the same soundness premise as local disagreements when the caller sets `soundCompare`. Existing method, reason, counts and verdict rules continue to describe the differential run. A separate exhaustive checker would duplicate the tally, reuse and delegation paths.

## Innermost term rewriting

Accept finite terms and finite replacement trees through the existing signature, rebuild and indexed-rule interfaces. Accept an optional nonnegative integer `maxRewrites`, with the guide's default of 10,000 actual rule firings as a safeguard for cyclic rules. Revisit replacements and normalize their children before matching the replacement root again. Preserve rule priority, guards, templates and callbacks through the existing matcher and shared rule application.

Use an explicit traversal stack so a growth rule can reach the firing bound without consuming the JavaScript call stack. A recursive walk is shorter but ties supported tree depth to that stack. Repeated bottom-up sweeps can fire an enclosing rule before a newly introduced child is normal, so they do not implement this strategy.

Return `{ term, rewrites, exhausted }`. At the limit, check for a pending match without applying it. Report exhaustion only when a match is blocked. Rebuild the path to the stopped site so the returned tree contains all completed firings, and leave unvisited siblings intact. The firing budget bounds applications, while traversal cost depends on term sizes and rule matching.

## Later

- IRWB-122 owns validation of relation overrides in the chain.
- Query lanes add barrel exports when their first domain import or qualifying test lands.
- Q-D supplies the first domain client of innermost rewriting. Nested arithmetic identities are a second use when a Typed pass needs to revisit replacements.
