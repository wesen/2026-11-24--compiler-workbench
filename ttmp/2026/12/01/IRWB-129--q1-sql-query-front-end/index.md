---
Title: Q1 SQL query front end
Ticket: IRWB-129
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:31.913707594-05:00
WhatFor: ""
WhenToUse: ""
---

# Q1 SQL query front end

## Overview

Q1's SQL front end parses and binds named SELECTs, prints the logical algebra, and supplies three corpus projects with 30 validated plans.

- [Design](design-doc/01-sql-front-end.md)
- [Diary](reference/01-diary.md)
- [Report](reference/02-report.md)

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- ir
- query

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
