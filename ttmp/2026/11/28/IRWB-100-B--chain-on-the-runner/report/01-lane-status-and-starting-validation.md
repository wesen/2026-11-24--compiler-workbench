---
Title: Lane status and starting validation
Ticket: IRWB-100-B
Status: active
Topics:
    - framework
DocType: report
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:19:50.885376864-05:00
WhatFor: ""
WhenToUse: ""
---
# Lane status and starting validation

The worktree starts at `2b32508`. The named IRWB-099 ticket directory is absent. The missing inputs are the intern guide, the cost-gate pairing in probe 01, and the coalescing mutation in probe 05. The guide must be read before the design, and its nine specified tests must be committed before implementation.

The supported input domain for the starting validation is the checked-in Typed and Tix corpora and the existing CPU tests in the five requested suites.

| Starting check | Result |
| --- | --- |
| Node | 24.18.0 |
| `npm run build` | Passed |
| `npm run check` | Passed |
| Framework surface | 384 declared exports |
| TypeScript lines in framework, Typed, and Tix | 42,220 |
| Framework laws | 10 passed, 0 failed, 1 existing phase-5 TODO |
| IRWB-039 corpus baseline comparison | `no differences` |
| Scoped CPU suites | 725 passed, 0 failed, 3 skipped, 1 TODO (729 total) |

## Later

- Read IRWB-099 and commit the design note once the named ticket is available.
- Commit the nine failing TODO cases from section 4.5, including the exact coalescing plant.
- Split the runner, use its phases in the chain, and validate each implementation checkpoint.
- Profile the chess-search end-to-end check, run the paired cost gate, and report the project ratios.
