---
Title: 'Lane 1C: Tix adopts evidence, with D5'
Ticket: IRWB-090-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 1C of the IRWB-083 phase 1 consolidation (guide 8.2, design 7.2 and D5): the Tix meaning gate answers with the framework's Evidence (an inconclusive element is unknown, a program with no conclusive case under the running rule is unknown), the GPU check that cannot run is undecided, and optimizeTix reports each step's evidence. Baselines unchanged: the corpus has no inconclusive element under running."
LastUpdated: 2026-11-28T20:03:42.345818306-05:00
WhatFor: "Reviewing lane 1C, or briefing 1D and 2C on what the Tix checks now return."
WhenToUse: "Before reading the IRWB-090-B diff; when a Tix check is undecided and you need to know why."
---

# Lane 1C: Tix adopts evidence, with D5

## Overview

<!-- Provide a brief overview of the ticket, its goals, and current status -->

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- ir
- verification
- typescript
- tensor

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

## Overview

The Tix meaning gate (`src/tensor/contract.ts`) answers with the framework's three-valued `Evidence` (1A, IRWB-084)
instead of a bare `ok`. An element with no running error bound decides nothing, so its case is `unknown`, through the
differential's own `inconclusive` hook; a program with no conclusive case under the `running` rule is `unknown`
(D5), so the application is `undecided` and publishes nothing; a GPU check that cannot run
(`src/tensor/cuda-contract.ts`) is `undecided`, not a rejection; and `optimizeTix` (`src/tensor/index.ts`) returns
each step's evidence beside `pass`/`accepted`/`changed`.

**Status: complete** on `c1w2-1c-ds-x/irwb-090-b`: 713 tests pass across the five suites (3 skipped), the baselines
print `no differences`, `npm run check` is clean, `dist/site` builds and Prettier is clean on the changed files. Documents: `design-doc/01-design-note-tix-adopts-evidence-with-d5.md`
(written and committed first), `reference/01-diary.md` (one step per action), `reference/02-report.md` (what changed,
the measurements, what is left for later), `scripts/01-02` (the probes and their before/after output).
