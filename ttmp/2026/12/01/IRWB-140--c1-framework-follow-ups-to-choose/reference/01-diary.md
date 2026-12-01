---
Title: Diary
Ticket: IRWB-140
Status: active
Topics:
    - compiler
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T10:33:41.622420384-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary (IRWB-140, lane C1: framework follow-ups to `choose`)

## Step 1: reading, the before numbers, and the design note

I read the brief, the census (`IRWB-122/various/07-census.md`), the T7 guide sections 1–3 and 6–8, the coordinator's
diary step 2, and the code of every file in my scope. Two findings shaped the design: F4's `composeCertificate`
already concatenates `choices`, and W3 cannot be a plain `bind` because the query lowering's *relation* depends on
the planner's choice.

### Prompt Context
The task, quoted once (the brief, `IRWB-039/various/prompts/r7-c1/claude/IRWB-140.md`, "Your task"):

> **Your task: lane C1, framework follow-ups to `choose` (the census's decision C1: items F1, F3, F4, F5, F6, F11/S2,
> D3, W3, then F2)** … F1 `Decider.needs` … Adopt it in `joinPlanner` … W3: Q-F's singleton proposer
> `query.lower-ordered` … replace it by a `bind` whose decider reads the reordered module (the planner choice), so
> no one-alternative `ChoiceRecord` remains … F3 `replayChoice(record)` … F4 `composeCertificate` carries `choices`
> … F5 `Cost.provenance` … F6 the differential's verdict reuse … takes its bound from an option … F11/S2 one
> `median` … F2, last: `decision()` reports a `conforms` that returns a `CheckResult` as `proved` … Run the baselines
> after it: if they differ, revert F2, and report the differences exactly.

### What I did
- Checked the base: `git log --oneline -1` → `5e71896` (r7w5-base).
- Created the ticket: `docmgr ticket create --ticket IRWB-140 ... --path-template "2026/12/01/{{TICKET}}--{{SLUG}}"`.
- Before numbers: `node --test tests/framework/c0-laws.test.mjs` → framework declarations 393, public barrel names
  202; `wc -l src/query/*.ts` → 6211; framework files I may touch: `chain.ts` 965, `choose.ts` 100,
  `measure/cost.ts` 118, `measure/observations.ts` 39, `contracts/differential.ts` 509, `check/compare.ts` 206,
  `check/application.ts` 279, `passes/decision.ts` 39, `framework/index.ts` 322, `stdlib/index.ts` 145,
  `tensor/autotune.ts` 432.
- Baselines before any change: `scripts/00-baselines-before.out.txt`, `no differences`.
- Probe `scripts/01-query-certificates.mjs`: every query corpus project, under the `estimate` and `work` costs, its
  certificate's relation, evidence (claim, verdict, strength, recursively), steps (id, status, decided by) and
  choices (id, reason, chosen, number of alternatives). Output `01-query-certificates.before.txt`.
- Wrote `design-doc/01-c1-design-note.md`.

### Why
The brief asks for a design note before code, and W3 needs an assertion that certificates keep their relation and
evidence strengths, so the before state has to be recorded first.

### What worked
The baselines and c0-laws ran clean on the base.

### What didn't work
- Probe 01 is slow: optimizeQuery with the `work` cost runs every alternative's counted execution; the first project
  took several minutes under load (load average about 4 on 8 cores, other agents running).
- My first build command redirected to `/tmp/null` by a typo (`>/tmp/null`); I removed that file.

### What I learned
- `composeCertificate` concatenates `choices` already (`chain.ts:299`); F4's real gap is attaching records of runs
  that do not compose (the autotuner's stages), which today copies property descriptors because a spread would read
  the lazy `correspondence` getter.
- `lowerStep` (`query/lower.ts:301`) builds `lower(mode)` whose relation is fixed and guarded by `eligible`, so a
  `bind` (decided parameter of a fixed transformation) cannot replace the singleton proposer; IRWB-138's report says
  the same. Decision: a decided step, `bind(decider, (value, input) => stepTerm)` (design note, W3).
- The differential reuse map is process-wide and the CUDA spec lives in `cuda-contract.ts` (not mine): the bound has
  to be a process-wide setting; I made it monotone (`reserveDifferentialReuse`).
- `tests/framework/c7-choose.test.mjs` imports `decide` from `strategy/index.js`, not the barrel, so `decide` can leave
  the barrel without touching it.

### What was tricky
W3: the brief names a mechanism (`bind`) that cannot express the dependence of the step's relation on the decided
value without changing `lower.ts`, which lane C2 owns.

### What warrants a second pair of eyes
The W3 decision (design note table, option (d)) and F6's monotone bound.

### Code review instructions
Read `design-doc/01-c1-design-note.md`; compare its "What I found" with `chain.ts:294-312`, `autotune.ts:408-419`,
`query/lower.ts:267-305`, `contracts/differential.ts:177-188`.
