---
Title: Delete the old pass spelling
Ticket: IRWB-094-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/bridge.ts
      Note: Strategy registry contract override
    - Path: repo://src/framework/passes/transformation.ts
      Note: Current constructor and the old wrappers
    - Path: repo://src/tensor/index.ts
      Note: Tix bridge caller
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T10:31:15.157851001-05:00
WhatFor: ""
WhenToUse: ""
---

# Delete the old pass spelling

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

## Supported input

This deletion covers the checked same-IR transformations used by the K1 callers and tests. These have an IR, adapter, write declaration, relation and prepare function. Applications supply the same artifacts, parameters, manager, and checks they supplied through the old calls. Cross-IR entry points continue to use the existing runner.

## Changes

Use `transformation` for constructor calls, with explicit `relation: 'exact'` where the old constructor defaulted to exact. Put the body in `prepare`, the legality check in `eligible`, and preservation and meaning checks in `obligations`. Retaining the converter would keep two input shapes for the same runner and would defeat the deletion.

Use the corresponding current sync or async driver. For callers that used an override gate, replace the transformation's `obligations.ensures` at the call site and preserve the remaining obligations. The existing application option `ensures` appends checks, so it would run checks that those calls previously replaced. Keep the bridge's optional contract override with this same behavior because it is part of the supported bridge API. Reuse the runner's write declaration type for write checking rather than defining a second representation.

Continue testing constructor rejection with the same invalid input shape under its new field name. Match the current diagnostic's field name. Keep the corpus and driver comparisons and every asserted outcome.

## Evidence and limits

Compare the before and after outputs of both tools using the same sample inputs. Compare stable output fields and preserve the raw outputs alongside them. Timing and memory telemetry describe each run, so those values can differ. Measure source lines, exported names, and the census's per-file unused defining symbols on both revisions. Use the read-only baseline oracle, the requested CPU suites, type checking, and the site build.

The two-cell wording describes the coordinator's comparison. This ticket records this worktree's K1 cell. The other cleanup lanes and future runner convergence are outside the file scope.
