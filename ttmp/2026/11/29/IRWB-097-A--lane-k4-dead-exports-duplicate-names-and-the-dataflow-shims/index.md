---
Title: 'Lane K4: dead exports, duplicate names and the dataflow shims'
Ticket: IRWB-097-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/core/records.ts
      Note: InvocationDependency rename, InputDependency/TaskDependency/KindDescriptor unexports
    - Path: repo://src/framework/core/types.ts
      Note: DerivationEdge rename, finite/positive deletion, PassPolicy helper unexports
    - Path: repo://src/framework/dataflow/analysis.ts
      Note: lattice/solver imports ported to stdlib, four unexports
    - Path: repo://src/framework/ir/types.ts
      Note: IRVersionRef and EditResult renames
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T10:32:09.281141511-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane K4: dead exports, duplicate names and the dataflow shims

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
