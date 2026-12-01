---
Title: Report
Ticket: IRWB-138
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://corpus/query/star/main.sql
      Note: Snowflake join workload
    - Path: repo://src/query/index.ts
      Note: Public compiler and strategy choice
    - Path: repo://tests/query/corpus.test.mjs
      Note: End-to-end acceptance
    - Path: repo://tools/query.mjs
      Note: CLI entry point
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:01:09.353095989-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-138 · Query pipeline and strategy choice

The compiler now runs the common rewrites and three checked strategy alternatives in one `runSync` call. The estimate-selected physical plans changed 11 join trees. The held-out campaign agreed with the bound plans on 40,000 comparisons. At 10% catalog scale, the star module picked `optimizer` by estimate and `syntactic` by counted work.

## Implementation

| File | Change |
|---|---|
| `corpus/query/uni/main.sql` | Four `STATS` declarations for students, courses, departments and offerings. |
| `corpus/query/star/main.sql` | Sales fact, six dimensions, product/category and shop/region snowflakes, and ten fact-first queries. All join conditions are arithmetic-free. |
| `src/query/index.ts` | Compiler, checked optimizer, executor entry point and revision/certificate explanation. |
| `src/query/print.ts` | Same tree traversal for logical and physical operators, including physical join keys, build sides, enforcers and estimates. |
| `src/query/generate.ts` | Seeded synthetic sample at catalog row counts with approximate NDVs, ranges and NULL fractions. Declared keys constrain generation. |
| `src/query/execute.ts` | Optional reporting of the current work counter when a SQL error interrupts execution. |
| `src/query/cost.ts` | Three-valued selectivity for NOT, with FALSE estimated separately from UNKNOWN. |
| `src/framework/index.ts` | Exports the two new consumer names, `choose` and `exactCost`. |
| `tools/query.mjs` | Dist-based CLI for plans, certificate, alternative costs and sample results. |
| `tests/query/corpus.test.mjs` | End-to-end and targeted acceptance tests described below. |
| `tests/query/{parser,passes,rules,planner,reorder}.test.mjs` | Adds `star` to the existing schema lists. The executor tests already discover all schema directories. |

## Framework fit

The common attempted steps run before the `query.strategy` proposer sees the artifact. It submits optimizer (bound join order and cost-based lowering), syntactic (cost-based lowering in binder join order) and naive (nested-loop lowering) in that order. The framework incorporates the winning branch's evidence and correspondence and reports the cost comparison separately. The choice observes total work across the physical module. Estimates are the default. Work is counted on a shared seed-1 database. Each measurement is exact for its objective and the single sample.

The optimizer's lowerer must be constructed after `joinStep()`: `lowerStep` chooses its relation while constructing the term, and `bind` binds parameters for a static transformation. A singleton proposer uses the existing chain concept to build that term on the actual reordered input. Its `query.lower-ordered` record appears when optimizer wins, with no cost measurement. The rankable alternatives appear under `query.strategy`. Q-E2's decider still uses its existing analysis-manager arrangement. This lane introduced no domain-local runner, transaction, analysis cache or ranking machinery.

## Integration defects reproduced and fixed

- Physical printing was missing. `printLogicalQuery` accepted only the logical operators and could not print the CLI's physical revision. `printPhysicalQuery` now shares the traversal and the binder golden tests exercise the logical format.
- The differential generator draws small random sizes. It cannot supply a workload whose tables have the catalog row counts. The new sample mode uses the existing value pools for literals and a key-aware generator. Boolean-only keys can cap the population when the catalog requests more rows than they can encode.
- A supported SQL error aborted work ranking. `SELECT x + (9007199254740991 + 1) FROM t` raised `QueryError: arithmetic overflow` while scoring accepted alternatives. The executor now reports the charged work at that error, while the query still throws its SQL outcome.
- `uni.threshold` estimated 99,600 work on the raw binder plan and 111,600 after the filter split. The estimator complemented the TRUE fraction of `grade > 4 OR grade = NULL` and assigned all the rows to the FALSE branch. The operand can be TRUE or UNKNOWN. Estimating FALSE explicitly fixes the estimate and brings both estimates to 24,000 and restores the per-query bound against the raw binder plan. The general mathematical guarantee of `choose` remains minimum module cost among its alternatives.

