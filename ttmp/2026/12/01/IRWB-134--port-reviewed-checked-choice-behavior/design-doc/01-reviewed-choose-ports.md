---
Title: Reviewed choose ports
Ticket: IRWB-134
Status: active
Topics:
    - framework
    - strategy
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T08:15:55.900200975-05:00
WhatFor: ""
WhenToUse: ""
---

# Reviewed choose ports

This port covers ordered, nonempty alternatives supplied as an array or produced from the current artifact. Names must be distinct and nonempty. Alternatives use the existing chain term and cost types. Both drivers accept exact costs. Sampled costs use the asynchronous driver for a measured run and either driver for explicit pending inspection.

| Decision | Implementation and simplest alternative |
| --- | --- |
| Fused discharge | Drain deferred work before a choice and at the end. The alternative of draining only at the end costs unchecked prefixes. Publishing each drained segment breaks atomicity, so keep the same held records through suffix and spanning checks. |
| Pending and owed | Run the proposals in order and use the first result when any result is owed or the caller requests pending. Trying only the first proposal fails for a refused incumbent. With no result, preserve the first refusal and list every alternative. The sampled driver guard skips only explicit pending. |
| Names | Validate the ordered list at construction and at execution, including proposer output. Construction alone cannot validate dynamic proposals. The validation error comes from `namesOf` and says the choice needs alternatives with distinct, nonempty names. |
| Exact margin | Compare against the first accepted candidate using the requested margin (zero if omitted), then pick the least qualifying value with stable ties. Applying a margin against the running minimum would hide qualifying candidates that differ only slightly from that minimum. Save explicit options for replay. |
| Record and API | Use the first accepted alternative as the comparison baseline, or the first usable result during pending when there is no accepted result. Preserve the refusal phase and id with its evidence. Deriving the source from evidence alone loses the runner's refusal metadata. Exclude `params` at the bind signature and expose the existing decision functions from the strategy barrel. |
| Rollback | Retain each originating publication when moving records. Roll it back through its existing idempotent method, then close phases for preservation cleanup. Rolling back the flattened records directly repeats calls when the originating phase closes. |

Use the existing runner, check evidence and publication mechanism throughout. The same publication transfer serves Tix and query choices. No new comparison thresholds or domain changes are needed. Validate with the review probes, the ported CPU tests, the corpus oracle and the requested suites.

## Later

- Public framework barrel entries for tuning and query clients belong to their integration lanes.
- GPU measurements and per-kernel instrumentation remain outside this port, with the latter deferred by T7-4(a).
