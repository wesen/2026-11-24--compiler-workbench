---
Title: Diary
Ticket: IRWB-138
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
Summary: ""
LastUpdated: 2026-12-01T09:01:08.532003741-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 · Read the lane handoff and commit the design

I read Q1's guide and implementation reports, confirmed the framework's shipped interfaces and created IRWB-138 with docmgr. The design commit precedes both the corpus and the pipeline.

### Prompt Context

Verbatim task follows.

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-123 (Q1)). Your step is one of them.
>
> Your ticket is IRWB-138. This is a **domain lane**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/design-doc/01-q1-intern-guide-a-relational-query-language.md` is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/` (run them, do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: another lane has the GPU in this wave. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane Q-F, the query pipeline, its certificate, the CLI, `choose` among strategies, and a corpus where joins reorder (Q1 guide sections 3.6, 3.9 option (a), 4.1 "Q-F", 6; decisions D6 (a), D7)
> **What is merged at your base** (read these reports first): the front end, binder and reference semantics (Q0, Q-A, Q-B), the rules and rewrite passes (Q-D, IRWB-132; `REWRITE_PASSES` in `src/query/passes.ts`), the physical IR, executor and lowering (Q-E1, IRWB-133; `lowerStep(m, planner)` in `lower.ts`, planners `naive`, `rule`, and Q-E2's `cost`, now the default), and the statistics, cost table and join planner (Q-E2, IRWB-135; `joinStep()` in `reorder.ts`, built with `bind`, deciding the join order on the step's actual input, proved by the normal form). From IRWB-122: `choose(id, alternatives | proposer, cost, options?)` and `bind(decider, t)` (`src/framework/strategy/chain.ts`), `Cost` and `exactCost(id, version, unit, value)` (`src/framework/measure/cost.ts`); an exact cost picks the least value, ties to the earlier alternative, margin 0 unless given, evidence `proved`; `ChoiceRecord`s are in `Certificate.choices`. A `Proposer` (`{ id, version, alternatives(current) }`) builds the alternatives from the current artifact, which you need because `lowerStep` takes the module. Read IRWB-135's report, its finding 1 (a `Decider` cannot read the run's analysis manager) and its cost-against-work table. **Wave 4a runs beside wave 3b** (7C-2, 7T), which touch only `src/tensor/`, `tools/cuda-remote.mjs` and `src/framework/index.ts`; a one-line conflict in the barrel is the coordinator's. **Part 1, the corpus first (commit it before Part 2).** Q-E2 found that only one of the 30 corpus queries (`uni.department_load`) is reordered: four of `uni`'s five tables have no `STATS`, and the other schemas join few tables. Acceptance item 7 of the guide needs at least five. (a) Add `STATS` lines for `students`, `courses`, `departments` and `offerings` in `corpus/query/uni/main.sql`, with values consistent with `enrollment`'s (4,000 students, 60 courses); change no query. (b) Add a schema `corpus/query/star/main.sql`: a fact table and at least five dimension tables (some with a further dimension of their own, a snowflake), `STATS` for every table with skewed sizes, and at least ten queries joining three to six tables, written in a FROM order the planner should change (a large table first, a selective dimension last), with selections on dimensions, grouping, `ORDER BY` with tie-break keys and one `LIMIT`. Every construct must be one the binder accepts today; no arithmetic in join conditions in at least eight of them (Q-E2's `blocksOf` refuses to reorder a block whose conjuncts contain arithmetic). Add `'star'` to the schema lists of `tests/query/parser.test.mjs`, `passes.test.mjs`, `rules.test.mjs`, `planner.test.mjs`, `reorder.test.mjs` (that one-word change only) and to any test that reads every schema; if an existing test then fails or takes more than twice as long, report it and why. Record in your report which queries are reordered (at least five across the corpus), with `scripts/` output.
> **Part 2, the pipeline.** Create `src/query/index.ts`: `compileQuery(source)` (parse, bind, the origin artifact), `optimizeQuery(origin, options?)`, `runQuery(physical, query, db)`, `explain(result)` (each revision as an algebra tree with `print.ts`, the certificate's steps, relation and evidence, each `ChoiceRecord`, estimated costs). The optimizer is one chain term run with `runSync`: `seq(` the rewrite passes as attempted steps, then a `choose('query.strategy', proposer, cost)` over the guide's three strategies (3.6, "Where `choose` enters"): `optimizer` = `joinStep()` then `lowerStep(m, 'cost')`; `syntactic` = `lowerStep(m, 'cost')` on the rewritten plan, the binder's join order; `naive` = `lowerStep(m, 'naive')`. The default cost is the estimated cost of the physical plan (`planCost`, Q-E2's `cost.ts`), an `exactCost`; `options.cost` may instead be counted work, `execute(...).work` summed over the module's queries on one database generated at the catalog's statistics (`generate.ts`; a fixed seed, so it is deterministic). The certificate's relation is `exact('query.result', 'origin')` or the `within` relation where a float sum is observed in arrival order, as Q-E1's lowering already gives; the choice must not change the evidence's strength. Export from `src/framework/index.ts` exactly the framework names you import (`choose` and `exactCost` are not there yet).
> **Part 3, the CLI.** `tools/query.mjs <file.sql> [--cost estimate|work] [--query name] [--rows n]`: prints every revision, the certificate summary, the `ChoiceRecord`s with each alternative's cost, and the result of each query on a generated sample database (at most `--rows` rows printed). It imports from `dist/`.
> **Tests:** `tests/query/corpus.test.mjs`, the guide's section 6 items 5–8 over every schema: every corpus query optimizes under a certificate whose evidence `holds`, origin the bound plan and result the physical plan; the optimized plan agrees with the unoptimized one (`observe.ts`'s outcomes, `exact` or `within` as the relation says) on 100 generated databases per query, and on every exhaustive small database for the queries over at most two tables; the chosen plan's estimated cost is at most the binder's plan's (with the estimated cost this is `choose`'s guarantee: assert it); the choice is deterministic (two runs, identical `ChoiceRecord`s); at least five queries are reordered. The same agreement on 1,000 databases per query goes in a ticket script with its output recorded, not in the suite. And a report table, not an assertion: per query, the strategy chosen under each cost, its estimate and its counted work on a database at the catalog's size, scaled down where needed (state the scale), and the cases where `work` and `estimate` choose differently.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** as above.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks. And the query suite's run time before and after.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. A new domain must not change them: run the check after the change and at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/query/index.ts` (new), `tools/query.mjs` (new), `tests/query/corpus.test.mjs` (new), `corpus/query/uni/main.sql` (`STATS` lines only), `corpus/query/star/main.sql` (new), the schema lists of the five query tests named, `src/framework/index.ts` (only names you import). Other `src/query/` files only for a defect you find, each named in the report with the failing case; not `src/framework/` beyond the barrel, not `src/tensor/`, not `site-src/` or `src/workbench/` (lane Q-W follows you).
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-138:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

### What I did

Ran `docmgr ticket create-ticket` with the explicit date path template. Added the design, diary and report with `docmgr doc add`. Recorded the chain shape, costs, supported inputs and measurement plan in the design note.

### Why

A single chain can publish the selected plan with its own checked correspondence and result relation. The alternatives must start after the common rewrites, and the dynamic program belongs to Q-E2's existing bound step.

### What worked

`node --version` printed `v24.18.0`. The docmgr help probe showed the date-path template flag. The escalated `npm ci --offline` and `npm run build` passed. Design commit `f5abc70` was the first lane commit.

### What didn't work

- `npm ci --offline` failed during esbuild's install with `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. The exact command succeeded under escalation.
- `git add "$ticket"/design-doc/01-*.md` failed with `fatal: Unable to create '…/.git/worktrees/r7-qf-sm-irwb-138/index.lock': Read-only file system`. Escalating the targeted Git staging and commit command succeeded.

