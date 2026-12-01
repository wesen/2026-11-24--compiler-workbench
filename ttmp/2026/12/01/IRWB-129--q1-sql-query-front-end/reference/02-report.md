---
Title: Report
Ticket: IRWB-129
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/bind.ts
      Note: Catalog and logical plan binding
    - Path: repo://src/query/parser.ts
      Note: Positioned SQL syntax
    - Path: repo://src/query/print.ts
      Note: Logical algebra printer
    - Path: repo://tests/query/bind.test.mjs
      Note: Type and plan regression coverage
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:22:38.158873469-05:00
WhatFor: ""
WhenToUse: ""
---

# SQL front-end report

IRWB-129 implements Q1's SQL source-to-logical-plan lane. The downstream entry points are `parseQuery(source)`, `bindQuery(syntax)`, and `printLogicalQuery(query)`. The three corpus projects contain 30 queries and include the guide's six-node revenue plan.

## Changes

| Path | Purpose |
|---|---|
| `src/query/parser.ts` | Parse declarations, statistics and SELECT statements into syntax with source positions and numeric spelling types. |
| `src/query/bind.ts` | Resolve scopes, type scalars and aggregates, build the catalog, and produce post-order logical plans with total output ordering. |
| `src/query/print.ts` | Render the logical algebra tree and its explicit sort keys. |
| `corpus/query/shop/main.sql` | Cover the worked revenue example, products, three-valued predicates, limits, and float aggregates. |
| `corpus/query/uni/main.sql` | Exercise composite keys, typed expressions, grouped queries and sorting a DISTINCT computed value. |
| `corpus/query/graph/main.sql` | Exercise self-joins and chains up to six tables, computed weights and grouped neighborhoods. |
| `tests/query/parser.test.mjs` | Cover syntax, precedence and positioned diagnostics. |
| `tests/query/bind.test.mjs` | Cover name and type binding, diagnostics and all 30 expected algebra trees. |
| `scripts/01-corpus-trees.mjs` | Regenerate expected tree text and validate artifact shape and post-order ids before emitting. |

## Census

| Measurement | Before | After |
|---|---:|---:|
| Framework declarations | 369 | 369 |
| Public barrel names | 192 | 192 |
| `src/framework/index.ts` | 304 | 304 |
| `src/query` | 322 | 1,232 |
| `src/query/parser.ts` | 0 | 377 |
| `src/query/bind.ts` | 0 | 437 |
| `src/query/print.ts` | 0 | 96 |

No framework import or public name was added. The tests use Q0's logical adapter and the existing `createIRArtifact` export to validate actual artifacts. The code constructs the origin before any passes, so it adds no local counterparts to framework editing, rewriting, analyses, or strategy execution.

## Added tests

| Test | Checks |
|---|---|
| Parses all three corpus files with ten named SELECTs each | Module-level declarations, statistics and all 30 queries. |
| Preserves expression precedence, decimal spelling, quoted text and positions | AND/OR/NOT, multiplication before addition, FLOAT spelling, escaped quotes, and CRLF coordinates. |
| Locates lexical, syntax, integer and end-of-input errors | Unknown characters, strings, unknown type, unsafe INT, invalid LIMIT and EOF coordinates. |
| Binds a catalog with primary keys, explicit statistics and defaults | Implicit key non-nullability, partial statistics, ranges and defaults. |
| Types three-valued expressions and integral FLOAT spellings | Numeric promotion, comparisons, logical masks, NULL tests and output types. |
| Types aggregates for global and nonempty groups and places HAVING above aggregation | Empty-group nullability, grouped outputs, SUM of bare NULL, aggregate references in HAVING and ORDER BY. |
| Isolates DISTINCT output values and keeps ordinary ORDER BY input columns in scope | Visible DISTINCT columns, needed hidden columns for ordinary sort, alias/derived keys, ascending output ties, and limit placement. |
| Keeps computed ids separate from scan columns and accepts record-like names | Id collisions with aliases such as `n2` and lookup of names such as `__proto__`. |
| Positions the requested table, column, grouping, aggregate and LIMIT diagnostics | Exact positions and messages for all six requested errors. |
| Rejects invalid scopes, types and DISTINCT keys with positioned messages | Alias visibility, comma/JOIN scope, duplicate aliases, aggregate nesting, type errors, invalid DISTINCT sort dependencies, and INT/FLOAT sort-key distinction. |
| Validates and prints all shop plans in post-order | Ten expected trees, including revenue; artifact validation and post-order ids. |
| Validates and prints all uni plans in post-order | Ten expected trees, artifact validation and post-order ids. |
| Validates and prints all graph plans in post-order | Ten expected trees, artifact validation and post-order ids. |

The five executable Q1 probes ran unchanged. The differential reproduced the wrong pushdown on 56 of 200 cases; the linear-rule campaign checked 193,600 cases for the largest sound pushdown. The repeated 16×16 nested-loop/hash timing ratios were 0.98, 0.93, 0.87, 0.90 and 0.90, versus 1.71 in the table run.

## Integration notes

- `SELECT 3.0 AS x FROM t` has output type FLOAT while its projected expression is `{kind: 'lit', value: 3}`. The loss matters beyond schema presentation. In `ORDER BY 3.0 * a` with an INT column `a`, the binder knows the multiplication is FLOAT, but the IR operands let an interpreter infer INT and potentially report an INT overflow. Likewise, `SUM(3.0)` and `SUM(3)` have indistinguishable argument IR. Adding a type to `lit` would preserve this distinction for evaluators, planners and explanations. The shared IR decision belongs to the coordinator.
- Mixed DISTINCT and ORDER BY uses keys expressible over the selected values. For example, `SELECT DISTINCT a + 1 AS x FROM t ORDER BY (a + 1) * 2` is supported. `SELECT DISTINCT a FROM t ORDER BY b` has no specified ordering when duplicate values of `a` came from different values of `b`; it requires a defined representative-row rule. The binder reports the dependency at the sort expression.
- Visible bare NULL and untyped MIN/MAX arguments use the STRING fallback. For `SUM(NULL)`, the binder emits a numeric NULL argument so the validator and enclosing arithmetic agree on INT. AVG is FLOAT.
- Queries without FROM would require an input-independent one-row relation in this IR. Physical-plan printing, evaluation, optimization, and the workbench view belong to their named later lanes.

## Acceptance

The scoped Prettier check and TypeScript build passed. The repository-wide formatter reported existing warnings in `src/framework/core/data.ts`, `src/framework/ir/store.ts` and `src/typed/candela-render.ts`, matching Q0's record.

The CPU suites exclude the GPU files by filename. The final handoff records the suite totals and the output of the read-only IRWB-039 baseline check on the completed commit. The site-build condition does not apply.
