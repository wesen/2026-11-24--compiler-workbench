---
Title: Diary
Ticket: IRWB-120
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:44:51.835636586-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Locate the result boundary

Wave 2 already moved the five paired contracts onto checks. The remaining duplicate lives in the runner's temporary discharge result, accepted transformation record and obligation records.

**Prompt Context**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-113). Your step is one of them.
>
> Your ticket is IRWB-120. This is a **framework refactor lane**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md` is phase 5's intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane's section in full; the round's design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.
>
> ## Your task: lane 5D, evidence is the only result shape (guide section 8, option (b), decisions 5D-1 (b), 5D-2 (a), 5D-3 (a), 5D-4 (a) for C2)
> Wave 2 merged 5E-2 (IRWB-117, Opus; report `ttmp/2026/11/28/IRWB-117--*/reference/02-report.md`): the five paired contracts are `differentialCheck`s with the paired contract's id as claim, `tallyOf` is the framework's, coverage is dropped. It also merged 5B-2 (IRWB-118, Sol; report `ttmp/2026/11/28/IRWB-118--*/analysis/01-5b-2-report.md`): the four drivers are aliases in `strategy/chain.ts` over `runSteps`, `runApplication` and `runTransformation` are deleted, `ApplicationCheck` is folded into `Ensures`, and `passes/bridge.ts` already calls `orThrow(yield* runSteps(t, ...))`. Line numbers in the guide predate wave 2: find code by name.
> Implement guide 8.3: `CheckResult` stays only as the shape a hand-written check function may answer (`{ ok, reason?, evidence? }`, `verdict` removed), converted at one place, `evidenceOf` (today's `fromCheckResult` and `verdictOf` merged and renamed) in `check/application.ts`; nothing the runner, the chain or a record returns holds a `CheckResult`. Delete `toCheckResult`, `verdictOf`, the public `assuranceOf` (the manager keeps a private copy), `ObligationEvidence.evidence`/`.status`, `TransformationResult.contract` (also the line in `strategy/chain.ts` that copies `single.contract`), the three Typed views (`checkEquations`, `checkEncoding`, `checkSelectionSymbolic`) and their exports, and the `Pass` alias (rename its one import, `typed/passes.ts:14`, to `Transformation`; 5E-2 left it). Rename the `ValueType` `Check` in `contracts/definitions.ts` to `CheckResultType`. `tensor/contract.ts` answers `Evidence` for its three-valued cases. `workbench/checked.ts`: `ImageVerdict.assurance` becomes `strength: Strength`, and its `applyOutcome` call becomes `run` of the transformation. Delete `PassResult` (`define-pass.ts`) only if nothing imports it on your branch; otherwise leave it (5B-3 moves its importers in parallel; the coordinator deletes it).
> **Notes from wave 2:** `tools/candela-o2.mjs` already reads the `typed.optimization` evidence part (5E-2), so removing `result.contract` must leave its output unchanged: run it before and after on blend's O2 and compare. A refusal's `PassError` has no `ContractError` cause any more (5E-2).
> **The oracle:** `02-baselines.mjs` passes an `ensures` answering `{ ok: true }` to `applyTransformationSync`; under (b) that stays valid, and the script must run unchanged.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** `c1-evidence` (rewritten for `evidenceOf`), `c2-chain` test 7, `tests/tensor/evidence.test.mjs`, `tolerance.test.mjs`, `tests/typed/outcome-consumers.test.mjs`, `checked-lowering`, `backend-steps`, `lowering`, `regex-nfa`; new: every runner callback answering `{ ok }` and answering the equivalent evidence gives the same outcome; no record the runner or the chain returns holds a `CheckResult` (walk an outcome's values on the nine cases of guide probe 03). Do not rename `applyOutcome` calls in tests (wave 4 does).
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them: Tix's meaning gate must decide the same when it answers `Evidence` (`optimizeTix`'s revisions), and Typed's validators are only re-wrapped.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** Guide 8.4's list: `framework/contracts/types.ts`, `contracts/definitions.ts` (a name), `contracts/differential.ts`, `contracts/analysis-manager.ts` (the `ValueType` uses, `assuranceOf`), `check/evidence.ts`, `check/application.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (`PassResult`), `passes/decision.ts`, `strategy/chain.ts` (the `contract` copy only), `src/framework/index.ts` (names only); `tensor/contract.ts` (and `schedule.ts`, `fusion.ts`, `passes.ts`, `cuda-contract.ts`, `index.ts` only if a type they name changes), `typed/backend/steps.ts`, `typed/backend/index.ts`, `typed/passes.ts:14` (one import), `workbench/checked.ts`, `tools/candela-o2.mjs`, `src/labs/contracts.ts` (if the rename reaches it); the tests named above. Not `passes/bridge.ts`, `strategy/leaves.ts`, `strategy/index.ts`, `passes/index.ts`, `typed/strategies.ts`, `typed/program.ts`, `tensor/strategy.ts`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-120:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did**  Read the phase guide and round design. Traced the callback types, differential invariant, staged contract publication, domain consumers and nine existing test fixtures. Created this ticket with docmgr.