### What I learned

Q-E2 records the join order in the bound decision, and the lowering records physical operator choices. Q-E2's analysis-manager limitation still applies. The generator provides random and exhaustive correctness cases. The printer currently covers only logical nodes.

### What was tricky

The guide sketches older APIs. The implementation uses `Proposer.alternatives(current)` and the shipped certificate's named alternatives and observations.

### What warrants a second pair of eyes

Verify that every cost is defined on physical output artifacts and every lowering relation comes from the actual input module.

### Code review instructions

Read the design note and `f5abc70` before the code commits. Compare the outlined chain to `src/framework/strategy/chain.ts`.

## Step 2 · Probe the base and capture the census

The original query suite and framework census established a reference. I ran all five executable intern-guide probes unchanged.

### Prompt Context

See step 1. Run the guide probes and capture the requested baseline counts.

### What I did

Ran each `ttmp/2026/12/01/IRWB-123*/scripts/*.mjs` with Node and recorded stdout and exit status. Ran each `tests/query/*.test.mjs` separately for per-file times, and ran `node --test tests/framework/c0-laws.test.mjs`.

### Why

The guide's examples predate the current chain. Re-running them establishes what changed and confirms the IR and verification patterns before using them.

### What worked

Guide probes 01 and 03–05 exited 0. The toy IR probe exercises logical and physical artifacts and a checked chain. Guide probe 05 again showed noisy small-join wall-clock timing. The census printed 393 framework declarations and 195 public names. Query TypeScript had 5,927 lines and the framework barrel had 307.

