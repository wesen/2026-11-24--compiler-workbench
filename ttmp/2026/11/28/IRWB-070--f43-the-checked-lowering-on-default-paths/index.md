---
Title: 'F43: the checked lowering on default paths'
Ticket: IRWB-070
Status: active
Topics:
    - framework
    - verification
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:49:16.743512473-05:00
WhatFor: ""
WhenToUse: ""
---

# F43: the checked lowering on default paths

## Overview

F43: run the lowering's meaning check on the default paths that produce RV32 images and CUDA runs for use. Measured per corpus project at r0, O2 and `speed`; switched the workbench's images (checked once per image, in the background), `tools/reference-check.mjs --o2` (one checking route, 100 cases), `tools/candela-render.mjs --engine image` and `runTixCuda`; Candela in the page, `cudaSource` and the research tools stay pending, with their reasons.

- Design note: `design-doc/01-design-note-the-checked-lowering-on-default-paths.md`
- Report: `reference/02-report.md`
- Diary: `reference/01-diary.md`
- Scripts: `scripts/01-checked-lowering-cost.mjs`, `02-candela-cost.mjs`, `03-tix-run-cost.mjs`; outputs in `various/`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- framework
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
