---
Title: SQL front end
Ticket: IRWB-129
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:39.422509998-05:00
WhatFor: ""
WhenToUse: ""
---

# SQL front end

## Supported source

A file contains CREATE TABLE declarations, optional STATS, and named QUERY … AS SELECT statements with FROM inputs. Q1 §3.1 fixes the scalar types, SELECT and DISTINCT, table aliases, inner joins and products, filters, grouping columns and aggregates, HAVING, ordering and LIMIT. Keywords and unquoted identifiers are case-insensitive. Identifiers are ASCII letters or underscores followed by letters, digits or underscores. Single-quoted strings use SQL's doubled apostrophe. Numeric tokens support decimal and exponent spelling. Statement syntax, name and type errors report a 1-based line and column at the offending input.

## Front end

- `parseQuery(source)` returns a positioned syntax tree. A recursive-descent parser handles statements and precedence levels. A flat expression parser would need separate logic to recover precedence and an external grammar generator would introduce a dependency for one grammar.
- `bindQuery(parsed)` builds the catalog and emits `LogicalModule`. A scope maps each FROM alias to its columns; ON only sees its inputs. Bind expressions with a scalar type and nullability, checking GROUP BY outside aggregate arguments. A separate type pass would need the same scope and resolved references. Bare NULL is contextual, with STRING as the visible fallback; a numeric aggregate with a bare NULL receives a numeric null expression so Q0's validator infers the same result type.
- Append operators in evaluation order for post-order ids. Keep plain column ids; use the producer's `node.name` for computed ids. Introduce a projection for computed outputs or DISTINCT. Moving every query through an unconditional projection would require additional columns for ordinary ORDER BY and change the worked tree. Without DISTINCT, pass through every produced input column if a projection is needed before ORDER BY. With DISTINCT, project visible values only and express order keys over those values, since otherwise a duplicate output could have several sort positions. Append every output column ascending as prescribed by D4.
- A missing statistics entry assumes no known duplicates and no known NULLs. Use one row as the unit-sized starting cardinality and use its row estimate for missing NDVs, so missing information does not imply a selective equality predicate at unit size. Supply no numeric ranges without source evidence. A fixed larger prior would assert a scale absent from the source.
- `printLogicalQuery(query)` prints the algebra and every order key. Rendering from the adapter would still need domain-specific operator and expression labels, so this printer reads the logical model directly. Tests publish corpus trees as expected text and validate all plans through the existing logical adapter.

The binder constructs the origin. No edit transactions, analyses, rewrite schedules, strategy plans, or framework exports are needed before the origin exists.

## Later

- Physical-plan printing belongs with the physical IR.
- An explicit literal type requires a shared IR decision if evaluators or planners need the type of integral FLOAT literals inside an expression.
- Queries without table inputs would need a unit relation in the logical model. The remaining SQL features deferred by §3.1 require additional language and operator design.
