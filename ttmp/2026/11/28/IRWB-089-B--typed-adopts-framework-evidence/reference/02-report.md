---
Title: Report
Ticket: IRWB-089-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/backend/steps.ts
      Note: Backend function obligations and selection evidence
    - Path: repo://src/typed/mutate.ts
      Note: Mutation differential evidence
    - Path: repo://src/typed/program.ts
      Note: Program differential evidence
    - Path: repo://src/typed/rules/decide.ts
      Note: First deciding algebra rule method
    - Path: repo://src/typed/rules/verify.ts
      Note: Rule evidence and archive mapping
    - Path: repo://tests/typed/evidence-adoption.test.mjs
      Note: Evidence regression tests
ExternalSources: []
Summary: Implementation, vocabulary changes, evidence and verification for phase 1B.
LastUpdated: 2026-11-28T20:02:36.998200794-05:00
WhatFor: ""
WhenToUse: ""
---

# Typed evidence adoption report

## Changes

| File | Change |
| --- | --- |
| `src/typed/rules/verify.ts` | Live rule and method verdicts use framework Evidence and Verdict. A record reader maps historic strengths and preserves the width-transfer premise. |
| `src/typed/rules/decide.ts` | firstDecided stops at the first exact decision or takes the verifier's sampled result. Verifier counterexamples still reject before those fallbacks. |
| `src/typed/backend/steps.ts` | Equations and decoding return explicit proof evidence. J1 composes block checks and shares its selection differential with the original contract and diagnostic locator. |
| `src/typed/backend/chain.ts` | The chain supplies its application facts to the shared J1 check. |
| `src/typed/program.ts` | Program.check reports per-function differential evidence and combined evidence, with row counts from the differential. |
| `src/typed/mutate.ts` | compareOn takes agreement counts from the differential over the evaluated prefix, preserving the divergent-case diagnostic and stopping policy. |
| `tests/typed/evidence-adoption.test.mjs` | Six tests for mapped and live rule results, validator proofs, J1 publication with unknown evidence, and both count consumers. |
| `tests/typed/rules.test.mjs` | Compare live verifier results with mapped records and assert the renamed verdicts and witness field. |
| `tests/typed/eqsat.test.mjs` | Compare the chosen decision and executed checks with recorded evidence. Checks after the first exact decision are no longer required to run. |
| `tests/typed/guards.test.mjs` | Assert framework verdicts and the witness field on the live checks. All archived-record and fingerprint assertions are intact. |
| `scripts/01-count-surface.mjs` | Count TypeScript lines and named exports with the same export-counting convention as the framework test. |
| `scripts/02-non-gpu-suites.sh` | Run the five required suites with isolated test files and print their individual test totals. |

## Vocabulary and counts

| Previous vocabulary | File | Replacement |
| --- | --- | --- |
| MethodResult pass, fail and n/a | `rules/verify.ts`, `rules/decide.ts` | Framework Verdict, with holds, fails and unknown. |
| Live rule sound and unsound | `rules/verify.ts`, `rules/decide.ts` | Evidence.verdict. The failing assignment goes under Evidence.witness. |
| Live rule proof, exhaustive, reduced-width+argument, sampled and by-construction | `rules/verify.ts` | Evidence.strength is proved for the four proof methods and sampled for sampling. Evidence.method names the procedure. Reduced-width proof puts the transfer argument in Evidence.premises. |
| Function validators described their strength in diagnostic prose | `backend/steps.ts` | Function obligations expose proved and their specific validator methods. |
| Manual selection decisions and local agreement counters | `backend/steps.ts`, `backend/chain.ts`, `program.ts`, `mutate.ts` | Framework part evidence and differential counts. Program and mutation output still project caller-facing totals from those counts. |

Lines are newline counts. Exports are named declarations and explicit named exports, unique within each
file, using the framework diagnostic's convention. The baseline checkout was `88c1a88`.

