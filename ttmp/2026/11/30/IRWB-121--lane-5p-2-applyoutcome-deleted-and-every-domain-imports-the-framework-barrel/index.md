---
Title: 'Lane 5P-2: applyOutcome deleted and every domain imports the framework barrel'
Ticket: IRWB-121
Status: active
Topics:
    - framework
    - ir
    - imports
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T20:16:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 5P-2: applyOutcome deleted and every domain imports the framework barrel

## Overview

Lane 5P-2 of phase 5 (IRWB-113's intern guide, sections 5.2, 5.4, 3.3 rule R2 and decision 5P-5 (b)), the last
wave of the round. Part 1 deletes the `applyOutcome`/`applyOutcomeSync` aliases and moves their eight test files
onto the chain's `run`/`runSync`; part 2 regenerates `src/framework/index.ts` from the merged tree and rewrites
the framework imports of every file outside `src/framework` (74 non-test files, 57 domain test files, tools,
`site-src/engine-worker.js`) into one declaration per file from the barrel, applies rule R2 to the domain tests,
deletes `typed/backend/index.ts`'s two framework re-exports, and flips the two `todo` tests of
`tests/framework/public-api.test.mjs`.

- [Design](./design-doc/01-design-applyoutcome-deleted-the-barrel-regenerated-and-every-domain-file-imports-it-once.md)
- [Detailed diary](./reference/01-diary.md)
- [Report](./analysis/01-report-lane-5p-2.md)

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Lane 5P-2 is implemented and locally verified: `applyOutcome`/`applyOutcomeSync` are deleted and their eight test
files run one step on the chain; `src/framework/index.ts` carries 192 names (184 for the domains, 8 for domain
tests only, rule R2) and every framework import outside `src/framework` is one declaration from it (353
declarations → 135, 589 lines → 631); `typed/backend/index.ts` no longer re-exports framework names; both
`public-api` tests are live. The suites pass (877 pass, 0 fail, 3 skipped), `tsc` is clean, the oracle prints
`no differences`, and the site builds. Awaiting the coordinator's merge (and its GPU suite).

## Topics

- framework
- ir
- imports

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design-doc/ - Architecture and design documents
- reference/ - Detailed diary and reference material
- analysis/ - The lane's report
- scripts/ - Probes and temporary analysis programs
- various/ - Probe outputs and measurements
