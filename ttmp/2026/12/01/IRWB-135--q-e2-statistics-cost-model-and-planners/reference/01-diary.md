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

## Step 2: cost.ts, reorder.ts, planner.ts, the cost planner in lower.ts (commit 7ec6237)

Wrote the three new files and the `cost` planner, built, and ran the corpus through the rewrites, `joinStep` and the
cost lowering (`scripts/02-probe-join-order.mjs`).

**What I did.**
- `cost.ts`: `selectivity` (guide 3.6's table and three completions), `estimateQuery` for logical and physical
  plans, `estimateModule`, `cardinality = defineAnalysis(...)` with a `defineType` output, `sortCost`, `joinCost`,
  `planCost(query, catalog, rowsOf?)`.
- `reorder.ts`: `blocksOf` (leaves, interior in pre-order, conjuncts with the leaves they read, current tree, refusal),
  `rebuild` (conjuncts at the lowest covering node, ids kept as the design note says, one derivation step per changed
  block), `validPlan` (eligible), `realizes` (conforms), `joinOrder = decision(...)`, `joinStep` with 7B's `bind`.
- `planner.ts`: `cheapestJoin`, `csgCmpPairs` (DPccp's enumeration), `joinGraph`, `planBlock` (DPccp, greedy,
  current-tree margin), `planBlocks`, `planJoins`, `joinPlanner` (a `Decider`), `physicalChoice`.
- `lower.ts`: exported `splitJoin`, `floatSum`, `observesRunning`, `materialize`; `planners = { ...fixedPlanners,
  cost }`, the default table of `lower` and `lowerStep`.
- `src/framework/index.ts`: `bind` and `type Decider` from `strategy/chain.js` (7B's names, not in the barrel yet).

**Why.** As the design note says; `bind` makes the planner run on the step's actual input and records its proposal
(`certificate.steps[i].decided`), so no second run is needed.

**What worked.** The corpus: `shop` and `graph` unchanged (every block keeps its tree: 2-table blocks are symmetric
in the cost table; `path3`, `triangle`, `path6`, `two_hops_labeled` have no cheaper tree under their statistics);
`uni`'s `department_load` (5 tables) reordered by DPccp, `holds/proved` (conforms and every query by the normal
form); the cost lowering accepted on all three, `exact` relation, `holds/sampled` (the differential). 309 ms in all.
Existing query tests: 92/92 pass with the new default planner table.

**What didn't work.** The first run reported the join-order step `holds/sampled` although every query was proved by
the normal form: `decision`'s `conforms`, returning a bare `CheckResult`, becomes a function check whose strength is
`sampled` (`check/application.ts` `evidenceOf`: `strengthOfMethod(undefined)`). `conforms` is a decided structural
comparison, so it now returns `Evidence` with `strength: 'proved'`, `method: 'structural'` (the decision's type allows
it). Tix's schedule decisions return `ok`/`no` and are reported `sampled` for the same reason (a finding).

**What I learned.** Only one corpus query is reordered: `uni` declares STATS for `enrollment` only, so its other
tables have 1 row; `shop` and `graph` blocks are 2-table blocks or chains of equal tables.

**What was tricky.** Join ids: the rebuilt root must keep the block root's id (its parent points to it); other joins
keep the id of the old join with the same leaf set, so a sub-tree the planner kept keeps its ids.

**What warrants a second pair of eyes.** `planBlock` keeps the current tree unless the best is cheaper by `MARGIN`,
and only when the current tree has no cross product inside a component (else "no cross product on connected blocks"
could fail).

**Code review instructions.** `src/query/reorder.ts` (`blocksOf`, `rebuildBlock`), `src/query/planner.ts`
(`csgCmpPairs`, `planBlock`); `node ttmp/2026/12/01/IRWB-135--*/scripts/02-probe-join-order.mjs`.

## Step 3: planner.test.mjs and reorder.test.mjs (commit 296eeb3)

**What I did.** Seven planner tests and four reorder tests (listed in the report). The brute force builds blocks of
2-5 tables from SQL (random statistics, spanning-tree equality edges, extra equality and non-equality edges, one-table
selections, sometimes a three-table conjunct; connected and disconnected), runs Q-D's passes, and for every unordered
binary tree in the search space rebuilds the plan with `rebuild`, lowers it with `physicalChoice` through
`materialize`, and costs it with `planCost`. The search space is restated in the test (`inSpace`), not taken from the
planner. Probe `scripts/03-discrimination.mjs` measures whether the test can fail.

**Why.** The brute force goes through the decision's own rebuild and the lowering, so it checks the planner's
incremental cost against the cost of the plan it produces, not against a second copy of its arithmetic.

**What worked.** All 11 pass. 885 trees on 44 blocks; the DP's tree costs the minimum on every block. The probe: 841
of the 885 trees cost more than the minimum (36 of 44 blocks have a worse tree; the worst is 1.7·10⁶ times the
best), so a planner returning a wrong tree fails the test; forced greedy is worse than the DP on 1 block. The cost
table equals counted work exactly on every corpus query, 25 databases, four planners (`naive`, `rule`, `cost`, and a
merge-join variant of `rule` that exercises enforcer sorts).

**What didn't work.**
- `trees > 1000` and `joins > 100` were guesses; the seeded run gives 885 and 85. Now lower bounds 800 and 80, with
  the seeded counts in comments.
- `assert.deepEqual(first.value, estimateModule(a.value))` failed: the manager's record holds the value as stored
  (plain objects), the estimator builds `Object.create(null)` maps; compared with `canonical` instead.
- reorder test: `differential.parts[i]` against `result.parts[i]`: `resultAgreesByQuery` lists the origin's queries in
  module order, `resultKept` the sorted union; matched by claim.
- My first discrimination probe passed `{ b: ... }` (the artifact id) as the plan's query name; `rebuild` ignores an
  unknown query (the decision's `eligible` refuses it), so every tree cost the same. Fixed to the query name `q`.

**What I learned.** From the binder's plan (comma joins, WHERE on top) the planner reorders blocks in all three
schemas; after Q-D's rewrites only `department_load`. 4 accepted applications, 40 query parts proved.

**What warrants a second pair of eyes.** `inSpace`'s definition of the space for a disconnected graph: a join is
allowed if an edge crosses it or its sides hold leaves of different components.

**Code review instructions.** `node --test tests/query/planner.test.mjs tests/query/reorder.test.mjs`.

## Step 4: the cost-vs-work report, and a domain bound on distinct counts (commit after 296eeb3)

**What I did.** `scripts/04-cost-vs-work.mjs`: per schema one database generated to the catalog's statistics at
scale F = 0.01 (rows × F, distinct counts capped by the scaled rows, NULL fractions and ranges as declared); the
schema planned for the scaled statistics (rewrites, `joinStep`, lowering with `cost`); per query the estimated cost,
the estimate on the database's measured statistics, the cost table on true row counts, the counted work, and the work
of the binder's plan lowered by `naive` and `rule`.

**What didn't work.**
- First run: every database far too small (customers 1 row): I generated from the already scaled catalog, scaling
  twice. Fixed (generate from the declared catalog).
- Second run: `paid_summary` estimated 7,802 against 1.9·10⁶ counted, `two_hops_labeled` 4,401 against 113,316,
  `revenue` 4,100 against 94,287. Two causes. (1) The binder gives a column without NDV `ndv = rows`, also a BOOL
  column (`payments.settled`: 190,000 distinct booleans), so `p.settled` had selectivity 1/190,000 and the planner
  chose nested loops on a join of thousands of rows. Fix in `cost.ts`: a scan's distinct count is bounded by the
  column's domain, two for BOOL and hi − lo + 1 for an INT with a declared range. (2) My script scaled distinct counts
  by F as well, turning `city`'s 40 into 1 value (and `<> 'Oslo'` into selectivity 0); now capped by the scaled rows,
  not scaled.

**What worked.** After both fixes: est/work median 1.00, range [0.75, 3.08] over the 30 queries; on the database's
own statistics the same [0.75, 3.07] (the remaining error is the model's: independence, `1/3` for `amount < 10` with
no range, the `OR` in `range_orders`, `threshold`'s `LIMIT 0`). The cost table on true cardinalities equals the work
on every query. Total counted work: `cost` 199,659, `rule` 425,279, `naive` 15,499,716; `cost` does more work than
`rule` on one query (`revenue`, 6,397 against 6,362: a build side chosen on estimates 1 % apart). All 98 query tests
still pass.

**What I learned.** The binder's default (ndv = rows for an undeclared column) is the right default for keys and the
wrong one for a BOOL; the estimator is the place to bound it, since the type is in the catalog.

**What warrants a second pair of eyes.** The generated database follows the estimator's own uniformity and
independence assumptions, so est@db close to 1 says the arithmetic is right, not that the model fits real data.

**Code review instructions.** `node ttmp/2026/12/01/IRWB-135--*/scripts/04-cost-vs-work.mjs` (7 s).

## Step 5: acceptance, the report

**What I did.** Refused blocks above 30 tables in `blocksOf` (leaf sets are 32-bit integers; `1 << 31` is negative).
Ran the suites (`scripts/05-suites.sh`), rebuilt, reran the query suite and `public-api.test.mjs`, recorded the
numbers (`scripts/06-numbers-after.out.txt`), ran the baselines once (`scripts/07-baselines.out.txt`) and the site
build, and wrote `reference/02-report.md`.

**What worked.** Suites: 1,026 pass, 0 fail, 3 gated skips (typed 274/2, framework 331, workbench 35/1, stdlib 98,
labs 73, query 98, tensor 117). After the last change: query + public-api 103/103. Baselines: `no differences` (61 s).
`npm run check` clean; `tools/build-site.mjs` builds. Framework declarations 393 → 393; barrel 193 → 195 (`bind`,
`Decider`); `src/query` 4,862 → 5,927 lines.

**What didn't work.** Nothing failed. `npm run format:check` warns on three files this lane never touched
(`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`); left alone.

**What I learned.** The suites ran on the build before the 30-table refusal; the refusal only adds a condition to
`blocksOf`, and the query suite was rerun after it.

**What warrants a second pair of eyes.** The report's findings 1 (a decider cannot read the run's manager) and 3
(`decision()` reports a `CheckResult` conforms as `sampled`; Tix's schedule decisions too).

**Code review instructions.** Start at `reference/02-report.md`; then `src/query/reorder.ts`, `planner.ts`,
`cost.ts`; run `node --test tests/query/planner.test.mjs tests/query/reorder.test.mjs`.
