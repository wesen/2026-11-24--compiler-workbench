---
Title: 'T11 checked FMA contraction: an exact f32 fma, a contract pass and fused accumulation on the GPU (Opus cell)'
Ticket: IRWB-078-A
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:06:02.042053591-05:00
WhatFor: ""
WhenToUse: ""
---

# T11 checked FMA contraction: an exact f32 fma, a contract pass and fused accumulation on the GPU (Opus cell)

## Overview

T11 (round 6, IRWB-074), Opus cell: an exact binary32 fma in `src/stdlib/num/fma.ts`, an `fma` op and fused sums in Tix, a checked `contract` pass, FMA bound rules, and `__fmaf_rn` emitted exactly at the marks. Done; see the report.

- Design note: `design-doc/01-design-note-an-exact-f32-fma-a-contract-pass-with-fused-accumulation-and-its-bound.md`
- Diary: `reference/01-diary.md`
- Report: `reference/02-report-checked-fma-contraction-on-the-gpu.md`
- Scripts and results: `scripts/`, `scripts/results/`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- verification
- tensor
- gpu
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
