---
Title: One runner behind the transformation drivers
Ticket: IRWB-118
Status: active
Topics:
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/transformation.ts
      Note: Existing application phases
    - Path: repo://src/framework/strategy/chain.ts
      Note: Chain and driver implementation
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Nine fixtures exercise both drivers
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:59:19.178325367-05:00
WhatFor: ""
WhenToUse: ""
---
 
# One runner behind the transformation drivers

The supported domain is the current same-IR and cross-IR transformations, their typed artifacts, and the existing transformation options. A synchronous call can only complete steps that answer synchronously. A pending application can prepare an owed result without a store.

The four drivers will live in `strategy/chain.ts`. Both outcome drivers will run a bare step through `runSteps` and strip its certificate. The throwing drivers will call `orThrow` on the outcome. This uses 5B-1's unit law and preserves every overload. The alternative of retaining the small application loop would keep two places responsible for discharge, publication, and rollback.

The aliases will map caller options into the step and chain context, including the existing two ways to pass an origin. The entry will preserve the driver diagnostic for a pending application with a store. Letting the chain report its own diagnostic would change the driver's message. `Ensures` already admits the check shape and will replace `ApplicationCheck`.

The passes barrel will re-export all four drivers. The public barrel will repoint the three domain-facing names to their new defining module. The baseline oracle imports the passes barrel and supplies a function check returning `CheckResult`.

Two Typed imports reach the driver definitions directly and the plan bridge calls the deleted generator. Subject to approval for these dependency edits, the Typed imports will use the public barrel for the drivers and the bridge will use `orThrow` over `runSteps`, preserving its rejection mapping and record format. A re-export from `transformation.ts` would violate the required dependency direction. Driving the bridge asynchronously would disable synchronous plan execution.

The nine existing fixtures will also check both throwing drivers. A targeted case will check null parameters and the pending-store diagnostic. The read-only baseline and the non-GPU suites will verify publication and domain behavior.

## Later

- 5B-3 moves the plan adapter and replaces the remaining outcome-driver callers.
- 5P-2 migrates the remaining domain imports.
- 5D consolidates evidence and result shapes.
