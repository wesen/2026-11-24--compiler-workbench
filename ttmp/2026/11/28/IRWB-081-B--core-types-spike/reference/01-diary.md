---
Title: Diary
Ticket: IRWB-081-B
Status: active
Topics: []
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T16:28:52.760227664-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Choose the experiment

The spike will reuse today's runner to expose the boundary between evidence and publication.

**Prompt Context**

````text
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-079). Your step is one of them.

Your ticket is IRWB-081-B. This is a **research spike with three cells**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` is the design of this consolidation round: read sections 1-4 and 7, and the section your lane names. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file.

## Your task: lane 0C, the spike on the core's types (design doc sections 4 and 7.2)
The design proposes six concepts: Artifact, Query, Check, Relation, Transformation, Strategy (section 4.1). This spike tries the three new parts on two real chains before anything is migrated: **evidence** (`Verdict`, `Strength`, `Evidence`, `all`, `firstDecided`, `byParts`, section 4.3), **relations with an anchor** (`Relation`, `composeRelation`, section 4.4), and **`seq` with a certificate in two modes** (`run`, `seq`, `attempt`, `stepwise` and `fused`, section 4.6). Three cells work independently on this brief; the coordinator compares them, and the winner's prototype is the start of lanes 1A and 2A.

1. **Prototype the types additively:** new modules `src/framework/check/` and `src/framework/relation.ts`, and the strategy additions in a new file under `src/framework/strategy/`, re-exported from its `index.ts`. Existing code keeps working unchanged; you change no existing behaviour and delete nothing.
2. **Port two chains onto them**, beside today's code:
   - Tix: `inline ; split-sum ; lower-cuda` on `corpus/tensor/mlp`, with the lowering **left owed** (there is no GPU in this round): its certificate names the origin, its relation is `within` at the origin, its evidence is `unknown` with an owed reason.
   - Typed: the four backend steps (`src/typed/backend/steps.ts`) as one term, `backendChain(options)` exported from `src/typed/backend/index.ts`, run in both modes. `stepwise` must give the image of `lowerImageStepped`, and `fused` that of `lowerImageValidated`; both the same composed correspondence pairs and the same evidence. **J1's symbolic selection check** (`selection: 'symbolic'`, round 6) is `byParts` over blocks with `firstDecided(symbolic, sampled)`.
3. **The question to settle with evidence:** can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)? Show it on the chains, or show where it breaks.
4. **The law tests** in `tests/framework/c0-laws.test.mjs` (lane 0A) are written as `todo` against the sketch's names (section 4.7). Remove the `todo` option from each test your prototype satisfies. You may adapt **names and import paths** in them, and nothing else; list every change in your report. A law you think is wrong: leave its test as `todo` and argue it in the report.
5. **Measure the cost:** `stepwise` against `lowerImageStepped` and `fused` against `lowerImageValidated`, on every corpus project at r0. The gate is within 5% of today's time; report medians and the method.

**Report:** the API as built, with how it differs from section 4.7 and why; which laws hold, which tests you flipped and every change you made to them; the answer to item 3; the cost table; what lanes 1A and 2A should take from your prototype and what they should not.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the flipped law tests passing; the two chains in tests of your own; the cost table; the design note; the answer to item 3.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: everything is additive, and images, CUDA source and revisions are byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** new files under `src/framework/check/`, `src/framework/relation.ts`, a new file under `src/framework/strategy/` and its `index.ts` re-export lines, `src/typed/backend/chain.ts` (new) and `src/typed/backend/index.ts` (export lines), a new Tix chain module under `src/tensor/` if you need one, `tests/framework/c0-laws.test.mjs` (only as item 4 allows), and new tests. Not existing behaviour anywhere: no edits to `analysis-manager.ts`, `transformation.ts`, `differential.ts`, `steps.ts` or any other existing source file beyond the re-export lines.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-081-B:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
````

**What I did** — Read the intern guide and the law fixtures, then created the ticket and design note using docmgr.

**Why** — The existing runner already owns the atomic boundary and the correspondence checks.

**What worked** — The dated ticket and all three documents were created. `node -v` printed `v24.18.0`.

**What didn't work** — `sed -n '/### 7.2/,/#### Phase 2/p' "$f" | head -60` printed `sed: couldn't write 663 items to stdout: Broken pipe` after head exited. The requested lane row and dependencies were already printed.

**What I learned** — Stepped validates selection against the interpreter. Validated normally checks the final image against the emulator.

**What was tricky** — Equal image bytes alone cannot show equal semantic evidence or atomic publication.

**What warrants a second pair of eyes** — Examine how the final design treats the two observations.

**Code review instructions** — Read the committed design before the implementation changes.

## Step 2 — Get a writable Git index and pinned tools

The sandbox allowed edits in the worktree but rejected the Git lock and esbuild's version subprocess.

**Prompt Context** — Step 1.

**What I did** — Retried the design-only commit and then the offline install with targeted escalation.

**Why** — The design must precede code in Git, and the compiler and formatter must match the lockfile.

