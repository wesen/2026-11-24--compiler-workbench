---
Title: 'Lane 7C-1: the lowering takes a schedule plan'
Ticket: IRWB-127
Status: active
Topics:
    - compiler
    - tensor
    - autotuning
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:12:00.75159376-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 7C-1: the lowering takes a schedule plan

## Overview

IRWB-127 is lane 7C-1 of round 7 wave 1 (ticket IRWB-122, T7 guide §6.10/§7.4, finding 1, decision T7-10): the Tix
CUDA lowering gains a `SchedulePlan` (the fusion grouping, the loop nests, the warp lanes, whether the split-aware
decisions run), so an autotuner can build a unit from a chosen schedule through the lowering itself instead of
outside it. With no plan the lowering is today's, byte for byte. The lowering's `tensor.lower-cuda` gains an
`eligible` that refuses an illegal given `FusionChoice` as an `ineligible` outcome. The schedule memo stays (one
schedule costs 0.47–12.1 ms per corpus function) and is keyed by the plan. **Status: done** — baselines
`no differences`, every non-GPU suite green, `npm run check` clean.

Documents: `design-doc/01-lane-7c-1-design-...md` (design, written before the code), `reference/01-diary.md`
(the work, step by step), `reference/02-report-lane-7c-1.md` (what changed, the tests, the acceptance, the
deviation), `scripts/01-schedule-cost.mjs` (the scheduling-cost probe behind decision T7-10).

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- tensor
- autotuning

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
