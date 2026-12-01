---
Title: Diary
Ticket: IRWB-142
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Chronological diary of lane Q-G (IRWB-142).'
LastUpdated: 2026-12-01T12:00:00-05:00
WhatFor: ''
WhenToUse: ''
---

# Diary

## Step 1: reading, base measurements, the design note

I read the brief, the Q1 intern guide (sections 1–2, 3.4, 3.6, 3.7, 4, 5), the coordinator diary steps 7–10, the
reports of IRWB-138, IRWB-140 and IRWB-141, and the census, then the code the four items touch: `src/query/index.ts`,
`lower.ts`, `strategy/chain.ts` (terms, `bind`, `choose`, `runChain`), `passes/transformation.ts` (how a relation is
declared and claimed), `relation.ts`, `measure/cost.ts`, `strategy/choose.ts`, `gpuTime`, the plan view.

### Prompt Context
**User prompt (verbatim):** "Your full brief is the file ttmp/2026/11/27/IRWB-039--…/various/prompts/r7-qg/claude/IRWB-142.md inside that worktree. Read it completely and follow it; your ticket ID is IRWB-142." The brief's task: lane Q-G, Q1's completion: (1) the lowering as a plain `bind`; (2) a strategy per query (census D6); (3) provenance for the work cost; (4) a measured-time cost; a design note committed before code.
**Assistant interpretation:** four items, two of them framework additions in `chain.ts`/`passes/` with framework tests, all opt-in so the baselines stay `no differences`.
**Inferred user intent:** finish Q1 so that its choices are per query, its lowering is an ordinary decided parameter, and its costs say what they were measured on.

### What I did
- Built at the base (`npm run build`, ok) and ran the baselines: `no differences` (`scripts/00-baselines-at-start.out.txt`, 56 s).
- `node --test tests/framework/c0-laws.test.mjs`: declarations 397, barrel 204; `src/query/*.ts` 6,169 lines (`scripts/00-numbers-at-start.out.txt`).
- Ran the guide's probes 01–05 (`scripts/00-guide-probe-*.out.txt`). Probe 02 exits 1 at its deliberately invalid relation (`Pass probe.reverse must declare its relation`): the merged framework refuses it, as IRWB-141 also found.
- Wrote `design-doc/01-design-note.md`.

### Why
The brief requires the design note before code; items 1 and 2 need a decision between a framework addition and a domain-only form.

### What worked
Everything ran at the base. The reading settled the two framework questions:
- item 1 needs the step's relation resolved per application (the relation depends on the decided choice *and* on the input's column types, so a function of the parameter alone is not enough: `claims({ before, params })`);
- item 2's certificate needs a product of certificates whichever way the runs are organized, so the term (`eachPart`) costs one more branch in `runChain`.

### What didn't work
`node …/02-relations.mjs` exits 1 with `Error: Pass probe.reverse must declare its relation` (expected; see above).

### What I learned
- `step()` computes a step's relation when the term is built (`t.claimed`); `runChain` reads `step.relation` only after the decider ran, so resolving it there is a local change.
- Exact costs are additive over queries for both `estimate` and `work`, so the per-query choice cannot be worse per query than the module-level one under them; under `time` it can (noise).
- The sample database's pools come from the module's queries, so a single-query module would generate a different database: the work cost must use the whole module's.

### What was tricky
Where the relation of the lowering comes from: `modeFor` needs the logical module's column types, not only the choice.

### What warrants a second pair of eyes
The refinement rule (`exact` refines `within(b)` on the same observation) and the product rule (`within(b)` if any part is `within(b)`).

### Code review instructions
Read `design-doc/01-design-note.md`.

## Step 2: item 1, `claims` in the framework and `query.lower` as one transformation

Added `claims({ before, params })` to transformation specs, `refines` to `relation.ts`, and per-application
resolution of a step's relation in `runChain`. `query.lower` is now one transformation (version 2) whose parameter
is the `PhysicalChoice`; the three planners are deciders; every lowering is `bind(planner, lower)`.

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** item 1, option (a) of the design note.
**Inferred user intent:** the lowering is an ordinary decided parameter; the relation follows the decision.