### What didn't work

`node ttmp/2026/12/01/IRWB-123*/scripts/02-relations.mjs` exited 1 at the old malformed-relation demonstration with `Error: Pass probe.reverse must declare its relation`. Current `step()` rejects that demonstration before it can run the chain. Its earlier compose output also shows the current unknown-kind handling.

### What I learned

Exact comparisons of estimates or deterministic work fit the shipped framework cost contract. Wall-clock timing would add variance to correctness tests.

### What was tricky

The guide's probe failures and the baseline suite are different signals. The relation probe intentionally exercises an invalid relation that the current framework rejects earlier.

### What warrants a second pair of eyes

Compare probe 02's composition output with the current relation API if the coordinator republishes the guide.

### Code review instructions

See the three numbered `00-*.out.txt` files. The guide scripts and oracles remained unchanged.

## Step 3 · Add statistics and the snowflake corpus

The university catalog gained its missing statistics. The star schema now exercises profitable tree changes with selective filters several edges away from the sales fact.

### Prompt Context

See step 1, Part 1.

### What I did

Added university `STATS` statements for 4,000 students, 60 courses, 12 departments and 240 offerings. Added seven star tables and ten fact-first queries joining three to six tables. Included predicate pushdown, group and sort, list tie-breakers and one limit. Added the five explicit schema-list entries and ran `node …/scripts/01-join-orders.mjs`.

### Why

The TPC-style relationships produce selective snowflake subtrees without novel grammar or join-condition arithmetic. Comparing nested alias trees prevents counting a predicate move or renumbered node as a reorder.

### What worked

The probe found 11 changed trees, all ten star queries plus `uni.department_load`. The corpus commit is `b4c0baf`, before the pipeline implementation.

### What didn't work

Running `node --test tests/query/passes.test.mjs` on the expanded list produced `accepted: 12, unchanged: 4` against `accepted: 9, unchanged: 3`, `63 !== 40` for proved applications, and `28 !== 18` for ordered queries. Running `node --test tests/query/reorder.test.mjs` produced `accepted: 6, proved: 60` against `accepted: 4, proved: 40`. The detailed per-query assertions passed before reaching those totals. I asked about the conflict between the one-word restriction and green-suite acceptance while continuing independent work.

### What I learned

