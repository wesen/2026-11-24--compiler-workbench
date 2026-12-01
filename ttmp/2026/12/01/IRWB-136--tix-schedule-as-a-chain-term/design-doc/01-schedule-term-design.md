---
Title: Schedule term design
Ticket: IRWB-136
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T08:59:10.397031579-05:00
WhatFor: ""
WhenToUse: ""
---

# Schedule term design

## Executive Summary

<!-- Provide a high-level overview of the design proposal -->

## Problem Statement

<!-- Describe the problem this design addresses -->

## Proposed Solution

<!-- Describe the proposed solution in detail -->

## Design Decisions

<!-- Document key design decisions and rationale -->

## Alternatives Considered

<!-- List alternative approaches that were considered and why they were rejected -->

## Implementation Plan

<!-- Outline the steps to implement this design -->

## Open Questions

<!-- List any unresolved questions or concerns -->

## References

<!-- Link to related documents, RFCs, or external resources -->
## Supported inputs

Schedule a valid Tix function starting at its initial schedule. With a supplied 7C-1 SchedulePlan, use its fusion, loops, warps and split fields, letting its split field override the caller's split strategy. The CUDA lowering continues to check eligibility of supplied fusion groups before preparing the lowering. With no plan, the caller selects the plain or split strategy and whether to fuse.

## Decisions

- Build the sequence with framework bind and runSync. Fusion runs first, loop selection sees the grouped schedule, and warp selection sees the tiled schedule. Keeping the old plan interpreter for defaults and applying explicit plans directly would preserve revisions but leave two scheduling paths and duplicate the binder.
- Omit disabled phases. The plain fused default binds fusion and loops. The split fused default adds warp lanes. Legacy unfused lowering runs the empty sequence. An explicit plan can ask for warp lanes independently of split-aware tiling. Binding empty loop or warp choices would add result entries, even if revisions remained equal. The empty sequence is the identity, including an empty certificate.
- Read the final artifact and the existing per-pass result data from runSync and its certificate. Keeping a second result collector would duplicate the certificate. Keep the lowering's existing composition through those checked results so Tix-to-CUDA correspondence still comes from the same individual edits.
- Retain both existing canonical memo keys. Dropping the memo would repeat 7C-1's measured scheduling work on every hit. Coalescing rule keys with plan keys would broaden observable cache identity without any need for this refactor.
- Test the term's recorded decisions and corpus output in the slots previously testing the plan interpreter. Keep the JSON round-trip test for decision values. Byte-compare the established baselines and supplement them with a digest over explicit and default schedules before and after split-sum, including pass edit data and correspondence.

## Later

The 7T autotuner consumes CudaLoweringParams.schedule. The merge coordinator runs GPU suites. Workbench plan interpretation and per-kernel timing are outside this design.
