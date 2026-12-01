---
Title: Diary
Ticket: IRWB-133
Status: active
Topics:
    - query
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:18:53.707769995-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — establish the lane

The guide's experiment uses one observation for lists and bags. I chose the origin differential and an interpreted physical tree. The guide probes exercised an accepted cross-IR chain and a rejected rewrite before implementation.

**Prompt Context.**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-123 (Q1)). Your step is one of them.
>
> Your ticket is IRWB-133. This is a **new-domain execution lane**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/design-doc/01-q1-intern-guide-a-relational-query-language.md` is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/` (run them, do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane Q-E1, the physical IR, the executor and the lowering (Q1 guide sections 3.2 (physical), 3.3, 3.4, 3.8 and section 4.1 "Q-E1"; decisions D3, D5)
> **Wave 1 has merged** (read the reports in `ttmp/2026/12/01/IRWB-125--*` to `IRWB-130--*` that concern you): 7A `src/framework/check/compare.ts` (`compareSampled`, `compareExact`, `hodgesLehmann`, `mannWhitneyCounts`), 7M `src/framework/measure/` (`Observation`, `Session`, `ObservationStore`, `memoryStore`, `Cost`, `exactCost`, `sampledCost`) and `src/framework/node.ts` (`fileStore`), 7C-1 `CudaLoweringParams.schedule`, Q-FW (`composeRelation` refuses unknown kinds; the differential's opt-in `exhaustive` and `soundCompare`; `rewriteInnermost` in `src/stdlib/term/rewrite.ts`), Q-A (`src/query/parser.ts`, `bind.ts`, `print.ts`, `corpus/query/`), Q-B (`src/query/values.ts`, `evaluate.ts`, `observe.ts`, `generate.ts`, `contract.ts`, `normal-form.ts`). The coordinator then moved `exactSum` and `BINARY64` into `src/stdlib/num/` and gave an integral FLOAT literal a `type: 'float'` in the IR (`literalType` in `src/query/ir.ts`). **Wave 2 runs three lanes, four cells** (7B twice, Q-D, Q-E1); they share only `src/framework/index.ts`, where a lane adds exactly the names a domain or domain test of its own imports, one per line (the public-API test refuses a name nothing outside the framework imports). Create `src/query/physical.ts` (3.2's physical types, `PhysicalNode`, `PhysicalModule`, `PhysicalIR`, `physicalAdapter`, validator), `src/query/execute.ts` (the executor with its work count; `hashagg` summing FLOATs in arrival order, `sortagg` with `exactSum` from `src/stdlib/num/exact-sum.ts`; D3), `src/query/lower.ts` (`query.lower`, a cross-IR transformation from the logical to the physical IR whose parameter names a planner; `eligible` validating the planner's `PhysicalChoice`; enforcer sorts; correspondence entries `implements`/`enforces`; two fixed planners: `'naive'`, every join a nested loop, and `'rule'`, an equality join a hash join building on the right; Q-E2 adds `'cost'` in wave 3).
> **From Q-B's report, which this lane must respect:** add the `query.physical` case to `observeQuery` in `src/query/observe.ts` and widen the check's subject port in `src/query/contract.ts` (you own both files this wave; Q-D does not edit them). Errors are strict in the reference semantics: a hash join that checks its residual condition only on key matches can disagree with the reference where the skipped rows would overflow, and INT SUM overflow is judged on the exact total. Decide how the executor meets that (evaluate the residual on every pair the reference would, or declare the error behaviour as part of the relation), and say which in your report.
> Tests `tests/query/execute.test.mjs` (the executor against Q-B's evaluator on every corpus query and 100 generated databases: `exact`, or `within` for arrival-order FLOAT sums) and `lower.test.mjs` (accepted; the relation as 3.4's table says; the operator mutants of 3.7 refused).
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** as above.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. A new domain cannot change them; run the check once at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/query/physical.ts`, `execute.ts`, `lower.ts`, `tests/query/execute.test.mjs`, `lower.test.mjs` (all new), `src/query/observe.ts` and `contract.ts` (the physical case and the port only), `src/framework/index.ts` (only names you import). Not `src/query/model.ts` (report a needed change), `rules.ts`, `passes.ts`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-133:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did.** Read the guide and wave-one handoffs, created the docmgr workspace, built the original tree and ran all five guide scripts. Captured the census using the c0 test and wc. Node reported v24.18.0. The toy cross-IR chain returned four pairs. The small-model probe reported 15/15 sampled. The five 16×16 timing ratios ranged from 0.88 to 1.06.

**Why.** These probes establish the actual framework APIs before designing the production step.

**What worked.** Offline install after escalation and npm run build. Starting totals were 383 declarations, 192 names, 304 barrel lines and 2,424 query lines.

**What didn't work.** `npm ci --offline` reported `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`; the same command under escalation succeeded. `ls -d node_modules dist` initially reported both missing. The default sandboxed test reporter summarized the c0 file as one passing file. Direct execution printed its twelve tests and both census diagnostics.

**What I learned.** The reference checks absolute magnitude for floating totals and the final exact sum for integer totals. The framework takes either explicit correspondence or a derivation.

**What was tricky.** Hash probes skip strict arithmetic on nonmatches. A physical validator must also distinguish the left and right key scopes.

**What warrants a second pair of eyes.** The static step relation and the enforcer's effect on empty join inputs.

**Code review instructions.** Read the sibling design note before reviewing the executor. Compare with evaluate.ts total and value and the guide's operator-mutant table.

## Step 2 — represent and validate the physical tree

The initial design is commit bd84d82. The physical module now presents the same graph vocabulary as the logical module, including scan dependencies.

**Prompt Context.** Step 1, physical IR and enforcers.

**What I did.** Reused logical node fields by type and projected physical operators to relational operators for validation and dependency edges. Added side-specific scope and sort-prefix checks.

**Why.** Cross-input type compatibility alone accepts a probe expression that reads the other side.

**What worked.** The Q0 validator already checks reachable tree structure, output types, aggregate inputs and LIMIT placement.

**What didn't work.** The initial git add and commit reported `index.lock': Read-only file system`. Running Git with worktree-index permission produced the design-only commit.

**What I learned.** Node attributes must retain physical fields for the workbench even though the edge topology is shared.

**What was tricky.** Structure must be validated before recursively deriving types.

**What warrants a second pair of eyes.** Scope for composite expression keys, and sort directions in enforcer reuse.

**Code review instructions.** Start at validatePhysical, then compare relational with Q0's validator.

## Step 3 — execute the operators and connect the differential

Built the executor with independent join, sort and grouping algorithms. Q-B's existing observation now accepts its rows and strict errors.

**Prompt Context.** Step 1, executor, checked subject port and D3.

**What I did.** Used Q-B's truth tables, value tuple keys, error representation and library summation. Added a framework scalar port for a validated union of query artifacts. Compared 64 unique integer keys joined with themselves using both algorithms in script 01.

**Why.** Both algorithms return 64 rows. Counting the operations exposes the quadratic nested loop independent of CPU timing.

**What worked.** TypeScript build and check passed. Nested-loop work is 4,224 and right-build hash work is 384, including both scans. The script validates each plan first.

**What didn't work.** `npm run check` initially reported `src/query/physical.ts(110,3): error TS2775: Assertions require every name in the call target to be declared with an explicit type annotation.` An explicitly typed validator binding fixed it. The first `node …/scripts/01-counted-join.mjs` reported `ERR_MODULE_NOT_FOUND` for `worktrees/dist/query/execute.js`. Corrected the import to six parent directories and reran.

**What I learned.** A union of artifact kinds is expressible with defineType and validateArtifact. The existing IR port accepts exactly one kind.

**What was tricky.** Running addition starts with the first non-null argument. Grouping treats NULLs as equal while joins skip the entire key tuple if any component is NULL.

**What warrants a second pair of eyes.** Counting the strict residual preflight separately and checking FLOAT magnitude overflow before running addition.

**Code review instructions.** Run script 01 after build. Compare execute.ts aggregate to evaluate.ts total, and follow a NULL through the two join algorithms.

## Step 4 — update the obsolete unknown-IR witness

The existing dispatch test named the exact IR this lane implements. Preserve its negative assertion with an unknown IR name.

**Prompt Context.** Step 1, instruction to update a test asserting intentionally changed behaviour.

**What I did.** Changed only the unsupported-kind fixture and its expected diagnostic in observe.test.mjs.

**Why.** Relabeling logical nodes as physical nodes now reaches the physical executor.

**What worked.** The old assertion isolated the changed behaviour; the rest of the Q-B observation tests still exercised the original interpreter.

**What didn't work.** `node --test --test-isolation=none tests/query/{contract,observe}.test.mjs` failed at observe.test.mjs:108 with `expected: /no interpreter for IR query.physical/`.

**What I learned.** The stale fixture intentionally did not carry a physical value.

**What was tricky.** The scope list omits this existing test, while the acceptance instructions explicitly require updating obsolete assertions.

**What warrants a second pair of eyes.** Review that the unsupported-kind error remains asserted.

**Code review instructions.** Compare the one-line test diff. Physical dispatch will be independently exercised through the actual artifact adapter.

## Step 5 — lower named planner choices

Executor integration committed at 6cce46f. The lowering now uses a framework cross transformation with an eligibility check and a differential obligation on each query.

**Prompt Context.** Step 1, fixed planners and checked cross-IR publication.

**What I did.** Split AND into oriented equality keys and residuals, added the two planners, rejected incomplete/wrong-kind choices and recorded implements/enforces entries. Added within as one barrel export. The rule planner chooses exact grouping if a filter consumes a bounded column. In a mixed module exact physical queries get exact comparison even when another query establishes the module-wide within claim.

**Why.** Q-B makes a comparison inconclusive when rounded output can change a filter. Exact grouping preserves the filter decision. Step relations are fixed before the chain runs, so the normal entry point derives the relation from the module and the eligible check verifies it on the actual input.

**What worked.** The named planner is in step params and the selected per-node choices are in its outcome's report. The public surface grew by one existing name.

**What didn't work.** `npm run check` reported `TS2345: Argument of type 'QueryApplication' is not assignable to parameter of type 'Application<any, any>'`. Annotated the differential's binding callback with Q-B's structural context.

**What I learned.** A result check can reuse resultInvariant per query via byParts and differentialCheck. There is no need for a second case generator or verifier.

**What was tricky.** The step relation is for the entire module. One exact aggregate in a mixed module must still be checked as exact.

**What warrants a second pair of eyes.** The interface for Q-E2 is a deterministic Planner returning choices indexed by query and logical node id.

**Code review instructions.** Start at lowerStep, then read eligible, materialize and lowerAgrees.

## Step 6 — support strict computed merge keys

Revisited the design note's tentative restriction on merge inputs. An enforcer marked on the physical sort lets the executor evaluate computed merge keys only when pairs exist, while SQL sorts and child operators remain strict.

**Prompt Context.** Step 1, physical operators, enforcers and strict errors.

**What I did.** Added an enforcer marker to the sort node. Evaluate both child relations, then perform the marked merge-input sorts if both contain rows. Propagate ascending prefixes through stable unary operators, projections, sorted aggregation and merge joins.

**Why.** A computed equality key is legal syntax. Eagerly sorting it when the other input is empty raises an error the logical join never encounters.

**What worked.** A dedicated empty-input test exercises both the enforcer and an explicit sort over identical overflowing values. Merge tests include two equality keys, a residual, duplicate runs and NULLs.

**What didn't work.** The simpler initial design excluded a merge choice on a computed key. The executor now supports it.

**What I learned.** Whether an expression originates in SQL or in a join implementation matters to its evaluation domain.

**What was tricky.** Upstream operators still run on both sides when one side is empty.

**What warrants a second pair of eyes.** Order propagation requires ascending prefixes and correct output ids after projection.

**Code review instructions.** Follow the two inputs of a merge in execute.ts. Compare the explicit and enforcer sort in the final executor test.

## Step 7 — exercise real operator mutants and independent databases

The two new files pass all 19 tests. Each mutant changes the compiled executor in an isolated worker. The unmodified lowering and differential reject each candidate with a database witness.

**Prompt Context.** Step 1, acceptance tests.

**What I did.** Probed node:module registerHooks (load and deregister succeeded on Node 24), then used it in a worker per mutant. Tested the six mutations separately, including both ordering defects. Ran the corpus under both planners with seed 2, distinct from the production obligation's seed 1.

**Why.** Invalid IR would be caught by validation before a meaning check. Keeping the plan valid tests the requested differential.

**What worked.** 6,000 independent query/database/planner comparisons plus reference/physical comparisons inside the lowering. All six workers exited and supplied witnesses. The focused run passed 19/19.

**What didn't work.** The first focused run passed 18/19. `node --test --test-isolation=none tests/query/{execute,lower}.test.mjs` reported `TypeError: Cannot read properties of undefined (reading 'decision')`. Fixed the test to read certificate.steps[0].outcome.result.report, the framework's actual location.

**What I learned.** Each mutant changes exactly one compiled source site. The assertions verify that before checking for rejection.

**What was tricky.** Exact FLOAT mutation needs cancellation in the generated pool. A merely wrong sort direction is distinct from dropping tie-breaking keys.

**What warrants a second pair of eyes.** These mutation fixtures depend on the named compiled expressions. An executor refactor may require updating those sites.

**Code review instructions.** Run both new test files together, then inspect the source substitution and witness check in lower.test.mjs.

## Step 8 — verify repository integration

Committed the tested lowering and its regression tests in 3dd33dd. The final TypeScript build supplies both the site and the once-only baseline comparison.

**Prompt Context.** Step 1, CPU suite and baseline acceptance.

**What I did.** Ran npm run check, scoped Prettier, the public API tests, the site build and the read-only IRWB-039 oracle. Started one private tmux session for CPU tests and another for the oracle. The suite script filters GPU files before passing paths to node.

**Why.** The barrel export reaches the browser graph. The oracle checks both existing compiler backends independently of the query tests.

**What worked.** The site built (3,551 KiB app.js, 50 projects). TypeScript and formatting passed. The five public API tests passed. The oracle printed `no differences` and exited 0. Typed finished with 274 passed and two existing skips.

**What didn't work.** `tmux -L irwb133 -f /dev/null new-session -d -s cpu133 …` returned `error connecting to /tmp/tmux-1000/irwb133 (Operation not permitted)`. The escalated command opened the ticket's socket and launched the suites.

**What I learned.** The c0 diagnostics now report 383 framework declarations and 193 public names. Only the barrel changed in the framework (304 to 305 lines). Query source grew to 3,225 lines.

**What was tricky.** The baseline's attention timing changes with machine load and is reported separately from its equality verdict.

**What warrants a second pair of eyes.** The numerical check is sampled. The exact-vs-running relation and explicit overflow witnesses are therefore part of the regression suite.

**Code review instructions.** Compare scripts/04-baselines.out.txt with the oracle contract and scripts/03-cpu-suites.out.txt with the report's suite totals.

## Step 9 — record final acceptance and close the worktree session

All seven CPU suites completed with zero failures and no cancellations. Both tmux sessions exited. The report commit contains only ticket material.

**Prompt Context.** Step 1, report, release evidence and cleanup.

**What I did.** Reconciled each suite count with the runner output, archived the outputs, linked the source files in the report and inventoried the 19 added tests.

**Why.** The next wave needs a reproducible handoff for the planner interface and reliable evidence that the existing languages still compile identically.

**What worked.** 979 passed, 0 failed and 3 skipped out of 982. The skips are the two pre-existing opt-in Typed Candela tests and one workbench Candela test. The private tmux query reported `no server running on /tmp/tmux-1000/irwb133`.

**What didn't work.** No further test or baseline failures.

**What I learned.** Relation choice and enforcer provenance fit the runner. The framework's single-label derivations cannot encode both required correspondence labels with these stable ids.

**What was tricky.** The formatter and site build cover different integration surfaces. Both were checked on the delivered source.

**What warrants a second pair of eyes.** The report's framework-fit notes identify the decision-report location, query-domain typing duplication and static-relation constraint for the integration lane.

**Code review instructions.** Read reference/02-physical-query-execution-report.md for the per-file and per-test inventory, then inspect commits bd84d82, 6cce46f and 3dd33dd in order.
