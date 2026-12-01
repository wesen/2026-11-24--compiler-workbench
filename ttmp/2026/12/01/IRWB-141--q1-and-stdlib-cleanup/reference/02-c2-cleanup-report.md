---
Title: C2 cleanup report
Ticket: IRWB-141
Status: active
Topics:
    - compiler
    - ir
    - framework
    - query
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/ir.ts
      Note: Canonical scalar type inference
    - Path: repo://src/query/normal-form.ts
      Note: Shared row-order transfer
    - Path: repo://src/query/planning.ts
      Note: Shared planner inputs and acyclic dependency boundary
    - Path: repo://src/stdlib/graph/dpccp.ts
      Note: Connected subgraph and complement enumeration
    - Path: repo://src/stdlib/term/verify.ts
      Note: Finite level-zero case campaigns
    - Path: repo://src/workbench/plan.ts
      Note: Certificate and estimate display projection
ExternalSources: []
Summary: C2 implementation, test inventory, measurements and acceptance.
LastUpdated: 2026-12-01T10:23:20.343340981-05:00
WhatFor: ""
WhenToUse: ""
---

# C2 cleanup report

IRWB-141 implements census items D1, D2, D4, S1, F8, W1, W2 and W4. The cleanup runs through the existing checked query transformations. The framework runner still supplies the rule differential evidence.

## Implementation by file

| File | Change |
|---|---|
| `src/query/ir.ts` | Owns `exprType` and uses it to validate expressions with the responsible node in the diagnostic. |
| `src/query/evaluate.ts` | Uses the shared expression typer with the evaluator's diagnostic. |
| `src/query/physical.ts` | Uses the shared typer for physical column scopes and exposes it directly to the existing executor. |
| `src/query/normal-form.ts` | Owns the order transfer through a logical operator and applies it in the skeleton. |
| `src/query/planning.ts` | Holds SPJ block and physical operator-selection inputs shared by the planner, lowering and reorder transformation. |
| `src/query/lower.ts` | Imports the operator-selection helpers and exposes the moved `floatSum` used by the corpus test. |
| `src/query/reorder.ts` | Uses the shared block analysis and exposes `blocksOf` to existing tests. |
| `src/query/planner.ts` | Imports planning helpers and the graph enumeration, leaving the planning strategy intact. |
| `src/query/rules-verify.ts` | Calls stdlib `campaign` and supplies the framework differential and Q1 proof premises. |
| `src/stdlib/graph/dpccp.ts` | Owns DPccp enumeration and the neighbor-mask operation. |
| `src/stdlib/term/verify.ts` | Prepares and runs a finite level-zero campaign through a supplied differential. |
| `src/stdlib/index.ts` | Exports the new graph and campaign primitives. |
| `src/workbench/plan.ts` | Supplies three-significant-digit estimate strings and resolves keys in comparison claims. Raw values and records are retained. |
| `site-src/views.js` | Displays the formatted fields, wraps claims and contains wide certificate tables in scrollports. |
| `tests/query/planner.test.mjs` | Moves the enumeration assertion out and retains the standalone bit helper used in its remaining fixtures. |
| `tests/query/corpus-expressions.mjs` | Walks every scalar expression and subexpression in its bound input scope. |
| `tests/query/corpus-expression-types.json` | Records the type agreed by the three original implementations at each expression position. |
| `tests/query/expr-type.test.mjs` | Checks the recorded types through the consolidated entry. |
| `tests/query/order-reaches.test.mjs` | Checks that block eligibility and skeleton equality distinguish total sorts from partial sorts under LIMIT. |
| `tests/stdlib/dpccp.test.mjs` | Preserves the enumeration assertion for chain, star, clique and cycle on the library export. |
| `tests/stdlib/campaign.test.mjs` | Checks admissible assignment order, named case descriptions, agreement, disagreement and return of the runner result. |
| `tests/workbench/query.test.mjs` | Covers estimate formatting and alternative names, including two exact alternatives sharing an observation key. |

The standard library's layering test prohibits framework imports. F8 therefore moves finite-case orchestration and keeps a small framework-facing adapter in Q1. The adapter supplies port definitions, the existing runner and rule-specific evidence decoration. The move adds no independent differential or tally implementation. The existing rule tests compare both fingerprints and freshly computed evidence against every record and verify that each mutant still has a counterexample. The evidence JSON is byte-identical to the base.

D1 shares an operator-local transfer. The normal form still owns the context in which it visits leaves of a bag block. D2 moves the relevant block and lowering analysis functions without changing the framework decision, its correspondence, or the pipeline. S1 preserves pair emission order for the planner's ties.

## Measurements

| Metric | Base `5e71896` | C2 |
|---|---:|---:|
| Framework declarations | 393 | 393 |
| Framework public barrel names | 202 | 202 |
| `src/framework/index.ts` lines | 322 | 322 |
| `src/query/*.ts` lines | 6,211 | 6,160 |
| `src/query/rules-evidence.json` lines | 278 | 278 |
| Total `src/query` lines | 6,489 | 6,438 |

`01-original-expression-types.mjs` verified 493 expressions and subexpressions across 40 queries before D4. `02-query-import-cycles.mjs` detected the three-module cyclic component on the base. After D2 it reports 22 modules and zero cycles in each of the source and emitted graphs.

The browser probe on the built star project displayed `60.0` in both plan trees and the claims `syntactic faster than optimizer` and `naive faster than optimizer`. At a 714 px viewport the certificate's 350 px content fit its 350 px panel. At 200 px the 264 px table scrolled 111 px inside its 153 px scrollport while the panel stayed 185 px wide. The computed wrapping style was `anywhere`. I closed the browser tab and stopped the exact server PID started for this check.

## Guide probes

Ran IRWB-123 probes 01–05 on the base. Probe 02 exits at its second deliberately invalid relation with `Error: Pass probe.reverse must declare its relation`. The merged framework already validates that case. Probes 01 and 03–05 ran to completion. The baseline command below is also the live counterpart of the guide's saved probe 00.

## Acceptance

Built the implementation at `0f20140` with `npm run build`. `npm run check` passed. `node tools/build-site.mjs` built 54 projects and 17 chapters. The framework census test printed both counts in the measurement table.

The read-only oracle ran with `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check`. Its output began with `no differences from` and the path to the recorded `various/baselines/main.json`. The separate inline timing measurement was 1.16 ms/app for this run, against 0.562 recorded. Timing is printed separately by the oracle.

| CPU suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 339 | 0 | 0 |
| Workbench | 43 | 0 | 1 |
| Stdlib | 100 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 114 | 0 | 0 |
| Tensor | 121 | 0 | 0 |
| **Total** | **1,064** | **0** | **3** |

Each suite ran with `node --test --test-reporter=tap` and explicit file arguments. Tensor GPU test files were excluded. The default configuration skips two opt-in Typed Candela tests and one opt-in workbench Candela test.

Prettier passed on every changed TypeScript file. The repo-wide check still reports pre-existing formatting in `src/framework/core/data.ts`, `src/framework/ir/store.ts` and `src/typed/candela-render.ts`. `git diff --check` passed.

## Later

- C1 owns the decider API and singleton choice. Per-query strategy selection is outside this cleanup.
- GPU suite execution belongs to merge acceptance.
