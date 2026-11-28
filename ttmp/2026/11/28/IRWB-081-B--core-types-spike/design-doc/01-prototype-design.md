---
Title: Prototype design
Ticket: IRWB-081-B
Status: active
Topics: []
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T16:28:52.103929534-05:00
WhatFor: ""
WhenToUse: ""
---

# Prototype design

## Prototype design

The supported inputs are adjacent, compatible artifacts in the Typed r0 backend and the Tix mlp chain. Keep today's transformations and the runner as the source of artifact and correspondence construction. Use explicit relation metadata on strategy leaves, because the existing strings cannot name an observation or a bound. For Typed, name the observation shared by the stage validators. Keep a runtime record of the check and distinguish what each method established.

Use Kleene conjunction, taking the minimum strength among failures if any, unknown parts if undecided, and all parts otherwise. Keep evidence trees so a consumer can recover witnesses. A function, differential, and contract can share an evidence-returning interface. Test the simplest alternative, projecting the legacy results onto evidence, and identify which publication behavior requires a runner hook.

For fused mode, first test detached applications with one final store publication. The existing runner owns artifact construction and contract commit, so this experiment will distinguish fused store publication from fused manager publication. The alternative of copying the runner's private preparation and verification logic would obscure the cost and record-preservation question. Measure both modes independently against their corresponding baseline.

Reuse J1's block validator and adapt the selection differential to function-scoped fallback if its existing specification supports that. Count symbolic and sampled evidence under byParts. Leave lowering owed on Tix using the runner's pending option. Test the proposed laws subject to the scope on test changes. The initial tool probe used Node v24.18.0 and docmgr successfully scaffolded the requested dated directory.

### Later

- Add a runner staging hook for atomic publication of multiple prepared contract executions if the spike demonstrates the need.
- Migrate existing strategy plans and consumers once the interfaces settle.