The star data adds two accepted reorder cases at module level, before and after rewrites. The expanded corpus also triggers more proved rewrite applications.

### What was tricky

The count errors are fixtures tied to the original corpus. Some counters occur after a first failing count, so the first run does not reach every count assertion.

### What warrants a second pair of eyes

Review the university NDVs against enrollment and the changed tree shapes against the intended FROM order.

### Code review instructions

Inspect `b4c0baf` and `scripts/01-join-orders.out.txt`. The executor test already enumerates the corpus directory. The binder's golden test runs its explicit set of stored snapshots.

## Step 4 · Build the three checked plans in one runner

The top-level choice now receives the rewritten artifact and checks the three complete alternatives. Explain walks the origin and the winning branch's published revisions.

### Prompt Context

See step 1, Parts 2 and 3.

### What I did

Added the public API in `src/query/index.ts` and the requested two framework exports. Used the framework's `seq`, `attemptStep`, `choose`, `runSync` and Q-E2's bound join decision. Extended the plan printer's existing tree traversal for physical nodes and estimates. Added the dist-importing CLI.

### Why

`lowerStep(m, 'cost')` constructs a relation from `m` before running and validates that the actual input calls for the same relation. A join reorder can change the estimated input size at a sort-versus-hash aggregate threshold. A singleton proposer inside the optimizer branch constructs lowering against the actual input and requires no separate measurement. The framework's `bind` can bind parameters of one static transformation, so it cannot perform that job.

### What worked

The star CLI printed r0, three rewritten revisions, reordered logical IR and physical IR, followed by certificate and choice summaries. A FLOAT SUM smoke test produced the bound `query.sum-running/binary64` on the origin and `query.lower-ordered` recorded as a single accepted branch without a cost observation. The first oracle run printed `no differences`.

### What didn't work

The original `printLogicalQuery` only handles logical operators, so it could not render a physical plan with its keys, residuals, build side or enforcer sorts. I extended its traversal while keeping the existing logical formatting, which is covered by binder golden tests.

### What I learned

The proposed framework follow-up is a term-producing deferred step. The same mechanism could build a Tix lowering after a scheduling transform where the selected schedule determines the transform's obligations. This lane uses the existing proposer and does not add a parallel runner.

### What was tricky

The winning optimizer trace includes a singleton `ChoiceRecord` in addition to the top-level measured record. Readers locate `query.strategy` by ID.

### What warrants a second pair of eyes

Follow `query.strategy` through its optimizer branch. Make sure previews and measured work are kept separate from the meaning certificate.

### Code review instructions

Run `node tools/query.mjs corpus/query/star/main.sql --query outdoor_brands --rows 2` after building. See the exact and within paths in `tests/query/corpus.test.mjs`.

## Step 5 · Generate a shared workload and preserve counted work on errors

The cost chooser needs a realistic row population and counts from the executor. I used the existing query generator's catalog and value pools and built one seeded sample per choice run.

### Prompt Context

See step 1, Part 2 and tests.

### What I did

Added `sampleDatabase` in `generate.ts`. It uses the catalog row counts, approximate per-column NDVs and NULL fractions, with mixed-radix enumeration for declared composite keys. Added an optional executor callback to capture the work counter at a checked SQL error, while retaining the thrown outcome for ordinary callers.

### Why

The existing small differential generator caps random table sizes and cannot generate requested exact sizes. Reusing its extending key pools at catalog sizes would also introduce quadratic lookup and collisions from retries. The new workload uses the same SQL value domain and shared literal pools. For an execution error, the observed SQL result is still legitimate and can pass the meaning check, so choice must be able to compare its work.

### What worked

`npm run build` and `npm run check` passed. The composite-key test produces all four integer/Boolean tuples and honors the fully nullable column. The overflow regression ranks all three alternatives at two counted work units and the selected plan still observes the original `overflow` outcome.

### What didn't work

