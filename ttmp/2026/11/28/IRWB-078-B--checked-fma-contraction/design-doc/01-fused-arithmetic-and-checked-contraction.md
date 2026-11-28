---
Title: Fused arithmetic and checked contraction
Ticket: IRWB-078-B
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
LastUpdated: 2026-11-28T14:01:48.692890959-05:00
WhatFor: ""
WhenToUse: ""
---

# Fused arithmetic and checked contraction

For valid Tix modules, contract a product at either operand of addition or immediately inside a sum. Use term patterns and the existing transformation runner with its origin-relative running meaning gate. Keep the product as the child of a marked sum so the tiled schedule still recognizes GEMM. A ternary operation alone cannot express that accumulator.

For all binary32 operands use the exact binary64 product and TwoSum residual. Correct double rounding by moving an inexact even binary64 significand one unit toward the residual before binary32 conversion. A plain fround can lose the side of a midpoint. Test both signs and the underflow and overflow boundaries.

First apply the unchanged origin rule to contracted evaluations. For contracted origins charge propagated product and addend uncertainty and one final rounding. For sums allow arbitrary association by bounding the sum of exact products with one rounding per term, including the first and gradual underflow. Emit explicit CUDA intrinsics at both scalar and tiled sites. Compare both relations on corpus cases and time identical schedules using the locked T6 harness.

Later: choosing the contraction pass automatically requires a separate strategy decision.
