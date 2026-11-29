---
Title: Adopting the Tix chain
Ticket: IRWB-106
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
LastUpdated: 2026-11-29T16:44:24.099339856-05:00
WhatFor: ""
WhenToUse: ""
---

# Adopting the Tix chain

The supported optimization input is a Tix program with an origin and current Tix revision, a finite ordered list of the existing pass names `inline` and `split-sum` (including repeats or an empty list), and the fixed or running tolerance rule. Compile and optimize produce these programs. Callers that apply transformations directly can still supply a current revision without a certificate. CUDA execution takes the existing function, supplied CUDA unit, inputs and lowering options.

Use one stepwise `runSync(seq(...))` for optimization, with `attemptStep` tolerating rejected and undecided ensures. The plan alternative would still need an independent definition of certificate composition. Project legacy step fields from the step outcomes, including the refusing obligation's original evidence and first counterexample. Look up an unknown pass while building the term and report its name. Read the origin from the ensure context with the legacy input bag as fallback; the framework already resolves that bag for direct applications. The body of `tixMeaning` lives in `passes.ts`.

Build Tix terms from the transformation's relation spelling and the selected application rule. This covers exact inline and split-max and bounded split-sum, split-k and contract without modifying the stand-alone declarations or supplying an arbitrary split width. Retain the fixed default. Move the prototype constants beside the pass and lowering entry points. Existing framework tests outside this lane import the prototype module, so keep their import path as a re-export.

Use the supplied-unit transformation for a one-step asynchronous lowering chain. Preparing a fresh unit for this check would lose the guarantee that the unit which runs is the one checked. The checked and owed paths use the same term, with the latter using the runner's pending mode. Keep the existing GPU check client and its error projection. Use `composeCertificate` when a previous optimization certificate exists. For a caller-supplied current revision without that certificate, the new certificate starts at current and names the supplied origin; there is no recorded history before current.

Commit the new cases as TODOs, then check optimization against IRWB-039 before changing the CUDA check. Run the scoped CPU suites and baselines again after the CUDA change.

## Later

- Run the existing GPU suite on the coordinator's host.
- Remove the prototype module's import path when the framework law tests and read-only guide probes can migrate together.
