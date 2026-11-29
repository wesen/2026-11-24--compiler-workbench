---
Title: Strategy leaves in labs and parallel deleted
Ticket: IRWB-098
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T11:59:56.675262274-05:00
WhatFor: ""
WhenToUse: ""
---

# Strategy leaves in labs and parallel deleted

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

K3 (IRWB-096) turned the strategy interpreter into a table of typed generator handlers and gave it one extension point for leaf kinds: a module augments `StrategyLeafNodes` with its node shape and calls `registerStrategyLeaf(kind, schema, handler)`. It left three kinds in the framework because moving them touched files outside its list: `verify` and `checkpoint`, which only labs build, and `parallel`, which nothing builds outside tests. This ticket finishes those moves.

## Decisions

**verify: moves to labs.** A verify node has fields `invariant`, `code`, `args`, `input` and no child slot. It is a leaf, so the extension point hosts it unchanged. Its schema and handler were already installed through `registerLeafSchema` and the `Partial<Pick<Handlers, LeafKind>>` part of the table. They were simply preinstalled by the framework. The labs module now owns the node shape (`VerifyNode`), the result shape (`Verification`), the builder, the field validation and the handler.

**checkpoint: moves to labs.** A checkpoint node has fields `name` and `data` and no child slot. Same reasoning as verify.

No framework change was needed for either kind. Both handlers use only `current`, `evaluate`, `call` and `evidence`, the four members `registerStrategyLeaf` gives an extension handler. Rejection and fault use the exported `StrategyRejected` and `StrategyFault`. Walking, editing, diffing and serialization treat any leaf the same way (`childNodes` returns `[]`), so they need no new cases.

**parallel: deleted.** No domain, lab or tool builds it. The plan renderer's case label is gone, and so are the builder, the node shape, the validation entry and arm, the editing arms (`childNodes`, `mapChildren`, the step-container insertion check and `diff`'s step list) and the handler. `fork` now uses the interpreter's bounded `group` scheduler alone. Tests that used `parallel` to drive that scheduler (global concurrency, failure drain, cancellation of queued permits, fatal-over-rejection, the driver parity fixture) now build the same shapes with `fork`. A `values` transform turns a candidate set back into its ordered values, so every original assertion stays as it was.

## Where the kinds live now

`src/labs/strategy-leaves.ts` augments `StrategyLeafNodes` with `verify` and `checkpoint`, exports `verify(...)`, `checkpoint(...)` and `Verification`, and registers both kinds once, when the module is first imported. The kind names and plan JSON are unchanged, so recorded plans and traces read the same. `src/labs/lab.ts` and `src/labs/conformance/03-strategy-contracts.ts` import the builders from it. `src/labs/index.ts` re-exports it.

A plan that contains `verify` or `checkpoint` now validates and executes only in a process that has imported the labs module. That is the extension model the K3 design intended. No compiler domain, the workbench or the site builds these kinds.

## What stays

- The framework's leaf extension point (`registerStrategyLeaf`, `StrategyLeafNodes`, the leaf-schema hook in `validate`) stays exactly as K3 left it. `StrategyLeafNodes` is now empty in the framework itself.
- The algorithm kinds `invariant`, `predicate` and `selector` stay in `AlgorithmKind`. They are registry roles, not plan node kinds, and removing them is a separate question.
- `group`'s rule that a fatal failure takes precedence over a recoverable rejection stays. With `parallel` gone, `fork` turns rejections into candidates before they reach `group`, so that branch now only guards against a future composite. Simplifying it is left for phase 2's chain and runner work.
- `chain.ts`, `relation.ts`, `check/*` and `passes/outcome.ts` are protected and are not touched.
