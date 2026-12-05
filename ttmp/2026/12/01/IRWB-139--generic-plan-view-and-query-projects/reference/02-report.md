---
Title: Report
Ticket: IRWB-139
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://site-src/views.js
      Note: Plan renderer
    - Path: repo://src/workbench/plan.ts
      Note: Generic projection and correspondence
    - Path: repo://tests/workbench/query.test.mjs
      Note: Cross-domain and lifecycle checks
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:51:28.980175754-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-139 · Generic plan view and SQL projects

The four query projects open in the standalone workbench. The Plan tab shows an origin and a selected revision, highlights correspondence in either direction, and displays the module certificate next to the plans. The same projection renders a Tix matmul schedule. All seven requested CPU suites passed and the Typed/Tix oracle printed `no differences`.

## Browser review — star.coast_formats

1. Run `npm run build` and `node tools/build-site.mjs`. Start the built site with `node tools/serve-site.mjs` in a tmux session.
2. Visit `http://127.0.0.1:8765/#project-query-star`. Alternatively open the project picker, find **Query** and select **star**. Plan opens automatically. If another tab is active, click **Plan**.
3. Select **coast_formats** in the Plan dropdown. In **Compare origin with**, leave **query.lower** selected to see the physical result. The header shows six revisions. Choosing another pass changes the second tree. **Whole artifact** displays all entities, including shared tables reached through several scans.
4. In **query.logical**, find the sort above the grouping and the joins over sales, shops and regions. The **query.lower · query.physical** tree shows three sequential scans, a nested-loop join, a hash join, a filter, a hash aggregate and a sort. The Estimate column shows estimated rows. Open **Attributes** for join keys, predicates or table metadata. Click logical **coast_formats/n3** to highlight physical **coast_formats/n3** (nljoin). Clicking physical **coast_formats/n5** highlights its logical join. A curved arrow marks an entity already expanded elsewhere in the same tree.
5. The **Certificate** describes the entire star module. Its composed relation is `exact` on `query.result`, anchored at the origin. Normalize, push-selections, prune-columns and join-order are accepted with holds/proved evidence. Remove-distinct is unchanged with holds/declared evidence. Lowering is accepted with holds/sampled evidence. Expand Counts to inspect the units and verdict totals supplied by the checks.
6. Under **query.strategy**, optimizer wins at **664,846** estimated work. Syntactic costs **1,421,581.4166666667** and naive costs **216,742,696.33333334**. The two exact comparisons both have fails/proved evidence for the challenger beating the incumbent. **query.lower-ordered** picks its only candidate, cost, without an observation. An absent measurement displays as a dash.
7. **Sample result · coast_formats** shows one row with format `a` and units `3`. The seed-61 generated database produces 55 counted work for this query. The site displays up to the first five rows of each result in output-column order.

A headless Chromium 157 check opened the hash route on a loopback server and found six revisions, the coast_formats option, the physical tree, sample panel and certificate. The Node tests exercise the coast_formats selection data and trace. The coordinator’s post-merge browser check covers the interaction and layout.

## Implementation

| File | Change |
|---|---|
| `src/workbench/plan.ts` | Walk the framework’s projected dependency graph, preserve order and references, summarize the certificate and trace entities across the selected revision prefix. |
| `src/workbench/workbench.ts` | Compile, optimize and sample SQL synchronously. Supply the matching adapter, named roots and estimates for each revision. |
| `src/workbench/projects.ts` | Recognize SQL, honor source order, cache compilation, rebuild on edits and expose the plan and diagnostics through the project handle. |
| `src/workbench/index.ts` | Export the generic plan data, history, certificate and correspondence functions. |
| `site-src/views.js` | Render plan trees, selectable revisions, nested counts, strategy costs, sample rows and two-way highlights. Recognize SQL files in the editor. |
| `site-src/main.js` | Open the Plan tab on SQL project selection and show revision and certificate status in the header. |
| `tools/build-site.mjs` | Bundle the query manifests and SQL sources under distinct query project ids. |
| `corpus/query/graph/project.json` | Register graph in the Query group with main.sql as source. |
| `corpus/query/shop/project.json` | Register shop in the Query group with main.sql as source. |
| `corpus/query/star/project.json` | Register star in the Query group with main.sql as source. |
| `corpus/query/uni/project.json` | Register uni in the Query group with main.sql as source. |
| `tests/workbench/query.test.mjs` | Add the six tests below. |
| `tests/workbench/site.test.mjs` | Update the exact project-count assertion from 50 to 54 for the four new built-ins. The rest of the site assertions are unchanged. |

