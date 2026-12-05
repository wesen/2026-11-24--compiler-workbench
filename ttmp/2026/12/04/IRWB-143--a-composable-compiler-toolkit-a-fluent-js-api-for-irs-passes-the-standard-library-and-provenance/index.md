---
Title: 'A composable compiler toolkit: a fluent JS API for IRs, passes, the standard library and provenance'
Ticket: IRWB-143
Status: active
Topics:
    - compiler
    - ir
    - framework
    - stdlib
    - research
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-04T20:21:02.926045546-05:00
WhatFor: ""
WhenToUse: ""
---

# A composable compiler toolkit: a fluent JS API for IRs, passes, the standard library and provenance

## Overview

A composable compiler toolkit, to replace the workbench's checked-step protocol as the way compilers are written here.
IRs are defined with a fluent builder; values are changed directly, with provenance recorded automatically; rules,
passes, analyses and lowerings are composable values; the standard library is generic over graphs.

- **Design:** [design-doc/01-the-toolkit-api-in-examples.md](./design-doc/01-the-toolkit-api-in-examples.md), fourteen
  examples from simple to complex. Thirteen run as tests.
- **Code:** `toolkit/` on branch `irwb-143/toolkit`; `npm test` there.
- **Diary:** [log/01-diary.md](./log/01-diary.md).

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- ir
- framework
- stdlib
- design-doc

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
