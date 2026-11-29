---
Title: Split lowering and the rounding of fused terms
Ticket: IRWB-102
Status: active
Topics:
    - tensor
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:18:29.723770641-05:00
WhatFor: ""
WhenToUse: ""
---

# Split lowering and the rounding of fused terms

## Domain and decisions

The input is a compiled Tix program, the name of one of its functions, and optional boolean fuse and split choices. The existing split strategy accepts both ordinary functions and functions already transformed by the split passes. Selecting that strategy changes scheduling only. It does not introduce chunking into Tix expressions.

1. Bind a boolean split port (default false) and advance tensor.lower-cuda's contract and transformation versions together. Select scheduleSplitFunction when split is true. Both strategies supply the initial schedule, final schedule and pass results to the existing correspondence composition. Make lowerSplitCuda request this lowering and return the artifact, preserving its caller-facing result. Keeping the separate emitter call would reproduce the unit but discard the scheduling history. A caller-supplied unit still has only its manifest as evidence of its provenance.
2. In block-mode term staging, capture the reason a fused product cannot be stored in a float term buffer. Its product must stay exact until the addition rounds. Keep row-work classification for the launch gate independent of staging eligibility. Have the emitter obey the plan's term list. Retaining the emitter guard alone would let the plan describe an allocation or computation the kernel never uses.
3. Match split-k using exprSig. It distinguishes a fused sum from an ordinary sum. An eligible ordinary sum in the same function may still split. Reconstructing fused marks in the replacement would introduce chunk partials and change the accumulation order. Skipping the fused match preserves the expression contract established.

## Evidence

Capture the old split entry point's source on the corpus and split examples before editing. Compare it with the parameterized path for both fusion settings. Inspect a split kernel's composed correspondence. Exercise a fused product sum that could otherwise stage terms and check both the plan and its reason. In the phase 1 pinned test, compare fused expressions before and after split-k and account separately for any ordinary sums. Build and compare the read-only baseline after each item, then run the requested CPU suites and type check.

Before editing, C0 reports 384 framework exports and the three source trees total 42,220 TypeScript lines. No framework machinery is needed. Device validation belongs to the coordinator at merge.