**What worked** — The design is in `0b99abd`. `npm ci --offline` installed the six packages from cache under escalation.

**What didn't work** — `git add ttmp/2026/11/28/IRWB-081-B--core-types-spike` returned `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/c0-spike-sl-irwb-081-b/index.lock': Read-only file system`. `npm ci --offline` returned `Error: spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c0-spike-sl-irwb-081-b/node_modules/esbuild/bin/esbuild EPERM`.

**What I learned** — Git metadata and process spawning require separate escalation in this worktree.

**What was tricky** — Neither failure indicated missing source or packages.

**What warrants a second pair of eyes** — Confirm the first commit contains ticket files only.

**Code review instructions** — Inspect `git show --stat 0b99abd`.

## Step 3 — Build the term and adapt its checks

The two domains now use one sequencing loop and the same preparation and validation functions they use today.

**Prompt Context** — Step 1.

**What I did** — Implemented evidence combinators, explicit anchored leaves, lazy correspondence, and J1's symbolic-to-differential fallback. Kept the v6 contract in the runner and projected the execution into certificate evidence.

**Why** — Running its invariant directly skips the correspondence requirement and the execution transaction.

**What worked** — Existing differential spec supplies the same generator settings and interpreter comparison for J1 fallback. Each function fallback is evaluated once per application and its evidence is reused only on that function's inconclusive blocks.

**What didn't work** — Initial `npm run check` returned `TS2308: Module './builders.js' has already exported a member named 'attempt'.` It also caught use of `CheckEvidence.id` (`TS2339`), treating the runner's opaque contract receipt as structurally known (`TS2638`), and assuming all conditions have an invariant (`TS2339`). Renamed the builder, read `definition.id`, narrowed the receipt at the projection boundary and checked the condition discriminant.

**What I learned** — An additive prototype must have its own attempt spelling. J1 still needs a way to get selection facts into the check, so the prototype mirrors its weak side table.

**What was tricky** — The function-level fallback gives evidence for execution of the function and only supports a sampled block claim. It cannot prove an individual block.

**What warrants a second pair of eyes** — Inspect method and premise attribution, especially the inherited differential's trap agreement.

**Code review instructions** — Start in `src/typed/backend/chain.ts` and follow the v6 and symbolic branches separately.

## Step 4 — Stage the legacy execution at the store boundary

The first implementation withheld stage artifacts from the caller's store in fused mode, but the manager still committed selection before later checks. A private leaf store now holds that acceptance until the final publication.

**Prompt Context** — Step 1.

**What I did** — Replaced detached immediate commits with a private `IRStore` that captures the legacy acceptance. Added tests for fused final-only artifact publication and rollback after a later check rejects. The new fused path runs the ordinary stage checker in memory and calls the caller's store once for the final image.

**Why** — The runner already supplies a deferred acceptance to its store. Capturing that at the existing boundary is smaller than reimplementing the lifecycle or pretending that detaching the store also detaches the manager.

**What worked** — The rollback test found `rolled-back` in the manager and no image or intermediate artifact in the caller's store. Both modes passed byte, correspondence and evidence comparisons on the positive fixture.

**What didn't work** — `npm run build` reported `TS4058: Return type of exported function has or is using name 'Sequence' from external module` on both domain builders. Exporting the structural result as `ChainSequence` gave declaration emit a name. The first attempt to invalidate v6 coverage by passing an empty entry list failed `node --test tests/framework/c0-laws.test.mjs tests/framework/c0-chains.test.mjs` with `actual 'accepted' / expected 'rejected'`. The IR correspondence constructor adds unmatched entity records, and the current nonempty policy accepts those. The revised test binds the prior artifact under a different identity while leaving the selected instructions valid.

**What I learned** — This is a viable staging seam for one contract execution. Committing multiple effectful legacy receipts in a loop would need a new transaction primitive to be atomic.

**What was tricky** — The manager exposes a provisional record while verification is in progress. Only the acceptance and visibility of the final artifact are deferred. In J1 the runner freezes the selected value, so the facts side table keys on the stable input artifact seen by both prepare and ensure.

**What warrants a second pair of eyes** — Verify that a failed final store write rolls back the staged receipt, and distinguish diagnostic history from accepted executions.

**Code review instructions** — Start at `StagedLeafStore`, then read the last two tests in `tests/framework/c0-chains.test.mjs`.

## Step 5 — Test the laws and probe the contract boundary

Both chains and the fault injections now pass alongside every flipped law. The 0A census still reports the deferred surface target.

**Prompt Context** — Step 1.

**What I did** — Ran `node --test tests/framework/c0-laws.test.mjs tests/framework/c0-chains.test.mjs` and committed the passing prototype as `d98ebf5`.

**Why** — The existing law fixtures constrain the semantics. The new tests compare against both independent baselines and exercise the difference between a differential and a full v6 execution.

**What worked** — 15 pass, 0 fail, 1 todo. The direct differential returned holds for the same selected instructions whose application then rejected because the bound artifact did not match the actual correspondence endpoint. The fused rollback case retained the manager's diagnostic execution without publishing the candidate.

**What didn't work** — No failures in the corrected run. The phase 5 surface assertion remains todo at 424 exports.

**What I learned** — One result vocabulary is compatible with the manager's records. Passing a differential directly cannot satisfy the separate correspondence obligation.

**What was tricky** — The scoped law edits allow the import-path changes to explicit Tix leaves and the strategy builder alias. The test assertions and fixture data remain as submitted by lane 0A.

**What warrants a second pair of eyes** — Review the provisional part-level claim used for full-function sampled fallback.

**Code review instructions** — Read the four positive and negative backend/Tix checks after the law file, and inspect its exact diff against the parent commit.

## Step 6 — Measure all r0 projects

I compared the full staged prototype with both existing execution disciplines. The certificate construction experiment did not meet the budget.

**Prompt Context** — Step 1.

**What I did** — Ran `node ttmp/2026/11/28/IRWB-081-B--core-types-spike/scripts/01-backend-cost.mjs` in an isolated tmux session, using four rotated arms and fresh managers.

**Why** — Interleaving the arms limits drift and compares the modes under the same workload. Lazy pair construction stays outside this measurement for all arms.

**What worked** — Every invocation across 50 projects produced the same image revision. The median of project deltas was +1.79% for stepwise and +55.32% for fused. The raw data preserve the five samples behind each median.

**What didn't work** — The 5% slowdown limit was exceeded by 13 stepwise projects and 47 fused projects.

**What I learned** — Skipping intermediate public writes does not remove the work of computing full stage revisions, projecting entities, and verifying the v6 selection contract. The fused baseline also chooses a different observer.

**What was tricky** — Comparing aggregate medians alone would hide individual stepwise overruns. Small deltas are noisy on the shared host.

**What warrants a second pair of eyes** — A follow-up should isolate how much time comes from the selection differential versus repeated IR preparation and correspondence validation.

**Code review instructions** — Verify the arm rotation and timer boundary in `scripts/01-backend-cost.mjs` and regenerate the report table with `scripts/03-cost-table.mjs`.

## Step 7 — Run the baseline oracle, type check, site build and formatter

The baseline and build checks completed. The scoped formatting check is clean, and the repository-wide check identified six pre-existing warnings.

**Prompt Context** — Step 1.

**What I did** — Ran the coordinator's `02-baselines.mjs check` against the compiled worktree, `npm run check`, `node tools/build-site.mjs`, and `npm run format:check`. Compared the six flagged files to the design-only commit.

**Why** — An additive API can still affect import initialization or bundling. The oracle covers user-facing images, instruction counts and edit records.

**What worked** — The oracle printed `no differences` against `various/baselines/main.json`. TypeScript exited zero. The site built 50 projects and 17 chapters. Prettier accepted all touched source files, tests written for this lane and benchmark scripts.

**What didn't work** — `npm run format:check` returned `[warn] Code style issues found in 6 files. Run Prettier with --write to fix.` The flagged files have no diff from `0b99abd`: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, and `src/typed/model.ts`.

**What I learned** — The framework export census is 424. The cell adds 537 lines across framework and both domains, all under the permitted files.

**What was tricky** — Node's test CLI needs one argument per file. The first tmux loop ran `node --test --test-concurrency=2 $files` with a scalar in zsh and got `Could not find 'tests/typed/analyses-by-part.test.mjs` followed by the rest of the newline-delimited file list. The corrected loop supplies glob results in an array and filters out GPU files before invoking Node.

