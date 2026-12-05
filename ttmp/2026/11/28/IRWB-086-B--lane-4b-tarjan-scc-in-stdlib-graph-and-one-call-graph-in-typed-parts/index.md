---
Title: 'Lane 4B: Tarjan SCC in stdlib/graph and one call graph in typed/parts'
Ticket: IRWB-086-B
Status: active
Topics:
    - compiler
    - ir
    - stdlib
    - graph
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T18:24:12.429681736-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 4B: Tarjan SCC in stdlib/graph and one call graph in typed/parts

## Overview

Lane 4B of the IRWB-083 consolidation round's phase 1: two library moves that share no file.

1. **Tarjan's strongly connected components into `src/stdlib/graph/scc.ts`**, with `tests/stdlib/scc.test.mjs`, and
   `src/typed/backend/frequency.ts` on the library's SCC and the library's reverse postorder. Component indices, cycle
   flags and the block order are identical on 3,645 corpus function graphs (probe 02), and the baselines' image
   hashes are unchanged.
2. **One call graph in `src/typed/parts.ts`** — callee sets and call-site counts — replacing the five walks (inline's
   `cyclic` and its site counter, `dfe`'s `callees`, `mutate.ts`'s `callGraph`, `parts.ts`'s `calleesOf` in
   `closureOf`), with a `Store` form for the two mutation tools. Sets and counts identical on 850 + 1,350 program
   states (probe 01).

Status: **done**. Baselines `no differences`; 107 test files, 685 tests, 0 failures; `npm run check` clean;
`tools/build-site.mjs` builds.

- Design note: `design-doc/01-design-note.md`
- Diary: `reference/01-diary.md`
- Report: `reference/02-report.md`

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- compiler
- ir
- stdlib
- graph
- typescript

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
