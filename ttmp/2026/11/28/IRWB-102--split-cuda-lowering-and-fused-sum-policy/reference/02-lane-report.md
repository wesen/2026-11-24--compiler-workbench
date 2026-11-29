---
Title: Lane report
Ticket: IRWB-102
Status: active
Topics:
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:19:47.251584556-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane report

## Checkpoint before implementation

The requested IRWB-099 guide and probes are absent from this checkout at 2b32508. The mandatory reading is pending. The design was committed first in efab7eb. Production and tests are still at the starting revision.

| Evidence | Result |
| --- | --- |
| Node / TypeScript build | v24.18.0 / passed |
| Framework exports | 384 |
| TypeScript lines in framework, Typed and Tix | 42,220 |
| C0 laws | 10 passed, 0 failed, 1 existing TODO |
| Old split CUDA source | 28 SHA-256 digests, covering six corpus programs and a row sum, original and split-k inputs, fusion on and off |
| Acceptance suites and three post-change baselines | Pending implementation |

The source probe and its before values are in scripts/. No tests have changed.
