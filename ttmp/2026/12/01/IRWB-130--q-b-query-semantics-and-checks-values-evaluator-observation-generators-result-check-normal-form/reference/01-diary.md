---
Title: Diary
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
Summary: ""
LastUpdated: 2026-12-01T06:17:06.392213242-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: orientation, probes, ticket, design note

I read the brief, the Q1 intern guide (sections 1-2, 3.3, 3.4, 3.5's normal form, 3.7, 4, 5), the coordinator's
diary step 2 (decisions D1-D10; D2 three-valued NULL, D3 `within` for arrival-order float sums, D4 total `ORDER BY`),
Q0's report, `src/query/model.ts` and `ir.ts`, and the framework pieces the checks are built from
(`contracts/differential.ts`, `check/evidence.ts`, `check/application.ts`, `relation.ts`, the barrel). Then I wrote
the design note before any code.

### Prompt Context
The task (the brief's "Your task" section, quoted once): "lane Q-B, semantics and checks (Q1 guide sections 3.3,
3.4, 3.7 and section 4.1 "Q-B"; decisions D2, D3, D4) ... Create `src/query/values.ts` (three-valued logic,
comparison, ordering with NULLs first ascending, `exactSum`), `evaluate.ts` (the definitional interpreter of the
logical IR over in-memory tables, `QueryError`), `observe.ts` (outcomes, canonical rows, the bag or list observation
`query.result`, `sameOutcomes` with 3.4's float-aggregate pairing), `generate.ts` (random and exhaustive-small
databases respecting keys and nullability, reproducible by seed), `contract.ts` (`resultInvariant`, `resultAgrees` as
a `differentialCheck` comparing observations, the per-query `byParts` wrapper, `resultKept`), `normal-form.ts`
(`skeleton`, `spjNormalForm`; a normal-form comparison answers `holds/proved` or `unknown`, never `fails`). Build test
plans by hand from `model.ts`; you do not need the parser ... Do not wait for Q-FW: `differentialCheck`'s `bind`
callback takes `{ origin, candidate }` structurally. Tests as 4.1 lists ..."

### What I did
- Checked the worktree: `git log --oneline -1` is `c34050e`, `src/query/model.ts` exists.
- `npm run build` (20 s; `node_modules` resolves from the main checkout's parent directory, no install needed).
- Before numbers: `node --test tests/framework/c0-laws.test.mjs` prints framework declarations 369, public barrel
  names 192; `src/query` is 322 lines (model 98, ir 224); `src/framework/index.ts` 304 lines; `tests/query` 3 tests pass.
- Ran the guide's probes 02, 03, 04 with their output into my ticket (`scripts/00-probe-*.out.txt`), not over the
  read-only originals. Probe 03 matches the guide (wrong pushdown 56/200 disagree, `fails/sampled`).
- Probe 01 (`scripts/01-language-probe.mjs`): sort is stable; `JSON.stringify(-0)` is `0`, `null` and `"NULL"`
  differ, `Infinity` prints `null` (so values must be finite); string `<` compares UTF-16 code units
  (`'￿' < '\u{10000}'` is false); `Map` treats -0 and 0 as one key; BigInt and DataView give a double's bits;
  `1e16 + 1 - 1e16` is 0 and `1e16 - 1e16 + 1` is 1.
- Created the ticket with docmgr; wrote `design-doc/01-q-b-design-note.md`.

### Why
The brief asks for the design note first. Several guide sketches cannot be implemented literally and needed a
decision: `Value` does not carry int-versus-float; the differential's `inconclusive` hook sees one outcome; the
normal form as sketched is unsound in two places (arithmetic errors under a split; pruning below `distinct`).

### What worked
The build and the probes ran without changes. The framework already exports everything the checks need
(`differential`, `differentialCheck`, `byParts`, `firstDecided`, `fingerprint`, `Artifact`, `Check`, `Evidence`).

### What didn't work
Nothing failed yet.

### What I learned
- The differential's `REUSE` cache keeps four baseline keys (`REUSE_MAX = 4`): per-query checks of a module with
  more than four queries will evict each other.
- `canonical()` (the IR's hash) normalizes `-0` to `0`, so a `-0` literal cannot survive in a plan; it can in data.

### What was tricky
- The guide's probe 03 "wrong side" pushdown cannot be expressed in Q0's IR: the validator rejects a predicate on
  columns its input does not produce. A wrong pushdown that is a valid plan is needed for the contract test; I chose
  pushing a selection below a `limit` (R6's excluded case).
- Under strict errors, R1's split changes which rows a conjunct is evaluated on, so the normal form must not prove
  splits of blocks with arithmetic.

### What warrants a second pair of eyes
The soundness of the normal form's two additions, and the within-pairing rule that computes `pairable` only on the
reference side.

### Code review instructions
Read `design-doc/01-q-b-design-note.md`; nothing else changed.

## Step 2: the six sources (values, evaluate, observe, generate, normal-form, contract)

I wrote the six files of `src/query/` in dependency order, type-checking after each, and committed them before any
test (`9024d0c`), after a smoke run of the guide's worked example printed `["Bergen",3,17]`, `["Tromsø",1,8]`.

### What I did
- `values.ts`: Kleene `and`/`or`/`not`, `compare` (NULL gives unknown), `order` (NULL first), `sameValue` (`===`:
  NULL = NULL, -0 = 0), `exactSum` (Shewchuk's partials with CPython `fsum`'s half-way correction), `BINARY64`.
- `evaluate.ts`: an interpreter with a static `shape` per node (column types; which columns carry a float bound) and
  a dynamic `run`. Bounds live in one `Map<Row, Bounds>` per evaluation; select, sort, limit and distinct keep row
  identity, project/join/aggregate create rows and set their bounds. `boundedColumns(q, catalog)` reads only the
  shape. The sort checks each adjacent pair when a key reads a bounded column (design note decision 6).
- `observe.ts`: `observe`, `observeQuery`/`observeAll` (dispatch on `artifact.kind`; only `query.logical` today),
  `sameOutcomes`. `Outcome` carries the query name (for witnesses), beyond the guide's sketch.
- `generate.ts`: `pools` (union-find over compared columns), `databases`, `exhaustiveDatabases`.
- `normal-form.ts`: `exprText`, `skeleton`, `spjNormalFormOf(query)`, `spjNormalForm` (byParts over query names),
  `QueryApplication` (the structural application type).
- `contract.ts`: `resultInvariant(options)` memoized by (query, mode, count, seed); `resultAgrees`;
  `resultAgreesByQuery`; `resultKept`.

### Why
The decisions are the design note's. One more was made while coding: the normal form needs a third soundness
condition, found when writing `skeleton`: an ordered query's list comes from a *stable* sort, so the input order of
rows tied on every key reaches the observation unless the keys name every output column. A join commutation below
such a sort changes the list. The skeleton therefore threads an `ordered` flag down (a `limit` always sets it, a
total `sort` clears it) and renders an order-sensitive block as its tree.

### What worked
`tsc` was clean at each file. The worked example evaluated correctly at the first run.

### What didn't work
- `npx tsc` first complained about nothing, but my first draft of the `sort` case declared a nested function after
  `return` inside the `case`, which lost the narrowing of `n`; I rewrote it as a `const` arrow before use.
- A first `exhaustiveDatabases` used `rows.splice(0, rows.length, ...next)`, which would spread up to 100,000 values
  as call arguments; replaced by reassignment before it ran.

### What I learned
`differentialCheck` needs a fixed invariant, so a per-query check must create one invariant per query name (memoized);
the query name cannot travel in the ports, which hold artifacts.

### What was tricky
Where the bounds of a float aggregate stop being a claim. A `HAVING` on it, arithmetic on it, a `DISTINCT` over it
are static losses (recorded while computing shapes); a sort is a dynamic one (decided per adjacent pair).

### What warrants a second pair of eyes
`evaluate.ts` `total()`: the AVG bound `(B_sum/n + 2u|A| + 2η)/(1 − u)` and the SUM bound
`sumBound(n, M, 0) + u|R|` (design note decision 5).

### Code review instructions
`src/query/*.ts` except `model.ts`, `ir.ts`; start with `values.ts`, then `evaluate.ts`.

## Step 3: tests, six files

### What I did
Wrote `tests/query/values.test.mjs`, `evaluate.test.mjs`, `observe.test.mjs`, `generate.test.mjs`,
`normal-form.test.mjs`, `contract.test.mjs` (commits after each pair). All 37 new tests passed at their first full run
after two fixture corrections below.

### What didn't work
- `normal-form.test.mjs`, first draft: the R2 variant's aggregate still read `n4`, which after the pushdown is the
  selection on `orders`, not the join. The plan was valid, so nothing failed loudly until I noticed it reading the
  fixture; fixed by giving `revenue(nodes, below)` the aggregate's input.
- An `observe.test.mjs` regex had an alternation that matched too much; replaced by
  `/row 1 .* is not within 1e-15 of 1.3/`.
- The exactSum test was checked for teeth: with `exactSum` replaced by a left-to-right `reduce` in a scratch copy, the
  random-sum test fails.

### What I learned
- Probe 03's "wrong side" pushdown is not a valid plan in Q0's IR; the wrong pushdown in `contract.test.mjs` is a
  selection moved below a `LIMIT` (valid, wrong: the two largest orders, then those from day 3, is not the two
  largest orders from day 3). It is refused by the differential after the normal form answers `unknown`.
- Every pair the normal form proves in `normal-form.test.mjs` is also run through `resultAgrees`, which agrees.

### What warrants a second pair of eyes
The three soundness tests in `normal-form.test.mjs` each show the database on which ignoring the condition would
"prove" two plans that observe differently: an overflow on a row the split filters first; two Bergen customers under a
`distinct` over pruned columns; two orders tied on `o.day` whose order a join commutation swaps.

### Code review instructions
`node --test tests/query/*.test.mjs` (after `npm run build`).

## Step 4: measurement: the reuse cache and the cost of the checks (script 02)

### What I did
`scripts/02-reuse-and-cost.mjs` runs each check twice on the same application for modules of 3 and 6 queries and
reads `differentialStats` (imported from `dist/framework/contracts/differential.js`, which a ticket script may do).

### What worked / what I learned
- 3 queries: `resultAgreesByQuery` 62 ms then 1.5 ms (the second run replays all 300 verdicts).
- 6 queries: 67 ms then 41 ms: **nothing is replayed** (600 baseline and 600 subject runs again). Six per-query
  baseline keys exceed `REUSE_MAX = 4` and evict each other in a round. `resultAgrees` (one key for the module)
  replays at either size.
- `resultKept` on an unchanged module runs no differential at all (the normal form proves every query): 1-4 ms.
So the per-query check gives per-query evidence and counts, but loses the framework's verdict memo above four
queries. A finding for the framework: the cache bound should be per check or sized by the caller.

### What warrants a second pair of eyes
Whether `resultKept` should stay per query given this; I kept it, since the normal form decides most applications
and the differential runs only for the changed query.

## Step 5: acceptance runs, the third soundness condition in the design note, the report

### What I did
- `npm run check` clean; `npx prettier --check src/query/*.ts` clean.
- `node --test tests/query/*.test.mjs tests/framework/public-api.test.mjs tests/framework/c0-laws.test.mjs`: all
  pass; c0-laws prints framework declarations 369 and public barrel names 192 (unchanged).
- The CPU suites, 133 files (`tests/{typed,framework,workbench,stdlib,labs,query,tensor}`, no `*-gpu`): 919 tests,
  916 pass, 0 fail, 3 skipped, 3 min 15 s (`scripts/03-suites.out.txt`).
- `npm run build` then the baselines check: `no differences` in 65 s (`scripts/04-baselines.out.txt`).
- Added the third soundness condition (order-sensitive blocks) to the design note, and wrote `reference/02-report.md`.

### What didn't work
My first suites command passed a zsh variable holding 133 paths as one argument (`Could not find 'tests/...`: zsh
does not split unquoted parameters). Rerun through `xargs node --test < files.txt`.

### What I learned
The suites take about 3 minutes on this machine with five other agents running.

### What warrants a second pair of eyes
The report's findings 2-4 propose framework and Q0 changes; none is made here.

### Code review instructions
`reference/02-report.md`, then the design note, then `src/query/` and `tests/query/`.
