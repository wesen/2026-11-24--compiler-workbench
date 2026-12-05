---
Title: Q-E2 design note
Ticket: IRWB-135
Status: active
Topics:
    - query
    - framework
    - compiler
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/cost.ts
      Note: cardinality analysis (defineAnalysis) and the cost table in rows touched
    - Path: repo://src/query/planner.ts
      Note: DPccp join enumeration, greedy fallback, per-node operator choice
    - Path: repo://src/query/reorder.ts
      Note: joinOrder decision, joinStep (bind)
    - Path: repo://src/query/lower.ts
      Note: the 'cost' planner beside 'naive' and 'rule'
ExternalSources: []
Summary: 'Lane Q-E2 of Q1 (IRWB-123 guide 3.6, D7): cardinality estimation as a framework analysis, the cost table predicting the executor''s counted work, DPccp join ordering as a framework decision proved by the normal form, the cost-based physical planner.'
LastUpdated: 2026-12-01T08:30:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-E2 design note

Lane Q-E2 of Q1 (guide IRWB-123 §3.6, §4.1 "Q-E2", decision D7: plan by estimated cost; counted work is the
"measured" cost). Wave 2 is merged: Q-E1's physical IR, executor and lowering (`physical.ts`, `execute.ts`,
`lower.ts` with planners `naive` and `rule`), Q-D's rules and passes, 7B's `bind`/`choose` on the chain.

## Input domain

Logical modules the IR's validator accepts, after or before Q-D's rewrite passes; catalogs whose statistics the
binder produced (`rows ≥ 1` by default, every column with an `ndv` and a `nulls` fraction, `range` optional). Blocks
up to 10 tables go to the dynamic program, larger ones to the greedy fallback. Nothing is specified for other inputs.

## 1. Cardinality estimation (`cost.ts`)

