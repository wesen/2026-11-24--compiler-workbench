---
Title: 'Lane 4A'': a children-first rewrite driver in stdlib/term, the four Tix loops on it, and the shared Tix term signature'
Ticket: IRWB-085-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/stdlib/term/rewrite.ts
      Note: the lane's new library module, the children-first rewrite driver
    - Path: repo://src/tensor/split-k.ts
      Note: the fourth loop and the derived splitSig that keeps today's fused-sum behaviour
ExternalSources: []
Summary: 'Lane 4A'' of IRWB-083 phase 1: a children-first rewrite driver (rewriteBottomUp, Stratego''s bottomup(try(s))) in stdlib/term, the four copied Tix loops (split-sum, inline, contract, split-k/split-max) ported onto it, the Tix term signature exprSig and a Rebuild exported from tensor/passes.ts, split-k''s derived matching signature keeping today''s fused-sum behaviour exactly (pinned by a test, the semantic choice named for lane 2C), and poly.ts and rewrite.ts exported from the library barrel.'
LastUpdated: 2026-11-28T19:10:00-05:00
WhatFor: 'Reviewing the lane''s deliverable: the driver, its tests, the four ports, the pinned fused-sum behaviour, the acceptance evidence.'
WhenToUse: When merging wave 1 of IRWB-083, when resolving the stdlib barrel, or when lane 2C picks up the fused-sum semantics of split-k.
---

# Lane 4A': a children-first rewrite driver in stdlib/term, the four Tix loops on it, and the shared Tix term signature

## Overview

A library move with two cells: `src/stdlib/term/rewrite.ts` (new, with `tests/stdlib/rewrite.test.mjs`)
and the four Tix rewrite loops moved onto it, in the round's add-adopt discipline. The design note is
`design-doc/01-design-note.md` (committed before the code), the diary `reference/01-diary.md`, the
report `reference/02-report.md`, the probe `scripts/01-driver-equals-old-loop.mjs`.

- Read the report first: `reference/02-report.md`.
- The one behaviour decision (4A-1, fused sums under `split-k`): design note §2, the comment on
  `splitSig` in `src/tensor/split-k.ts`, and the pinned test in `tests/tensor/split-k.test.mjs`.

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- ir
- typescript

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
