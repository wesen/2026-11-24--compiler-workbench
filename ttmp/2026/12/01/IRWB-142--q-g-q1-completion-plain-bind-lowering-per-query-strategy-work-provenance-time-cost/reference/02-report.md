---
Title: Report
Ticket: IRWB-142
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: eachPart; per-application step relation
    - Path: repo://src/framework/passes/transformation.ts
      Note: claims, claimOf
    - Path: repo://src/framework/relation.ts
      Note: refines, productRelation
    - Path: repo://src/query/index.ts
      Note: per-query optimizer, work provenance, time cost, optimizeQueryAsync
    - Path: repo://src/query/lower.ts
      Note: query.lower@2 with claims; planner deciders
ExternalSources: []
Summary: 'Lane Q-G (IRWB-142): the four items, measurements, tests and acceptance.'
LastUpdated: 2026-12-01T12:30:00-05:00
WhatFor: ''
WhenToUse: ''
---

# IRWB-142 report: lane Q-G, Q1's completion

Base `r7w6-base` (c4ec56e). Design note: `design-doc/01-design-note.md` (committed first, e813a23). Diary:
`reference/01-diary.md`. All four items are done. Two of them added framework concepts, both opt-in:
- `claims`: a transformation's relation per application;
- `eachPart`: a term run on each independent part of an artifact.

The baselines print `no differences` before the change, after the framework change, and at the end.

## What changed, by item

| Item | Change |
|---|---|
| 1. The lowering as a plain `bind` | **Framework.** A transformation may declare `claims({ before, params })` beside its `relation`. `relation` is the family's weakest claim. Each application's claim must refine it (`refines`; otherwise a fault). The chain resolves a step's relation on the step's actual input and parameters: fixed, decided by `bind`, or the run's. Obligations, composition and the spelling (`exact`/`tolerance`) follow the resolved claim. **Q1.** `query.lower` (v2) is one transformation whose parameter is the `PhysicalChoice`. It declares `within(query.result, query.sum-running/binary64)`, and `claims` gives `exact(query.result, origin)` unless the choice has a FLOAT `hashagg`. The three planners are deciders (`query.physical.{naive,rule,cost}`; `cost` has `needs: { cardinality }`). Every lowering is `bind(planner, lower)`. The dependent `bind(costPlanner, (choice, input) => …)` and the mode check in `eligible` are gone. |
| 2. A strategy per query | **Framework.** `eachPart(parts, term)` with `Parts { id, version, adapter, split, assemble }`: the congruence `all(s)` over independent parts. The term reports one step. Its relation is `productRelation` of the parts' relations. Its evidence is their conjunction (`by-part`, with counts and the product premise). Its correspondence is the union of the parts'. `StepReport.parts` holds each part's certificate, and each part's choices are labelled `ChoiceRecord.part`. **Q1.** `queryParts` splits a module into one-query modules, each with the whole catalog. The optimizer is the rewrites, then `eachPart(queryParts, choose('query.strategy', [optimizer, syntactic, naive], cost))`. The alternatives are a plain list, so the proposer is gone. `optimizeQuery(origin, { choice: 'module' })` keeps the module-level choice. |
| 3. Work provenance | `query.work` carries `provenance: { generator: 'query.sample@1 (sampleDatabase)', seed: '1', rows: 'table=n, …', scale: 'catalog STATS rows' }`. `rows` holds the generated database's counts. Every `ChoiceRecord` of the work cost shows these fields. |
| 4. A measured-time cost | `cost: 'time'` is a `sampledCost` (`query.time`, ms). Each sample times one execution of every query of the candidate, on the work cost's sample database. The framework's sessions interleave the candidates in a shuffled order per round, and `choose` compares at its looks (5, 10, 15; margin 0.02; alpha 0.05), as for `gpuTime`. Provenance: device, workload, data, protocol. The new `optimizeQueryAsync` runs the term under `run`. `optimizeQuery` refuses `time` with an error naming the async entry. |
| Visible | `explain` has a "Per query" section: strategy, reason, relation, evidence, each alternative's cost. `tools/query.mjs` has `--cost estimate\|work\|time` and `--choice query\|module`, and runs through the async entry. The plan view adds a "Per part" table (choice, relation, verdict, strength), and each choice's heading names its query. Checked in a browser on `star`: `various/09-plan-view-star.png`. |

### Files

