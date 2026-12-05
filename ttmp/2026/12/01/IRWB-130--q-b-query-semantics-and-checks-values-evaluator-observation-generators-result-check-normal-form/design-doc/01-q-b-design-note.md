---
Title: Q-B design note
Ticket: IRWB-130
Status: active
Topics:
    - compiler
    - ir
    - query
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/values.ts
      Note: three-valued logic, comparison, order, sameValue, exactSum, BINARY64
    - Path: repo://src/query/evaluate.ts
      Note: the definitional interpreter, QueryError, bounds of float aggregates
    - Path: repo://src/query/observe.ts
      Note: Outcome, canonical rows, observe, observeAll, sameOutcomes
    - Path: repo://src/query/generate.ts
      Note: pools, random and exhaustive-small databases
    - Path: repo://src/query/contract.ts
      Note: resultInvariant, resultAgrees, resultAgreesByQuery, resultKept
    - Path: repo://src/query/normal-form.ts
      Note: skeleton, spjNormalForm
ExternalSources: []
Summary: 'Lane Q-B (IRWB-130): the design of the query semantics and checks before code: input domain, decisions with their simplest alternatives, what is left out.'
LastUpdated: 2026-12-01T06:17:10.03728429-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-B design note

Lane Q-B of Q1 (IRWB-123's guide, sections 3.3, 3.4, 3.7, 4.1; decisions D2 three-valued NULL, D3 `within` for
arrival-order float sums, D4 total `ORDER BY`). Six new files in `src/query/` and six test files in `tests/query/`.
The types evaluated are Q0's `model.ts` and `ir.ts`, unchanged.

## Supported input domain

- A **logical module** accepted by `LogicalIR`'s validator (Q0). Plans are trees; every column read is produced.
- A **database** gives, for every table of the catalog, rows in column order; each value matches its column's
  type (an `INT` a safe integer, a `FLOAT` a finite binary64 number, a `STRING`, a `BOOL`), `NULL` only in a nullable
  column, and a declared key is unique and not null. The generator produces only such databases.
