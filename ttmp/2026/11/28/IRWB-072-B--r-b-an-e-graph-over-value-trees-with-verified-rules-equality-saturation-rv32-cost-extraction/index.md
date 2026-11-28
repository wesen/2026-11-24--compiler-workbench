---
Title: 'R-B: an e-graph over value trees with verified rules (equality saturation, RV32 cost extraction)'
Ticket: IRWB-072-B
Status: active
Topics:
    - research
    - framework
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/egraph.ts
      Note: the e-graph
    - Path: repo://src/typed/eqsat.ts
      Note: the pass eqsat and rv32Cost
    - Path: repo://src/typed/passes.ts
      Note: eqsat in PASSES, O2+egraph and speed+egraph in PIPELINES
    - Path: repo://src/typed/rules/algebra.ts
      Note: the algebra table
    - Path: repo://src/typed/rules/decide.ts
      Note: polynomial normal form and shift-amount congruence
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:48:30.484035658-05:00
WhatFor: ""
WhenToUse: ""
---

# R-B: an e-graph over value trees with verified rules (equality saturation, RV32 cost extraction)

## Overview

Research lane R-B of round 5 (cell Fable): does equality saturation over Typed's value trees, with the verified rules and extraction by an RV32 cost model, beat `simplify` and `fold` on executed instructions, and what share of its value edits rest on proofs?

Result: `O2+egraph` executes 1.54% fewer instructions than O2 (1.39% at the held-out seed), `speed+egraph` 0.99% (0.84%) fewer than `speed`; no project is worse and no application was rejected. The gain comes from 40 new laws, not from saturating the 70 existing rules (0.02%). A directed first-match table gets 80% (O2) and 51% (`speed`) of it. Every `eqsat` edit cites rules of strength `proof` or `by-construction` only.

## Documents

- `reference/02-report-does-equality-saturation-beat-simplify-and-fold.md`: the report (question, design, measurements, what held, what next)
- `design-doc/01-design-note-equality-saturation-over-typed-value-trees.md`: the decisions and their simplest alternatives
- `reference/01-diary.md`: the diary
- `scripts/`: every probe and measurement script, numbered; `various/results/`: their outputs

## Code

- `src/typed/egraph.ts`: the e-graph (domain-independent)
- `src/typed/eqsat.ts`: the pass `eqsat` and the cost model
- `src/typed/rules/algebra.ts`, `decide.ts`, `evidence-algebra.ts`: the laws, the decision procedures, the recorded evidence
- `src/typed/passes.ts`: `eqsat` in `PASSES`; `O2+egraph`, `speed+egraph` in `PIPELINES`
- `tests/typed/egraph.test.mjs`, `tests/typed/eqsat.test.mjs`
