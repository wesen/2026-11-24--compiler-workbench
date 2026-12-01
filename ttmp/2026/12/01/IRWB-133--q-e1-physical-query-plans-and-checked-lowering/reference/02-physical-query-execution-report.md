---
Title: Physical query execution report
Ticket: IRWB-133
Status: active
Topics:
    - query
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/execute.ts
      Note: Strict operator semantics and work
    - Path: repo://src/query/lower.ts
      Note: Checked planner application and decision report
    - Path: repo://src/query/physical.ts
      Note: Physical IR and adapter
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:47:09.441913454-05:00
WhatFor: ""
WhenToUse: ""
---

# Physical query execution report

## What shipped

The physical IR implements every operator in Q1 §3.2. A checked lowering from a bound logical module produces the executable artifact, including explicit sort enforcers. The adapter exposes stable query/node ids, table reads, root, containment and ordered inputs for the workbench.

| File | Change |
| --- | --- |
| src/query/physical.ts | Physical node and module types, IR and adapter, column typing, input-order and key-scope validation. |
| src/query/execute.ts | Materialized physical execution and deterministic work counting for scans, filters, projection, three joins, both aggregates, distinct, sort and limit. |
| src/query/lower.ts | Fixed planner choices, eligibility, lowering, correspondence, step report and per-query result obligations. |
| src/query/observe.ts | Interpret physical artifacts and convert strict errors into the existing error observation. |
| src/query/contract.ts | Use a validated logical-or-physical artifact as the subject port. |
| src/framework/index.ts | Export the existing within relation constructor. |
| tests/query/execute.test.mjs | Independent corpus comparison plus strict errors, join algorithms and numerical edge cases. |
| tests/query/lower.test.mjs | Relation, eligibility, provenance and six executable operator mutations. |
| tests/query/observe.test.mjs | Change the unsupported-IR fixture from query.physical to query.unknown. Both the check and its diagnostic still apply to unknown kinds. |

The initial design-only commit is bd84d82. Commit 6cce46f connects physical execution to the observation. Commit 3dd33dd adds checked lowering, full computed-key merge support and the two test files.

## Execution semantics

A hash or merge join evaluates an arithmetic residual on every pair the logical join considers, including unequal and NULL keys. Arithmetic is the operation in a validated scalar expression that can raise overflow. Total residuals only need evaluation on matches. The executor keeps the reference error relation. The extra strict pair pass contributes left rows × right rows to work and can erase a hash join's asymptotic advantage.

Each relation input still executes when the other is empty. Computed equality keys then have zero logical pairs on which to evaluate. A sort marked as a merge enforcer defers sorting until both inputs contain rows. An explicit query sort executes strictly even on the nonempty side of an empty join. This change from the initial design supports computed merge keys in addition to plain column keys.

Both aggregation algorithms check integer SUM/AVG overflow on the exact total. The sorted operator uses the library's exactSum. The hash operator adds non-null FLOAT values in arrival order, after any DISTINCT, and divides once for AVG. Both enforce the reference's finite FLOAT magnitude rule. The naive planner uses sorted aggregation. The rule planner hashes equality joins on the right and uses sorted aggregation when a later filter or expression makes a bound insufficient.

Work is a count on the materialized rows using the guide's operator units. Sort charges input length times ceiling log2 length, with zero charge for zero or one row. LIMIT charges the number of rows actually emitted. The strict residual pass is charged separately. The measured 64×64 unique-key probe returned 64 rows with 4,224 nested-loop units versus 384 right-build hash units, including both scans. Reproduce with scripts/01-counted-join.mjs.

## Wave 3 interface

Use `runSync(lowerStep(module, 'rule'), logicalArtifact, {origin})`. To supply a planner, pass `{ ...fixedPlanners, cost: planCost }` as the third argument to lowerStep. A Planner takes the actual logical module and names one algorithm per join or aggregate, by query name and node id. A hash join also names its build side. An invalid choice returns ineligible. Eligible recomputes the choice when the strategy applies and checks that it requires the declared relation.

Exact steps use query.result anchored at the origin. When any hash aggregate has a FLOAT SUM/AVG argument, the step uses within on query.sum-running/binary64. Exact queries in a mixed module are still checked exactly. Q-B's existing differential supplies cases, bounds, evidence, memoization and counterexamples. Rewrites and physical plans share a single observation.

## Framework fit and limitations

