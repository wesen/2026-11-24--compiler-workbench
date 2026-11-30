---
Title: Drivers as aliases of a one-step chain
Ticket: IRWB-118
Status: active
Topics:
    - framework
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:59:01.200734415-05:00
WhatFor: ""
WhenToUse: ""
---

# Drivers as aliases of a one-step chain

## Overview

Lane 5B-2 routes the four transformation drivers and the plan bridge through the chain's bare-step runner. The passes barrel still exposes the four driver names. The report records the verification and before-and-after counts.

- [Design](./design-doc/01-one-runner-behind-the-transformation-drivers.md)
- [Detailed diary](./reference/01-diary.md)
- [Report](./analysis/01-5b-2-report.md)

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Implementation and local acceptance are complete. The lane is awaiting coordinator merge.

## Topics

- framework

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
