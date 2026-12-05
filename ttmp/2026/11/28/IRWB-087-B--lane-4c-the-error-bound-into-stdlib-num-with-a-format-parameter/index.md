---
Title: 'Lane 4C: the error bound into stdlib/num with a format parameter'
Ticket: IRWB-087-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
    - numerics
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 4C of IRWB-083: the running rounding-error bound moves from src/tensor/error-bound.ts to src/stdlib/num/error-bound.ts, parameterized over a floating-point format { u, eta, max, round }; the tensor module stays as the binary32 instance that re-exports the same names, and a second format (binary16) tests the parameter against higher precision."
LastUpdated: 2026-11-28T18:23:56.42214042-05:00
WhatFor: "Reviewing or merging lane 4C; finding where the error bound lives now and what a format supplies."
WhenToUse: "Before reading the IRWB-087-B diff; when a later lane needs the error bound for another format."
---

# Lane 4C: the error bound into stdlib/num with a format parameter

## Overview

The error bound (`src/tensor/error-bound.ts`, Higham's running bound for binary32) moves into the standard
library with the format supplied by the caller: `src/stdlib/num/error-bound.ts` takes a
`FloatFormat { u, eta, max, round }`. `src/tensor/error-bound.ts` stays as Tix's binary32 instance and re-exports
the same ten names, so `src/tensor/evaluate.ts` and `src/tensor/contract.ts` do not change and every binary32
bound stays bit-identical. A second format (IEEE binary16, whose `u`, `eta` and `max` all differ) tests the
parameter by checking that each bound is a valid upper bound on generated evaluations against binary64.

Lane 4C of the IRWB-083 phase 1 consolidation (design decision D4, guide section 7.1).

**Status: complete.** The move, the binding and the second-format tests are merged-ready on
`c1-4c-ds-x-irwb-087-b`: baselines print `no differences`, 683 tests pass across the five suites, `tsc` is clean
and `tools/build-site.mjs` builds. Documents: `design-doc/01-design-note-…` (written first),
`reference/02-report.md` (the outcome, the measurements and what is left for later), `reference/01-diary.md`
(steps 1-7), `scripts/01-03` (the format mutants and the two cost probes).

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
- tensor
- numerics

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