| Scope | Lines before → after | Named exports before → after |
| --- | ---: | ---: |
| Framework | 13,013 → 13,013 | 459 → 459 |
| Typed | 24,317 → 24,494 | 790 → 794 |
| Tix | 5,176 → 5,176 | 167 → 167 |
| Combined | 42,506 → 42,683 | 1,416 → 1,420 |
| `rules/verify.ts` | 594 → 667 | 9 → 12 |
| `rules/decide.ts` | 152 → 176 | 6 → 6 |
| `backend/steps.ts` | 1,266 → 1,384 | 26 → 27 |
| `backend/chain.ts` | 200 → 108 | 4 → 4 |
| `program.ts` | 741 → 769 | 7 → 7 |
| `mutate.ts` | 682 → 708 | 16 → 16 |

## Decisions and remaining boundaries

- The ordinary runner collects facts on Application, but functionSteps constructs an EnsuresContext
  without them. The original selectedWith path and its recomputation fallback remain. Cross-IR
  preparation canonicalizes the plain selected value, so the new value can require that fallback.
  The full block evidence is in the function payload. The adapter reconstructs
  its own obligation evidence from the method and verdict, so block counts and premises also remain
  accessible from that evidence's detail. The chain receives Application and uses the full observation.
- The old ordinary J1 gate accepted an all-limit fallback. Reporting that as a sampled agreement
  would overstate the observation. Passing unknown through the ordinary runner would change publication.
  The gate now records holds/declared for that existing policy and attaches the actual unknown/sampled
  evidence. The sha-chacha test pins the image revision with two cases and with zero cases and checks
  that a two-case all-limit fallback counts both cases as unknown.
- The early-stop mutation tool needs a prefix that ends at its first classified witness. The framework
  differential consumes a complete case array. compareOn projects each observed comparison into
  compact data for the differential without keeping evaluator memory images or rerunning the prefix.
  The local divergence count remains separate because the differential classifies such a timeout as
  inconclusive.
- The six-file scope and complete removal of the archived strength vocabulary conflict. The rule
  loaders (`rules/evidence.ts`, `rules/evidence-algebra.ts`), the embedded identities records
  (`rules/evidence-identities.ts`), the listing, and `typed/edit-classes.ts` rely on the archive
  format or its labels. readRuleEvidence normalizes their stored records for evidence consumers and
  the verifier comparisons. The existing loaders and displays still expose the archive vocabulary,
  which keeps the fingerprint tests and existing display callers working. No regeneration was needed.

## Later

- Thread facts and structured evidence through the framework's ordinary function adapter so it can
  pass through the same data as the chain.
- With scope for the rule consumers, move their reads to the normalized representation and keep any
  required historical labels at the display boundary.
- An incremental framework differential could accept a stop predicate and tally a visited prefix.
  The backend's first-disagreement diagnosis could use that facility as well as mutation comparison.

## Acceptance

The isolated suite runner exited zero with 714 passes, three skips and one existing TODO.
The test and source inputs are those of implementation commit `4bf401f`. The final commit adds
ticket documentation.

| Check | Pass | Fail | Skip | TODO |
| --- | ---: | ---: | ---: | ---: |
| Typed, 47 files | 256 | 0 | 2 | 0 |
| Framework, 29 files | 239 | 0 | 0 | 1 |
| Workbench, 6 files | 31 | 0 | 1 | 0 |
| Standard library, 13 files | 93 | 0 | 0 | 0 |
| Tix, 16 non-GPU files | 95 | 0 | 0 | 0 |
| Focused adoption tests, included in Typed | 6 | 0 | 0 | 0 |

The framework TODO is its existing phase-five target for export count. All fingerprint assertions
passed. The two checked-in JSON records were read in the mapping tests and their bytes match the
starting checkout.

- `npm run build` and `npm run check` passed.
- The six changed TypeScript files and the new test passed Prettier.
- The IRWB-039 baseline oracle printed `no differences` from its `main.json`. It matched the RV32
  image and edit projections at r0, O2 and speed, and the Tix source and revision projections.
- The site build requirement is conditional on changes in framework, library or workbench source.
  All six source edits are in Typed.