**Why**  The guide predates both wave 2 merges. Ownership and actual importers determine which aliases can go.

**What worked**  The worktree starts at e4e49eb on Node v24.18.0. Several domain files and the bridge still import PassResult.

**What didn't work**  `npm ci --offline` failed at esbuild installation with `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. Escalating the same command installed the six locked packages.

**What I learned**  The Candela tool has no project option. Its source and inputs arrive from one gallery import.

**What was tricky**  Manager assurance and differential tally data have independent readers. Keeping them at their owners avoids changing fact identities and case reports.

**What warrants a second pair of eyes**  Check that ineligible, owed and refused outcomes retain their distinct meanings.

**Code review instructions**  Start with the design note and guide section 8.3.

## Step 2. Measure the original compiler

The unmodified compiler built. A module-resolution hook supplied blend to the original Candela tool and captured its JSON result.

**Prompt Context**  See step 1, including the before/after comparison requirement.

**What I did**  Probed Node registerHooks with a delegated node:path import, then ran scripts/01-blend-input.mjs with the O2 tool on the same compiled code as the test suite.

**Why**  This exercises the tool's real result reader without changing the tool to add a test-only fixture option.

**What worked**  The hook resolved. Six of sixteen steps changed blend. The starting census was 378 declarations, 187 barrel names and 42,473 TypeScript lines including 286 barrel lines.

**What didn't work**  Plain sandboxed node --test reported one passing file without individual tests or diagnostics. --test-isolation=none exposed the twelve c0 tests and both counts.

**What I learned**  The normalized JSON comparison must exclude only the top-level ms field.

**What was tricky**  The line measure counts TypeScript sources only. With documentation included wc counts 46,479 lines.

**What warrants a second pair of eyes**  Inspect the six nonempty check fields in blend-before.json.

**Code review instructions**  Reproduce with node --import ./<ticket>/scripts/01-blend-input.mjs tools/candela-o2.mjs --pipeline O2 --json.

## Step 3. Commit the design and move conversion to the callback boundary

The first commit 64ec65c holds the design and before measurements. I then changed requires and eligibility to test the normalized verdict, and function ensures to run as application checks.

**Prompt Context**  Step 1, guide decisions 5D-1(b) and 5D-4(a) for C2.

**What I did**  Removed the derived boolean verdict, public assurance mapping, repeated obligation fields and accepted-result contract. The manager still holds its prepared execution for atomic publication. Moved the value type's name and the Typed Pass import.

**Why**  The runner used to compute a boolean from evidence solely to decide whether to reject and to fill a duplicate result field. One verdict comparison serves all non-contract ensures.

**What worked**  The compiler accepted the new callback signatures, including the baseline timing gate. Existing nine-case unit-law fixtures now walk each driver's returned values recursively.

**What didn't work**  The design commit initially failed at git add with “index.lock': Read-only file system”. Escalated Git access completed the commit.

**What I learned**  Staging the v6 execution and exposing it in a transformation result were independent operations.

**What was tricky**  A v6 contract can record both a rejection and a manager error. Its discharge path still carries that cause. Differential checks report the ordinary PassError.

**What warrants a second pair of eyes**  Compare the contract and function rejection branches in dischargeChecks.

**Code review instructions**  Trace a boolean ensures from functionCheck through evidenceOf to obligations[i].check, then inspect the nine-case shape traversal.

## Step 4. Migrate the domains and preserve their diagnostics

Typed validators now expose their evidence directly. Tix coverage returns native evidence, and its differential carries the original tally as detail. The workbench reports strength even when a checked lowering is owed or errors before checking.

**Prompt Context**  Step 1, decisions 5D-2(a) and 5D-3(a).

**What I did**  Updated the domain readers and their assertions, and ran the original blend tool with its before fixture.

**Why**  A failing Tix counterexample supplies the human-readable step diagnostic. Its tally also feeds optimizeTix's skipped-step report.

**What worked**  Build passed. All blend JSON fields except milliseconds were identical, including every O2 step, six agreement markers and the final tally.

**What didn't work**  `npm run check` initially reported “TS2353: Object literal may only specify known properties, and 'outputId' does not exist in type 'RunContext'.” Used run(step(lowering, { params, outputId }), blocks, { manager }) to preserve the caller's output ID.

**What I learned**  Supplying an output ID is a step option. Step wrapping is necessary even for this one transformation.

**What was tricky**  The synthetic error verdict has no tally or check. Its weakest strength is declared. An owed result obtains its actual strength from the outcome.

**What warrants a second pair of eyes**  Review the failed-tally reason against its counterexample as well as the structured tally.

**Code review instructions**  Compare reference/blend-before.json and blend-after.json excluding ms. Trace the coverage guard and the running-rule all-inconclusive case in tensor/contract.ts.

## Step 5. Exercise all callback sites and audit all nine outcomes

The fixture matrix now compares the complete outcomes of equivalent evidence and shorthand for requires, eligible, ensures, decision eligibility and decision conformance. Both successful and refusing callbacks run at each site. The existing unit-law fixtures also inspect each returned outcome and certificate for a nested boolean ok.

