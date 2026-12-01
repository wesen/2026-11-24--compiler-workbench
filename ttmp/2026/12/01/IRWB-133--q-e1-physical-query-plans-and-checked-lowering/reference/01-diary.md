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

**Prompt Context.** “Your task: lane Q-E1, the physical IR, the executor and the lowering (Q1 guide sections 3.2 (physical), 3.3, 3.4, 3.8 and section 4.1 "Q-E1"; decisions D3, D5)”. The assignment specifies the five new source/test files, the two Q-B integration points, exact and arrival-order aggregation, typed correspondence, 100 generated databases per corpus query, operator mutants, a detailed diary, initial design commit and CPU-only acceptance.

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
