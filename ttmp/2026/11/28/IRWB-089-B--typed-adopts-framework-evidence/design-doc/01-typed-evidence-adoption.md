---
Title: Typed evidence adoption
Ticket: IRWB-089-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T20:02:35.741439784-05:00
WhatFor: ""
WhenToUse: ""
---

# Typed evidence adoption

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

## Supported inputs

Typed rules and the checked-in evidence records for those rules, Typed block artifacts and the backend
stages made from them, and the case lists and options already accepted by Program.check and compareOn.
This lane uses the existing synchronous differential and the existing validators.

## Cell 1 — Rules

Use framework Verdict for the live method results. Record proof provenance in method and premises on
the framework Evidence returned by the verifier. The recording format has the following mapping.

| Recorded strength | Evidence strength | Premise |
| --- | --- | --- |
| proof | proved | Any premises of the deciding method |
| exhaustive | proved | The enumerated domain |
| reduced-width+argument | proved | The record's width-transfer argument |
| sampled | sampled | No transfer claim |
| by-construction | proved | The replacement uses the source evaluator |

Map recorded pass, fail, and n/a to holds, fails, and unknown. Map sound and unsound to holds and fails.
A sampled counterexample retains sampled strength. A failed exact method retains proved strength. A
method that could not decide reports unknown at the strength of the attempted method. Empty sampling
provides unknown evidence. The reduced-width campaign alone establishes a result at width eight and
requires a transfer argument to establish a 32-bit proof.

Keep existing structural and counterexample checks ahead of algebraic fallbacks. With those checks
satisfied, use firstDecided across the existing proof, polynomial and shift-amount procedures, and finally
the sampled evidence. The old eager any-success check cannot identify the chosen method. Preserve the
recorded fingerprints. A read-time conversion is cheaper than recertifying the tables. The record
loaders and display consumers are outside the listed six source files, so their migration requires
scope approval. The storage vocabulary may remain visible at the existing record boundary pending that
approval.

## Cell 2 — Backend and tallies

Use exact function obligations for equations and decoding, including the early metadata failures.
Use the runner's existing conversion of exact to proved. A second proof adapter would duplicate
fromCheckResult.

Use one byParts(firstDecided(symbolic, sampled)) implementation over validated blocks in both backend
paths. Validate once and evaluate sampled cases once per fallback function. Reuse the selection
contract's differential specification and preserve the validator's diagnostic fields for existing
consumers. Preserve symbolic rejection precedence by keeping the function sampling idle when symbolic
validation already found a counterexample. A block reported as sampled has function-wide evidence,
which does not imply a sample reached that block. Report no decided sample as unknown. The runner's
EnsuresContext lacks facts and functionSteps discards them, so the stepped path retains the existing
selectedWith table. Threading facts by changing functionSteps belongs in a framework lane. The chain
already supplies facts through its Application.

Program.check keeps its presentation fields and adds differential evidence on each function and
combined evidence on the program. The differential owns agreement and inconclusive counts. A callback
still records agreeing traps and the existing diagnostic values. compareOn preserves the evaluated
prefix when stopAtWitness is enabled and the divergence classification, which differs from the
differential's inconclusive verdict for a timeout. Run the differential over that prefix's outcomes.
Evaluating every case in the differential directly would break early stopping and may rerun expensive
mutants. firstDisagreement can reuse the selection differential and localize its first counterexample.

Run the unchanged baseline oracle, assertions of proof, sampled, counterexample and unknown evidence,
and compare line and export counts with the starting checkout. Omit GPU tests per the brief.

## Later

- Pass analysis facts and structured Evidence through the framework's ordinary function-obligation adapter.
- Migrate raw rule-record readers if the current lane's six-source-file scope stands.
