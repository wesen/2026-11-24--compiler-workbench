---
Title: 'Consolidation round: a core composable framework (verdict strength, relation chains, caches on the runtime, general machinery into the standard library)'
Ticket: IRWB-079
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - performance
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Design for the consolidation round: a core of six concepts with laws, the inventory behind it, the library dividing rule and a five-phase migration in agent lanes."
LastUpdated: 2026-11-28T14:22:08.683950542-05:00
WhatFor: ""
WhenToUse: ""
---

# Consolidation round: a core composable framework (verdict strength, relation chains, caches on the runtime, general machinery into the standard library)

## Overview

Design only so far. The design is `design-doc/01-design-consolidating-around-a-core-composable-framework.md`; the diary is `reference/01-diary.md`; three probes with their outputs are in `scripts/`. Nothing in `src/` or `tests/` was changed. Implementation waits for round 6 (IRWB-074) to merge and for the user's decisions D1–D9 (design section 9).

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
- performance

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
