---
Title: Split CUDA lowering and fused sum policy
Ticket: IRWB-102
Status: complete
Topics:
    - tensor
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:42:26.113959031-05:00
WhatFor: ""
WhenToUse: ""
---

# Split CUDA lowering and fused sum policy

## Overview

Split scheduling, the fusion staging refusal, and the split-k rounding decision for phase 2 lane 2C-1.

- [Design and supported inputs](design-doc/01-split-lowering-and-the-rounding-of-fused-terms.md)
- [Implementation diary](reference/01-diary.md)
- [Lane report and acceptance results](reference/02-lane-report.md)

## Status

All lane acceptance checks are complete.

## Topics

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
