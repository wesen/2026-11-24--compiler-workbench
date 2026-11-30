---
Title: Diary
Ticket: IRWB-118
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:59:19.825140242-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide and create the ticket

The guide and current sources establish the unit law and identify the module boundary for the move. I created the dated ticket with docmgr.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-113). Your step is one of them.
>
> Your ticket is IRWB-118. This is a **framework refactor lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md` is phase 5's intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane's section in full; the round's design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.
>
> ## Your task: lane 5B-2, the drivers as aliases of a one-step chain (guide section 6.3)
> Wave 1 merged 5B-1 (IRWB-115): a bare `step` returns its own outcome plus the certificate, and `runSteps(term, input, ctx)` is exported from `src/framework/strategy/chain.ts`. Now make one runner loop:
> - `applyOutcome`, `applyOutcomeSync`, `applyTransformation`, `applyTransformationSync` become thin aliases in `strategy/chain.ts` over `runSteps(step(t, { params, also: o.ensures, outputId }), before, { manager, store, origin, inputs, pending, auditPreservation })`, returning exactly today's `Outcome` (no certificate) or, for the throwing pair, `orThrow` of it; the same-IR and cross-IR overloads keep their signatures;
> - `runApplication` and `runTransformation` (`passes/transformation.ts`) are deleted; `passes/index.ts` re-exports the four drivers from `chain.ts`, so `dist/framework/passes/index.js` keeps them (**the baselines script imports `applyTransformationSync` from there: it must keep working unchanged**);
> - keep the runner's error text for a pending application given a store (check it in the alias), or update the one test that matches it, saying which;
> - `ApplicationCheck` in `transformation.ts` is now identical to `Ensures` (IRWB-116-A's report): fold it into `Ensures`;
> - decision 5B-2 (b): `applyTransformation*` stay as the throwing aliases; `applyOutcome*` stay for now as aliases (5B-3 replaces their three callers in wave 3).
> The import direction stays one way (`strategy/chain.ts` imports `passes/transformation.ts`, never back).
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** the drivers' tests pass unchanged (`one-runner`, `transformation-drivers`, `cross-transformation`, `native-pass-sync`, `c1-evidence`, `c2-chain`); a test that the four drivers and `run(step(t))` agree on the nine cases of 5B-1's table.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them: every baselined pass application goes through the drivers. Run the check after the move and at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/passes/transformation.ts` (the two runners deleted, the drivers moved, `ApplicationCheck`), `src/framework/strategy/chain.ts` (the aliases), `src/framework/passes/index.ts`, `src/framework/index.ts` (names only); framework tests. Not `check/`, `contracts/`, any domain file.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-118:`, as you go, so that your last commit always holds working code. Do not push.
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

Read the intern guide and round design, inspected driver call sites, and created IRWB-118 with `docmgr ticket create-ticket --ticket IRWB-118 --title "Drivers as aliases of a one-step chain" --topics framework --path-template '2026/11/28/{{TICKET}}--{{SLUG}}'`.

### Why

The dated path and the unit law define the documentation and implementation boundaries.

### What worked

Docmgr created the ticket and both documents. The Node and npm version probes reported 24.18.0 and 11.16.0.

### What didn't work

`node --test tests/framework/c0-laws.test.mjs` reached `'test failed'` before the initial build. `npm ci --offline --no-audit --no-fund` reached `Error: spawnSync .../node_modules/esbuild/bin/esbuild EPERM` in the esbuild postinstall. The same install with escalation completed and added six locked packages.

### What I learned

The unit-law table already covers the outcome drivers. Two Typed modules reach the drivers through their defining module and one bridge call reaches the generator slated for deletion.

### What was tricky

The explicit file boundary conflicts with those three dependencies once the old exports disappear. I requested approval for the three minimal edits.

### What warrants a second pair of eyes

Check the strategy-to-transformation import direction and preserve synchronous strategy execution.

### Code review instructions

Start with the guide's §6.3 and compare the actual call sites in `passes/bridge.ts`, `typed/program.ts`, and `typed/backend/compile.ts`.

## Step 2 — Write the design before code

The design keeps the existing generic overloads and the baseline import while choosing the chain's publication path for every driver.

### Prompt Context

See Step 1.

### What I did

Wrote the design note and compared the argument flow and the generator lifecycle. Counted all files under the three source directories with `find` and `wc -l`.

### Why

The chain already implements the framework's application and transaction protocol. Sharing that protocol removes duplicated sequencing.

### What worked

The starting line counts are 13,404 framework, 27,886 Typed, and 5,336 Tix, for 46,626 total.

### What didn't work

No further failures at this step.

### What I learned

A bare step has the legacy outcome, and the chain still accepts both origin channels. The step's nullish parameter fallback needs attention because alias callers can supply null.

### What was tricky

The plan bridge must stay a generator. Delegating into the asynchronous application driver would force it to yield a promise under synchronous plan execution.

### What warrants a second pair of eyes

Check the pending-store diagnostic, null params, and the option mapping in general.

### Code review instructions

Read the design note beside this diary and inspect `runSteps`, `prepareApplication`, and the current four overload sets.

## Step 3 — Commit the design and measure the starting revision

The design is committed as `e045c75`. The original source and tests were still in place for the initial counts.

### Prompt Context

See Step 1.

### What I did

Ran `npm run build` and `node --test tests/framework/c0-laws.test.mjs` after dependency installation, then recorded the two framework counts.

### Why

The count from the actual law test distinguishes framework declarations from names in the public barrel.

### What worked

The build passed, and the census test passed all 12 cases. It printed `framework declarations: 379` and `public barrel names: 186`.

### What didn't work

The sandboxed `git add "$T"` failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p5-b2-sm-irwb-118/index.lock': Read-only file system`. The escalated add and commit succeeded.

