---
Title: Exact parallel lowering of split sums
Ticket: IRWB-077-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:02:27.580705651-05:00
WhatFor: ""
WhenToUse: ""
---

# Exact parallel lowering of split sums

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

The opt-in T10 strategy covers valid Tix programs with nonnegative extents and finite f32 inputs. It rewrites one-axis dimension-bound sums and leaves the other reductions available to the scalar writer. The split transform takes a positive integral width within the safe integer range. It records block and tail extents and uses the framework's transformation runner and Tix's running-bound meaning gate. The CUDA obligation compares against the resulting f32 program.

A contraction's chunks are contiguous and have independent accumulators. Use the existing shared-memory tile emitter, with one block per chunk per tile, then an ordered fold from positive zero in a second kernel. A flat per-output implementation is simpler but discards operand reuse. A shared output updated with atomics would vary the association. Use the existing 32×32 tile configurations and measure chunk widths on the attention shapes. Record the selected mapping in a separate checked schedule plan. Keep one statement per kernel group on this lane so dependence and epilogue placement are local. Measure that fission cost in the whole softmax and layernorm functions.

For row sums express a contiguous balanced tree of 32 **strided partial sums**. Lane `l` folds `x[l + 32*b]` for `ceil((K-l)/32)` iterations. These bounds are affine-shifted dimensions in existing block extents and let the same program handle short and ragged rows. Binary additions spell out the tree. A single sequential fold across the 32 partials would require a serial epilogue. A nested contiguous tile tree with a tail at each level would need bounds that depend on several enclosing binders, which the current IR lacks. Keep the tree in existing operations and recover it structurally before emitting neighbor-first warp shuffles. Each leaf starts at positive zero. This preserves signed zero and the operation order against the split program. CUDA cases also compare NaNs by class.

Later

- Multi-axis contractions and fused row execution with the new mappings need separate profitability work.
- Contiguous multi-level tail-aware trees would benefit from an extent that can reference an affine combination of enclosing binders.
