---
Title: Diary
Ticket: IRWB-110
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T20:43:31.508396503-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-110 diary

## Step 1 · Reproduce the certificate and choose the design

The starting build reproduced both strength readings on `first-steps`. I chose a declaration on the existing spanning check and used the existing chain runner to decide when the evidence refers to the same claim.

### Prompt Context

```text
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-108). Your step is one of them.

Your ticket is IRWB-110. This is a **framework design lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-108--consolidation-phase-3-queries-3b-the-differential-s-cases-as-queries-3c-definitions-by-content-and-the-memo-maps-3d-tix-memos-as-queries-s2-analysis-manager-split/design-doc/01-phase-3-intern-guide-caches-as-queries-on-the-runtime.md` is phase 3's intern guide: read sections 1-3, section 10 (file ownership), section 11 (findings) and your lane's section in full. **Phase 3 is lean by the user's choice:** deletions first; lanes 3R, 3B, 3D's queries and S2 are deferred, so where the guide assigns something to them, it is out of scope unless your brief says otherwise; its probes are in `ttmp/2026/11/29/IRWB-108--consolidation-phase-3-queries-3b-the-differential-s-cases-as-queries-3c-definitions-by-content-and-the-memo-maps-3d-tix-memos-as-queries-s2-analysis-manager-split/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-108 ticket (the guide and its probes; you may run the probes).

## Your task: lane 3E, two checks of one claim (guide section 9.1)
Under selection by elimination, `lowerImageValidated`'s certificate reads `holds/declared` although its spanning end-to-end check established the chain's claim at `sampled` (guide probe 03, item 2): the chain combines step parts and spanning evidence with `all`, whose strength is the weakest part's. Evidence for one claim from the composed steps and from a direct check of that claim are alternatives, not conjuncts.
1. **`either(claim, ...parts)`** in `src/framework/check/evidence.ts`: fails if any part fails (at the strongest failing strength); else holds at the strongest holding strength; else unknown. State and test its laws (commutative, associative, idempotent; how `unknown` behaves); show or refute monotonicity in the graded order used by `firstDecided` (`evidence.ts:121-131`) and say which.
2. **The chain** (`src/framework/strategy/chain.ts`): a spanning check may declare the relation it establishes (`spanning(term, ...)` with an `establishes` relation, or a field on the check; your design, stated in your note). When every spanning check establishes the chain's composed relation (same kind, observation, anchor at the chain's input, and bound for `within`), the certificate's evidence is `either('chain', all('steps', ...stepParts), all('spanning', ...spanParts))`; otherwise today's `all`. Keep the parts visible for premises.
3. **Typed's backend** (`src/typed/backend/chain.ts`): the end-to-end spanning check declares that it establishes `exact(typed.run)` at the input.
**The coordinator accepts the consequence the guide names:** with symbolic selection on a fully decided program, the certificate rises from `holds/sampled` to `holds/proved`. Say in your report which tests, if any, saw a strength change, and why it is correct.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** `either`'s laws in `tests/framework/c0-laws.test.mjs` (or a new `c3-either.test.mjs`); in `tests/framework/c2-chain.test.mjs`, a spanning check that establishes the composed relation gives `either`, one that does not (or a different observation) gives today's `all`; in `tests/typed/backend-chain.test.mjs`, the elimination certificate reads `holds/sampled`. Write them as `todo` first, in a commit before the implementation, then pass them.
- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; 377 at `p3-base`), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (42,109 at `p3-base`). Every changed test listed with what changed and why. Phase 3 is a deletion phase: delete what your change makes unused.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane should not change them (no baselined path reads a certificate); run the check anyway.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/check/evidence.ts`, `src/framework/strategy/chain.ts`, `src/typed/backend/chain.ts` (the spanning check's declaration only); the tests named above. Not `passes/`, `contracts/`, other Typed files.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-110:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
```

### What I did

Read the requested guide and design sections, traced the runner and relation definitions, created the dated docmgr ticket, and ran the existing probes 03 and 04 against the starting build.

### Why

The evidence join needs its own algebra. The runner already knows the contributing steps, anchor and spanning obligations.

### What worked

Node v24.18.0 built the current checkout. Probe 03 reproduced holds/declared under elimination and holds/sampled under symbolic selection. Probe 04 measured 377 names and 42,109 TypeScript lines. The repository's current `export *` check barrel exposes additions from `evidence.ts` without its own edit.

### What didn't work

`npm ci` initially failed with `Error: spawnSync .../node_modules/esbuild/bin/esbuild EPERM` from the esbuild postinstall version check. Repeating `npm ci` with sandbox escalation succeeded. The sandboxed `node --test tests/framework/c0-laws.test.mjs` printed one file-level pass without its inner diagnostics. Probe 04 independently verified the initial census. A run with escalation is needed for test counts.

### What I learned

A `within` relation uses the origin anchor, which can name the input's revision. The existing discharge stops at the first refusal and its error identifies the failed obligation.

### What was tricky

The graded order ranks strength ahead of verdict. The requested join ranks failure ahead of a hold, so improving one input can lower the output in the graded order.

### What warrants a second pair of eyes

Check the anchor guard and the distinction between the candidate's semantic evidence and refusal to publish it.

### Code review instructions

Read the design note, then read `Relation`, the evidence order documented on `firstDecided`, and the spanning block in `runChain`.

## Step 2 · Commit the design

The design landed at `60bbcf4` before any source or test edits.

### Prompt Context

See step 1. The design note must be committed first.

### What I did

Staged the docmgr index, tasks, changelog, early diary and design note on the current branch.

### Why

A separate design commit makes it possible to compare the intended semantics with the implementation.

### What worked

The escalated `git add` and `git commit -m 'IRWB-110: design evidence alternatives for one chain claim'` succeeded.

### What didn't work

The same command in the sandbox failed at staging with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p3-e-sm-irwb-110/index.lock': Read-only file system`.

### What I learned

Git mutations need sandbox escalation in this worktree.

### What was tricky

The working files were writable, while the linked Git index was outside the worktree directory.

### What warrants a second pair of eyes

Verify the design commit's ancestry relative to the test and implementation commits.

### Code review instructions

Inspect `git show 60bbcf4 --stat` and the design note.

## Step 3 · Capture the pre-implementation failures

Five new tests run as TODO. They exercise the evidence algebra, both chain modes and both validated backend strengths.

### Prompt Context

See step 1. TODO tests precede implementation.

### What I did

Added two law tests in `c0-laws`, two chain tests in `c2-chain`, and one validated-backend test in `backend-chain`. Ran:

```sh
node --test --test-reporter=tap --test-name-pattern='either|spanning evidence|validated backend|surface is reported' tests/framework/c0-laws.test.mjs tests/framework/c2-chain.test.mjs tests/typed/backend-chain.test.mjs
```

### Why

The nine verdict/strength pairs exhaust the finite algebra. The relation cases distinguish a declaration from a structural match and exercise every field. The backend regression measures the observable certificate.

### What worked

The escalated rerun printed 377 exports, one pass, zero failures and five expected TODO failures.

### What didn't work

An initial formatting cleanup omitted the opening `test(` from the appended law test. The command above reported `SyntaxError: Unexpected token ')'` at `c0-laws.test.mjs:280`. Restoring the opener passed `node --check tests/framework/c0-laws.test.mjs`. The corrected TODO run showed `either is not a function`, `'all' !== 'either'`, and elimination's actual `declared` versus expected `sampled`.

### What I learned

The test source has pre-existing formatting drift in `c0-laws`. The new blocks use Prettier formatting and the prior tests keep their original text.

### What was tricky

The old runner already rejects a failing or unknown spanning check, so the new refusal test must distinguish the outcome evidence from the semantic certificate.

### What warrants a second pair of eyes

Check that the first-steps fixture proves selection fully under symbolic mode and that the algebra assertions compare premise sets.

### Code review instructions

Run the focused command above on the TODO commit. The TODO failures should reproduce the missing implementation.

## Step 4 · Commit the TODO regressions

The red tests landed at `eb52329` after the design and before compiler code changed.

### Prompt Context

See step 1. The requested order is design, TODO tests, then implementation.

### What I did

Staged only the three test files and the diary, then committed them with `git commit -m 'IRWB-110: pin evidence alternatives with TODO regressions'`.

### Why

The chapter of history before implementation records the behavior gap independently of the fix.

### What worked

The escalated commit succeeded and reported four changed files.

### What didn't work

No failures in this step.

### What I learned

The TODO mechanism exercises the real failing assertions while keeping the test command successful.

### What was tricky

The law tests import the combinator inside the TODO body so an absent export is a test failure at the right boundary.

### What warrants a second pair of eyes

Verify that the implementation commit changes the TODO registrations without weakening the test bodies.

### Code review instructions

Inspect `git show eb52329` and compare it with the implementation commit.

## Step 5 · Implement the evidence algebra

The join takes the maximum by verdict priority and then strength, keeps both sources in its parts, and unions their premises.

### Prompt Context

See step 1, item 1.

### What I did

Added `either` to `src/framework/check/evidence.ts` and enabled the two law tests.

### Why

A single pass can choose the deciding part, and the existing premise-union helper retains assumptions from every part.

### What worked

The focused test run passed the algebra laws across all nine verdict/strength values and the graded-order counterexample.

### What didn't work

No failures in this step.

### What I learned

Choosing the strongest unknown when all parts are open keeps literal core idempotence. The graded order itself treats the strengths of all unknowns as equivalent.

### What was tricky

The laws describe verdict, strength and premise sets. The evidence tree intentionally retains input order and nesting.

### What warrants a second pair of eyes

Verify that the winner's reason and the retained parts give enough diagnostic context even when multiple parts tie.

### Code review instructions

Read `either` and the two final tests in `c0-laws.test.mjs`.

## Step 6 · Match spanning claims and declare the Typed check

The strategy now certifies two sources as alternatives only when their relations match. Spanning discharge still determines refusal and publication.

### Prompt Context

See step 1, items 2 and 3.

### What I did

Added the optional declaration to spanning checks. Kept the spanning aggregate separate from the step parts and joined the two at certificate construction on a match. Attached the existing input-anchored exact `typed.run` relation to Typed's existing image check.

### Why

The strategy already knows the composed relation and the check path already owns the transaction. Changing only the evidence combination avoids adding a second checker.

### What worked

`npm run build` passed. The three edited test files gave 34 passes, zero failures and the existing round census TODO. Both chain modes preserved the refusal and kept the certificate result absent in the failure and unknown cases.

### What didn't work

No failures in this step.

### What I learned

A required check can leave the candidate unpublished even when the steps supply deciding evidence for its semantic claim.

### What was tricky

Literal anchor equality must be paired with an input revision check for origin-anchored relations. Input-anchored relations still qualify when a separate origin is supplied.

### What warrants a second pair of eyes

Examine the unknown-span refusal test and confirm that consumers use the outcome status for publication.

### Code review instructions

Read `runChain`'s finish function and spanning block, then `backendTerm` and the final tests in `c2-chain`.

## Step 7 · Measure the new certificate and framework surface

The read-only guide probes showed precisely the two expected strength changes, with one new framework export.

### Prompt Context

See step 1. Compare with the starting probe and census.

### What I did

Reran IRWB-108 probes 03 and 04, read the surface diagnostic from the focused test run, and ran `npm run check` and `node tools/build-site.mjs`.

### Why

The corpus oracle checks produced artifacts and edit records. The probes and direct tests separately check certificate evidence.

### What worked

Probe 03 measured elimination holds/sampled from steps holds/declared and spanning holds/sampled. Symbolic selection measured holds/proved from steps holds/proved and spanning holds/sampled. Probe 04 and the test reported 378 exports. Source lines total 42,160 (framework 12,440, Typed 24,396, Tix 5,324). TypeScript checking and the site build passed. The site build reported 50 projects and 17 chapters.

### What didn't work

No failures in this step. The site build used escalation for esbuild.

### What I learned

The existing manager record and premise tests still pass, and the standing round-wide export target remains an expected TODO.

### What was tricky

The phase's line metric counts only TypeScript. Counting every tracked source asset includes tables and yields a different number.

### What warrants a second pair of eyes

Compare the reported strengths with the two underlying groups and verify that no existing expected strength needed editing.

### Code review instructions

Build and rerun guide probes 03 and 04 and the focused test files.

## Step 8 · Commit the implementation and start the acceptance runs

The compiler changes landed at `5eaf1d4`. The read-only baselines and CPU suite runs are in dedicated tmux sessions.

### Prompt Context

See step 1. Commit working code as you go and cover the named suites.

### What I did

Committed the three source changes, enabled the five regressions, and started `irwb110-baselines` and `irwb110-cpu`. The CPU session runs `node --test --test-reporter=tap` once per requested suite with files selected by `rg --files tests/<suite> -g '*.test.mjs' -g '!*-gpu.test.mjs'`. The baseline session invokes the IRWB-039 script in check mode after the build.

### Why

Separate runs preserve per-suite counts and allow the full corpus check to proceed alongside them.

### What worked

The framework run finished with 250 passes, zero failures and the existing round TODO. The implementation commit succeeded.

### What didn't work

The sandboxed `tmux list-sessions -F '#{session_name}' | rg '^irwb110-'` returned `error connecting to /tmp/tmux-1000/default (Operation not permitted)`. The escalated query found both sessions.

### What I learned

The isolated Node runner supplies the individual test diagnostics under escalation.

### What was tricky

The baseline compares emitted CUDA source by CPU. GPU tests and the remote CUDA runner are excluded.

### What warrants a second pair of eyes

Check the baseline exit status and per-suite totals in the final report.

### Code review instructions

Review `git show 5eaf1d4` and the baseline command in the report. Compare the framework totals with the passed and TODO entries in the TAP summary.

## Step 9 · Verify the corpus against the oracle

The baseline script reported no differences and exited successfully.

### Prompt Context

See step 1. Compare against the checked-in oracle in read-only mode.

### What I did

After the build, ran:

```sh
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
```

### Why

The individual certificate tests do not check every emitted image, implementation trace and Tix revision.

### What worked

The script printed `no differences from …/various/baselines/main.json` and exited 0.

### What didn't work

No failures in this step.

### What I learned

The certificate change does not affect the sampled execution counts, emitted CUDA sources, image hashes, edit records or Tix revisions verified by the oracle.

### What was tricky

The script also prints an informational timing. Its comparison deliberately ignores timing.

### What warrants a second pair of eyes

Confirm that the baseline path is the checked-in `main.json` and the script ran with `check`.

### Code review instructions

Run the command above after `npm run build`. Check for exit 0 and the `no differences` output.

## Step 10 · Finish the CPU verification and record the handoff

All five CPU suites completed with exit 0. The final report records the test and census deltas and the exact acceptance commands.

### Prompt Context

See step 1. End with a report, suite counts and a working last commit.

### What I did

Read each TAP summary, checked the generated report against the results, and completed the docmgr tasks. Removed the temporary test logs after recording their counts.

### Why

The separate TAP summaries distinguish real failures, opt-in skips and the pre-existing round-wide TODO.

### What worked

Framework passed 250 tests with one TODO. Typed passed 272 with two opt-in skips. Workbench passed 35 with one opt-in skip. Stdlib passed 93 and Tix CPU passed 106. Zero tests failed. The scoped Prettier check and `git diff --check` passed.

### What didn't work

No failures in this step.

### What I learned

The skip markers belong to existing opt-in Candela tests. Every new regression ran and passed.

### What was tricky

The framework TAP output marks the existing census target `not ok ... # TODO`. The summary separates it from the zero failures.

### What warrants a second pair of eyes

Check the report's before and after counts, test inventory and interpretation of the symbolic increase.

### Code review instructions

Review `5eaf1d4` for source and test changes and the verification report for the acceptance commands. The final commit adds ticket documentation only.