- The cross-IR transformation API owns publication and correspondence. Its explicit entries preserve the required implements and enforces labels. A native Derivation has a single label and interprets a reused id as survival. The framework also refuses a result supplying both a derivation and explicit entries. The planner decision and full PhysicalChoice therefore live at `certificate.steps[i].outcome.result.report`. To place them in a native derivation with these labels, the framework would need per-step correspondence labels for same-id implementation and empty-source enforcement. Another user would be instruction selection with inserted target operations.
- The cross transformation has the validator/producer structure of decision(), which accepts only same-IR decisions. Q-E1 uses eligible and prepare directly. A cross-IR decision would also apply to parameterized CUDA lowering.
- columnTypes and the scalar expression interpreter recover type and evaluation operations already private to Q0/Q-B. Shared query-domain functions could serve logical validation and both interpreters. This lane did not change those owned files. The independent operator implementations keep the differential useful. The IR validator reuses Q0 for relational typing and graph well-formedness.
- The before/after relation is a property of the chosen operators, while the framework fixes it on the term before applying the planner. The step factory takes the logical module for that reason. Q-F can construct the step on the current input. Eligibility catches a stale mode. Dynamic relation selection on a checked transformation would also suit Tix's lowering when a schedule changes the floating-point contract.
- The cost planner, broader strategy choice, CLI and workbench view belong to wave 3. The interpreted backend is D5. The model file required no change. GPU execution belongs to the coordinator.

## Census

| Measure | Before | After |
| --- | ---: | ---: |
| Framework declarations | 383 | 383 |
| Public barrel names | 192 | 193 |
| src/framework/index.ts lines | 304 | 305 |
| src/query TypeScript lines | 2,424 | 3,225 |
| physical.ts | 0 | 240 |
| execute.ts | 0 | 244 |
| lower.ts | 0 | 301 |
| observe.ts | 164 | 167 |
| contract.ts | 156 | 169 |

c0-laws.test.mjs supplies the first two counts. wc -l on the source files supplies the rest.

## Added tests

| Test | What it checks |
| --- | --- |
| graph / naive | All ten graph queries on 100 seed-2 databases with nested-loop joins and exact grouping. |
| graph / rule | Same corpus independently of the chain's seed, with rule-selected equality joins and aggregation. |
| shop / naive | All ten shop queries on 100 databases, including revenue and sorted FLOAT grouping. |
| shop / rule | Shop queries with hash operators, checked against the reference with its FLOAT bounds when applicable. |
| uni / naive | All ten university queries on 100 databases, including the five-table join. |
| uni / rule | University with rule-selected operators, including HAVING on AVG and LIMIT. |
| Strict residual and computed keys | Overflow on an unmatched pair, and no join-key overflow on an empty product. |
| Exact integer totals and FLOAT cancellation | Safe final INT sum after an unsafe partial, true overflow, FLOAT magnitude overflow, exact and running SUM/AVG. |
| Both hash builds and merge | Duplicate cross products, NULL tuple components, mirrored composite equality keys, residual predicate, repeatable work. |
| Computed merge enforcers | Computed keys can overflow on a pair, are deferred on empty products, and explicit sorts stay strict. |
| Relation and evidence | Exact/within by algorithm and static input type for SUM, AVG, MIN and an integral FLOAT literal; sampled strength and recorded planner. |
| Ineligible choices | Missing, extra or wrong-kind choices, missing equality, invalid build side, unnamed planner and stale relation. |
| Enforcer lineage | Ascending prefix reuse, order provided by the merge to its parent, implements/enforces entries, wrong-direction and wrong-side validation. |
| Hash probes with build key | Differential refutes a real probe-side mutation and supplies a matching-table witness. |
| Hash groups NULLs separately | Differential refutes one group per NULL occurrence. |
| Sort ignores DESC | List observation detects the wrong direction. |
| Sort drops tie breakers | List observation detects an incorrect order among equal primary keys. |
| LIMIT consumes unsorted prefix | Differential detects selecting rows before sorting. |
| Running FLOAT declares exact | Differential catches a valid sortagg plan whose executor secretly adds in arrival order. |

In the six mutant tests an isolated worker changes one compiled executor expression. A matching-site assertion makes a stale mutation explicit after a refactor. No production switch or mutable global enables incorrect execution.

## Acceptance

The final code is 3dd33dd. The following ticket-only commit records these results. The two new test files passed 19/19. The corpus portion covered 30 queries × 100 generated databases × 2 fixed planners outside the lowering obligation.

| CPU suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 311 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 71 | 0 | 0 |
| Tensor excluding GPU | 117 | 0 | 0 |
| **Total** | **979** | **0** | **3** |

The three opt-in Candela cases kept their existing skip settings. scripts/03-cpu-suites.out.txt records all seven suite summaries and exit 0. The coordinator owns GPU acceptance.

The single baseline check after npm run build printed `no differences` for the IRWB-039 main.json oracle and exited 0. Its raw output is in scripts/04-baselines.out.txt. TypeScript's no-emit check and scoped Prettier passed. node tools/build-site.mjs built 50 projects, 17 chapters and a 3,551 KiB app bundle. Both private tmux sessions exited.
