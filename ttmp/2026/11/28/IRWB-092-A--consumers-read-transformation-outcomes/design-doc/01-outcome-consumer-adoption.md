---
Title: Outcome consumer adoption
Ticket: IRWB-092-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T21:38:21.324885736-05:00
WhatFor: ""
WhenToUse: ""
---

# Outcome consumer adoption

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

## Scope and decision

The supported inputs are the existing Typed, workbench, Tix and tool applications listed in the brief. Drive each transformation with `applyOutcome`, branch on its status, retain its existing result or error message, and take evidence from the outcome. Preserve the existing publication path. Verdicts presented to callers also carry strength. Faults propagate.

The simpler alternative is to keep catching `PassError` and query records; that cannot distinguish undecided evidence and leaves the consumer coupled to records. Existing public wrappers that throw need an outcome-returning path at their existing implementation site so their callers can branch without parsing errors. Preserve the existing wrapper behavior for other callers.

Validate the existing tests, targeted non-accepted cases, the specified baseline and CPU suites. The strategy chain and framework internals belong to other lanes. No GPU execution.