A Node ESM probe calling `optimizeQuery(compileQuery('CREATE TABLE t (x INT); QUERY q AS SELECT x + (9007199254740991 + 1) FROM t;'), {cost:'work'})` originally exited with `QueryError: arithmetic overflow`. The measurement had no access to the executor's current count on an error path. The callback fixed the reproduction without changing `runQuery` error behavior.

### What I learned

Counted work is exact for the chosen database and its work model. The meaning evidence still comes from the chosen branch. Approximate NDVs and uniform sampling are useful for a synthetic workload and cannot reproduce correlations from an arbitrary production database.

### What was tricky

Keys, NULLs and column statistics have different roles. An estimated NDV can underestimate the key capacity needed by a table, while a Boolean-only key has a finite representable domain.

### What warrants a second pair of eyes

Verify generated range overlap for related columns and the injectivity of mixed-radix key composition. Check that only SQL errors trigger the callback.

### Code review instructions

Read `sampleDatabase`, `execute` and `countedWork`. Run the two targeted work-sample and SQL-error tests in `corpus.test.mjs`.

## Step 6 · Validate the corpus outside the chain and measure the cost contract

The campaign agreed on all 40,000 held-out cases. A separate probe isolated one difference between the cost guarantee in the brief and what a module-wide choice can guarantee.

### Prompt Context

See step 1, tests and acceptance.

### What I did

Added per-schema certificate, differential, exhaustive-case, cost and determinism tests. Added the 1,000-case-per-query script, the paired estimate/work measurements and a raw binder cost probe. Re-ran the CLI with the catalog-sized work choice and a presentation cap of one row.

### Why

The external runs exercise different data from the lowering obligation. Measuring both choice modes on the same scaled catalog isolates the difference between the objectives. The raw binder probe checks the stated guarantee independently of the rewritten alternatives.

### What worked

`node …/scripts/02-agreement.mjs` reported 40,000 agreements. The full estimates select 11 reordered plans. In the 10% star run, the module chooses optimizer by estimate and syntactic by work. With `--cost work --query example --rows 1` the CLI printed one of five rows from its small display sample.

### What didn't work

The first `node --test --test-isolation=none tests/query/corpus.test.mjs` failed with `TypeError: Cannot read properties of undefined (reading 'queries')`. `materialize` returns `CrossResult.output`, which replaced the mistaken `.value` read in the test. The next run failed with `AssertionError [ERR_ASSERTION]: threshold` at the literal per-query raw binder cost comparison. `scripts/04-unrewritten-cost.mjs` measured 99,600 raw versus 111,600 chosen for that query. Its split filter adds 12,000 estimated work to all three candidates.

### What I learned

The exact choice proves minimum total estimated work among the rewritten alternatives. It cannot bound each query against a pre-rewrite alternative outside the choice. The tests check the exact choice guarantee, the raw binder module bound for all four schemas, and the per-query comparison with the binder's join order after rewrites. The raw exception remains visible in the measurement and report.

### What was tricky

A choice is module-wide. When star selects syntactic by work, several individual queries still favor optimizer. The exhaustive generator needs only the tables reachable from the query under test because its bounded domain grows as a product of per-table choices.

### What warrants a second pair of eyes

Review the chosen per-query work alongside the module-wide choice. Check that the threshold finding is counted as a brief discrepancy.

### Code review instructions

Run `node --test tests/query/corpus.test.mjs`. Read `scripts/02-agreement.out.txt`, `scripts/03-cost-vs-work.out.txt` and `scripts/04-unrewritten-cost.out.txt`.

## Step 7 · Trace the raw cost exception to SQL UNKNOWN

The cost probe identified a specific estimation defect that can be fixed within the domain. The common rewrite split a filter whose first predicate always evaluates to FALSE or UNKNOWN, and the estimator modeled that predicate as passing every row.

### Prompt Context

See step 1, per-query estimated-cost acceptance.

### What I did

