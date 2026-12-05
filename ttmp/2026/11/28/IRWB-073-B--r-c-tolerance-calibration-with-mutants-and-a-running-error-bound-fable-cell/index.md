---
Title: R-C tolerance calibration with mutants and a running error bound (Fable cell)
Ticket: IRWB-073-B
Status: active
Topics:
    - tensor
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/contract.ts
      Note: meaningGate's rule option, fixedVerdict, runningVerdict
    - Path: repo://src/tensor/error-bound.ts
      Note: the running error bound's operator rules
    - Path: repo://src/tensor/evaluate.ts
      Note: tracked evaluation, evaluateBounded
    - Path: repo://tests/tensor/mutants.mjs
      Note: mutant generator by class
    - Path: repo://tests/tensor/tolerance.test.mjs
      Note: tests of the running rule
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:48:36.514040642-05:00
WhatFor: ""
WhenToUse: ""
---

# R-C tolerance calibration with mutants and a running error bound (Fable cell)

## Overview

Research lane R-C of round 5 (BACKLOG T4 with F15), the Fable cell: which bug classes hide inside the tolerance of Tix's meaning gate, how the miss rate depends on the tolerance and the number of cases, and a bound derived from the computation (`running`) behind an option of `meaningGate`. The default rule and the baselines are unchanged.

- Report: [reference/02-report-tolerance-calibration-with-mutants.md](./reference/02-report-tolerance-calibration-with-mutants.md)
- Design note (the derivation of the bound): [design-doc/01-design-note-mutants-miss-rates-and-a-running-error-bound-for-the-tix-tolerance-gate.md](./design-doc/01-design-note-mutants-miss-rates-and-a-running-error-bound-for-the-tix-tolerance-gate.md)
- Diary: [reference/01-diary.md](./reference/01-diary.md)
- Probes and their outputs: `scripts/`, `scripts/results/`
- Code: `src/tensor/error-bound.ts`, `src/tensor/evaluate.ts`, `src/tensor/contract.ts`, `src/tensor/passes.ts`, `tests/tensor/mutants.mjs`, `tests/tensor/tolerance.test.mjs`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- tensor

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
