---
Title: 'R-A: the RV32 backend as checked machine-IR steps (Opus cell)'
Ticket: IRWB-071-A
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
Summary: ""
LastUpdated: 2026-11-28T09:49:19.553071323-05:00
WhatFor: ""
WhenToUse: ""
---

# R-A: the RV32 backend as checked machine-IR steps (Opus cell)

## Overview

R-A (research round 5), Opus cell: the RV32 backend as four checked cross-IR steps on a new machine IR rv32.mach
(src/typed/backend/{mach,steps,validate,encode-check}.ts). Read design/01-design-note.md, then reference/02-report.md
(the result), reference/01-diary.md (how it got there). Probes are in scripts/, their outputs in various/.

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
