---
Title: 'R-B: an e-graph over value trees with verified rules (A1)'
Ticket: IRWB-072-A
Status: active
Topics:
    - framework
    - research
    - verification
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "R-B Opus cell: an e-graph over Typed value trees with the verified rules; equals greedy with the same tables, beats O2/speed by 0.17%/0.21% (chess-search only) with 16 proved algebraic laws."
LastUpdated: 2026-11-28T09:51:51.526739334-05:00
WhatFor: ""
WhenToUse: ""
---

# R-B: an e-graph over value trees with verified rules (A1)

## Overview

Research lane R-B (BACKLOG A1), Opus cell. Equality saturation over Typed's value trees with the verified rule
tables, extracted by an RV32 cost model (`src/typed/egraph.ts`, `src/typed/eqsat.ts`, pipelines `O2-eq` and
`speed-eq`). Result: equal to greedy simplify and fold with the same tables; with a new table of 16 proved
algebraic laws (`src/typed/rules/algebra.ts`, `ring.ts`) it beats O2 and speed on chess-search only.

- Design note: `design-doc/01-design-note-equality-saturation-over-typed-value-trees.md`
- Diary: `reference/01-diary.md`
- Report: `reference/02-report-equality-saturation-against-greedy-simplify-and-fold.md`
- Scripts: `scripts/01`–`08`; results in `various/results/`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- framework
- research
- verification

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design/ - Architecture and design documents
- reference/ - Prompt packs, API contracts, context summaries
- playbooks/ - Command sequences and test procedures
- scripts/ - Temporary code and tooling
- various/ - Working notes and research
- archive/ - Deprecated or reference-only artifacts