### What I learned

The Git index for this worktree needs an escalated write. The repository's Node 24 test runner works with normal child process permissions.

### What was tricky

The first census test needs built output even though the count itself reads sources.

### What warrants a second pair of eyes

Use the same count test and line counting method after the move.

### Code review instructions

Inspect commit `e045c75` for the design-only checkpoint.

## Step 4 — Extend the equivalence law

The nine fixtures now exercise the throwing drivers in both modes. The existing outcome and certificate assertions remain, with an extra key comparison to detect a leaked certificate.

### Prompt Context

See Step 1.

### What I did

Extended `tests/framework/c2-chain.test.mjs` and added explicit diagnostics and null-parameter cases. Ran `node --test tests/framework/c2-chain.test.mjs` against the original implementation.

### Why

Testing before the move establishes the API these aliases must preserve, including owed results and refusal errors.

### What worked

All 18 table rows passed, as did the null-parameter case.

### What didn't work

The first run had one failing assertion. The test expected `Pass c2.cse: a pending application publishes nothing; give it no store`, and the runner returned `[badResult] Pass c2.cse: a pending application publishes nothing; give it no store`. I corrected the new test to pin the complete pre-existing message.

### What I learned

`PassError` prefixes the message with its code. A new check can compare that full message without depending on an error stack.

### What was tricky

A synchronous driver meeting a promise is a fault. The same fixture is accepted by the asynchronous driver.

### What warrants a second pair of eyes

Check both result-bearing and refusal rows through the throwing aliases.

### Code review instructions

Review the table loop and the two focused cases near the end of `tests/framework/c2-chain.test.mjs`.

## Step 5 — Draft the framework move and check its dependencies

I drafted the alias move in the four named framework files. The working test checkpoint is `1a6d6f4`.

### Prompt Context

See Step 1.

### What I did

Moved the four overload sets next to `runSteps`, removed both previous generators, folded the check union into `Ensures`, and repointed the barrels. Ran `npm run check` and the file-specific Prettier check.

