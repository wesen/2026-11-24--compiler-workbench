---
Title: 'Lane 5B-3: the plan bridge into strategy/leaves.ts on the chain'
Ticket: IRWB-119
Status: active
Topics:
    - framework
    - ir
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:47:05.586178303-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 5B-3: the plan bridge into strategy/leaves.ts on the chain

## Overview

Lane 5B-3 of phase 5 (IRWB-113's intern guide, section 6.4): the plan adapter leaves `passes/` for
`strategy/leaves.ts` and runs every plan leaf on the chain's `runSteps`. Its options become `also` (added to the
pass's own ensures) and `origin` (the application's field, not a key of `inputs`), the outcome's status replaces
`PassError.code` — so a false preservation claim is a plan rejection — and this lane's `applyOutcome` call sites and
`PassResult` importers move to `run` and `TransformationResult`.

- [Design](./design-doc/01-design-the-plan-bridge-in-strategy-leaves-on-the-chain.md)
- [Detailed diary](./reference/01-diary.md)
- [Report](./analysis/01-report.md)

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Lane 5B-3 is implemented and locally verified: the plan adapter is `strategy/leaves.ts` on the chain, the oracle prints
`no differences`, and the five non-GPU suites, `tsc` and the site build are clean. Awaiting the coordinator's merge
(and 5D, which owns `workbench/checked.ts` in the same wave).

## Topics

- framework
- ir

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
