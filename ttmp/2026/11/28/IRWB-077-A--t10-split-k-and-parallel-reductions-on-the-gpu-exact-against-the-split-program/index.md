---
Title: 'T10: split-K and parallel reductions on the GPU, exact against the split program'
Ticket: IRWB-077-A
Status: active
Topics:
    - tensor
    - gpu
    - research
    - verification
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "T10 Opus cell: split-k/split-max passes, two-phase split-K and warp-lane reductions, exact against the split program on the GPU."
LastUpdated: 2026-11-28T14:06:19.243338255-05:00
WhatFor: ""
WhenToUse: ""
---

# T10: split-K and parallel reductions on the GPU, exact against the split program

## Overview

Research lane T10 (round 6, IRWB-074). Built: `split-k`/`split-max` passes (src/tensor/split-k.ts), a split-aware
schedule strategy (`splitSchedulePlan`), two-phase split-K contraction kernels and warp-lane split reductions,
checked exactly against the split program (`tensor.cuda-meaning`). attention-out 0.047 → 0.030 ms (cuBLAS 0.0216);
row sum 0.114 → 0.022 ms. Status: done; see the report.

- Design note: `design-doc/01-design-note-split-k-and-parallel-reductions.md`
- Diary: `reference/01-diary.md`
- Report: `reference/02-report-split-k-and-parallel-reductions.md`
- Scripts and their outputs: `scripts/`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- tensor
- gpu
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
