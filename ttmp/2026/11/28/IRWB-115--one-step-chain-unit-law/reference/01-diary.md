---
Title: Diary
Ticket: IRWB-115
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:01:23.340367496-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the design and establish the checkout

The guide identifies three observable outcome differences and a fourth difference in the application's input bag. The existing step report already contains the outcome that the bare-step path should expose.

### Prompt Context

> ## Your task: lane 5B-1, a one-step chain is its step (guide section 6.2)
>
> The unit law of composition (`seq(s) = s`, design section 4.6) fails on three record fields (guide probe 03: the evidence claim `chain`, the result of an unchanged application, the synchronous driver's error label). In `src/framework/strategy/chain.ts`:
> 1. When the term is a bare `step` (not `attemptStep`, not `seq`, no spanning checks), the outcome is the step's own outcome plus the certificate (decision 5B-1 (a)). `seq(attemptStep(t))` keeps today's behaviour.
> 2. Export `runSteps(term, input, ctx)` (the generator `run` and `runSync` drive), so the bridge and the driver aliases can delegate to it in later lanes; the synchronous driver's error label is the step's (`Pass <id>`) for a bare step.
> 3. `runChain` stops adding `origin` to the application's `inputs` (`originInInputs: true`), but **keeps reading** the old channel (`ctx.origin ?? ctx.inputs?.origin`), because about a dozen callers still pass the origin only as `inputs: { origin }` (finding 21: removing the fallback now would make the meaning check compare a candidate with the head instead of r0).
>
> **Your test first** (as `todo` in a commit before the change, then passing): probe 03's nine cases as a table in `tests/framework/c2-chain.test.mjs`: for each, `run(step(t), a, ctx)` and `applyOutcome(t, a, options)` agree on `status`, every key of `result` (correspondence by pairs), `evidence`, `obligations` (ids, phases, `check`), `refused`, and the error's code and message; under the synchronous driver too, including the error when a step answers with a promise.

- **What I did.** Read guide sections 1–2, 5.3, 6, 9–10, the round design and the archived probe output. Inspected the chain and application generators. Created the dated ticket using docmgr.
- **Why.** The chain already owns certificates and the publication phases. Reusing its report avoids a second application path.
- **What worked.** Node reports v24.18.0. Docmgr used the requested date in its path template. Escalated `npm ci` installed the pinned dependencies.
- **What didn't work.** The initial `npm ci` failed with `Error: spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b1-sm-irwb-115/node_modules/esbuild/bin/esbuild EPERM` during esbuild's postinstall. A probe lookup with `cat "$(rg --files ttmp/2026/11/30 | rg 'IRWB-113.*/scripts/03-')"` failed with `No such file or directory` because it passed both paths as one filename. Selecting the script and archive by extension fixed that lookup. The sandboxed `git add "$ticket"` also hit `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p5-b1-sm-irwb-115/index.lock': Read-only file system` and required escalation.
- **What I learned.** The compatibility fallback and the synthetic insertion of origin are separate operations. Tix's meaning gate already reads the named origin first.
- **What was tricky.** The certificate and the step outcome have independent evidence. Existing certificate composition depends on the certificate summary.
- **What warrants a second pair of eyes.** Check where `finish` is called to confirm every bare-step return has a report.
- **Code review instructions.** Compare the design to guide §6.2. Follow `runChain` through an unchanged result, a refusal and fused publication.

## Step 2 — Reproduce the law and commit its tests

Design commit `6bef5a8` precedes the test additions. I reran probe 03 on a fresh build and converted its fixtures into a test table driven by both Node entry points.

### Prompt Context

See step 1 for the quoted lane requirements.

- **What I did.** Ran `npm run build`, then the unmodified guide probe `03-runner-equivalence.mjs`. Added the nine-case table with two drivers and a separate test for origin passed through either channel.
- **Why.** The probe's summaries can hide missing fields or changes inside evidence. The tests compare whole evidence and obligation records, all result keys, and correspondence by pairs.
- **What worked.** Probe 03 matched its archive, including the planted rejection on blend. The escalated targeted run executed 19 todo tests with zero unexpected failures. Seventeen exposed the intended mismatches, and two exposed a missing analysis manager in the unchanged fixture. This verified Node's todo callback behavior before using the staged test commit.
- **What didn't work.** In the escalated `node --test --test-name-pattern='bare-step unit law|both origin channels' tests/framework/c2-chain.test.mjs` run, assertions reported `AssertionError [ERR_ASSERTION]: result` with `claim: 'chain'` versus `claim: 'typed.cfg'`, `run: a step answered asynchronously; use the asynchronous driver` versus `Pass tensor.inline: a step answered asynchronously; use the asynchronous driver`, and an injected origin where the inputs should be empty. The same sandboxed command exited at file level without running the test cases.
- **What I learned.** All nine fixtures can also run through the other driver. The promise fixture is accepted asynchronously and throws synchronously. The prepared contract embeds closures, so comparisons include the closure fields and their kinds alongside all execution data.
- **What was tricky.** Fresh managers give comparable records without reusing a previous application. The old origin channel is exercised in a contract case and separately with an origin whose artifact id differs from the input.
- **What warrants a second pair of eyes.** Check that the prepared-contract comparison accounts for every field, and that every fixture asserts the intended driver outcome before comparing it to the chain.
- **Code review instructions.** Run the named tests on this commit and confirm the todo bodies fail, then rerun them on the implementation commit.

## Step 3 — Measure the starting checkout

The counting script uses the declaration and export-list rules from the guide and the existing census in `c0-laws.test.mjs`.

### Prompt Context

The acceptance criteria require before and after declarations, the old count, barrel size and source lines.

- **What I did.** Ran `node ttmp/2026/11/28/IRWB-115--one-step-chain-unit-law/scripts/01-count-framework.mjs` before editing framework source.
- **Why.** A committed script makes the new and old counts reproducible from the same files.
- **What worked.** It reported 373 framework declarations and 378 exports by the old rule. The barrel was absent. Framework had 12,443 lines, Typed 24,363 and Tix 5,336, totaling 42,142.
- **What didn't work.** No failures.
- **What I learned.** The guide's predicted new count is correct on this checkout.
- **What was tricky.** The old rule counts listed re-exports per file, and the new rule excludes index files from the declaration tally.
- **What warrants a second pair of eyes.** Check that generator declarations such as `export function*` count under both rules.
- **Code review instructions.** Compare the script regexes with `c0-laws.test.mjs` and rerun the script before and after the source change.

## Step 4 — Return the step outcome and expose the generator

The test-first commit `82c0d0f` added the todo table before the first source edit. The chain now returns the completed report's outcome for a bare step after constructing its certificate.

### Prompt Context

See step 1 for decision 5B-1 and the origin requirement.

- **What I did.** Changed `runChain.finish` to reuse the step's outcome. Removed `originInInputs: true` from preparation. Added `runSteps` and had both drivers use it. The synchronous driver normalizes the term so it can label a bare step with its pass id. Activated the todo tests and rebuilt.
- **Why.** Returning the step report preserves both undefined-valued keys and absent keys, the original evidence and the lazy correspondence getter on the original result.
- **What worked.** The first activated run passed 17 of 19 tests, including the promise label, the origin check, accepted and rejected applications, and both lowering paths.
- **What didn't work.** `node --test --test-reporter=tap --test-name-pattern='bare-step unit law|both origin channels' tests/framework/c2-chain.test.mjs` reported `[badResult] Pass typed.cfg needs an analysis manager` for both unchanged cases. The fixture's initial cfg application lacked a manager.
- **What I learned.** The todo result can hide fixture setup failures. The unchanged fixture now supplies a fresh manager and explicitly asserts that its setup application was accepted.
- **What was tricky.** The outer outcome can use the step's record while certificate evidence still summarizes the chain, including unchanged or refused steps.
- **What warrants a second pair of eyes.** Confirm that fused publication and `onStep` still run in their original order relative to the report, and that a sequence still reaches the aggregated result.
- **Code review instructions.** Inspect the source diff around `finish`, `prepareApplication` and the driver wrappers. Check that the origin fallback remains in place for both the certificate and the prepared application.

## Step 5 — Verify the updated counts and start acceptance

The source grows only in the chain module. The sole new declaration is `runSteps`.

### Prompt Context

The brief requires the before and after counts, builds, non-GPU suites and read-only corpus baseline comparison.

- **What I did.** Re-ran the census script after the framework edit, checked changed-file formatting and added a numbered verification runner. Started the suite and build-check groups in two sessions on an isolated tmux socket.
- **Why.** The isolated socket scopes process ownership. The runner checks every requested suite and excludes GPU test files by suffix.
- **What worked.** The census reports 374 framework declarations, 379 under the old rule and 42,155 source lines. The public barrel is still absent. Changed-file Prettier and `git diff --check` passed. `bash -n` validated the new runner before launch.
- **What didn't work.** No failures at launch.
- **What I learned.** The 13 added source lines all belong to the chain.
- **What was tricky.** The existing exported-name law still has the dropped target as a todo. Its status belongs in the suite totals, and removing it belongs to lane 5P-1.
- **What warrants a second pair of eyes.** Check that the runner's GPU filter covers every excluded filename.
- **Code review instructions.** Run `02-verify.sh` with a writable log directory and each group after building the checkout.

## Step 6 — Confirm the law and prepare the implementation commit

The corrected unchanged fixture passed, and the final probe output matches through the two driver paths.

### Prompt Context

The acceptance criteria require the todo tests to become passing tests and the existing chain suite to retain its assertions.

- **What I did.** Checked the narrow and framework suite logs, then reran the guide probe against the new build. Reviewed the complete test diff against `5e4df2e`.
- **Why.** The narrow tests compare more fields than the probe. The independent probe also checks the manager's summarized records and the throwing adapter.
- **What worked.** The law and origin tests passed 19/19. The framework suite reported 270 passes and one existing todo. Probe 03 reported equal summarized fields, equal manager records where compared, and the same full synchronous promise error. The original test body diff consists exclusively of additions.
- **What didn't work.** No new failures after the fixture fix.
- **What I learned.** The unit law holds for the checked and pending cross-IR applications as well as the Typed and Tix same-IR cases.
- **What was tricky.** The framework suite's total includes the historical count-target todo, which is outside this lane's test ownership.
- **What warrants a second pair of eyes.** Inspect the rejected and pending fixtures to make sure they test distinct outcome variants.
- **Code review instructions.** Compare the activated test table with probe 03 and inspect `npm run build` output before running tests against `dist/`.

## Step 7 — Isolate the formatting warnings

The implementation commit `e59b914` contains the same source and test files as the acceptance runs. The static check and site build returned zero.

### Prompt Context

The brief requires the site build after changing framework source and Prettier on changed files that were formatted before.

- **What I did.** Read the static check, site build and format logs. Compared each warned file to `5e4df2e`.
- **Why.** The changed-file Prettier result and the whole-repository result answer different questions.
- **What worked.** `npm run check` and `node tools/build-site.mjs` succeeded. Local Prettier passed on the changed TypeScript and test files. Comparing the five warned files to the starting commit produced an empty diff.
- **What didn't work.** `npm run format:check` printed `Code style issues found in 5 files. Run Prettier with --write to fix.` It listed `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/ir.ts` and `src/typed/model.ts`.
- **What I learned.** The repository-wide warnings predate the lane. Reformatting those files would expand the assigned scope.
- **What was tricky.** The changed chain file passes formatting even though the package script exits nonzero.
- **What warrants a second pair of eyes.** Confirm the five paths are outside the lane diff.
- **Code review instructions.** Run `node_modules/.bin/prettier --check src/framework/strategy/chain.ts tests/framework/c2-chain.test.mjs` and compare the warned paths to `5e4df2e`.

## Step 8 — Compare the corpus with the read-only oracle

The baseline script finished with zero differences on its compared artifacts and records.

### Prompt Context

The brief requires the IRWB-039 check to run after the build against its existing baselines.

- **What I did.** Read the status and baseline output from the isolated `build-checks` session.
- **Why.** The check exercises the existing application driver and domain chains through the actual corpus rather than only through test fixtures.
- **What worked.** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` exited zero and printed `no differences`. It printed `timing: inline on attention 0.562 -> 2.985 ms per application` separately.
- **What didn't work.** A sandboxed `tmux -L irwb-115 list-panes -a -F '#{session_name} #{pane_pid} #{pane_current_command}'` reported `error connecting to /tmp/tmux-1000/irwb-115 (Operation not permitted)`. Escalated read-only inspection worked.
- **What I learned.** The baseline timing gate still accepts `CheckResult` through `applyTransformationSync`, and neither the Typed nor Tix compared records moved.
- **What was tricky.** The one-shot timing compares against an archived sample and uses the untouched application driver. This run does not measure the chain change's performance.
- **What warrants a second pair of eyes.** Check that the oracle and baseline paths have no changes in the lane diff.
- **Code review instructions.** Run the baseline command after building and verify the `no differences` line.

## Step 9 — Verify the suite totals and record the handoff

All five requested test groups completed with zero failures. The final ticket commit records the evidence for implementation commit `e59b914`.

### Prompt Context

The brief requires suite counts, unchanged old assertions, a read-only oracle, committed deliverables and no background processes.

- **What I did.** Read the TAP summaries from the verification runner. Checked each skip and todo, confirmed the tmux server exited, and checked the source and test tree against the implementation commit. Verified the two coordinator ticket directories have an empty diff.
- **Why.** The run's status and skip reasons show which tests ran, and the source-tree check ties the results to the code in the report commit.
- **What worked.** Framework 270 passes and one existing todo. Typed 273 passes and two existing skips. Workbench 35 passes and one existing skip. Stdlib 93 passes. Tix 109 passes. Every group reported zero failures. The isolated tmux socket has no server running.
- **What didn't work.** No acceptance failures. The three skipped Candela tests are gated by `IRWB_CANDELA=1` or `IRWB_FULL=1` in the existing suite. The old exported-name target remains the framework todo.
- **What I learned.** The existing framework, backend and Tix chain assertions can stay intact when the outer outcome adopts the bare step's evidence and the certificate retains the chain evidence.
- **What was tricky.** Node includes the 19 new tests in the framework total. The focused count measures the same tests separately.
- **What warrants a second pair of eyes.** Compare the two owned source and test paths with the lane scope and check the report's distinction between the explicit sequence node and bare-step execution.
- **Code review instructions.** Start with `e59b914`, read the assertions in the table, then consult `reference/02-lane-5b-1-verification-report.md` for the final numbers and the verification commands.
