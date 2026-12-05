---
Title: 'F44: the core runtime on the checking path, per-function analyses as part-keyed queries'
Ticket: IRWB-069
Status: active
Topics:
    - framework
    - verification
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/analysis-manager.ts
      Note: separable analyses answered by the runtime's part queries
    - Path: repo://src/framework/core/runtime.ts
      Note: the query runtime, back in the core, with a synchronous path and bounds
    - Path: repo://src/framework/dataflow/analysis.ts
      Note: solveRegion
    - Path: repo://src/typed/analyses.ts
      Note: functionsPartition; the six analyses declared separable
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:48:43.39344232-05:00
WhatFor: ""
WhenToUse: ""
---

# F44: the core runtime on the checking path, per-function analyses as part-keyed queries

## Overview

<!-- Provide a brief overview of the ticket, its goals, and current status -->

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