**What warrants a second pair of eyes** — The oracle separately prints an inline attention wall time. That number is excluded from its comparison and is separate from this ticket's measured backend gate.

**Code review instructions** — Check the report's acceptance table and the source diff against `0b99abd` for scope.

## Step 8 — Finish CPU validation and record the handoff

All five CPU suite invocations exited zero. The remaining acceptance gap is the timing gate.

**Prompt Context** — Step 1.

**What I did** — Ran each suite as `node --test --test-concurrency=2 "${files[@]}"`, with explicit paths and GPU files filtered out, then recorded the counts and updated the ticket.

**Why** — Per-suite results distinguish a shipped test failure from the phase 5 todo and the opt-in Candela tests.

**What worked** — Typed 243 pass, framework 237, Workbench 31, standard library 70, and Tix CPU 91. All five had zero failures. The focused run had 15 pass and zero failures, including every flipped law and all five chain tests.

**What didn't work** — No suite failures in the corrected run. Two Typed and one Workbench opt-in Candela tests skipped. The framework surface-reduction check remains todo.

**What I learned** — The additive modules and re-exports preserve existing CPU paths and the oracle outputs. The current fused strategy is evidence for a transaction seam and a performance counterexample for replacing today's fused backend wholesale.

**What was tricky** — The framework runner prints the failing phase 5 assertion under todo even though the test command exits zero. The standalone acceptance table records the todo separately.

**What warrants a second pair of eyes** — Review the report's recommendation to separate semantic evidence from manager receipts before adopting this API.

**Code review instructions** — Use the report's law table to audit the exact test diff. The final documentation and measurement commit follows code commit `d98ebf5`.