| File | Change |
|---|---|
| `src/framework/relation.ts` | `refines`, `productRelation` |
| `src/framework/passes/transformation.ts` | `ClaimContext`, `claims?` on both specs, `claimOf`, per-application claim and spelling in `prepareApplication` (only when `claims` is declared) |
| `src/framework/strategy/chain.ts` | `StepTerm.claims` (set by `step()`), resolved in `runChain`; `Part`, `Parts`, `PartsTerm`, `eachPart`, `runParts`; `ChoiceRecord.part`, `StepReport.parts` |
| `src/framework/index.ts` | `eachPart`, `type Parts` |
| `src/query/lower.ts` | `lower` (v2, `claims`), `physicalPlanners`, `lowerStep(planner)`, `materialize(m, choice, outputId)` |
| `src/query/index.ts` | `queryParts`, `optimizer(cost, choice)`, work provenance, `timeCost`, `optimizeQueryAsync`, per-query `explain` |
| `src/workbench/plan.ts` | `certificateData(...).parts` |
| `site-src/views.js` | "Per part" table; choice headings name their part |
| `tools/query.mjs` | `--cost time`, `--choice`, async entry |
| `tests/framework/c9-claims-parts.test.mjs` | new |
| `tests/query/per-query.test.mjs` | new |
| `tests/query/{corpus,lower,execute,reorder,planner}.test.mjs`, `tests/workbench/query.test.mjs` | updated or added (below) |

## Measurements

**Item 1 keeps the base's certificates.** Probe 01 recorded, at the base, the module-level certificate of each schema under the estimate (full rows) and work (rows/200):
- the physical revision;
- the relation;
- every evidence part with its verdict and strength;
- the chosen strategy and the totals.

After item 1, with `choice: 'module'`, all **8/8 are identical** (`scripts/01-certificates-compare-item1.out.txt`).

**Per query against the module-level choice** (`scripts/05-per-query-vs-module.out.txt`). The scales are IRWB-138's: graph and shop at 1%, star and uni at 10%. The estimate was also run at full size. The time cost uses the same sample database as the work cost.

| Schema | Estimate: per query / module | Work: per query / module | Time (sum of medians, ms): per query / module |
|---|---|---|---|
| graph | 106,626.72 / 106,626.72 (all `optimizer`) | 111,049 / 111,049 | 21.5 / 21.5 |
| shop | 91,750.48 / 91,750.48 | 82,930 / 82,930 | 16.6 / 16.6 |
| star | 56,501.89 / 56,501.89 | **59,392 / 62,011** | **18.5 / 20.5** |
| uni | 48,273 / 48,273 | **46,094 / 47,469** | 8.45 / 8.45 |