**Prompt Context**  Step 1, new regression tests and all CPU suites.

**What I did**  Ran the suites using scripts/02-verify.sh, then reran the affected framework tests in one process. Used the typed manager's invariant entry point in the assurance test so the check observes the actual recorded result.

**Why**  Removing an exported mapping still requires testing what the manager records for exact, exhaustive, sampled, missing and unknown methods. Comparing whole outcomes catches differences in refusal details as well as status.

**What worked**  The focused rerun passed 27/27. The promise case produced an async outcome and the expected synchronous refusal. The original workbench, tensor and standard-library CPU runs had zero failures.

**What didn't work**  The first `node --test --test-concurrency=2 tests/framework/*.test.mjs` found three failures. cross-transformation reported “Expected values to be strictly deep-equal” with the obsolete expected 'contract' key. one-runner reported “Cannot read properties of undefined (reading 'method')” on ensures.evidence. r3-defects reported “IR data cannot contain undefined” because the new absence fixture passed an explicit undefined property. Updated the result key list, read ensures.check, and omitted the optional property for the absence case.

**What I learned**  Some tests outside the guide's named examples directly enforced the old shape. Their assertions need migration even though their test subject is a driver or a manager.

**What was tricky**  run takes a checked step, and pending checks must keep their ID without executing a callback. Normalizing the callback into a Check when assembling the ensures list preserves both properties.

**What warrants a second pair of eyes**  The nine cases come directly from the existing bare-step unit-law table. Its synchronous promise row yields an exception, so the structural walk applies to its asynchronous result.

**Code review instructions**  Inspect the callback matrices in c1-evidence and decision, then the traversal in c2-chain. The original status, artifact and error comparisons still run.

## Step 6. Commit the implementation and verify its public surface

Commit 3d719de contains the refactor, test migrations and CPU verification script. I reran the public surface measurements and blend comparison on the committed implementation, with the oracle and full suites running in dedicated tmux sessions.

**Prompt Context**  Step 1, final measurements, corpus comparison and build gates.

**What I did**  Checked Prettier on every changed TypeScript source. Rebuilt the compiler, ran the no-emit check, built the site, and compared both complete blend JSON objects after removing ms. Counted all tracked lines as well as TypeScript lines to match both previous reports' conventions.

**Why**  Generated JavaScript is what the tests and unchanged oracle import. Counting both totals makes the results comparable across lanes that include documentation in the source trees.

**What worked**  `npm run build`, `npm run check` and `node tools/build-site.mjs` passed. The site included 50 projects and 17 chapters. The final census was 374 declarations and 186 barrel names. The three source trees lost 118 lines. All sixteen blend step reports and the 100-case final check matched.

**What didn't work**  No further build or measurement failures. For reproduction, the original setup failure from step 1 was `npm ci --offline` with `spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-d-am-irwb-120/node_modules/esbuild/bin/esbuild EPERM`. The original design checkpoint's `git add "$d"` failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p5-d-am-irwb-120/index.lock': Read-only file system`.

**What I learned**  The public surface lost one net name even though the Tix gate now imports declared and the workbench imports Strength. The four declaration removals are the Pass alias, two projections/inference helpers and the exported assurance mapping.

**What was tricky**  The guide's line-count convention and the preceding lane's tracked-file total have different denominators. The report supplies both with and without the public barrel.

**What warrants a second pair of eyes**  Check the final table against c0-laws in reference/framework.log and the oracle output in reference/baseline.log.

**Code review instructions**  Review 64ec65c for the design, 3d719de for code and tests, and the report for per-file rationale.

## Step 7. Close against the oracle and all five suites

The final implementation passed the immutable corpus comparison and all five CPU suite commands. The delivery report includes the source inventory, a separate rationale for every changed test file, the exact census and the remaining integration work.

**Prompt Context**  Step 1, final acceptance and ticket delivery.

**What I did**  Waited for every test process and the baseline oracle to finish. Inspected their exit records, skips and TODO diagnostics. Related the report to the callback boundary, result construction and nine-case test. Confirmed the dedicated tmux server had exited.

**Why**  A suite exit alone would hide the existing skips and phase 5P-2 TODOs. The report distinguishes those cases from the exercised ones.

**What worked**  Five suite exits of 0, 798 passed, 0 failed, three opt-in Candela skips and two framework TODOs. The final `02-baselines.mjs check` printed `no differences`. The expected process cleanup check reported `no server running on /tmp/tmux-1000/irwb120`.

**What didn't work**  No final validation failures. The earlier framework failures and their fixes are in step 5.

**What I learned**  The callback shorthand can survive intact at the input boundary while an entire corpus run and its certificates use one returned check shape.

**What was tricky**  Full-suite logs include the expected assertion diagnostics of the two TODOs. Their result is reported separately from failures by Node.

**What warrants a second pair of eyes**  Integration still owns PassResult removal following the bridge migration. Review the claimed strength of an image error and the Tix signature guard, which both use declared.

**Code review instructions**  Start with reference/02-report.md and the two code-history commits it names. Compare suite-exits.log, baseline.log and both blend JSON files for reproducible acceptance evidence.
