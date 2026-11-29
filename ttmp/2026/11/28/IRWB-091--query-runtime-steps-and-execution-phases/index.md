---
Title: Query runtime steps and execution phases
Ticket: IRWB-091
Status: active
Topics:
    - compiler
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 3A adds steps-bodied queries and extracts execution phases in the shared runtime."
LastUpdated: 2026-11-28T20:01:44.296822772-05:00
WhatFor: ""
WhenToUse: ""
---

# Query runtime steps and execution phases

IRWB-091 is lane 3A of the consolidation round. It adds steps-bodied queries to the shared runtime and lets a separable analysis await a part. The runtime retains its replay and early-cutoff rules.

- [Report and acceptance results](reference/02-report.md)
- [Design committed before the implementation](design-doc/01-query-bodies-and-runtime-phases.md)
- [Implementation diary](reference/01-diary.md)
- [Verification commands](scripts/03-acceptance.sh)
