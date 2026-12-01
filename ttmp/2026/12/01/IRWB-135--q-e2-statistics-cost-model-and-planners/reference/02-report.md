---
Title: Report
Ticket: IRWB-135
Status: active
Topics:
    - query
    - framework
    - compiler
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/cost.ts
      Note: selectivity, estimateQuery, cardinality (defineAnalysis), joinCost, sortCost, planCost
    - Path: repo://src/query/planner.ts
      Note: csgCmpPairs (DPccp), joinGraph, planBlock (DPccp, greedy), planJoins, joinPlanner (Decider), physicalChoice
    - Path: repo://src/query/reorder.ts
      Note: blocksOf, rebuild, validPlan, realizes, joinOrder (decision), joinStep (bind)
    - Path: repo://src/query/lower.ts
      Note: the cost planner (planners table); splitJoin, floatSum, observesRunning, materialize exported
    - Path: repo://src/framework/index.ts
      Note: bind and type Decider exported
ExternalSources: []
Summary: 'Lane Q-E2 (IRWB-135) report: cardinality analysis and cost table, DPccp and greedy join ordering as a framework decision proved by the normal form, the cost lowering planner; tests, numbers, acceptance, findings.'
LastUpdated: 2026-12-01T10:30:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

Lane Q-E2 of Q1 (guide IRWB-123 §3.6, §4.1 "Q-E2", D7). Design note `design-doc/01-q-e2-design-note.md`, diary
`reference/01-diary.md`, scripts in `scripts/`.

## What was built

