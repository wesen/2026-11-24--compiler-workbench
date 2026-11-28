---
Title: Checked FMA contraction
Ticket: IRWB-078-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:48.099778717-05:00
WhatFor: ""
WhenToUse: ""
---

# Checked FMA contraction

A checked Tix transformation contracts explicit multiply-add expressions and sum-of-products reductions. Read the [report](reference/02-report.md) for GPU timing, error bounds and the counterexample to the first bound formula. The [design](design-doc/01-fused-arithmetic-and-checked-contraction.md) predates implementation. The [diary](reference/01-diary.md) records the probes, failed approaches and fixes.
