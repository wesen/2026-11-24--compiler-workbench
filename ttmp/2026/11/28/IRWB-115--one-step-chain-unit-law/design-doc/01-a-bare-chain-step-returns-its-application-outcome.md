---
Title: A bare chain step returns its application outcome
Ticket: IRWB-115
Status: active
Topics:
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: Chain outcome and driver entry
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Unit-law test table
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:01:15.811126752-05:00
WhatFor: ""
WhenToUse: ""
---

# A bare chain step returns its application outcome

The existing chain already runs a bare step through the framework's preparation, discharge and publication phases. For a bare `step(t)` or a transformation normalized to one, return that step's recorded outcome plus the existing certificate. This covers same-IR and cross-IR transformations, with either driver and the existing stepwise and fused modes. A `seq` or `attemptStep` uses chain aggregation, including sequences with spanning checks.

Keeping the existing aggregate result would reconstruct the step's fields and change the meaning of unchanged evidence. Returning the recorded outcome preserves every field and keeps correspondence lazy. The certificate still summarizes the chain so existing certificate composition continues to work.

Expose `runSteps` as the generator used by both drivers. An alias for the old runner would add a second path for a bare step. Normalize the input for the synchronous driver's label. A bare step uses `Pass <id>`, and composed terms use `run`.

Remove the step's `originInInputs` override so an obligation sees the inputs supplied by its caller. Dropping the old origin fallback at the same time would change the anchor for callers which still supply only `inputs.origin`. Keep the fallback and keep the merged inputs of spanning applications.

Exercise all nine cases from probe 03 through both drivers, comparing the step outcome to the corresponding application outcome, including the result's own keys and correspondence pairs. Compare the promise refusal by code and message, and separately exercise both origin channels with an origin distinct from the input.

## Later

- Driver aliases and the plan bridge move onto `runSteps` in their own lanes.
- Origin-channel cleanup follows caller migration.
- A singleton `seq` remains a chain term in this lane, as specified by decision 5B-1.
