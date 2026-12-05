---
Title: Content identity and digest design
Ticket: IRWB-109
Status: active
Topics: []
DocType: ""
Intent: ""
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/differential.ts
      Note: Conditional digest on reuse misses
    - Path: repo://src/framework/contracts/registry.ts
      Note: Descriptor identity and dependency registration
    - Path: repo://tests/framework/contracts.test.mjs
      Note: Registry acceptance and rejection tests
ExternalSources: []
Summary: ""
LastUpdated: 0001-01-01T00:00:00Z
WhatFor: ""
WhenToUse: ""
---

# Content identity and digest design

The supported inputs are valid framework definitions and differential specifications. For an existing id/version, compare canonical descriptor text, reject differences, register the incoming equal definition's dependencies, and return the first object. Same-object registration retains its existing fast path. Identity-only comparison is simpler but rejects equivalent definitions; comparing functions is unavailable. Descriptors erase functions, so factories must version captured behavioral parameters.

On a reuse miss compute the case digest only when no `caseInputsKey` was supplied; the hit path reads it only in that case. Keeping unconditional hashing is simpler but does unnecessary work. The existing cases and reuse mechanisms remain in place.

Tests cover changed descriptions, equal copies and first-object identity, plus existing differential and compiler suites. No memo maps or domain factories are changed in this lane. Later: fix CUDA's version to include its captured profile and batch function when that factory can be registered twice in one manager.