### Why

This tests the requested file boundary before editing any out-of-scope files.

### What worked

The compiler reported five missing-export diagnostics, all in the three identified callers. The four edited framework files passed Prettier.

### What didn't work

`npm run check` reported:

```text
src/framework/passes/bridge.ts(20,10): error TS2724: '"./transformation.js"' has no exported member named 'runTransformation'. Did you mean 'Transformation'?
src/typed/backend/compile.ts(12,3): error TS2724: '"../../framework/passes/transformation.js"' has no exported member named 'applyTransformation'. Did you mean 'Transformation'?
src/typed/backend/compile.ts(13,3): error TS2724: '"../../framework/passes/transformation.js"' has no exported member named 'applyTransformationSync'. Did you mean 'TransformationSpec'?
src/typed/program.ts(18,3): error TS2305: Module '"../framework/passes/transformation.js"' has no exported member 'applyOutcome'.
src/typed/program.ts(19,3): error TS2724: '"../framework/passes/transformation.js"' has no exported member named 'applyTransformation'. Did you mean 'Transformation'?
```

### What I learned

Moving the declarations requires changing the three direct call sites. Re-exporting the drivers from the transformation module would reverse the dependency. Keeping a replacement export for the deleted generator would extend the old API.

### What was tricky

An explicit null parameter used to reach a driver's check intact. The draft forwards parameters in the step and the context because the chain falls back to the context for nullish step params.

### What warrants a second pair of eyes

Review the option mapping and trace both ESM edges, from the chain to the application phases and from the plan bridge to the chain.

### Code review instructions

Compare the draft's `applySteps` with §6.3 and check the compiler diagnostics against the callers.

## Step 6 — Verify the pre-move oracle and drivers

The starting build agrees with the baseline oracle and the expanded driver law.

### Prompt Context

See Step 1.

### What I did

Ran the read-only oracle in check mode against the original `dist`, ran the guide's probe 03, and ran the six targeted driver files with `node --test tests/framework/{one-runner,transformation-drivers,cross-transformation,native-pass-sync,c1-evidence,c2-chain}.test.mjs`.

### Why

These checks establish the reference behavior while approval for the three caller edits is pending.

### What worked

The oracle printed `no differences` with the expected baseline path. Its informational inline timing was 0.562 → 0.8 ms per application. The probe agreed on its summarized fields and manager records and reported the same synchronous fault text. The six targeted test files passed 66 cases with zero failures.

### What didn't work

No failures on the pre-move build. The post-move checks depend on the caller updates in Step 5.

### What I learned

The read-only oracle can load and use the passes barrel and the `CheckResult` function check in this worktree.

### What was tricky

The worktree source contains the draft, while `dist` still comes from the original source. The results above describe that original build.

### What warrants a second pair of eyes

Rebuild after resolving the three imports before running the oracle again.

### Code review instructions

For the oracle, use the exact `check` command in Step 1. The pre-move output is recorded in this entry.

## Step 7 — Preserve the draft and restore the working source

The refactor requires a scope decision. I saved the in-scope source edits as a patch so the checkout and the last commit can both keep working.

### Prompt Context

See Step 1.

### What I did

Saved the diff of the four framework files to `scripts/01-framework-driver-move.patch`, checked its reverse, applied the reverse to the worktree, and ran `git apply --check` again to verify that the draft can be restored.

### Why

An uncompiled source move would leave the worktree unusable while waiting for a decision about the three callers.

### What worked

The patch applies cleanly to the current files. The source diff is empty.

### What didn't work

The same five draft diagnostics from Step 5 still prevent qualifying the move until the caller files can change.

### What I learned

The requested behavioral refactor is compatible with the current driver API at the passes barrel, but two Typed files bypass that barrel.

### What was tricky

Only the four draft paths were reversed. The tests and ticket edits stayed in place.

### What warrants a second pair of eyes

