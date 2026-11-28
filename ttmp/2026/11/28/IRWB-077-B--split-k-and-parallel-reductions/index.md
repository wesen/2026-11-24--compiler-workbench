---
Title: Split K and parallel reductions
Ticket: IRWB-077-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Checked split-K and warp sums with GB10 measurements and unchanged baseline output.
LastUpdated: 2026-11-28T14:01:49.992677608-05:00
WhatFor: ""
WhenToUse: ""
---

# Split K and parallel reductions

## Overview

The opt-in T10 strategy lowers independent tiled chunks and structurally matched warp trees. Both relations passed on the six Tix corpus programs.

## Key Links

- [Design note](design-doc/01-exact-parallel-lowering-of-split-sums.md)
- [Report and timing table](reference/02-report.md)
- [Implementation diary](reference/01-diary.md)

## Status

Current status: **active**

## Topics

- tensor
- gpu
- research

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design-doc/ - Architecture and design documents
- reference/ - Prompt packs, API contracts, context summaries
- playbooks/ - Command sequences and test procedures
- scripts/ - Temporary code and tooling
- various/ - Working notes and research
- archive/ - Deprecated or reference-only artifacts