## Tests added

| Test | Checks |
|---|---|
| graph end-to-end | Certificate endpoints, evidence and correspondence, minimum exact choice, binder estimate bounds, deterministic records, 100 databases per query and all bounded small cases for eligible queries. |
| graph counted work | Deterministic accepted costs on the scaled catalog, agreement with executor work and separate proved comparison and sampled meaning evidence. |
| shop end-to-end | The same end-to-end checks on shop, including bag and ordered results. |
| shop counted work | The same counted-work and evidence checks on shop. |
| star end-to-end | The same end-to-end checks on star, including ordered grouping and the six-table LIMIT. |
| star counted work | The same counted-work and evidence checks on star. |
| uni end-to-end | The same end-to-end checks on uni, including arithmetic, aggregation and the raw estimate bound on `threshold`. |
| uni counted work | The same counted-work and evidence checks on uni. |
| At least five selected plans change the binder's join tree | Counts changed nested scan-alias trees in selected plans. |
| Arrival-order float SUM and explain | Checks the origin-bound binary64 relation against a cancellation case and checks revision, cost, certificate and choices in the explanation. |
| Work sample | Checks table population, NULL fractions and unique composite keys. |
| Work ranking on SQL error | Compares exact costs and preserves the overflow outcome. |
| NOT with UNKNOWN | Checks that a disjunction with an always-UNKNOWN comparison produces no estimated rows when negated. |

The 100-case campaign uses seed 138. The 1,000-case campaign uses seed 138000. Both compare independently of the pipeline's checked lowering. Exhaustive cases project the bound catalog to the query's referenced tables and enumerate every database in the repository's at-most-one-row bounded domain. [Held-out output](../scripts/02-agreement.out.txt)


## Join order and measured work

All ten star queries and `uni.department_load` changed their join tree with the original catalogs and estimate selection. The aliases and both trees are in the join-order probe. [Join-order output](../scripts/01-join-orders.out.txt)

The same seed-1 database was used for all alternatives within each scaled module. Estimate and work both chose `optimizer` for graph, shop and uni. They split on star, where `syntactic` cut total counted work from 69,079 to 62,011. Several individual queries still had cheaper `optimizer` plans. The strategy choice applies to the whole module.

A full naive comparison for shop can reach 38 billion input pairs in one join, and graph scans the same 100,000-row edge table on both sides of joins. Keeping those catalogs at 1 percent brings the corresponding pair bounds to 3.8 million and 1 million. Star and uni are small enough to measure at 10 percent, with largest base pair bounds of 1.5 million and 480,000. Scaled estimates use the same catalog as the measured work. The full estimate choice is shown for reference.

Both choices use the listed scale, with row counts rounded up. Other STATS entries stay at their stated values.
- graph (1%): edges 1000, vertices 100.
- shop (1%): customers 50, orders 2000, payments 1900.
- star (10%): buyers 600, calendar 37, categories 3, products 120, regions 1, sales 2500, shops 8.
- uni (10%): courses 6, departments 2, enrollment 1200, offerings 24, students 400.