**Per node, an estimate `{ rows, columns: { id → { ndv, nulls, range? } } }`**, computed bottom-up with the guide's
System R table (selectivities of `=`, `<>`, ranges, `col = col`, `IS NULL`, `AND`/`OR`/`NOT`, 1/3 otherwise). Three
completions of the table, each the obvious reading: a literal predicate `TRUE` is 1, `FALSE`/`NULL` 0; a bare BOOL
column is `col = TRUE`; a comparison with the NULL literal is 0 (it is never true). A computed column (aggregate
output, projected expression) has `ndv = rows`, no NULLs, no range. (Added in step 4, after the cost-vs-work report:
a scan's distinct count is bounded by its column's domain, two for BOOL, hi − lo + 1 for an INT with a range; the
binder's default `ndv = rows` made a BOOL predicate select one row in 190,000.)

**Distinct counts propagate as `min(ndv, rows)` through every operator except a join, which keeps its inputs'.**
This is the one decision in the estimator that the planner depends on: with it, the estimated rows of a set of joined
tables is the product of the leaves' rows and the selectivities of the conjuncts the set covers, whatever the join
tree, which is the property a dynamic program over subsets needs (Selinger's principle of optimality: one
cardinality per subset). The simplest alternative, capping at joins too, makes a join's selectivity depend on the
order of the joins below it, so the DP's subset table would be inexact and the brute-force equality test could not
hold. It is the System R arrangement: selectivity factors come from base-table statistics.

**One estimator for both IRs.** The physical operators rename the logical ones (`seqscan`/`scan`, `filter`/`select`,
`nljoin|hashjoin|mergejoin`/`join` with the condition = keys AND residual, `hashagg|sortagg`/`aggregate`,
`hashdistinct`/`distinct`), so `estimateQuery` reads either; a second estimator for physical plans would duplicate it.

**As a framework analysis:** `cardinality = defineAnalysis({ id: 'query.cardinality', input: LogicalIR, output })`,
cached by revision through an `AnalysisManager` (the catalog is in the artifact, so the key is honest, finding 12).
Its consumers are the untrusted planners. A `Decider` (7B's `bind`) receives only the artifact, not the run's
manager, and Q-E1's `Planner` receives only the module value; so `joinStep({ manager })` reads the analysis through a
manager when one is given and computes `estimateModule` (the analysis's own `run` body) otherwise, and the `cost`
physical planner computes it from the value. Finding for the report: a decider cannot declare `needs`.

## 2. The cost table (`cost.ts`)

Rows touched, exactly the quantities `execute(...).work` adds (read from `execute.ts`, not from the guide's table
where they differ): `seqscan` |T|; `filter`, `project`, `hashdistinct`, `hashagg`, `sortagg` |in|; `nljoin` |L|·|R|;
`hashjoin` 2|build| + |probe| + |out|; `mergejoin` |L| + |R| + |out|; a strict residual that can raise adds |L|·|R|
to a hash or merge join; `sort` n·⌈log₂ n⌉ for n > 1, else 0 (an enforcer sort below a merge join only when both
inputs are non-empty); `limit` min(n, |in|).

`planCost(query, catalog, rows?)` sums the table over a physical plan with the estimator's rows, or with rows the
caller supplies. **The test of the table** is the second form: with the true row count of every node (each node's
subtree executed), the cost equals the executor's work exactly; so the gap between estimate and work is the
estimator's error alone.

## 3. Join ordering (`planner.ts`, `reorder.ts`)

**A block** is a maximal sub-plan of `select` and `join` nodes; its leaves are the nodes below it that are neither
(scans, in the SQL subset); its conjuncts are its predicates and conditions flattened over AND (TRUE dropped). Each
conjunct reads a set of leaves.

**The plan** (`JoinOrders`): per query, per block root id, a `JoinTree = { leaf: id } | { join: [JoinTree,
JoinTree] }`. The guide's `{ scan }` is `{ leaf }` because a leaf is named by its node id (a non-scan leaf is
possible in the IR, not in the SQL subset).

**`joinOrder`, a framework `decision`** on `query.logical`:

- `eligible`: every named query and block exists; each tree's leaves are the block's leaves, each once; and the block
  is reorderable: **every conjunct is safe** (no arithmetic), and **the block's row order cannot reach the
  observation** (the normal form's own condition: under a `limit`, or under a sort whose keys do not name every
  output column). This is how the strict-error side condition of wave 2 is met: Q-B's errors are strict and
  arithmetic is the only expression that raises; a reordering changes the set of rows (pairs) each conjunct is
  evaluated on, so a block with a conjunct that can raise is refused, not reordered. A block with one leaf is not a
  block to reorder.
- `prepare`: rebuilds each planned block: the tree's joins, each conjunct at the lowest tree node whose leaves cover
  it (a one-leaf conjunct as a selection on its leaf, a constant one at the block's root join). Ids: the block's root
  keeps its id; a join whose leaf set equals an old join's keeps that join's id; other joins take the remaining old
  join ids; a selection keeps the id of the selection its conjuncts came from, else a fresh `<origin>.k`. A module
  whose blocks come out identical is returned as the input (`unchanged`). One derivation step per changed block,
  `by: { decision: 'query.join-order' }`, consuming the block's interior nodes (root first), producing the new ones.
- `conforms`: every planned block of the candidate has the tree's shape and leaves.

**`joinStep(options)`** is 7B's `bind`: the decider (`query.join-order.dpccp`) runs the planner on the actual input,
and the step declares `exact('query.result', 'origin')` and adds `resultKept` (the normal form, then the
differential), so every application is proved by the normal form (same leaves, same conjuncts). The simplest
alternative, two runs and `composeCertificate` (the guide's "without bind"), needs the caller to plan between runs;
`bind` records the plan in the step report (`decided`).

**The planner (untrusted).** Per eligible block, estimated leaves (the leaf's estimate, then its one-leaf conjuncts
as selections, with the estimator's own step functions), the join graph (an edge for every conjunct that reads
exactly two leaves), then:

- **up to 10 leaves: DPccp** (Moerkotte and Neumann, VLDB 2006): `EnumerateCsg`/`EnumerateCmp` over vertices
  numbered breadth first emit every connected-subgraph/connected-complement pair once; the pairs are processed by
  increasing size of their union (so both sides' best plans are final), bushy. A conjunct reading three or more
  leaves is not an edge; it is applied at the lowest join covering it. **Cross products only when the graph is
  disconnected:** then every pair of leaves in different components gets an edge, so a product appears only between
  components. The alternative, DPsub over all subset pairs with a connectivity test, enumerates the same space with
  3ⁿ tests; DPccp is what the brief names.
- **above 10: greedy** (GOO, Fegaras 1998): repeatedly join the pair of current trees with an edge between them
  whose join has the fewest estimated rows (any pair if none has an edge), bushy.
- **join cost:** the cheapest operator of the cost table: `nljoin`, or `hashjoin` (needs an equality conjunct with
  one side in each input) building on the smaller estimated input (right on a tie). Leaves cost their scan and
  selections, the same in every tree.
- If the best tree is not cheaper than the block's current tree (relative margin 1e-9, below), the current tree is
  kept, so a commutation that changes nothing is not an edit.

**Threshold 1e-9.** Costs are sums of at most a few dozen products of doubles; computing the same tree's cost in two
association orders differs by a relative error of the order of (terms + factors)·2⁻⁵³ < 10⁻¹³ for blocks of ten
tables. 1e-9 is four orders above that bound and twelve below any real difference of the cost table (whose terms
are row counts with relative differences far above 10⁻⁹ in practice). The same tolerance is the test's.

## 4. Operator choice and the `cost` lowering (`planner.ts`, `lower.ts`)

`physicalChoice(m)`: per join, the cheapest operator by the cost table on the node's estimates (as above; no merge
join, guide §3.6); per aggregate `hashagg` (|in|) or `sortagg` (|in| plus its enforcer sort: in the SQL subset an
aggregate's input is never already ordered), `sortagg` on a tie (exact evidence), and `sortagg` whenever Q-E1's rule says a later operator
consumes a rounded FLOAT sum (`observesRunning`, exported from `lower.ts`, with `splitJoin` and `floatSum`).
`lower.ts` registers it as `cost` in a `planners` table beside `fixedPlanners` and makes that the default; the
lowering records `{ decision: 'query.lower.cost', choice }` in the result report, as Q-E1's planners do. The import
cycle `planner.ts → lower.ts → planner.ts` is used only inside functions.

## 5. Tests and the report

- `tests/query/planner.test.mjs`: on generated connected and disconnected blocks of 2–5 tables (random statistics),
  the DP's cost equals the minimum over every bushy join tree of the same space enumerated by brute force, each tree
  rebuilt by `joinOrder`'s `prepare`, lowered by the cost planner and costed by `planCost`; no cross product in a
  connected block; the number of csg-cmp pairs DPccp emits on chain, star and clique graphs matches the closed
  formulas; the greedy fallback on 12- and 14-table blocks is eligible, accepted and proved, and on small blocks never
  cheaper than the DP; the cost table with true cardinalities equals counted work on every corpus query; the
  analysis is cached by revision.
- `tests/query/reorder.test.mjs`: every corpus schema after the rewrites through `joinStep` (accepted or unchanged),
  each query `holds/proved` by the normal form and confirmed by the differential; the lowering with `cost` accepted;
  ineligible plans refused (missing leaf, duplicated leaf, unknown block, a block with arithmetic, an
  order-observable block); `conforms` refuses a candidate of another shape.
- Script `scripts/NN-cost-vs-work.mjs`: per corpus query, estimated cost against counted work (a table, no
  assertion).

## Left out (and why)

- Merge joins and interesting orders (guide §3.6: in the IR, not chosen by the first planner).
- Hyperedges in the join graph (DPhyp): no corpus conjunct reads three leaves.
- A cardinality analysis on the physical IR: `planCost` computes it from the plan; no consumer needs it cached.
- Later: `choose` among strategies (Q-F); a decider that can read the run's analysis manager (framework).