- The binder's conventions (guide 3.1): a `sort` carries the tie-breaking keys already; a `limit` sits on a `sort`.
- `exactSum` is specified for finite inputs whose absolute values sum to at most `Number.MAX_VALUE` (no partial sum
  of Shewchuk's algorithm can overflow then). The evaluator calls it only on such inputs or reports `overflow`.

Nothing is specified outside this domain.

## Semantics (values.ts, evaluate.ts)

As guide 3.3, with these decisions:

1. **Static types inside the evaluator.** A `Value` does not say whether `3` is an `INT` or a `FLOAT` (Q0's report).
   Integer overflow ("an `INT` result outside the safe-integer range raises `QueryError('overflow')`") needs the
   static type, so the evaluator computes each node's column types first (scan types from the catalog, the rules of
   Q0's validator for expressions and aggregates). *Simplest alternative:* decide by the runtime value
   (`Number.isSafeInteger`); it is wrong for a `FLOAT` 2^52 × 4, which is a valid float but would be reported as an
   integer overflow. *Cost:* about 40 lines that repeat part of Q0's validator, which does not export its typing;
   reported as a change Q0's `ir.ts` could make (export the column types).
2. **Float arithmetic that leaves the finite range raises `overflow` too.** Then every value is finite, the
   canonical encoding needs no special numbers, and NaN never arises (there is no division). *Alternative:* IEEE
   infinities and NaN as values; that needs an order and an equality for NaN, which SQL does not define.
3. **Errors are strict.** An operator evaluates its expressions on every row it is defined on (a join's condition
   on every pair, every argument of `AND`), so an error does not depend on evaluation order. *Alternative:*
   short-circuit `AND`/`OR`; then reordering conjuncts would change the outcome. Consequence for Q-E1: an executor
   that evaluates a condition on fewer rows (a hash join's residual only on key matches) can disagree on a database
   where the skipped rows overflow; the generated pools make such databases rare, and the differential reports
   them. Recorded in the report as a note for Q-E1.
4. **Aggregates.** `COUNT(*)` counts rows, `COUNT(e)` non-null values, `SUM`/`MIN`/`MAX`/`AVG` ignore NULL and give
   NULL on no value, `DISTINCT` deduplicates under `sameValue` first; an empty input with no grouping columns gives
   one row. `SUM` is `exactSum` for both types (an `INT` sum is exact when its exact value is safe, so overflow is
   decided on the exact sum, independent of order); `AVG` is `exactSum / count` rounded once.
5. **Bounds for float sums (D3).** For a `FLOAT` `SUM` over `n` non-null values with exact sum `S`, reference
   `R = fl(S)` and magnitude `M = Σ|x_i|`, every summation order gives `Ŝ` with
   `|Ŝ − S| ≤ γ_{n−1} M` (Higham eq. 4.4; `sumBound` in `stdlib/num/error-bound.ts` with errors 0), and
   `|R − S| ≤ u|R|` (round to nearest), so `|Ŝ − R| ≤ B_sum = sumBound(n, M, 0) + u|R|`. For `AVG`, reference
   `A = fl(R/n)`, candidate `Â = fl(Ŝ/n)`: `|Â − A| ≤ (B_sum/n + 2u|A| + 2η)/(1 − u)` (two roundings of a quotient,
   one relative to the candidate's value, solved for the difference). A bound of `Infinity` (a possible overflow)
   is no claim. The bounds themselves are computed in binary64; their own rounding (a few `u` relative to the
   bound) is not accounted for, as in Tix's `running` rule.
6. **Where a bound stops being a claim.** A bounded column read by anything but a plain column reference above its
   aggregate (a `HAVING` predicate, an arithmetic output expression, a `DISTINCT`, another aggregate) makes the
   comparison of that query undecidable by bounds: the evaluator marks the query's claim lost and the case is
   inconclusive (`unknown`, never `holds`). A sort key that reads a bounded column is checked per adjacent pair of
   the sorted result: a pair is decided by an exact key, or by a bounded column whose two values differ by more than
   the sum of their bounds; otherwise the claim is lost. *Simplest alternative:* every query with a float aggregate
   and an `ORDER BY` inconclusive; with D4's tie-breaking keys (every output column) that is every ordered query with
   a float sum, a large hole for ten lines saved.

## Observation (observe.ts)

`Outcome` is guide 3.3's: `{ kind: 'rows', ordered, rows: canonical texts, floats? }` or `{ kind: 'error', code }`.
A row's canonical text is `JSON.stringify` of its output values in output order (probe 01: `-0` prints as `0`,
`null` and `"NULL"` differ; values are finite by decision 2). Unordered: texts sorted; ordered: kept.

Under `within`, the observation splits each row: `rows` holds the text of the exactly compared columns, `floats`
the values of the bounded columns (and, on the reference side only, their bounds and `pairable`). Pairing (guide
3.4) then needs no search: unordered rows are sorted by their exact text, so when those texts are unique the
reference and the candidate pair by index; ordered rows pair by position. `pairable` is false when the claim was
lost (decision 6), a bound is infinite, or an unordered result repeats an exact text. **Only the reference side
computes `pairable`**, so the differential's per-outcome `inconclusive` hook depends on the reference alone: a wrong
candidate that duplicates rows cannot hide as inconclusive, `compare` refutes it on its exact texts first.
*Alternative:* `pairable` on both sides, as the guide sketches; it lets a candidate make its own case inconclusive.

`sameOutcomes(a, b)` compares query by query: equal kinds; equal error codes; equal row texts; then each bounded
value within its bound (both NULL, or `|b − a| ≤ bound`).

`observeAll(artifact, db, approx?)` dispatches on the artifact's IR kind: `query.logical` evaluates. Q-E1 adds the
`query.physical` branch (one line) beside its executor; another kind throws.

## Generators (generate.ts)

Guide 3.7, as written: pools per `table.column` from the base values of the type (`INT` {0, 1, 2}; `FLOAT`
{0, −0, 0.1, 1, 1e16, −1e16}, which make summation order matter, probe 01; `STRING` {'a', 'b'}; `BOOL`), the
constants the module compares the column with (±1 for numbers), and one shared pool for columns compared with each
other (union-find over column pairs). NULL with probability 0.2 in a nullable column. Up to 6 rows per table; case 0
has every table empty and case 1 one row per table. Keys: a duplicate key draw is redrawn up to 8 times and the row
dropped after that (so a table may have fewer rows, never a duplicate key). Exhaustive: every database of at most one row per table over a smaller pool (base {0, 1} for
`INT` and `FLOAT`, {'a'}, both booleans, the constants, NULL when nullable), refused above a limit (default
100,000 databases). All randomness comes from the differential's `random` (mulberry32), so a seed reproduces.

The numbers 0.2 and 6 are the guide's. A key column's pool is extended to at least `2 × maxRows` values (not for
`BOOL`), so the last of 6 rows redraws a duplicate with probability at most 5/12 and all 8 redraws fail with
probability (5/12)^8 < 0.001; when it happens the table has one row fewer, which is still a valid database. These
are test-generation parameters, not correctness thresholds.

## Checks (contract.ts, normal-form.ts)

- `resultInvariant(options?)`: the differential (guide 3.7) for one query or all, in `exact` or `within` mode,
  memoized by (query, mode). Baseline: the origin, a logical module; cases and the origin's outcomes cached by the
  origin's revision (`baselineKey`, `caseInputsKey`), a verdict memo keyed by the candidate query's fingerprint
  (`subjectKey`). Count 100, seed 1 (the guide's; probe 03 refuted its wrong pushdown at 56 of 200).
- `resultAgrees`: `differentialCheck` of the all-queries invariant, mode from the application's relation kind; its
  `bind` takes `{ origin, candidate }` structurally (Q-FW exports `Application` later).
- `resultAgreesByQuery`: `byParts('query.result', queries, perQuery, 'query')`, one differential per query.
- `spjNormalForm`: holds/proved when every query's skeleton is equal before and after (and the tables' columns and
  keys are equal); `unknown` otherwise; never `fails`. Per query: `spjNormalFormOf(query)`.
- `resultKept = byParts('query.result', queries, firstDecided(normal form of the query, differential of the query))`.
  *The guide's* `firstDecided(spjNormalForm, resultAgrees)` at module level is the simplest alternative; it falls
  short when a step changes one query of ten: one skeleton differs, and the differential then runs on all ten and
  reports one tally. Per query, the unchanged queries are proved by the normal form and only the changed one is
  sampled, with counts in unit `query`. Both are built from the same two per-query checks.

**The normal form** (guide 3.5): a maximal block of `scan`, `select` and `join` nodes is rendered as its sorted
multiset of leaves (a scan as `table AS alias`, a non-SPJ subtree by its own skeleton) and its sorted, deduplicated
set of conjuncts (`AND` flattened, `TRUE` dropped, `=`/`<>` arguments ordered, `>`/`>=` mirrored to `<`/`<=`, `OR`
arguments and `+`/`*` operands ordered). Other nodes render with their attributes, without node ids. Three additions
to the guide, all for soundness (the third found while coding, diary step 2):

1. **Arithmetic in a block disables its normalization.** By decision 3 an arithmetic conjunct can raise `overflow`,
   and R1's split evaluates the outer conjunct on fewer rows than the conjunction did, so two plans with equal
   normal forms can differ in their error outcome. A block whose conjuncts contain `arith` is rendered as its tree
   (operators and predicates, no ids), which matches only when the plans are the same. The differential decides
   the rest.
2. **A `distinct` renders the column set of its input.** Scan column lists are left out of block forms (so R8's
   pruning is proved), which is sound for every operator that reads only named columns; `distinct` reads all of
   them, so pruning beneath it changes its result and must change the skeleton.
3. **A block whose row order reaches the observation is rendered as its tree.** An ordered query's list comes from a
   stable sort, which keeps the input order of rows tied on every key; unless the keys name every output column
   (then tied rows are indistinguishable), commuting a join below changes the list. A `limit` always depends on its
   input's order. The skeleton threads an `ordered` flag down from the root.

*Alternative:* the guide's form without these; a split of `σ_{a*b > 0 AND c = 1}` would be proved although it changes
the outcome on a database where `a*b` overflows on a row with `c ≠ 1`, and pruning below a `distinct` would be
proved although it changes multiplicities. The test suite carries both counterexamples.

## Framework use and gaps

Every check is a framework concept: `differential`/`differentialCheck` with the reuse keys, `byParts`,
`firstDecided`, `Evidence` with premises. No framework file changes; no barrel name is needed (all used names are
exported already; `within` is built structurally in tests until Q-FW exports it). Machinery built in the domain that
belongs below it, to report:

- `exactSum` (Shewchuk) and a `BINARY64` `FloatFormat` are domain-independent numerics; they belong in
  `src/stdlib/num/` beside `sumBound` and `BINARY32` (second user: a binary64 reference for Tix sums). The brief
  puts them in `values.ts`; the report proposes the move.
- The differential's `inconclusive` sees one outcome at a time; the reference-only `pairable` is the workaround
  (Tix's `meaningGate` uses a `WeakMap` for the same reason).
- `REUSE_MAX = 4` in `contracts/differential.ts`: per-query checks of a module with more than four queries evict
  each other's cached cases and verdicts (a measurement in the report).

## Tests

`values` (truth tables of and/or/not and of every comparison with NULL; order with NULLs first; `sameValue`;
`exactSum` against an exact rational sum of random binary64 values as BigInt multiples of 2^-1074, checking the
defining property of correct rounding, ties to even), `evaluate` (hand-computed results; section 2.3's database and
query giving `[(Bergen, 3, 17), (Tromsø, 1, 8)]`; overflow; aggregates over empty input; NULL groups), `observe`
(canonical texts, bag and list, error outcomes, within pairing and its inconclusive cases), `generate` (keys
respected, NULL only in nullable columns, reproducible by seed, the pools, exhaustive counts), `contract` (a correct
pushdown accepted and proved; a wrong pushdown, below a `limit`, refused with a witness; within mode), `normal-form`
(equal and unequal skeletons; `unknown`, never `fails`; the two soundness additions).

## Later

- A refinement relation for `ORDER BY` ties and `LIMIT` (finding 18; D4 makes ordering total).
- Float aggregates read by `HAVING`, arithmetic or `DISTINCT` decided by interval reasoning instead of `unknown`.
- `exactSum` and `BINARY64` moved to `stdlib/num` (needs a stdlib lane).
- The `query.physical` branch of `observeAll` (Q-E1).
- `fails/proved` and `holds/proved` from the differential on exact comparison and exhaustive case lists (Q-FW's
  opt-in fields, finding 7).