Traced `uni.threshold` in the unrewritten-cost probe from the per-node estimates through `selectivity`. Planned to estimate the requested truth value internally and switch from TRUE to FALSE for NOT, using SQL's three-valued formulas for AND and OR.

### Why

For `NOT (grade > 4 OR grade = NULL)`, the operand can never be FALSE, since `grade = NULL` is always UNKNOWN. Thus the selection can never pass. Complementing the TRUE fraction incorrectly counts UNKNOWN as FALSE. The alternative of testing only the module bound would leave the concrete estimate regression unresolved.

### What worked

The per-node probe isolates the extra 12,000 estimated rows touched at the split and shows the remaining query shares its estimated output shape with the raw plan.

### What didn't work

`node --test tests/query/corpus.test.mjs` with the raw per-query bound originally failed with `AssertionError [ERR_ASSERTION]: threshold`. Negative-polarity estimation is the intended correction, with the raw bound restored in the test.

### What I learned

The general minimum still applies to module totals among submitted alternatives. A corpus-specific estimate upper bound can be tested independently after correcting the estimator.

### What was tricky

Boolean literals, comparisons with NULL and nullable Boolean columns need FALSE and TRUE to remain distinct from UNKNOWN. The pre-existing positive atomic heuristics do not need a redesign for this fix.

### What warrants a second pair of eyes

Check that false-of-OR multiplies false fractions, and false-of-AND combines false fractions as a union. Review the before and after raw cost and the reorder count.

### Code review instructions

Compare `scripts/04-unrewritten-cost.out.txt` to the before-fix result in step 6. Run the SQL UNKNOWN regression and the corpus assertions.

## Step 8 · Verify the estimator correction and record the acceptance limits

The corrected estimator brings both raw and chosen `uni.threshold` costs to 24,000. The raw per-query cost assertions now pass on every query. The remaining red checks are the expanded corpus totals in two existing files.

### Prompt Context

See step 1, acceptance and the one-word schema-list restriction.

### What I did

Committed the estimator correction and raw bound test as `8690b2f`. Re-ran the join-order, cost, 1,000-case and paired-work scripts. Ran each required suite on CPU and excluded the eight GPU files. Rebuilt and re-ran the baseline and site checks.

### Why

The corpus-specific bound can be verified after correcting the estimator. Separate per-file runs give comparable query durations. The validation output must retain the existing assertion failures until a change beyond the schema lists is authorized.

### What worked

The selected plans still reorder 11 queries. The held-out script again reported 40,000 comparisons. Both suites of exact SQL and error-oriented work tests passed. `npm run check`, `node tools/build-site.mjs` and the changed-file formatting check passed. The final baseline invocation printed `no differences`. The framework census stayed at 393 declarations and grew from 195 to 197 barrel names.

### What didn't work

`node --test tests/query/passes.test.mjs` and `node --test tests/query/reorder.test.mjs` still failed the four exact count checks listed in step 3. Their schema list edits remain one word each. The preliminary timing run was concurrent with the oracle and compilation and reported 100.39 s, so I re-ran timing after those completed. The 27.29 s repeat includes 9.19 s of new end-to-end tests. Individual timing outliers on evaluate, execute, observe and values did not reproduce on separate repeats.

### What I learned

The work-mode tests can use a 0.5% catalog while checking the same determinism and numeric cost properties. This reduces the largest shop pair product to 950,000. The report's four workload comparisons use their own larger stated scales.

### What was tricky

The suite-wide exact fixture totals and the one-word edit scope conflict. Leaving the totals visible preserves the existing assertions and accurately reports the acceptance blocker.

### What warrants a second pair of eyes

Review the affected exact count fixtures if scope expands. The normal-form verification counters per query, the selected join shape assertions and the raw binder cost checks should remain strict.

### Code review instructions

Read the report's acceptance table and `scripts/08-test-census.out.txt`. Inspect `scripts/04-unrewritten-cost.out.txt` for the raw/selected calculation and `scripts/08-baselines-final.out.txt` for the Typed/Tix oracle.
