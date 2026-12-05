---
Title: Q0 design
Ticket: IRWB-124
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:56:40.399490144-05:00
WhatFor: ""
WhenToUse: ""
---

# Q0 design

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

## Scope and decisions

The supported input is a finite, well-formed logical module conforming to the section 3.2 TypeScript types. The validator checks tree structure, column availability and expression types, aggregate placement, and sort before limit. It reports the responsible node. The adapter exposes catalog tables, queries and nodes with the four prescribed relations. Physical operators belong to Q-E1; the `PhysicalModule` alias must wait for that lane because its type does not yet exist.

A nested tree would be simpler to traverse, but the specified id map supplies stable correspondence entities. A direct recursive validation is simpler than a framework analysis because validation is an IR invariant, not a cached analysis. The existing adapter and IR definitions supply graph projection; no domain-specific framework is needed. Later: physical node and module alias, parser, evaluation and optimizations.
