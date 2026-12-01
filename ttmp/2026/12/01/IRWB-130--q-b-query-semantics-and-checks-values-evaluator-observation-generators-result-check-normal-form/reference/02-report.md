---
Title: Report
Ticket: IRWB-130
Status: active
Topics:
    - compiler
    - ir
    - query
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Lane Q-B (IRWB-130) report: what was built, tests, numbers, acceptance results, findings against the framework and notes for later lanes.'
LastUpdated: 2026-12-01T06:17:14.335788823-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

Lane Q-B of Q1 (IRWB-123's guide 3.3, 3.4, 3.7, 4.1; decisions D2, D3, D4). Design note:
`design-doc/01-q-b-design-note.md`; diary: `reference/01-diary.md`.

## What was built

| File | Lines | What |
|---|---:|---|
| `src/query/values.ts` | 109 | Kleene `and`/`or`/`not`; `compare` (NULL gives unknown); `order` (NULL first); `sameValue`; `exactSum` (Shewchuk, with fsum's half-way correction); `BINARY64` |
| `src/query/evaluate.ts` | 378 | the definitional interpreter: `evaluate`, `evaluateBounded` (rows, bounds of FLOAT SUM/AVG, `claim`), `boundedColumns`, `QueryError`, `Row`, `Database` |
| `src/query/observe.ts` | 164 | `Outcome`, `observe` (canonical texts; bag sorted, list in order; the within split), `observeQuery`, `observeAll`, `sameOutcomes` |
| `src/query/generate.ts` | 227 | `pools` (base values, constants ±1, shared pools by union-find), `databases` (seeded; keys, NULL rate 0.2, 0..6 rows), `exhaustiveDatabases` |
| `src/query/normal-form.ts` | 202 | `exprText`, `skeleton`, `spjNormalFormOf(query)`, `spjNormalForm`, `QueryApplication` |
| `src/query/contract.ts` | 156 | `resultInvariant(options)`, `resultAgrees`, `resultAgreesByQuery`, `resultKept` |

No framework, stdlib or Q0 file changed; no barrel name added (every name used was already exported).

## Numbers

| | before | after |
|---|---:|---:|
| framework declarations (`c0-laws`) | 369 | 369 |
| public barrel names | 192 | 192 |
| `src/framework/index.ts` lines | 304 | 304 |
| `src/query` lines | 322 | 1,458 |
| `tests/query` tests | 3 | 40 |

## Tests added (37), what each checks

`values.test.mjs` (5): the truth tables of and/or/not as min/max/complement on false < unknown < true; every
comparison with NULL unknown, and on numbers, strings (code units), booleans, -0; `order` NULL first and
`sameValue`; `exactSum` on 2,000 random lists (wide exponents, subnormals, cancellations) checked for correct
rounding against the exact sum as a BigInt multiple of 2^-1074, and order independence (a naive sum fails this test);
cancellation, half-way ties across partials, the empty sum.

`evaluate.test.mjs` (11): the worked example `[(Bergen, 3, 17), (Tromsø, 1, 8)]`; join with a missing customer and
`NULL <> 'Oslo'`; the product size; GROUP BY with a NULL group and every aggregate skipping NULL; aggregates over
empty input (one row without grouping, none with); DISTINCT with NULL and -0, COUNT(DISTINCT); ORDER BY NULL
placement ascending and descending, LIMIT; probe 04's `σ_p ⊎ σ_¬p` losing unknown rows; overflow for INT arithmetic
and INT SUM but not for the same values as FLOAT, and an INT sum decided exactly; strict errors; a FLOAT SUM exact
under any row order with a bound that running sums in three orders satisfy; the claim lost under HAVING and an
undecided sort, kept under a decided one.

`observe.test.mjs` (5): canonical texts (bag order-free, list ordered, NULL against "NULL", -0, duplicates, a
non-finite value distinct from NULL); `sameOutcomes` on kinds, error codes, counts and texts with its reasons; within
pairing (values within and outside the bound, NULL against a number, a repeated candidate row refuted on texts); the
reference not pairable on repeated keys, an infinite or missing bound, a lost claim, and a list pairing by position;
`observeAll` on a module (an error outcome, the unknown-IR error, reference and candidate under within).

`generate.test.mjs` (4): reproducible by seed; every value fits its type, NULL only in nullable non-key columns,
keys unique (300 databases, single and composite keys), case 0 empty, case 1 one row, sizes up to 6; pools shared by
a join condition, constants ±1 on their column only, FLOAT pool with 1e16, -1e16, 0.1, -0, joins that match;
exhaustive enumeration complete (14 of 14), with NULL, refused above the limit.

`normal-form.test.mjs` (6): R1, R2, R3, R8 and R10 (with mirrored operands and a TRUE conjunct) give the worked
example's skeleton, `holds/proved` with the premise, and the differential agrees on each; association over three
tables; a changed constant and R4 answer `unknown` (counts in unit query), never `fails` over every pair of plans in
the file, across IRs and with changed tables `unknown`; the three soundness conditions, each with the database on
which ignoring it would prove plans that observe differently.

`contract.test.mjs` (6): the worked example's pushdown accepted through `transformation`/`runSync`, `holds/proved`
by the normal form under `resultKept` and `holds/sampled` 100/100 under `resultAgrees`, certificate relation
`exact('query.result', 'origin')`; a selection pushed below a LIMIT refused, normal form `unknown`, differential
`fails` with a witness database; per query: the unchanged query proved, the changed one (R4) sampled, counts in unit
query; the R7 mutant (`x = x` to TRUE on a nullable column) refused with a NULL-city witness; within: the same plan
holds, a doubled sum fails, a HAVING on the float sum is `unknown` (and `exact` on the same pair holds); memoization.

## Acceptance

- Tests: `node --test tests/query/*.test.mjs`: 40 pass (37 new, Q0's 3).
- Suites (`tests/typed`, `framework`, `workbench`, `stdlib`, `labs`, `query`, `tensor` without `*-gpu`), 133 files:
  919 tests, 916 pass, 0 fail, 3 skipped (`scripts/03-suites.out.txt`).
- Baselines (`02-baselines.mjs check` after `npm run build`): `no differences` (`scripts/04-baselines.out.txt`).
- `npm run check` clean; `prettier --check src/query/*.ts` clean. No framework, stdlib or workbench file changed, so
  the site build was not required.

## Findings against the framework (and machinery built in the domain)

1. **`exactSum` and `BINARY64` are domain-independent numerics built in the domain.** They belong in
   `src/stdlib/num/` beside `sumBound` and `BINARY32` (`error-bound.ts`); the second user is a binary64 reference
   for Tix's sums. The brief placed them in `values.ts`; a stdlib lane can move them unchanged.
2. **The differential's `inconclusive` sees one outcome.** Inconclusiveness of a `within` comparison depends on the
   reference; Q-B computes `pairable` on the reference side only (Tix's `meaningGate` uses a `WeakMap` for the same
   reason). A two-argument `inconclusive(baseline, subject)` would be the framework form.
3. **`REUSE_MAX = 4` defeats per-query checks of larger modules** (script 02): with 6 queries a second
   `resultAgreesByQuery` on the same application replays nothing (600 baseline and 600 subject runs again, 41 ms);
   with 3 it replays all 300 verdicts (1.5 ms). The bound should be sized per check or by the caller.
4. **Q0's `ir.ts` computes column types but does not export them**; `evaluate.ts` repeats that typing (about 40
   lines). Proposed change to Q0's file: export a `columnTypes(query, catalog)` and use it in both.
5. **The guide's normal form was unsound in three places** (design note, "Checks"): splits of blocks with
   arithmetic (strict overflow), pruning below a `distinct`, and blocks whose order reaches an ordered query through a
   sort that does not name every output column. All three are guarded and tested.

## Notes for later lanes

- **Q-E1:** `observeQuery` dispatches on `artifact.kind`; the executor adds the `query.physical` case (one call and
  the same `QueryError` catch). `resultInvariant`'s subject port is typed `LogicalIR`; widen it to the physical IR.
  Errors are strict in the definition: an executor that evaluates a condition on fewer rows (a hash join's residual
  only on key matches) can disagree on a database where the skipped rows overflow. INT SUM overflow is decided on the
  exact sum, so an executor must not raise on a partial sum. Under `within`, the executor's FLOAT SUM/AVG must be in
  arrival order over the non-null values (the bound assumes `n − 1` additions of those values).
- **Q-A:** the normal form proves reorderings below an ordered query's sort only when the sort's keys name every
  output column id as a plain column (guide 3.1's tie-breaking keys appended by the binder do this when the sort sits
  where the output columns are produced). Column ids must be unique in a plan.
- **Q-D:** `resultKept` is the obligation; R4, R5, R6 and R9 applications are decided by the differential.

## Left out

- `holds/proved` from exhaustive case lists and `fails/proved` from exact comparison (Q-FW's opt-in fields, finding 7).
- Interval reasoning that would keep a `within` claim under HAVING, arithmetic or DISTINCT on a float sum.
- A refinement relation for ties under LIMIT (finding 18; D4 makes ordering total).
- The bounds' own binary64 rounding is not accounted for (as in Tix's `running` rule).

## Brief

Nothing wrong in the brief. One sketch in the guide does not translate: probe 03's "wrong side" pushdown is not a
valid plan in Q0's IR (the validator rejects a predicate on columns its input does not produce), so the refused wrong
pushdown in `contract.test.mjs` is a selection moved below a LIMIT.