| File | Lines | What |
|---|---:|---|
| `src/query/cost.ts` | 350 (new) | `selectivity` (guide 3.6's table), `estimateQuery` for logical and physical plans, `estimateModule`, `cardinality` (a `defineAnalysis` on `query.logical`), the cost table: `sortCost`, `joinCost`, `planCost(query, catalog, rowsOf?)` |
| `src/query/planner.ts` | 345 (new) | `cheapestJoin`, `csgCmpPairs` (DPccp's enumeration), `joinGraph`, `planBlock` (DPccp up to 10 tables, greedy above, the current tree kept unless beaten by `MARGIN`), `planBlocks`, `planJoins`, `joinPlanner` (a chain `Decider`), `physicalChoice` (the `cost` operator choice) |
| `src/query/reorder.ts` | 366 (new) | `JoinTree`, `JoinOrders`, `blocksOf` (leaves, conjuncts and the leaves they read, current tree, refusal), `rebuild`, `validPlan` (eligible), `realizes` (conforms), `joinOrder = decision(...)`, `joinStep` (7B's `bind`) |
| `src/query/lower.ts` | 301 → 305 | `planners = { ...fixedPlanners, cost }`, the default of `lower` and `lowerStep`; `splitJoin`, `floatSum`, `observesRunning`, `materialize` exported |
| `src/framework/index.ts` | 305 → 307 | `bind`, `type Decider` (7B's, from `strategy/chain.js`) |
| `tests/query/planner.test.mjs` | 398 (new) | 7 tests |
| `tests/query/reorder.test.mjs` | 184 (new) | 4 tests |

## How it works

**Estimates** (`cost.ts`). System R with independence: guide 3.6's selectivities, completed by `TRUE` 1, `FALSE`/
`NULL` 0, a bare BOOL column as `= TRUE`, a comparison with the NULL literal 0. A scan's distinct counts are the
catalog's bounded by the column's domain (BOOL 2, INT with a range hi − lo + 1); they are capped by the rows after
every operator but a join, which keeps its inputs' so that the rows of a set of joined tables do not depend on the
join tree (the property the DP needs). One estimator reads logical and physical plans.

**Cost table** = what `execute(...).work` counts, read from `execute.ts` (it differs from the guide's table in four
places: `nljoin` adds no |out|; `limit` charges rows emitted; a strict residual that can raise adds |L|·|R|; a merge
enforcer sorts only when both inputs have rows). With every node's true row count, `planCost` equals the counted
work exactly (tested on the corpus, four planners, 25 databases).

**Join ordering** (`reorder.ts`, `planner.ts`). `joinOrder` is a framework `decision` on `query.logical`: `eligible`
checks every tree names its block's leaves once and the block is reorderable; `prepare` rebuilds each planned block
with every conjunct at the lowest tree node covering the leaves it reads (ids: root kept; a join with an old join's
leaf set keeps its id; one derivation step per changed block, `by: { decision: 'query.join-order' }`); `conforms`
compares the candidate's block trees with the plan (evidence `proved`, method `structural`). `joinStep()` is
`bind(joinPlanner(manager?), joinOrder, { relation: exact('query.result', 'origin'), also: [resultKept] })`: the
planner runs on the step's actual input, the plan is recorded as the step's `decided` value, and every application
is decided `holds/proved` by Q-B's normal form (same leaves, same conjuncts).

**How the strict-error side condition is met** (Q-D's finding 1). A block is refused (by `blocksOf`, hence by
`eligible`, and left out by the planner) when any of its conjuncts contains arithmetic, the only expression that can
raise: a reordering changes the rows (pairs) each conjunct is evaluated on, so it could raise where the original did
not or stop raising where it did. A block whose row order reaches the observation (under a `limit`, or a sort whose
keys do not name every output column) is refused too: a reordering changes the order of a join's rows. Both are the
normal form's own conditions, so a reordering the decision accepts is always one the normal form can prove.

**The planner.** Join graph: an edge per conjunct reading exactly two leaves; disconnected → an edge between every
pair of leaves of different components (cross products only between components). DPccp (`csgCmpPairs`, BFS-numbered
vertices; the pairs combined by increasing union size) up to 10 leaves, greedy operator ordering above; join cost =
the cheapest operator of the cost table (`nljoin`, or `hashjoin` with an equality key, building on the smaller
estimated input). The block's current tree is kept unless the best is cheaper by a relative `MARGIN` = 1e-9 (an error
argument in the design note: two association orders of the same costs differ by < 1e-13 relative).

**The `cost` lowering.** `physicalChoice`: per join the cheapest operator by the cost table on the plan's estimates;
per aggregate `hashagg` unless `sortagg` is as cheap (a tie: exact evidence) or Q-E1's rule forces it (a later
operator reads a FLOAT sum added in arrival order). Registered as `cost` in `lower.ts`'s `planners`; the lowering
records `{ decision: 'query.lower.cost', choice }` in its result report as Q-E1's planners do.

## Estimated cost against counted work (`scripts/04-cost-vs-work.out.txt`)

One database per schema generated to the catalog's statistics at scale 0.01 (shop: customers 50, orders 2,000,
payments 1,900; uni: enrollment 120, the four tables without STATS 1 row; graph: vertices 100, edges 1,000), each
schema planned for the scaled statistics (rewrites, `joinStep`, lowering with `cost`):

| | median | range |
|---|---:|---|
| estimated cost / counted work (catalog statistics) | 1.00 | [0.75, 3.08] |
| estimated cost / counted work (the database's measured statistics) | 1.00 | [0.75, 3.07] |
| cost table on true row counts / counted work | 1 | exactly 1 on all 30 queries |

Largest errors: `threshold` 3.08 (`LIMIT 0` above a sort: the sort's input is estimated, the work is 240), `range_orders`
2.80 (`amount < 10` with no range: 1/3), `endpoint_weights` 0.75. Total counted work of the 30 queries: `cost` 199,659,
`rule` 425,279, `naive` 15,499,716; `cost` does more work than `rule` on one query (`revenue`, 6,397 against 6,362).
The databases follow the estimator's own uniformity and independence, so this measures the arithmetic and the cost
table, not the model's fit to real data.

## Tests added (11)

`tests/query/planner.test.mjs`:
1. DPccp's enumeration emits every csg-cmp pair exactly once on chain, star, clique and cycle graphs of 2–8 vertices
   (against a brute-force count, and the closed formulas of Moerkotte and Neumann for chain, star and clique).
2. On 44 generated blocks of 2–5 tables (connected and disconnected; equality and non-equality edges, one-table
   selections, three-table conjuncts), the DP's tree costs the minimum over every bushy tree of the search space (885
   trees, each rebuilt by `rebuild`, lowered by `physicalChoice` and costed by `planCost`); the space is restated in
   the test; the planner's block cost equals the lowered plan's cost of the block's nodes.
3. No cross product in a connected block: every join of the planned block (generated blocks and every corpus block)
   has a condition.
4. The greedy fallback: on the generated blocks never cheaper than the DP and inside the space; on chains of 10, 11
   and 14 tables in a scrambled FROM order, 10 is planned by DPccp and 11, 14 greedily, and `joinStep` is accepted,
   `holds/proved`, with every leaf once and no cross product.
5. The cost table with every node's true row count equals `execute(...).work` on every corpus query, 25 generated
   databases, four planners (`naive`, `rule`, `cost`, and `rule` with merge joins and sort aggregates, for the enforcer
   rule).
6. The estimator on the guide's worked example (2.3): 2.67 customers and 6 orders kept; selectivities of `TRUE`, a NULL
   comparison, `IS NULL`, a mirrored range, `OR`, a column-column `<`.
7. The cardinality analysis is cached by revision (same key and generation on a second `analyseSync`, a different key
   for another revision, the value is `estimateModule`'s); `joinStep({ manager })` decides the same plan.

`tests/query/reorder.test.mjs`:
1. Every corpus schema, from the binder's plan and after Q-D's rewrites, through `joinStep`: accepted or unchanged;
   the decided value is the planner's; when accepted, `exact('query.result', 'origin')`, `holds/proved`, conforms
   `proved`, every query `holds/proved` by the normal form (40 query parts) and `holds` 100/100 by the differential on
   the same application; one derivation step per changed block, the root keeping its id and having a correspondence;
   then the lowering with `cost` accepted.
2. Blocks the planner may not reorder: a join condition with arithmetic and a block under a sort whose keys do not
   name every output column are refused by `blocksOf`, left out by the planner, and a plan for them is `ineligible`.
3. Ineligible plans: unknown query, a node that is not a block root, malformed trees, a missing leaf, a repeated leaf,
   a leaf of no block; the right plan for the same block accepted.
4. `conforms` (`realizes`) fails `proved` on a candidate whose block has another tree; the same tree applied is
   accepted and proved.

No existing test changed.

## Numbers

| | before | after |
|---|---:|---:|
| framework declarations (`c0-laws`) | 393 | 393 |
| public barrel names (`c0-laws`) | 193 | 195 (`bind`, `Decider`) |
| `src/framework/index.ts` lines | 305 | 307 |
| `src/query` lines (`*.ts`) | 4,862 | 5,927 |
| `src/query/lower.ts` | 301 | 305 |
| `tests/query` tests (`node --test`, query suite) | 87 | 98 |

## Acceptance

- **My tests:** `node --test tests/query/planner.test.mjs tests/query/reorder.test.mjs`: 11/11 pass (about 4 s).
- **Suites** (`scripts/05-suites.sh`, output `scripts/05-suites.out.txt`; every `*.test.mjs` but `*-gpu`):

  | suite | files | tests | pass | fail | skipped |
  |---|---:|---:|---:|---:|---:|
  | typed | 48 | 276 | 274 | 0 | 2 |
  | framework | 38 | 331 | 331 | 0 | 0 |
  | workbench | 7 | 36 | 35 | 0 | 1 |
  | stdlib | 15 | 98 | 98 | 0 | 0 |
  | labs | 5 | 73 | 73 | 0 | 0 |
  | query | 15 | 98 | 98 | 0 | 0 |
  | tensor (no GPU) | 20 | 117 | 117 | 0 | 0 |
  | **total** | 148 | 1,029 | 1,026 | 0 | 3 |

  The three skips are the existing gated cases. The suites ran on the build before the last change (the refusal of
  blocks above 30 tables in `blocksOf`); after it, `npm run build` and the query suite with `public-api.test.mjs`
  again: 103/103.
- **Baselines:** after `npm run build`, `02-baselines.mjs check`: `no differences` (61 s; `scripts/07-baselines.out.txt`).
- `npm run check` clean; Prettier clean on every file I changed (`npm run format:check` reports three files I did not
  touch: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, as at the base);
  `node tools/build-site.mjs` builds (50 projects, 17 chapters, app.js 3,589 KiB).

## Findings (and machinery built in the domain)

1. **A `Decider` cannot read the run's analysis manager** (`strategy/chain.ts`: `decide(input: Artifact<S>)`; the
   chain computes a transformation's `needs` through `ctx.manager`, `passes/transformation.ts:379-386`, but not a
   decider's). So the cardinality analysis is read through a manager only when the caller passes one to
   `joinStep({ manager })`; otherwise the decider computes `estimateModule`, the analysis's own `run` body. Proposal
   (framework, standard: a decider is an analysis of its input): `Decider.needs` computed by the chain through the
   run's manager, or `decide(input, { manager })`. Second use: IRWB-122's autotuning decider reading schedule or cost
   analyses of the Tix artifact.
2. **Q-E1's `Planner` is a function of the module value** (`lower.ts`), so the `cost` planner computes its estimates
   uncached. Declaring `needs: { card: cardinality }` on the lowering would cache it but make every lowering require a
   manager (`Pass … needs an analysis manager`), which Q-E1's tests and callers do not pass. Left as is.
3. **`decision()`'s `conforms` returning a `CheckResult` is reported `sampled`** (`check/application.ts` `evidenceOf`:
   no method → `strengthOfMethod(undefined)`), although a conformance check is a decided comparison; Tix's schedule
   decisions (`tensor/schedule.ts:438`) are reported `sampled` for the same reason. `realizes` returns `Evidence`
   (`proved`, `structural`), which the decision's type allows. Proposal: `decision()` reports a `CheckResult` conforms
   as `proved` (method `conforms`); it would raise Tix's schedule evidence, so it is a baselines-visible change for the
   coordinator, not this lane.
4. **`bind` and `Decider` were not in the barrel** (7B's names); added, as they are imported here.
5. **Duplicated in the domain:** `orderReaches` in `reorder.ts` restates `normal-form.ts`'s condition "this block's
   row order can reach the observation" (`skel`'s `ordered` flag), which is private to Q-B's file. Exporting it from
   `normal-form.ts` would make the two one definition (`normal-form.ts` is not this lane's file).
6. **A standard library candidate:** `csgCmpPairs` (DPccp's enumeration of connected-subgraph/complement pairs) is
   domain-independent graph enumeration. Second use: the contraction order of a multi-operand Tix contraction is the
   same dynamic program over connected subsets of operands (as `opt_einsum`'s optimal path). Left in the domain until
   that user exists.
7. **Two import cycles, used only inside functions:** `planner.ts ↔ lower.ts` (the lowering's planner table needs
   `physicalChoice`; the planner needs the lowering's definition of a hash join's keys, `splitJoin`) and
   `planner.ts ↔ reorder.ts` (`joinStep`'s default decider). Moving `splitJoin`, `floatSum` and `observesRunning` into
   `planner.ts` would remove the first; I kept Q-E1's code where it is.

## Left out, and why

- Merge joins and interesting orders (guide 3.6: in the IR, not chosen by the first planner). `planCost` costs them.
- Hyperedges (DPhyp): a conjunct reading three or more tables is applied where covered but is not a graph edge.
- Blocks of more than 30 tables are refused (leaf sets are 32-bit integers).
- A cardinality analysis of the physical IR: `planCost` estimates from the plan; nothing needs it cached.
- Later: `choose` among complete strategies by estimated cost or counted work (Q-F); a decider that reads the run's
  manager (finding 1).

## On the brief and the guide

- **Only one corpus query is reordered away from its syntactic order** (`uni`'s `department_load`), from the binder's
  plan and after the rewrites. From the binder's plan, 9 blocks change (conjuncts placed at the lowest join), but the
  others keep their tree: `shop`'s and most of `graph`'s blocks are two-table blocks (symmetric in the cost table) or
  chains of identical tables, and `uni` declares STATS for one table (the other four are 1-row tables). The guide's
  acceptance 7 ("at least five queries reordered", Q-F) will not hold on this corpus without richer statistics.
- The guide's `JoinTree = { scan }` is `{ leaf }` here: a leaf is named by its node id.
- The guide's "distinct counts propagate as min(ndv, rows)" is not applied at joins (design note §1), and its cost
  table is replaced by the executor's counts where they differ.
