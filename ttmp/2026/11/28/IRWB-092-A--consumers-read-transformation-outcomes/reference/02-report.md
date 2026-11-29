---
Title: Report
Ticket: IRWB-092-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T21:38:22.332639825-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Partial result

`src/typed/project.ts` now consumes `applyOutcome` in `runPipeline`. Accepted and unchanged applications keep their result; a failed or undecided ensures obligation keeps the former rejected-step message; an ineligible or preservation failure throws. The other requested sites remain unchanged. This is not a completed lane.

The brief listed 12 executable string-match sites outside the framework (11 `contractRejected`, one `preserveViolated`); one was converted, leaving 11. A literal search additionally finds a historical comment in `src/typed/backend/compile.ts`; framework matches are outside this lane. The record-reading sites remain.

Validation after the code change: `npm run build` passed; `node --test tests/typed/project-meta.test.mjs tests/typed/audit.test.mjs` passed (2 files, 0 failures); `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` printed `no differences`. The non-accepted outcome tests, tool output comparison, full requested CPU suites, and site build were not run. `npm run check` passed. The checked-lowering injection boundary needs further investigation: its actual application is in the out-of-scope `src/typed/backend/compile.ts`, and existing tests inject its throwing API. No framework change has been established as necessary.