- **The estimate** picks `optimizer` for every query of every schema, at full size and scaled, so per query equals per module.
- **Work on star.** The module choice is `syntactic` (62,011, IRWB-138's number). Per query, five queries keep `optimizer`: outdoor_brands 5,292 against 5,942, winter_brands, member_categories, garden_regions and outdoor_members. Five take `syntactic`: coast_formats, coast_brands, spring_regions, member_shops and top_winter_categories. The total is −4.2%.
- **Work on uni.** `department_load` takes `naive`, 2,092 against 3,467: the tables are tiny (2 departments), so nested loops touch fewer rows than building hashes.

**Where time, work and the estimate agree and where they do not.**
- **graph, shop, uni.** Time keeps `optimizer` for every query. Most comparisons were decided `fails` at the first look (5 samples): the challenger is not faster. Unknown at every look: shop.fee_extremes, uni.department_load, sometimes uni.names_by_course.
- **star, per query.** Time picks `syntactic` for exactly the five queries that work picks it for, each decided `holds` (`faster`) at look 1 or 2. It keeps `optimizer` for the other five (`fails`). So time and work agree per query on star, and the estimate disagrees with both on those five queries. The estimate was off by up to 50% there (IRWB-138).
- **star, module.** Time answers `unknown, unknown, unknown` and keeps `optimizer`, while work chose `syntactic`. The module-level comparison mixes queries that go both ways, so the sums do not separate. Per-query choice decides where the module-level choice could not.
- **uni.department_load.** Work picks `naive` and time keeps `optimizer`: the two measures disagree. Counted work charges a hash probe like a row comparison; probe 05 of the guide found a JS hash probe costs more.

**Repeatability of the time choices** (`scripts/06-time-repeat.out.txt`, five independent runs on star and uni at 10%): every run gave the same choice for every query; only the number of looks varied. At these sizes the plans touch hundreds to thousands of rows, above the roughly 64×64 rows below which guide probe 05 found wall-clock noise, so most comparisons decide. The `unknown` verdicts are the near-ties.

## Tests added or changed

| Test | Checks |
|---|---|
| `c9-claims-parts`: claims resolved per application | fixed params, `bind`, the run's params, and `applyTransformationSync` each claim per application; the obligations see the resolved claim; the spelling follows it; the term carries the declared relation until it runs; an explicit relation is not re-derived; `observe` applies; `seq` composes the resolved claims |
| `c9-claims-parts`: refinement fault | a claim that does not refine is a fault (other kind, other observation); `claims` must be a function; without `claims`, nothing changes |
| `c9-claims-parts`: relation tables | `refines` and `productRelation` |
| `c9-claims-parts`: `eachPart` result | a prefix step, then parts lowered to another IR; one step; product relation; `by-part` evidence with counts and the premise; each part run against the origin's part; the union correspondence composes with the prefix; the async driver gives the same result |
| `c9-claims-parts`: `eachPart` edge cases | choices labelled (nested parts join with `/`); a refused part refuses, with counts; unchanged parts keep their entities and relation; nothing changed gives `unchanged`; fused mode, a store and duplicate names are refused |
| `per-query` (8 tests, schema × estimate/work) | per query, never worse than the module-level choice under an exact cost, and so not worse in total; the module record's totals are the sums of the per-query observations; every record replays through `replayChoice`; the relation equals the module's |
| `per-query`: async entry | `optimizeQueryAsync` gives the synchronous result under the estimate |
| `per-query`: time cost | records are sampled, with provenance, at least 5 samples, sampled comparisons, and they replay; `optimizeQuery` refuses `time` |
| `per-query`: CLI | `tools/query.mjs … --cost time` exits 0 and prints the per-query section and `query.time` |
| `corpus` end-to-end (changed) | one `query.strategy` per query, labelled; each query's plan is the minimum of its alternatives; the part certificates' lowering and join order (was: one module choice) |
| `corpus` counted work (changed) | per-query work equals the minimum; **provenance** of `query.work` (item 3) |
| `corpus` W3 test, renamed "the lowering is a plain bind…" (changed) | the module-level certificate keeps exactly the recorded relation and strengths, and the lowering is decided by `query.physical.cost@1`. Per query: rewrites plus `query.per-query:sampled`, each query's relation as its decided choice requires, and `within` exactly where a query runs a FLOAT hash sum |
| `lower.test.mjs` (changed) | planner names are read from `decided.by` (was `report.decision`). "A stale claimed relation is ineligible" no longer exists by design: the claim follows the choice (`within`), and an explicit `exact` over-claim is `rejected` by the obligation |
| `execute.test.mjs`, `reorder.test.mjs`, `planner.test.mjs` (changed) | the new `lower`/`lowerStep`/`materialize` signatures; `reorder` reads `decided.by` |
| `tests/workbench/query.test.mjs` (added) | the panel's per-part relation, evidence and choice, and the labelled choices |

## Numbers, before → after

| | before | after |
|---|---:|---:|
| framework declarations (c0-laws) | 397 | 405 |
| public barrel names | 204 | 206 (`eachPart`, `Parts`) |
| `src/query/*.ts` lines | 6,169 | 6,289 (`index.ts` 158 → 267, `lower.ts` 252 → 263) |
| `strategy/chain.ts` | 1,049 | 1,283 (`eachPart`/`runParts` about 200) |
| `passes/transformation.ts` | 759 | 796 |
| `relation.ts` | 57 | 83 |
| `framework/index.ts` | 324 | 326 |
| `workbench/plan.ts` | 123 | 137 |
| query suite (tests / duration) | 118 | 129 / 12.5 s |

## Acceptance (last commit)

- **Baselines:** `no differences` at the start, after the framework change and at the end (`scripts/00-…`, `03-…`, `08-baselines-final.out.txt`).
- **Suites** (`scripts/07-suites.out.txt`, every `*.test.mjs` except `*-gpu`), pass/fail/skipped: typed 274/0/2, framework 355/0/0, workbench 44/0/1, stdlib 100/0/0, labs 73/0/0, query 129/0/0, tensor 123/0/0.
- `npm run check` is clean. `node tools/build-site.mjs` builds (`scripts/04-build-site.out.txt`). `npm run format:check` warns only on the three files that already warned at the base.

## Framework-concept notes (standing rule)

- No domain machinery was added. The certificate product, which a domain-only split would have hand-built, is the framework's `eachPart`.
- The product premise (the whole's observation is the product of the parts') is **declared** by `Parts.id@version` in the evidence's premises. The framework does not check it.
- Q1's sample database is still built inside `index.ts` for the two measured costs, as before.

## Left out, and Later

- `eachPart` in fused mode and with a store (both refused with an error). A store would need the assembled result published as `runChoice` publishes its winner.
- A check that `split` and `assemble` are inverse on observations (the product premise stays declared).
- Time as the cost of the join planner or the operator choice inside a query (time ranks the three strategies only).
- Choosing the sample database's size for the time cost: it is the work cost's, as the brief asks. The table above uses IRWB-138's scales.
- `claims` for Tix's CUDA lowering, whose relation depends on its schedule (candidate second use, not done).

## Notes on the brief

- Item 1 says "a relation that depends on the step's parameter". Q1's relation depends on the parameter **and** on the input's column types, because whether an aggregate sums FLOATs is a property of the logical plan. So `claims` reads `{ before, params }`.
- The C1 W3 test pinned the module-level evidence parts (`…, query.join-order, query.lower`). With per-query choice the module's parts are the rewrites and `query.per-query`. The test now checks the recorded values under `choice: 'module'` and the per-query form separately.