Authorize only the missing import and bridge changes needed for this lane. The 5B-3 bridge move remains separate.

### Code review instructions

See the report for the exact scope conflict. Use `git apply --check` with the ticket's draft patch to confirm the checkpoint.

## Step 8 — Verify and record the working checkpoint

The five requested suite groups passed on the restored source with the new tests. The report records which checks need to be repeated once the scope is resolved.

### Prompt Context

See Step 1.

### What I did

Ran `npm run check`, `node tools/build-site.mjs`, and `node $T/scripts/02-non-gpu-suites.mjs` from the repo root. The suite script ran inside the lane's tmux session. Recorded the results and prepared the report commit.

### Why

This establishes that the committed regression coverage and the restored source work across the requested consumers.

### What worked

TypeScript and the site build passed. Typed passed 273 tests with two skips, framework passed 283 with two todos, workbench passed 35 with one skip, stdlib passed 93, and Tix passed 109. All five groups had zero failures. The framework suite reproduced 379 declarations and 186 barrel names.

### What didn't work

`prettier --check "$T/scripts/02-non-gpu-suites.mjs"` initially printed `Code style issues found in the above file. Run Prettier with --write to fix.` Running `prettier --write` on that script alone resolved the formatting check. The post-move checks are pending for the source dependency reason in Step 5.

### What I learned

The suite filter yields 19 Tensor files and excludes every `*-gpu.test.mjs` file in that directory.

### What was tricky

Node's totals include the two 5P-2 todos and the three skips. The report separates those from passes.

### What warrants a second pair of eyes

Use the report's counts as a checkpoint, then verify the final counts on a clean build after the move.

### Code review instructions

See the report for counts and the exact scope blocker. Review the suite filter in `scripts/02-non-gpu-suites.mjs`.

## Step 9 — Apply the draft and resolve the three callers

The coordinator approved the caller edits, and the restored patch now compiles. The plan adapter yields the chain's steps under the interpreter's existing driver.

### Prompt Context

See Step 1 and the coordinator's continuation after run 1, which approves the bridge call and the two Typed import edits.

### What I did

Ran `git apply --check` and applied `scripts/01-framework-driver-move.patch`. Changed the Typed driver imports to `strategy/chain.ts`, the defining module named in the continuation. In the bridge, replaced the old generator call with `orThrow(yield* runSteps(...))` and forwarded the same options.

### Why

The aliases and plan adapter can share the chain loop while keeping the existing plan's contract substitution, pass records and error-code mapping. Direct imports limit the Typed dependency changes to the moved drivers and leave the public-barrel import migration to 5P-2.

### What worked

`npm run build`, `npm run check`, Prettier on the seven changed source files, and `git diff --check` passed. The Typed diff touches import lines only. The bridge keeps the plan's generator protocol.

### What didn't work

The revised source built without the five missing-export diagnostics from Step 5.

### What I learned

The existing chain context can take the plan's argument and contract inputs directly. The bridge can keep `orThrow` and its existing `PassError` catch.

### What was tricky

The alias path must preserve both the legacy pending-store diagnostic and explicit null parameters. The bridge has no pending option, and puts its argument in the chain context so null reaches the application.

### What warrants a second pair of eyes

Check the caller diff in `compile.ts` against the wave's ownership boundary. Check any plan refusal against the unchanged `PassError` mapping.

### Code review instructions

Read `applySteps` and the bridge's generator next to the old `runApplication` loop. Trace the passes barrel to the four declarations in the chain.

## Step 10 — Start validation on the moved runner

The site build passed. I launched the oracle and the driver tests on the compiled modules, and recovered from the first tmux socket failure before starting the non-GPU suite groups.

### Prompt Context

See Step 1 for the verification commands and the sandbox escalation instruction.

### What I did

Ran the read-only baseline oracle, the guide's read-only equivalence probe, the targeted tests and a dedicated tmux session for the suite script. Ran `node tools/build-site.mjs` against the updated framework.