| Query | Full estimate choice | Scaled estimate choice | Estimate | Work | Scaled work choice | Estimate | Work |
|---|---|---|---:|---:|---|---:|---:|
| graph.outgoing | optimizer | optimizer | 12000.00 | 12000 | optimizer | 12000.00 | 12000 |
| graph.path2 | optimizer | optimizer | 5333.33 | 6000 | optimizer | 5333.33 | 6000 |
| graph.path3 | optimizer | optimizer | 22008.00 | 22008 | optimizer | 22008.00 | 22008 |
| graph.triangle | optimizer | optimizer | 7000.11 | 6746 | optimizer | 7000.11 | 6746 |
| graph.common_neighbors | optimizer | optimizer | 6777.78 | 5000 | optimizer | 6777.78 | 5000 |
| graph.two_hops_labeled | optimizer | optimizer | 4857.50 | 4877 | optimizer | 4857.50 | 4877 |
| graph.path6 | optimizer | optimizer | 26000.00 | 26000 | optimizer | 26000.00 | 26000 |
| graph.visible_pairs | optimizer | optimizer | 5300.00 | 5300 | optimizer | 5300.00 | 5300 |
| graph.endpoint_weights | optimizer | optimizer | 17000.00 | 22770 | optimizer | 17000.00 | 22770 |
| graph.labels | optimizer | optimizer | 350.00 | 348 | optimizer | 350.00 | 348 |
| shop.revenue | optimizer | optimizer | 6514.26 | 6378 | optimizer | 6514.26 | 6378 |
| shop.all_customers | optimizer | optimizer | 50.00 | 50 | optimizer | 50.00 | 50 |
| shop.cities | optimizer | optimizer | 390.00 | 280 | optimizer | 390.00 | 280 |
| shop.top_orders | optimizer | optimizer | 24003.00 | 24003 | optimizer | 24003.00 | 24003 |
| shop.priced | optimizer | optimizer | 26000.00 | 26000 | optimizer | 26000.00 | 26000 |
| shop.local_orders | optimizer | optimizer | 4110.88 | 4118 | optimizer | 4110.88 | 4118 |
| shop.paid_summary | optimizer | optimizer | 15400.00 | 14106 | optimizer | 15400.00 | 14106 |
| shop.fee_extremes | optimizer | optimizer | 3800.00 | 3800 | optimizer | 3800.00 | 3800 |
| shop.named_customers | optimizer | optimizer | 149.00 | 150 | optimizer | 149.00 | 150 |
| shop.range_orders | optimizer | optimizer | 11333.33 | 4045 | optimizer | 11333.33 | 4045 |
| star.outdoor_brands | optimizer | optimizer | 5318.50 | 5292 | syntactic | 5918.08 | 5942 |
| star.coast_formats | optimizer | optimizer | 5057.25 | 7583 | syntactic | 5565.25 | 5589 |
| star.winter_brands | optimizer | optimizer | 5554.25 | 5544 | syntactic | 5984.18 | 6020 |
| star.member_categories | optimizer | optimizer | 6605.38 | 6588 | syntactic | 7192.25 | 7273 |
| star.garden_regions | optimizer | optimizer | 5293.96 | 5143 | syntactic | 5839.88 | 5904 |
| star.coast_brands | optimizer | optimizer | 5333.00 | 7923 | syntactic | 5945.38 | 6030 |
| star.spring_regions | optimizer | optimizer | 5142.33 | 7676 | syntactic | 5650.33 | 5682 |
| star.member_shops | optimizer | optimizer | 6310.00 | 8861 | syntactic | 6818.00 | 6867 |
| star.top_winter_categories | optimizer | optimizer | 5360.83 | 7919 | syntactic | 6041.38 | 6107 |
| star.outdoor_members | optimizer | optimizer | 6526.39 | 6550 | syntactic | 6599.61 | 6597 |
| uni.active_students | optimizer | optimizer | 800.00 | 800 | optimizer | 800.00 | 800 |
| uni.unknown_status | optimizer | optimizer | 820.00 | 815 | optimizer | 820.00 | 815 |
| uni.graded | optimizer | optimizer | 2400.00 | 2400 | optimizer | 2400.00 | 2400 |
| uni.names_by_course | optimizer | optimizer | 3858.00 | 3583 | optimizer | 3858.00 | 3583 |
| uni.course_stats | optimizer | optimizer | 15765.00 | 15660 | optimizer | 15765.00 | 15660 |
| uni.distinct_credits | optimizer | optimizer | 36.00 | 26 | optimizer | 36.00 | 26 |
| uni.credits_by_student | optimizer | optimizer | 3018.00 | 2718 | optimizer | 3018.00 | 2718 |
| uni.grade_report | optimizer | optimizer | 15600.00 | 15600 | optimizer | 15600.00 | 15600 |
| uni.department_load | optimizer | optimizer | 3576.00 | 3467 | optimizer | 3576.00 | 3467 |
| uni.threshold | optimizer | optimizer | 2400.00 | 2400 | optimizer | 2400.00 | 2400 |

