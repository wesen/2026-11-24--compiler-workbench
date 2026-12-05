---
Title: Q-E1 physical query plans and checked lowering
Ticket: IRWB-133
Status: complete
Topics:
    - query
    - framework
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:54:08.191608967-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-E1 physical query plans and checked lowering

The Q-E1 lane supplies the physical plan IR, its interpreter and checked lowering for the Q1 relational language. Q-E2 can supply a deterministic cost planner through the same lowering interface.

- [Design note](design-doc/01-physical-operators-and-lowering.md)
- [Execution report, test inventory and acceptance results](reference/02-physical-query-execution-report.md)
- [Detailed diary](reference/01-diary.md)
- [Counted-work probe](scripts/01-counted-join.mjs)
- [CPU suite results](scripts/03-cpu-suites.out.txt)
- [Read-only baseline oracle result](scripts/04-baselines.out.txt)
