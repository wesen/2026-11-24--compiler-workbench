---
Title: Diary
Ticket: IRWB-135
Status: active
Topics:
    - query
    - framework
    - compiler
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T08:18:02.234941124-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1: read the lane's inputs, record the starting numbers, write the design note

Read the brief, the Q1 guide (sections 1-5, 3.6 in full), Q-E1's report and design note, Q-D's report, and the code
Q-E2 builds on (`model.ts`, `ir.ts`, `physical.ts`, `execute.ts`, `lower.ts`, `normal-form.ts`, `contract.ts`,
`passes.ts`, `rules.ts`, `generate.ts`; framework `decision.ts`, `chain.ts` (7B's `bind`, `Decider`),
`defineAnalysis`, the analysis manager, derivations). Ran guide probes 03 and 05 (output in my `scripts/`), printed
every corpus query after Q-D's passes (probe 01), and wrote the design note.

**Prompt Context.** The task (the brief's "Your task" section, quoted once):

> ## Your task: lane Q-E2, statistics, the cost model and the planners (Q1 guide section 3.6 and section 4.1 "Q-E2"; decision D7)
> **Wave 2 has merged:** lane 7B from cell IRWB-131-B (`choose`, `bind`, `ChoiceRecord`, `Certificate.choices`, `strategy/choose.ts`; its ticket `ttmp/2026/12/01/IRWB-131-B--*`), chosen by a blind review over IRWB-131-A (`ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/review-7b/90-review.md`); Q-E1 (IRWB-133: `src/query/physical.ts`, `execute.ts`, `lower.ts` with the planners `naive` and `rule`); Q-D (IRWB-132: `src/query/rules.ts`, `passes.ts`, `rules-verify.ts`). Read the reports of the lanes your work touches. **Wave 3a runs two lanes** (7B-P, Q-E2), which share no file except `src/framework/index.ts`. Create `src/query/cost.ts` (the cardinality estimate of 3.6 as a framework analysis via `defineAnalysis`, cached by revision; the cost table of 3.6 in rows touched, predicting the number `execute(...).work` reports), `src/query/planner.ts` (DPccp over connected subsets for blocks of up to 10 tables, bushy trees, cross products only for a disconnected join graph; the greedy fallback above 10; per-node operator choice by the cost table), `src/query/reorder.ts` (`joinOrder` as a framework `decision` as 3.6 sketches: `eligible` checks every tree covers its block, `prepare` rebuilds the blocks with conjuncts at the lowest covering join, `conforms`; `joinStep`), and add the `'cost'` planner to `src/query/lower.ts` beside `naive` and `rule` (you own `lower.ts` this wave; read Q-E1's report first: the planner's choice is recorded in the step's result report, and the native derivation supports one correspondence label).
> **From wave 2's reports:** the binder's sort keys name every output column (Q-D checked it), so a reordering under a sort is provable by the normal form; Q-D added side conditions to the guide's rules under strict errors (R4 as the guide states it is unsound for an empty grouping): a reordering must not move an expression that can raise onto rows it was not evaluated on, and must say how it meets that.
> Tests `tests/query/planner.test.mjs` (on blocks of up to 5 tables the dynamic program's estimated cost equals the minimum over every join tree enumerated by brute force; no cross product on connected blocks; the greedy fallback valid), `reorder.test.mjs` (every corpus query's reordering accepted and proved by the normal form; an ineligible plan refused), and a report, not an assertion: estimated cost against counted work per corpus query (a script in your ticket's `scripts/`).

**What I did.**
- `docmgr ticket create --ticket IRWB-135 ...`; design note and diary with `docmgr doc add`.
- `npm run build`; `node --test tests/framework/c0-laws.test.mjs`: 393 framework declarations, 193 barrel names;
  `src/query` 4,862 lines, `src/framework/index.ts` 305 (`scripts/00-numbers-before.out.txt`).
- Guide probes 03 (toy IR; 19 ms; the wrong pushdown refused 56/200) and 05 (CPU join timing; at 16x16 the nlj/hash
  ratio is 1.04, 0.98, 1.00, 1.00, 0.99 this time, against the guide's 0.59-0.97): outputs
  `scripts/00-probe-03-*.out.txt`, `scripts/00-probe-05-*.out.txt`. The guide's scripts themselves are untouched.
- `scripts/01-rewritten-plans.mjs`: every corpus query after the four rewrite passes, as algebra trees.

**Why.** The planner sees the blocks Q-D's passes leave; the cost table must predict `execute(...).work`, so it is
read from `execute.ts`, not from the guide's table.

**What worked.** The rewritten corpus has 13 multi-table blocks (2 to 6 tables: `department_load` 5, `path6` 6,
`two_hops_labeled` 4, `names_by_course`, `path3`, `triangle` 3); every join condition is safe (no arithmetic; the
arithmetic of `path3` and `priced` is in projections); every block under a sort is under one whose keys name every
output column (Q-D checked the binder), so the normal form can prove every reordering.

**What didn't work.** My first probe imported `../../../../../dist/` (five levels); the ticket's `scripts/` is six
levels below the worktree root: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../ttmp/dist/framework/index.js'`.
Fixed with six.

**What I learned.**
- `execute.ts` counts differ from the guide's table in four places: `nljoin` adds no |out|; `limit` charges rows
  emitted; a strict residual that can raise adds |L|·|R|; a merge enforcer sorts only when both inputs are non-empty.
- `decision()` fixes relation `exact` on the IR id; `step(..., { relation })` overrides it; 7B's `bind(decider, t,
  options)` is a step whose params a `Decider` computes from the input artifact, recorded as `decided` in the report.
- A `Decider` gets only the artifact (no manager); Q-E1's `Planner` gets only the module value. Neither can read an
  analysis through the run's manager.
- The binder gives a table without `STATS` 1 row and ndv = rows: `uni`'s students, courses, departments, offerings
  are 1-row tables.

**What was tricky.** The estimator's ndv propagation: capping ndv at joins (the guide's "min(ndv, rows)") makes join
cardinalities depend on the join order, which breaks the DP's subset table. Joins keep their inputs' ndv.

**What warrants a second pair of eyes.** The safety side condition: a block with an arithmetic conjunct is refused
by `eligible` (strict errors), and an order-observable block too (the normal form's own condition).

**Code review instructions.** Read `design-doc/01-q-e2-design-note.md`.
