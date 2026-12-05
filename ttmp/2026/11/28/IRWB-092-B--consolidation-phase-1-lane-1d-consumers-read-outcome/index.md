---
Title: 'Consolidation phase 1, lane 1D: consumers read Outcome'
Ticket: IRWB-092-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contract.ts
      Note: The CUDA check switches on the outcome and reads the counterexample from its evidence
    - Path: repo://src/typed/program.ts
      Note: applyWithOutcome, the outcome-beside-step form of apply; pipeline records refusals from it
    - Path: repo://src/workbench/checked.ts
      Note: 'The inverted CheckedLowering seam: the checked lowering answers the application''s Outcome'
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T21:38:09.319574802-05:00
WhatFor: ""
WhenToUse: ""
---

# Consolidation phase 1, lane 1D: consumers read Outcome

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
