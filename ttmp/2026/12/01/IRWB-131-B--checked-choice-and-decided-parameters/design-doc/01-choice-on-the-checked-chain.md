---
Title: Choice on the checked chain
Ticket: IRWB-131-B
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Supported terms, winner publication, cost comparison and decided parameters."
LastUpdated: 2026-12-01T07:18:14.40546741-05:00
WhatFor: ""
WhenToUse: ""
---

# Choice on the checked chain

A choice takes an ordered, nonempty list of named terms, or a proposer returning one on the current artifact. Terms may nest, change IR and carry spanning checks. Alternatives consume the same input and origin. Costs consume their accepted or unchanged outputs. Exact observations are nonnegative deterministic numbers. Sampled observations are positive finite costs from one session, with increasing positive integer look sizes, a nonnegative margin and alpha between zero and one. Bound parameters are canonical data.

Use the existing generator runner recursively. Keep losing publications private, including held contract executions. Transfer the winner's checked result and held records once. Rerunning only the winner would be shorter but could rerun a proposer, bind or sampled choice and thus publish a different revision. Preserve fused prefix deferral and the enclosing fused chain's single final publication. Forward the chosen steps and their correspondence in order. Recursively keep choices on the chosen path and attach the outer choice last. A standalone choice preserves the selected outcome, including a refusal or unchanged step. Compose meaning with existing evidence and relation operations.

Rank exact observations once, with strict comparison and first-on-tie. For sampled costs ask the cost for the whole accepted set at each look. Compare the lowest-median challenger to the first accepted alternative using only the requested prefix of samples. Stop on holds or fails. Unknown continues through the last look. Use the guide's 2% drift margin, 5/10/15 separation looks and 0.05 family budget split over looks. Record all observations used and comparisons. Avoid a second cache or a second statistical test. Pending prepares the incumbent without timing. Sampled choices require the asynchronous driver even for a synchronous scripted sampler.

Use bind as an inspectable step and snapshot its decided value and fingerprint in the step report. A continuation would hide the transformation. A named environment has no consumer here. The test fixture will use distinct checked revisions and scripted observations to compare both modes, publication counts, and replay.

## Later

- The next domain importers own barrel exports and integration with their planners.
- Measurement metadata and session extension belong to the measurement library.
