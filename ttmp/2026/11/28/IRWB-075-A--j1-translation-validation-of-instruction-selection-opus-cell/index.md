---
Title: 'J1: translation validation of instruction selection (Opus cell)'
Ticket: IRWB-075-A
Status: active
Topics:
    - verification
    - research
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:06:05.173140879-05:00
WhatFor: ""
WhenToUse: ""
---

# J1: translation validation of instruction selection (Opus cell)

## Overview

J1 (round 6), Opus cell: an exact, per-block symbolic validator for RV32 instruction selection
(`src/typed/backend/select-check.ts`, `symbolic.ts`; normal forms in `src/stdlib/term/poly.ts`), behind
`selection: 'symbolic'`. Design note: `design-doc/01-...md`; report: `reference/02-report.md`; diary:
`reference/01-diary.md`; probes in `scripts/`, their outputs in `various/`.

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- verification
- research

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