### Why

This exercises the existing passes-barrel loader, both drivers, and the bridge under the plan interpreter after moving all applications to the chain.

### What worked

The site built with 50 projects, 17 chapters and 150 source files. The dedicated tmux launch using escalation succeeded.

### What didn't work

`tmux new-session -d -s irwb118-suites 'node ttmp/2026/11/28/IRWB-118*/scripts/02-non-gpu-suites.mjs > /tmp/irwb118-suites.log 2>&1; printf "%s\n" $? > /tmp/irwb118-suites.exit'` returned `error connecting to /tmp/tmux-1000/default (Operation not permitted)`. I retried with a dedicated socket, `tmux -L irwb118-verification new-session -d -s irwb118 ...`, and escalation.

The first targeted command used `node --test ...` with stdout redirected and then searched for TAP markers. Its actual report listed eight top-level files, all passing, using the spec reporter. I reran the six requested driver files and the counting test explicitly with `--test-reporter=tap` to get the individual-case counts and diagnostics.

### What I learned

An explicit reporter makes the verification commands independent of reporter selection in this execution context.

### What was tricky

The suite wrapper uses `spawnSync` for each group. Launching it in the dedicated session keeps its output and exit status available without touching any other process.

### What warrants a second pair of eyes

Check the per-group pass, skip and todo totals and the oracle's final verdict.

### Code review instructions

Use `scripts/02-non-gpu-suites.mjs` for the suite filter. The six-driver command and the oracle appear in Step 1.

## Step 11 — Measure the moved surface and compare the nine cases

The counting test prints 378 framework declarations and 186 public names. The guide's probe agreed in every case, including the legacy timing gate and the synchronous promise diagnostic.

### Prompt Context

See Step 1 for the measures and the bare-step law.

### What I did

Ran `node --test tests/framework/c0-laws.test.mjs` with escalation, and independently ran it with `--test-isolation=none`. Counted tracked lines with `git ls-files -z` and `wc -l`. Ran `node ttmp/2026/11/30/IRWB-113*/scripts/03-runner-equivalence.mjs` without editing the guide's script or its output file.

### Why

The law's declaration and barrel counts distinguish the removed exported generator from the re-exported driver names. The probe also compares manager records on contract-backed applications.

### What worked

Both counting runs passed all 12 cases and reported 378 declarations and 186 barrel names. Line counts changed from 13,404 to 13,391 in Framework, from 27,886 to 27,881 in Typed and stayed 5,336 in Tix. The TypeScript total fell from 42,620 to 42,602. The public barrel stayed 285 lines. The probe matched all nine cases and retained the same synchronous fault text.

### What didn't work

Default process isolation from the sandbox reported a single passing file for `node --test --test-reporter=tap tests/framework/c0-laws.test.mjs` and omitted the 12 individual tests and diagnostics. Both escalation and `--test-isolation=none` recovered the diagnostics. I used escalation for the normal isolated driver run and the tmux suite session.

