---
Title: Measurement library design
Ticket: IRWB-126
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:37.684639151-05:00
WhatFor: ""
WhenToUse: ""
---

# Measurement library design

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

For finite candidate lists, nonnegative integer sample counts, stable observation keys, and samplers returning one number per candidate per requested round, provide the guide's cost and session interfaces. Exact costs use the existing Steps driver, preserving synchronous evaluation. Sampled costs deduplicate keys, address a session by the sorted set and context, and append interleaved rounds in deterministic seeded order. Record each round's key order on the session. Calling the sampler for a whole batch in one order would be simpler but would not shuffle each round. The sampler is invoked with one round per call.

A memory store supplies the default; a separate Node entry exposes the synchronous JSON file store. Atomic rename from a unique temporary file ensures a whole session wins concurrent writes. A direct write is simpler but exposes partial JSON. Concurrent sessions are not merged. `fresh` starts anew and does not read or write the store, so subsequent fresh calls cannot reuse evidence.

The public barrel is demand-driven; this lane's framework tests directly import the measure sub-barrel until a domain imports names, avoiding unused public names. The public API test checks browser reachability and permits the Node entry only for tools and the designated Node-only tensor module. No real device measurements or per-kernel timing are included.

Later: choice and comparison consume these observations in their own lanes.