### What I did
- `src/framework/relation.ts`: `refines(r, s)`; `productRelation(parts)` (for item 2).
- `src/framework/passes/transformation.ts`: `ClaimContext`, `claims?` on both specs, `claimOf(t, before, params)` (refinement checked, a fault otherwise), `prepareApplication` claims and spells per application when `t.claims` is declared (else exactly as before).
- `src/framework/strategy/chain.ts`: `StepTerm.claims`, set by `step()` when the transformation declares `claims` and the step gives no relation; `runChain` resolves it on `current` and the step's actual params (fixed, decided, or the run's) before preparing.
- `src/query/lower.ts`: `lower` (one transformation; `relation` = `within(query.result, query.sum-running/binary64)`, `claims` = `exact(query.result, origin)` unless a FLOAT `hashagg` is chosen), `physicalPlanners.{naive,rule,cost}` (deciders; `cost` with `needs: { cardinality }`, moved from `index.ts`), `lowerStep(planner) = bind(planner, lower)`; `materialize(m, choice, outputId)` reports `{ choice }`.
- `scripts/01-certificates.mjs`: the module-level certificate per schema (estimate, and work at rows/200) recorded at the base, compared after: **8/8 identical** (physical revision, relation, evidence parts, chosen strategy, totals) — `scripts/01-certificates-compare-item1.out.txt`.

### Why
The relation depends on the decided choice and on the input's column types; the static claim must stay readable without an application.

### What worked
The module-level optimizer reproduces the base byte for byte (physical revisions identical).

### What didn't work
- `assert.deepEqual(report, { choice: fixedPlanners.rule(m) })` failed although the printed values were equal: the decided value is made immutable and the planners build null-prototype records; compared through `JSON` instead.

### What I learned
`step()`'s default relation is the only place a parameterless claim is read; everything else reads `step.relation` after the decision, so the resolution is local.

### What was tricky
An invalid choice must not crash `claims` (it runs before `eligible`): `claims` returns the declared (weakest) relation when `invalid(...)` reports a problem, and `eligible` refuses.

### What warrants a second pair of eyes
`prepareApplication`: `claim = t.claims ? (phase.claimed ?? claimOf(...)) : (phase.claimed ?? t.claimed)`; the spelling is derived from the claim only when `t.claims` is declared, so Typed and Tix are untouched.

### Code review instructions
`git diff e813a23 -- src/framework/passes/transformation.ts src/framework/relation.ts`, the `claims` hunks of `chain.ts`, and `src/query/lower.ts`.

## Step 3: item 2, `eachPart` in the framework; Q1 per query; tests updated and added

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** item 2 with the framework combinator of the design note.
**Inferred user intent:** each query gets its cheapest strategy, with its own certificate and record.

