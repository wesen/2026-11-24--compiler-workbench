---
Title: Lane 3E verification report
Ticket: IRWB-110
Status: active
Topics:
    - framework
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://tests/framework/c0-laws.test.mjs
      Note: Algebra and graded order
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Alternative and conjunctive spans
    - Path: repo://tests/typed/backend-chain.test.mjs
      Note: First-steps certificate strengths
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T20:43:32.417849481-05:00
WhatFor: ""
WhenToUse: ""
---
# Lane 3E verification report

`lowerImageValidated` on `first-steps` now certifies holds/sampled under selection by elimination and holds/proved under symbolic selection. The spanning image check and the composed steps establish the same exact input-anchored `typed.run` claim. Both routes remain visible, including their premises.

## Implementation

| File | Change |
| --- | --- |
| `src/framework/check/evidence.ts` | Added `either`, which selects the strongest failure if present, otherwise the strongest hold, and otherwise an unknown. |
| `src/framework/strategy/chain.ts` | Added the optional spanning-check relation declaration and combines matching input-anchored claims with `either`. Other chain evidence still uses conjunction. |
| `src/typed/backend/chain.ts` | Declared the existing image check's exact `typed.run` relation at the chain input. |

The join is maximum on verdict priority (unknown, holds, fails) and then strength. It is commutative, associative, and idempotent on verdict and strength and on premise sets. Empty input gives unknown/declared, and any unknown is neutral against a decision. All-unknown lists retain the strongest unknown. Input order and grouping are visible in the evidence tree. The join is **not monotone** in the `firstDecided` graded order. Fix holds/proved and improve unknown/sampled to fails/sampled. The output falls from holds/proved to fails/sampled, since failure takes precedence and the graded order ranks sampled below proved.

The chain compares relation kind, observation, anchor and the bound name when present. An origin-anchored declaration qualifies only if the origin is the input revision. A refusal still determines the outcome and prevents the attempted candidate from becoming the certificate's result. With a matching but undecided span, the certificate can record the decision supported by the steps while the outcome records the undecided obligation.

## Strength and test changes

Guide probe 03, item 2, before and after the implementation on `first-steps`.

| Selection | Before | After | Reason |
| --- | --- | --- | --- |
| Elimination | holds/declared | holds/sampled | The steps only declare selection, while the direct image check samples the whole input-to-output claim. |
| Symbolic | holds/sampled | holds/proved | Symbolic selection, allocation and encoding prove their steps. Exact relations compose, and the sampled direct check supports that same exact claim. |

If symbolic selection needs the sampled fallback, the composed steps are sampled, so a sampled spanning check leaves the chain sampled. No existing test had its expected strength changed. The existing backend assertion for an unspanned chain still reads sampled. The following are all the test additions, introduced as TODO in `eb52329` and enabled in `5eaf1d4`.

| Test file | Additions |
| --- | --- |
| `tests/framework/c0-laws.test.mjs` | Checks the nine verdict/strength values across all pairs and triples, including the unit, priority, laws, premise union, part retention and graded-order counterexample. |
| `tests/framework/c2-chain.test.mjs` | Checks exact and bounded matches, fallback conjunction for absent or mismatched declarations, both execution modes, and failing or unknown refusals. |
| `tests/typed/backend-chain.test.mjs` | Pins both first-steps certificate strengths and verifies the evidence groups and exact input relation. |

## Census

| Measure | Before | After | Change |
| --- | ---: | ---: | ---: |
| Exported names in `src/framework` | 377 | 378 | +1 |
| TypeScript lines in `framework` + `typed` + `tensor` | 42,109 | 42,160 | +51 |

The former append of spanning evidence to the step array was removed. No definition or export became unused. The pre-existing test for the round-wide target of 269 exports remains a TODO. The source census uses the same TypeScript-only count as guide probe 04.

## Scope

The query migrations, analysis-manager split, other phase lanes, and GPU suites were left to their assigned lanes or the coordinator. Existing certificate composition keeps each joined evidence tree grouped. No domain-local checker or runner was added.

## Acceptance runs

The read-only oracle check after `npm run build` printed `no differences from …/various/baselines/main.json` and exited 0. It verified RV32 image hashes, instruction counts, and edit records across the requested plans, plus Tix CUDA source hashes and optimized revisions.

```sh
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
```

The five CPU suite commands passed explicit file lists to `node --test --test-reporter=tap`. Each exited 0.

| Suite | Passed | Failed | Skipped | TODO |
| --- | ---: | ---: | ---: | ---: |
| Framework | 250 | 0 | 0 | 1 |
| Typed | 272 | 0 | 2 | 0 |
| Workbench | 35 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tix without GPU test files | 106 | 0 | 0 | 0 |
| **Total** | **756** | **0** | **3** | **1** |

The three skips are the suites' default opt-in Candela checks. The sole TODO is the existing phase 5 surface target. All five IRWB-110 tests passed. `npm run check`, `node tools/build-site.mjs`, the scoped Prettier check and `git diff --check` passed. The three production files are identical to the implementation at `5eaf1d4`.
