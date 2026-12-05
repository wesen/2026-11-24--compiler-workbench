---
Title: Case preparation
Ticket: IRWB-076
Status: active
Topics:
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:54.116295933-05:00
WhatFor: ""
WhenToUse: ""
---

# Case preparation

For deterministic differential generators over the supported case values, hash each case with the existing tagged encoding and hash the ordered list of fixed-width fingerprints. This bounds temporary encoding space by the largest case plus one digest per case. A streaming encoder for every nested value costs more implementation work and Candela only exceeds the string limit when cases are combined.

Add an optional case-input fingerprint to the framework's existing four-entry cache. For Typed, combine the complete generator configuration with the origin revision. Snapshot caller inputs when constructing the definition. On equal declared dependencies reuse the case array immediately. Ordinary baseline keys retain their checked promise on every hit. Checking each arbitrary key only on its first hit would miss the existing regression where cases change on its third use.

Measure unchanged F44 against this patch with IRWB-069's paired E1, rotating two edits through each arm. Use the three controlled chess sizes and Candela. If warm edits approach the 684 ms prototype, retain the existing closure verdict keys and worker path. A separate analysis would add a second implementation of a check with asynchronous effects.