### What I did
- `chain.ts`: `Part`, `Parts`, `PartsTerm`, `eachPart(parts, term)`, `runParts` (split, run each part in its own branch with the origin's part, refuse at the first refusing part, assemble, one step report with `parts`, product relation, `by-part` evidence with counts and the product premise, union correspondence via `makeCorrespondence`, choices labelled `part`); `ChoiceRecord.part`, `StepReport.parts`. Fused mode and a store are refused with errors.
- `src/framework/index.ts`: `eachPart`, `type Parts`.
- `src/query/index.ts`: `queryParts` (one-query modules with the whole catalog, ids `<id>/<query>`; assembled as `<id>.physical`), `optimizer(cost, choice)` = rewrites then `eachPart(queryParts, strategy)` (or the strategy alone for `choice: 'module'`), the strategy a plain list of three alternatives (no proposer); `explain` prints a "Per query" section.
- `tests/framework/c9-claims-parts.test.mjs` (5 tests, new).
- Updated tests (assertions whose subject changed by design): `lower.test.mjs` (planner names → `decided.by`; "a stale claimed relation is ineligible" → the claim follows the choice, and an explicit `exact` over-claim is `rejected` by the obligation), `execute.test.mjs` and `reorder.test.mjs` (the new `lower` API), `planner.test.mjs` (`materialize` signature), `corpus.test.mjs` (per-query records; W3's test now checks the module-level certificate against the same recorded relation and strengths, and the per-query one against the rewrites plus `query.per-query`).
- Baselines after the framework change: `no differences` (`scripts/03-baselines-after-framework.out.txt`); framework suite 355/0.

### Why
See the design note: the product of certificates is needed either way; the term keeps the optimizer one term.

### What worked
Query suite, `c7-choose`, `c8-choose-followups`, `public-api`, `c0-laws`, workbench `query`: 182/0 before the new framework test; the framework suite 355/0 with it. Declarations 405 (+8), barrel 206 (+2).

### What didn't work
- First framework test run: `IRError: Adapter resolve disagrees with enumeration for cell/a` (my toy adapter's `resolve` returned other attributes than `entities`).
- `transformation({ ...add, … })` re-declared a frozen transformation whose `relation` is the spelling (`'tolerance'`), giving `within('c9.cells', 'declared by the step check')`; variants now spread the spec.
- Refusal counts: I expected the parts in insertion order (a, x, c); an artifact's value is canonical (sorted keys), so x ran last: holds 2, unknown 1.
- Prettier reformatted `tests/query/planner.test.mjs`, which was not formatted at the base; reverted and re-applied my two-line change by hand.

### What I learned
`makeCorrespondence` fills `retained`/`removed`/`inserted` and validates, which made the union of the parts' correspondences short.

### What was tricky
The work cost must use the whole module's sample database (pools come from the module's queries); it closes over it.

### What warrants a second pair of eyes
`runParts`'s branch handling (sub-branches adopted into one, committed or adopted by the enclosing branch on success, rolled back on refusal), copied from `runChoice`'s pattern.

### Code review instructions
`src/framework/strategy/chain.ts` (`runParts`, the `parts` branch of `runChain`), `tests/framework/c9-claims-parts.test.mjs`; run `node --test tests/framework/c9-claims-parts.test.mjs tests/query/corpus.test.mjs`.

## Step 4: items 3 and 4, the CLI and the plan view (commit cac1bd6)

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** work provenance, a sampled time cost with an async entry, and the per-query data shown everywhere.
**Inferred user intent:** a `ChoiceRecord` says what it measured on; the same `choose` serves an estimate, counted work and measured time.

### What I did
- `src/query/index.ts`: `sample(origin)` (the database plus its provenance), `workCost` with `provenance`, `timeCost` (`sampledCost`, one execution of every query per sample, no warm-up), `optimizeQueryAsync`; `optimizeQuery` refuses `time`.
- `tools/query.mjs`: `--cost time`, `--choice`, the async entry, the device from `os.cpus()`.
- `src/workbench/plan.ts` `certificateData(...).parts`; `site-src/views.js` "Per part" table and part-labelled choice headings.
- Tests: `tests/query/per-query.test.mjs` (11), one workbench test, provenance assertions in `corpus.test.mjs`.

### Why
See the design note, items 3 and 4.

### What worked
`node tools/query.mjs small.sql --cost time` printed per-query medians. The 11 new tests passed on the first run.

### What didn't work
My first suite loop under zsh passed `$files` as one argument (`Could not find 'tests/query/bind.test.mjs\ntests/…'`). I reran it under `bash -c`.

### What I learned
When two alternatives produce the same plan (the same content hash), they share one observation in the session, so `optimizer` and `syntactic` often tie exactly.

### What was tricky
The time cost's challenger is the lowest median among the non-incumbents. When `syntactic` ties `optimizer`, the comparison is a tie (`fails`), which is the correct answer.

### What warrants a second pair of eyes
Whether timing one execution per sample, with no warm-up, is the right protocol (see the measurements in step 5).

### Code review instructions
`src/query/index.ts` (`sample`, `workCost`, `timeCost`, `optimizeQueryAsync`), `tests/query/per-query.test.mjs`.

## Step 5: measurements, the browser check, acceptance, the report

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** report per-query against module-level choices under every cost, then the acceptance.
**Inferred user intent:** evidence that per-query choice matters and that the time cost decides where it should.

### What I did
- `scripts/05-per-query-vs-module.mjs`: four schemas at IRWB-138's scales, under the estimate, work and time. Per query and per module: the choices, each cost of the chosen plans, the totals, and the time comparisons' verdicts.
- `scripts/06-time-repeat.mjs`: five time runs on star and uni.
- Browser: `node tools/serve-site.mjs dist/site 8791` (PID 2312105, killed after the check). Playwright on `#project-query-star`: the Plan tab shows "Per part" with ten rows and "query.strategy · <query>" headings (`various/09-plan-view-star.png`). Playwright's page snapshot went to the main checkout's existing `.playwright-mcp/` directory, which is outside this worktree.
- Suites, baselines, numbers (`scripts/07-…`, `08-…`); `reference/02-report.md`.

### Why
The brief asks for these numbers and verdicts.

### What worked
- **Work on star:** the module choice is `syntactic` (62,011); per query, 5 `optimizer` and 5 `syntactic` give 59,392.
- **Time on star** agrees with work on all ten queries, each decided at look 1 or 2. The module-level time comparison is `unknown` at three looks.
- **uni.department_load:** work picks `naive`; time keeps `optimizer`.
- Five repeated time runs gave identical choices.
- Baselines `no differences`; every suite passes.

### What didn't work
Nothing new.

### What I learned
Per-query choice also helps the measured cost. A module-level sum mixes queries that go opposite ways and does not separate; the per-query comparisons do.

### What was tricky
Comparing the module plan's time per query: I used the per-query record's median for the alternative the module chose. The two plans are identical for the same alternative, since every planner is per query.

### What warrants a second pair of eyes
The `uni.department_load` disagreement (counted work against time) is a cost-model question, not a bug.

### Code review instructions
Read `reference/02-report.md`; rerun `node ttmp/2026/12/01/IRWB-142--*/scripts/05-per-query-vs-module.mjs star` after `npm run build`.
