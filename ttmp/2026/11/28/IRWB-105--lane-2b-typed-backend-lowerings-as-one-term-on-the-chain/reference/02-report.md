---
Title: Report
Ticket: IRWB-105
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/backend/chain.ts
      Note: backendTerm, StepRejected from the outcome, the two lowerings as its two modes
    - Path: repo://src/typed/backend/steps.ts
      Note: hand compositions deleted; validators answer Evidence; J1 reads ctx.facts
    - Path: repo://src/framework/ir/correspondence.ts
      Note: traceBack, correspondencePairs
    - Path: repo://tests/typed/backend-chain.test.mjs
      Note: the three IRWB-105 tests
ExternalSources: []
Summary: "lowerImageStepped and lowerImageValidated are the stepwise and fused modes of backendTerm; the coalescing plant is rejected in both; StepRejected is the same from both; J1's and the validators' premises reach the certificate. Cost 1.007x / 1.021x geomean; names 384 -> 386, lines 42,358 -> 42,181; baselines no differences; suites green."
LastUpdated: 2026-11-29T17:30:00-05:00
WhatFor: "Merging and reviewing lane 2B."
WhenToUse: "Before merging IRWB-105."
---

# Report

Lane 2B of IRWB-099, branch `p2-b-op/irwb-105`, base `p2w2-base` (717f183). Design:
`design-doc/01-backend-term-design-note.md`. Work history: `reference/01-diary.md`.

## What changed, by file

| File | Change |
|---|---|
| `src/typed/backend/chain.ts` | Rewritten as the term's module: `backendTerm(options)` (`selection: 'sampled' \| 'symbolic' \| 'elimination'`, `endToEnd` as a spanning check, `id`); `StepRejected`, `StepTrace`, `SteppedLowering`; `rejection` builds `StepRejected` from the outcome and certificate; `lowerImageStepped` = the term stepwise (`validate: false` as `pending`), `lowerImageValidated` = the term fused (elimination unless symbolic). Both keep their signatures and errors and now also return `certificate`. |
| `src/typed/backend/steps.ts` | Deleted both hand compositions and their helpers (`rejected`, `Refused`, `endToEnd`/`endToEnds`, `locateRejectedSelection`, the `failed` tagging), `selectedWith` and `factsFor`; `rv32.select-symbolic` reads `ctx.facts`; the obligations answer `equationsEvidence`, `encodingEvidence`, `symbolicSelection(...).run(ctx)`; `firstDisagreement` exported. 1,414 -> 1,022 lines. |
| `src/typed/backend/index.ts` | `backendTerm`/`BackendTermOptions` replace `backendChain`/`BackendChainOptions`; the lowerings from `chain.js`; `traceBack`, `correspondencePairs` re-exported from the framework. |
| `src/framework/ir/correspondence.ts` | `traceBack` and `correspondencePairs`, moved verbatim (+2 names). |

## Changed tests

| Test | What changed | Why |
|---|---|---|
| `backend-chain.test.mjs`, three new tests | the coalescing plant rejected in both modes (term and both lowerings); `StepRejected` the same step, statements and entities from both lowerings, every plant; `lowerImageValidated`'s certificate lists a range-fact premise and the validators' premises, equal to the stepped lowering's | the brief's tests; committed as `todo` in ab054d7, all three failing on the base (`scripts/02-todo-tests-before.out.txt`) |
| `backend-chain.test.mjs`, first test | stepwise and fused compared with `lowerToImage`'s image and pairs instead of the two lowerings | the lowerings are now the term itself |
| `backend-chain.test.mjs`, question 3 | also pins the recorded contracts (`rv32.select`, plus `typed.lower-rv32` with `endToEnd`) | `lowerImageStepped` is no longer an independent reference; the mode comparison stays |
| `backend-chain.test.mjs`, all | `backendChain` -> `backendTerm` | the rename |
| `backend-steps.test.mjs`, `endToEnd` test | three steps instead of a fifth application `rv32.end-to-end`; the end-to-end check read from the certificate (spanning part `typed.lower-rv32` holds, result revision) | the end-to-end check is now the chain's spanning check (the only test whose assertions changed in substance) |
| `c0-laws.test.mjs`, Typed law | `backendTerm`; image compared with `lowerToImage` | the same self-comparison |
| `c2-chain.test.mjs` | `backendChain` -> `backendTerm` (three calls) | the rename; not in the brief's list |

`select-symbolic.test.mjs` and `c1-typed-evidence.test.mjs` are unchanged.

## Acceptance

| Gate | Result |
|---|---|
| The three new tests | pass |
| backend-steps / select-symbolic / backend-chain / c1-typed-evidence / c0-laws / c2-chain | 11/11, 8/8, 8/8, 10/10, 10 + 1 todo (the round's surface target), 11/11 |
| Cost, `scripts/03-mode-cost.mjs`, 50 projects, 5 interleaved rounds, against a fresh base build | stepwise/stepped **1.007** geomean (0.996 sum, 15 over 1.05x); fused/validated **1.021** geomean (0.984 sum, 21 over 1.05x). Machine load 5-8 during the run. |
| Baselines (`02-baselines.mjs check`) | `no differences` (`scripts/04-baselines-check.out.txt`) |
| `tests/typed` | 268: 266 pass, 0 fail, 2 skipped (Candela) |
| `tests/framework` | 247: 246 pass, 0 fail, 1 todo |
| `tests/workbench` | 35: 34 pass, 0 fail, 1 skipped |
| `tests/stdlib` | 93/93 |
| `tests/tensor` without `*-gpu` | 103/103 |
| `npm run check`, `node tools/build-site.mjs` | clean; site built (50 projects) |
| Prettier | the four changed sources and the changed tests that were formatted; `c0-laws.test.mjs` was not formatted at the base and was left so |

## The numbers

| Measure | p2-base | p2w2-base | After |
|---|---:|---:|---:|
| Exported names in `src/framework` | 384 | 384 | **386** |
| Lines, framework + Typed + Tix | 42,220 | 42,358 | **42,181** |
| framework / Typed / Tix | 12,199 / 24,666 / 5,355 | 12,368 / 24,666 / 5,324 | 12,396 / 24,461 / 5,324 |

Lines fall by 177 (Typed -205, framework +28), below p2-base. The names rise by the brief's two moved functions; no
framework name became unused through this lane, so none could be deleted to offset them.

## Findings

1. **Selection by elimination certifies `declared`.** `lowerImageValidated`'s certificate on first-steps reads
   `holds/declared` (parts `rv32.select:declared, rv32.allocate:proved, rv32.encode:proved, spanning:sampled`),
   because selection's step has no obligation and `all` takes the weakest holding part. The end-to-end claim was
   established by the spanning check (sampled). With `selection: 'symbolic'` it reads `holds/sampled`. The chain has
   no way to say that a spanning check discharges a step's claim: a framework concept, not built here (Later).
2. **The brief's "still re-runs `locateRejectedSelection`"** was not followed literally: a refused selection is
   located on the selected stage the outcome already holds (deterministic step functions give the same code), so
   the re-selection helper was deleted. Restoring it is three lines.
3. **The brief's test list omits `c2-chain.test.mjs`**, which calls the prototype term; renamed there.
4. **Domain machinery that might belong in the framework:** none new. `rejection`'s "a v6 contract is named by its
   failing check" reads the contract evidence's parts; a framework helper naming the refusing check of an outcome
   would have a second use in 2D's refusal tests.

## Left out

Nothing the brief asks for. Not changed by scope: `compile.ts`, `run.ts`, the chain and runner.

## Later

- A spanning check that discharges a step's claim, so elimination certifies the spanning check's strength.