`npm run format:check` returned `Code style issues found in 5 files. Run Prettier with --write to fix.` The warnings come from unchanged files: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/ir.ts` and `src/typed/model.ts`. The changed-file check passed.

### What I learned

Only `runTransformation` contributed to the declaration count. `runApplication` and `ApplicationCheck` were private, and the four driver declarations now count in their new file.

### What was tricky

The guide's probe shows summarized fields and manager records. The committed unit law additionally compares the returned keys and the throwing aliases.

### What warrants a second pair of eyes

Check that the public barrel lists just the three driver names already needed by clients. `applyOutcomeSync` stays available through the passes barrel.

### Code review instructions

Use the existing c0 counting test and compare its diagnostics with Step 3. Inspect the only changed test file, `tests/framework/c2-chain.test.mjs`, for the four driver assertions and the two extra regressions.

## Step 12 — Commit and compare the moved runner with the corpus

The implementation commit is `be7b07d`. The first post-move oracle run found no differences in the Typed and Tix corpora.

### Prompt Context

See Step 1 for the oracle command and the rule that its files are read-only.

### What I did

Committed the seven source files and the update to the diary and tasks. Ran the unchanged `node ttmp/2026/11/27/IRWB-039*/scripts/02-baselines.mjs check` on the moved build, then started a separate final build and oracle run on the implementation commit.

### Why

The oracle covers the RV32 images, instruction counts and project edits under three pipelines, plus generated CUDA and Tix optimization revisions. Its timing gate also uses the original passes barrel and a callback that answers `CheckResult`.

### What worked

The first post-move run printed `no differences`. It reported 0.562 → 0.874 ms per inline application as an informational timing. The six isolated driver files passed 66 cases.

### What didn't work

The post-move oracle and the isolated driver run completed without errors.

### What I learned

Both the corpus paths and the oracle's own call through the passes barrel work with the drivers in their new module.

### What was tricky

The timing varies between runs and is excluded from the oracle comparison. I recorded it as output without treating it as a speed guarantee.

### What warrants a second pair of eyes

Confirm the final oracle output agrees after rebuilding and that no oracle files appear in the lane diff.

### Code review instructions

Inspect `be7b07d` for production source changes and `1a6d6f4` for the test expansion. The implementation commit leaves the historical draft patch intact.

## Step 13 — Finish the non-GPU suites

The dedicated suite session completed all five groups, with 793 passes and zero failures.

### Prompt Context

See Step 1 for the five test groups and the GPU exclusion.

### What I did

Read the pass, fail, skip and todo summaries from the dedicated session's output. Checked that the suite script exited zero. Recorded the counts in the report.

### Why

The suite groups cover both chain callers and plan clients beyond the targeted driver tests.

### What worked

Typed passed 273 cases with two skips, framework passed 283 with two todos, workbench passed 35 with one skip, stdlib passed 93 and Tix passed 109. The framework group printed 378 declarations and 186 public names.

### What didn't work

No test failed or was cancelled. The three skips and two todos match the pre-move checkpoint.

### What I learned

The plan bridge's route through the chain works in the Typed strategies, the framework interpreter and Tix scheduling tests as exercised by these suites.

### What was tricky

The suite count distinguishes passed cases from skips and todos and excludes the GPU test files at collection.

### What warrants a second pair of eyes

Compare the group totals with Step 8 and inspect the bridge's `contractRejected` handling alongside the existing plan tests.

### Code review instructions

Run `node ttmp/2026/11/28/IRWB-118*/scripts/02-non-gpu-suites.mjs` from the repo root after a build.

## Step 14 — Verify the final build and file the report

The fresh build on `be7b07d` produced the same oracle result as the first post-move check. The final commit records the acceptance without further source or test changes.

### Prompt Context

See Step 1 for the final oracle run, report and commit requirements.

### What I did

Ran `npm run build` followed by the oracle check in the final tmux session. Updated the ticket index, report, tasks and changelog. Compared the files tested at the implementation commit with the files staged for the report commit.

### Why

This verifies the moved runner from a fresh build and gives the coordinator one report covering the code, test counts, API measurements and merge follow-up.

### What worked

The final oracle printed `no differences` and an informational timing of 0.562 → 0.819 ms per inline application. The report includes all five suite totals and the changed-test inventory.

### What didn't work

No failure in the final build or oracle check.

### What I learned

The two post-move checks matched the same read-only oracle. The worktree's source and tests stayed at the verified implementation between the checks.

### What was tricky

The guide and oracle directories are read-only for this lane. The report records measurements from their existing commands.

### What warrants a second pair of eyes

Review the bridge change and the still-pending wave 3 move. The coordinator runs the GPU suites at merge.

### Code review instructions

Read `analysis/01-5b-2-report.md` for acceptance and compare the implementation with the pre-move checkpoint `f0fbc7c`. The documentation commit contains only ticket files.