[Cost measurement output](../scripts/03-cost-vs-work.out.txt)


## Census and runtime

| Count | Before | After |
|---|---:|---:|
| Framework declarations | 393 | 393 |
| Public barrel names | 195 | 197 |
| `src/framework/index.ts` lines | 307 | 309 |
| `src/query/*.ts` lines | 5,927 | 6,211 |
| `src/query/index.ts` lines | 0 | 145 |
| `src/query/print.ts` lines | 96 | 135 |
| `src/query/generate.ts` lines | 227 | 303 |
| `src/query/execute.ts` lines | 244 | 250 |
| `src/query/cost.ts` lines | 350 | 368 |

Query elapsed time is the sum of Node's per-file `duration_ms` values from separate invocations. The base took 12.19 s, the corpus-only checkpoint took 15.34 s and the final run took 27.29 s. The 13 new tests took 9.19 s. The test-only workload scale is 0.5%, which caps shop's largest base nested-loop pair at 950,000. The measurements in the preceding table use their larger stated scales. [Timing and count output](../scripts/08-test-census.out.txt)

Four existing files exceeded twice their base time in an individual run. Immediate repeats returned to the base range. Executor coverage grows from six to eight schema/planner cases, and its corpus-only run took 1.33 s. The other three files run fixed fixtures. The timing spikes did not reproduce.

| Existing file | Base ms | Observed spike ms | Repeat ms |
|---|---:|---:|---:|
| `evaluate.test.mjs` | 123 | 342 | 121 |
| `execute.test.mjs` | 1,096 | 3,999 | 1,080 |
| `observe.test.mjs` | 103 | 229 | 86 |
| `values.test.mjs` | 65 | 165 | 72 |

A preliminary run concurrent with the oracle and compiler checks took 100.39 s overall. The final measurement above used a separate run with those tasks finished. [Preliminary output](../scripts/08-query-under-load.out.txt), [Outlier repeats](../scripts/08-query-timing-repeat.out.txt)

## Acceptance

Both post-build runs of the IRWB-039 Typed/Tix oracle printed `no differences`. `npm run check`, the site build and formatting checks for the changed TypeScript and new JavaScript passed. The CLI smoke test selected work costing, printed revisions and choice costs and displayed one of five sample rows for the selected query. [Oracle output](../scripts/08-baselines-final.out.txt), [CLI output](../scripts/05-cli.out.txt)

| Suite | Pass | Fail | Skipped |
|---|---:|---:|---:|
| typed | 274 | 0 | 2 |
| framework | 339 | 0 | 0 |
| workbench | 35 | 0 | 1 |
| stdlib | 98 | 0 | 0 |
| labs | 73 | 0 | 0 |
| query | 109 | 4 | 0 |
| tensor | 117 | 0 | 0 |

The existing suites retain the two opt-in Typed skips and one opt-in workbench skip. The eight GPU test files were excluded as directed. The new corpus tests pass 13/13. Four existing assertions fail after adding `star` under the one-word edit constraint.

| Existing assertion | Expected on the old corpus | Observed with star |
|---|---|---|
| `passes.test.mjs`, accepted and unchanged rewrite applications | 9 and 3 | 12 and 4 |
| `passes.test.mjs`, proved rewrite applications | 40 | 63 |
| `passes.test.mjs`, total ordered queries | 18 | 28 |
| `reorder.test.mjs`, accepted modules and proved query applications | 4 and 40 | 6 and 60 |

The per-query checks in those tests reached their final aggregate count assertions. Their expected counts were kept under the requested schema-list edit limit. The query suite still needs a scope decision before its all-pass gate can be met. [Final query output](../scripts/08-query-after.out.txt)


## Later

- Q-W owns the generic workbench plan view.
- A deferred term-producing framework node could supersede the singleton proposer. Tix could use it to build a lowering whose obligations depend on an earlier selected schedule.
- Q-E2's finding about deciders accessing the runner's analysis manager still stands.