The project handle exposes the SQL compilation at `wb.projects.current.program` and the display model at `wb.projects.current.plan`. The active Typed kernel slot `wb.current` is empty for an SQL project. Each successful compilation retains the origin, changed artifacts and original certificate. Failed source edits publish an error and an edit that fixes the source restores the plan. The view reads a project’s display model without SQL imports.

The workbench uses framework projection, evidence, and forward and reverse traces. Its only additional graph traversal records display depth and references at repeated visits. It adds no framework machinery, compiler passes or IRs. Estimates come from the existing estimator and are display attributes. The Q1 adapters do not store estimates on the artifact.

## New tests

| Test | What would cause it to fail |
|---|---|
| Each published query revision renders a dependency forest including shared references | A missing or duplicate expansion, incorrect dependency root, wrong sibling order, missing shared reference, changed attributes or label differing from describe. |
| Certificate data preserves step evidence, composed relation and all strategy choices | A dropped status, evidence record, relation, observation, comparison or losing alternative. |
| Selecting an origin join or its physical implementation traces across revisions | A mapping differs from the composed certificate, the target is not a physical join, the reverse mapping omits the logical join or the origin identity is lost. |
| A Tix matmul schedule renders through the same adapter projection | The domain-independent forest checks fail on the real schedule artifact. |
| SQL projects expose revisions and a sample and emit the Typed open and edit events | SQL differs from Typed’s project/file/program event sequence and payloads, an edit returns stale data, or the origin, physical plan, certificate, seed-61 result or estimate is missing. |
| SQL files follow manifest order and recover from a failed source edit | A split source fails to compile in manifest order, an invalid edit exposes a stale plan, or correcting the edit fails to restore it. |

## Measurements

| Measure | Before | After |
|---|---:|---:|
| Site app.js, bytes | 3,677,946 | 3,867,823 |
| Framework declarations | 393 | 393 |
| Public framework barrel names | 202 | 202 |
| Query TypeScript lines | 6,211 | 6,211 |
| All lines under src/query, including rule evidence JSON | 6,489 | 6,489 |

The bundle grew by 189,877 bytes (5.16%). No framework file changed. The site contains 54 built-in projects and 17 chapters. The acceptance log’s first build predates two final view-only adjustments (SQL new-file content and optional sample/revision controls). The final byte count is from the rebuilt app.js.

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 339 | 0 | 0 |
| Workbench | 41 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 113 | 0 | 0 |
| Tensor, CPU | 121 | 0 | 0 |
| **Total** | **1,059** | **0** | **3** |

All six new tests passed. The three skips are existing opt-in Candela tests. The oracle ran once after the build and printed `no differences`. Its informational attention timing was 0.562 → 0.722 ms per application. The requested suites, compiler and site builds, and TypeScript check passed. The final workbench suite rebuilt and checked the final site. [Acceptance log](../various/acceptance.log) · [Final workbench log](../various/workbench-final.log) · [Oracle output](../various/baselines.log)

Prettier passes on the touched TypeScript and the new test. The optional repository-wide format check reports three untouched files with existing formatting differences: src/framework/core/data.ts, src/framework/ir/store.ts and src/typed/candela-render.ts.

## Later

- Tix project loading and interactive pipeline stepping remain outside this workbench lane. The existing schedule test exercises the shared renderer input.

Design commit `848b938`. Implementation commit `3da2bfb`. The numbered scripts reproduce the star inspection and CPU acceptance run.
