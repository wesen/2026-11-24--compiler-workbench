---
Title: 'Lane 3C-2: the memo maps deleted'
Ticket: IRWB-112-B
Status: complete
Topics:
    - compiler
    - ir
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 3C-2 of phase 3 (IRWB-108 guide section 7.3, finding 10), the deletion half of 3C: eight definition memo maps deleted from Typed (`contracts`, `strongChecks`+`contracts`, `imageChecks`+`loweringContracts`, `machContracts`, `lowerings`, and `meaningChecks`, assigned here by the brief because 3B is deferred), so each factory builds its definition on every call; `caseCache` kept as a result cache. 378 framework names unchanged, 42,175 -> 42,142 lines, baselines `no differences`, 760 tests across the five CPU suites green. Four tests changed (five identity assertions replaced by version and descriptor equality) and one acceptance test added."
LastUpdated: 2026-11-29T23:55:00-05:00
WhatFor: 'Reviewing and merging lane 3C-2, and knowing which tests may assert a definition''s identity (none, after this lane).'
WhenToUse: 'At the lane''s review; when a later lane needs a definition built per call, wonders what a construction costs, or asks whether definition identity is available.'
---

# Lane 3C-2: the memo maps deleted

## Overview

Wave 1 merged 3C-1 (IRWB-109): `ContractRegistry.register` now accepts a second definition whose descriptor equals the
first's and keeps the first. Before it, the only way a manager could see a check twice was to be handed the same
object, so eight module-level `Map`s in Typed existed to return one object per id and version. They are gone, and each
factory builds its definition on every call:

| File | Map deleted |
|---|---|
| `src/typed/evaluate.ts` | `meaningChecks` (the brief gives 3B's file to this lane, since 3B is deferred) |
| `src/typed/passes.ts` | `contracts` |
| `src/typed/cases-strong.ts` | `strongChecks`, `contracts` — **`caseCache` stays**, a result cache |
| `src/typed/backend/run.ts` | `imageChecks`, `loweringContracts` |
| `src/typed/backend/steps.ts` | `machContracts` |
| `src/typed/backend/compile.ts` | `lowerings` |

**Two side effects, checked.** A call now costs a construction (0.6–1.9 ms; at most eight per pipeline run plus
image, so ≤ 1 ms of a four-second run, and script 02 shows hit ≈ miss at the base). The only `WeakMap` keyed by a
definition (`SPECS`, `differential.ts:145`) loses nothing: every caller reads it with the object it has just built,
and the result cache behind it (`REUSE`) is keyed by content, so a second definition replays the first's verdicts
(script 05).

**Identity.** Nothing in `src/` needs it. Four tests pinned it with five assertions; each is replaced by the content
property the memo witnessed (equal version and equal descriptor), with the reason in the report.

**Reported, not fixed** (framework, out of scope): `imageLowering`'s version is the constant `'1'` and its captures are
in its descriptor (the lowering is never registered, so no rule is violated);
`ContractRegistry.dependencies` has no branch for `category: 'cross'`, so registering one throws an internal
`TypeError` instead of a clear error.

Status: **complete**, awaiting review.

## Key Links

- [Design note](design-doc/01-design-note-delete-the-definition-memo-maps-in-typed.md) (committed before the code)
- [Diary](reference/01-diary.md) (steps 1–8)
- [Report](reference/02-report.md) (the file-by-file change, the acceptance results, the tests changed)
- Probes: [01 one pipeline before/after](scripts/01-one-pipeline.mjs) ·
  [02 memo hit and miss costs](scripts/02-memo-costs.mjs) ·
  [03 does each version name its captures](scripts/03-version-names-captures.mjs) ·
  [05 the WeakMap keyed by a definition](scripts/05-weakmap-by-definition.mjs) — each with its `.before.txt` /
  `.after.txt`; `04-census-after.txt` is the guide's census probe run on this build.

## Tasks

See [tasks.md](./tasks.md).

## Changelog

See [changelog.md](./changelog.md).
