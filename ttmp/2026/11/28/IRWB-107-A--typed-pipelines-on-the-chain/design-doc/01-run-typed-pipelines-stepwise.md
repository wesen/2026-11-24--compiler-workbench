---
Title: Run Typed pipelines stepwise
Ticket: IRWB-107-A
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
LastUpdated: 2026-11-29T16:44:31.811174064-05:00
WhatFor: ""
WhenToUse: ""
---

# Run Typed pipelines stepwise

The input is a Typed blocks artifact and an ordered list of supported pass names or a named pipeline. Program also resolves registered passes, SSA supplies its own resolver, and the workbench accepts its existing object, gate and enable options. A start revision may differ from the meaning contract's origin.

Build one seq of attemptStep terms in project.ts. Attach the meaning contract through also and tolerate rejected and undecided ensures. Use the supplied analysis manager throughout. A stepwise run discharges and publishes before the next prepare, preserving which facts the preservation check sees. Fused execution would change that order. Read the result at outcome.result.artifact as the merged type requires.

Give the chain an optional onStep(report, ms) observer. Notify after a stepwise publication, including unchanged and refused reports, so Program can append each completed revision even if a subsequent pass faults. Report fused steps in certificate order and time their own prepare and discharge intervals. Replaying the certificate alone loses timing and the completed prefix on faults. Share Program's revision writer between single applications and pipelines. Read typed.optimization counts from the step evidence. Present disabled names at their original positions without running them.

Delegate SSA and workbench pipeline execution to Program. Keep each caller's pass names and rejection text (raw, first line, or first 300 characters). Delete the unused Typed plan builder and its dedicated test. Keeping a second plan builder would duplicate composition already exercised by workbench strategy tests.

Build and compare the IRWB-039 oracle after each loop, in project, Program, SSA and workbench order. Test the refusal policy through each entry point, timing and ordering, and the existing suites and site. Measure framework names and combined TypeScript lines.

## Later

- Program timeline certificate composition has no reader and requires a checkout/undo policy.
