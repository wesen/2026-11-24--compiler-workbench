---
Title: Move decision construction into framework passes
Ticket: IRWB-101
Status: active
Topics:
    - framework
    - tensor
DocType: design-doc
Intent: ""
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/decision.ts
      Note: Generic plan validation constructor
    - Path: repo://src/tensor/schedule.ts
      Note: Three schedule decision clients
    - Path: repo://tests/framework/decision.test.mjs
      Note: Decision outcome coverage
ExternalSources: []
Summary: ""
LastUpdated: 0001-01-01T00:00:00Z
WhatFor: ""
WhenToUse: ""
---

# Decision constructor

The supported input is a same-IR transformation with a plan, synchronous eligibility and conformance checks, and a native candidate. The constructor accepts the signature in guide section 8.1 and delegates to the existing transformation runner: exact relation, default version `1`, and a single conformance obligation. The optional conformance ID defaults to `<id>.conforms`.

Move the existing wrapper into `framework/passes/decision.ts`, parameterizing its IR, adapter, writes, ID and conformance ID. Each of the three tensor passes supplies its existing values and callbacks; their direct `eligible(ctx)` and `prepare(ctx)` interfaces remain the runner's existing interfaces. An alternative is to leave the wrapper in the tensor domain; it is simpler locally but duplicates a domain-independent constructor that future same-IR plan choices can use. Typed variants are outside the supported shape and scope.

A toy IR test exercises refusal, conformance rejection, and acceptance through the existing runner. Existing tensor tests and the baseline oracle verify the move. No new runner or IR machinery is needed.

Later: measured choices such as T7 may adopt this constructor when their design supplies a same-IR plan and conformance check.
