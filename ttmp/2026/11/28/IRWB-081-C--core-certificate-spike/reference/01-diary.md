---
Title: Diary
Ticket: IRWB-081-C
Status: active
Topics:
    - compiler
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological design, implementation, measurement and acceptance evidence."
LastUpdated: 2026-11-28T16:29:06.508795914-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Choose the experiment

The two reference backend implementations use different observations for selection. Sharing their summaries would obscure that difference.

**Prompt Context.**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-079). Your step is one of them.
>
> Your ticket is IRWB-081-C. This is a **research spike with three cells**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` is the design of this consolidation round: read sections 1-4 and 7, and the section your lane names. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file.
>
> ## Your task: lane 0C, the spike on the core's types (design doc sections 4 and 7.2)
> The design proposes six concepts: Artifact, Query, Check, Relation, Transformation, Strategy (section 4.1). This spike tries the three new parts on two real chains before anything is migrated: **evidence** (`Verdict`, `Strength`, `Evidence`, `all`, `firstDecided`, `byParts`, section 4.3), **relations with an anchor** (`Relation`, `composeRelation`, section 4.4), and **`seq` with a certificate in two modes** (`run`, `seq`, `attempt`, `stepwise` and `fused`, section 4.6). Three cells work independently on this brief; the coordinator compares them, and the winner's prototype is the start of lanes 1A and 2A.
>
> 1. **Prototype the types additively:** new modules `src/framework/check/` and `src/framework/relation.ts`, and the strategy additions in a new file under `src/framework/strategy/`, re-exported from its `index.ts`. Existing code keeps working unchanged; you change no existing behaviour and delete nothing.
> 2. **Port two chains onto them**, beside today's code:
>    - Tix: `inline ; split-sum ; lower-cuda` on `corpus/tensor/mlp`, with the lowering **left owed** (there is no GPU in this round): its certificate names the origin, its relation is `within` at the origin, its evidence is `unknown` with an owed reason.
>    - Typed: the four backend steps (`src/typed/backend/steps.ts`) as one term, `backendChain(options)` exported from `src/typed/backend/index.ts`, run in both modes. `stepwise` must give the image of `lowerImageStepped`, and `fused` that of `lowerImageValidated`; both the same composed correspondence pairs and the same evidence. **J1's symbolic selection check** (`selection: 'symbolic'`, round 6) is `byParts` over blocks with `firstDecided(symbolic, sampled)`.
> 3. **The question to settle with evidence:** can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)? Show it on the chains, or show where it breaks.
> 4. **The law tests** in `tests/framework/c0-laws.test.mjs` (lane 0A) are written as `todo` against the sketch's names (section 4.7). Remove the `todo` option from each test your prototype satisfies. You may adapt **names and import paths** in them, and nothing else; list every change in your report. A law you think is wrong: leave its test as `todo` and argue it in the report.
> 5. **Measure the cost:** `stepwise` against `lowerImageStepped` and `fused` against `lowerImageValidated`, on every corpus project at r0. The gate is within 5% of today's time; report medians and the method.
>
> **Report:** the API as built, with how it differs from section 4.7 and why; which laws hold, which tests you flipped and every change you made to them; the answer to item 3; the cost table; what lanes 1A and 2A should take from your prototype and what they should not.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** the flipped law tests passing; the two chains in tests of your own; the cost table; the design note; the answer to item 3.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: everything is additive, and images, CUDA source and revisions are byte-identical.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** new files under `src/framework/check/`, `src/framework/relation.ts`, a new file under `src/framework/strategy/` and its `index.ts` re-export lines, `src/typed/backend/chain.ts` (new) and `src/typed/backend/index.ts` (export lines), a new Tix chain module under `src/tensor/` if you need one, `tests/framework/c0-laws.test.mjs` (only as item 4 allows), and new tests. Not existing behaviour anywhere: no edits to `analysis-manager.ts`, `transformation.ts`, `differential.ts`, `steps.ts` or any other existing source file beyond the re-export lines.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-081-C:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did.** Read the consolidation guide, the law fixtures, backend checks and the runner's deferred verification. Created the ticket and design. Probed Node (v24.18.0), docmgr's path template and offline dependency installation (six packages installed).
**Why.** The existing runner owns correspondence restriction and publication.
**What worked.** Existing manager verification supports deferCommit.
**What didn't work.** `rg ... src/typed/backend/validate-selection.ts` reported “No such file or directory”. The module is select-check.ts.
**What I learned.** Tix defaults to fixed tolerance. The certificate must name whichever rule actually ran.
**What was tricky.** The strategy index already exports attempt with a different signature.
**What warrants a second pair of eyes.** The transaction boundary around the selected intermediate.
**Code review instructions.** Compare the design with runTransformation's ensures and publication phases.

## 2. Encode the evidence and relation laws

Evidence conjunction selects its verdict first and takes the minimum strength over just the deciding parts. Relation composition retains the last origin bound through input-relative exact steps.

**Prompt Context.** Step 1.
**What I did.** Implemented the two algebras, ordered fallback and per-part counts. Enabled the seven corresponding law fixtures.
**Why.** The fixtures quantify over all nine verdict/strength combinations, including unusual unknown strengths.
**What worked.** All seven properties passed.
**What didn't work.** The first design commit command, `git add ...`, failed with “Unable to create .../index.lock: Read-only file system”. Approved Git access produced a0a774c.
**What I learned.** Conjunction has a unit even for zero parts.
**What was tricky.** Choosing the weakest strength across *all* inputs would let an unrelated declared hold weaken a proved failure.
**What warrants a second pair of eyes.** Cases where observations differ have no composed claim.
**Code review instructions.** Run the exhaustive tests in c0-laws.

## 3. Run the two chains

The same phase-0 plan interpreter drives both modes. The fused application holds the selected-stage execution in prepared state until it can publish the image.

**Prompt Context.** Step 1.
**What I did.** Added application checks, versioned strategy leaves, a Tix running-bound chain and a Typed chain. J1 calls validateSelection with its analysis facts and a differential fallback per affected function.
**Why.** The manager owns correspondence coverage and transactional execution records. Rechecking only its invariant would bypass both.
**What worked.** Nine activated laws passed including both chain fixtures. The surface goal remained todo.
**What didn't work.** `npm run build` reported “error TS2554: Expected 3 arguments, but got 2.” Passed the differential generator its count. The first tmux probe reported “error connecting to /tmp/tmux-1000/irwb081c (Operation not permitted)”; a separately approved ticket socket worked.
**What I learned.** Fused mode can use the pending runner to construct each private cross-IR artifact.
**What was tricky.** Function checks have no manager execution today. Successful differential checks carry case counts inside the invariant's execution.
**What warrants a second pair of eyes.** A function sample cannot locate a disagreement in a particular block.
**Code review instructions.** Inspect applicationCheck, then compare the staged commit with publishAccepted.

## 4. Measure the cost of private artifacts

The initial all-project sweep completed without a compilation error. Its per-project median ratios were 1.064 for stepwise and 1.644 for fused at their median across projects.

**Prompt Context.** Step 1.
**What I did.** Timed all four entry points with a fresh manager per call, one warm-up for each implementation and four measured order rotations. Committed the raw timings and prototype at 97bedcb.
**Why.** Four rotations give every implementation each position in the batch once. No other ticket benchmark was started while this sweep ran.
**What worked.** The image-only path leaves certificate correspondence composition lazy, matching the old stepped getter. All 50 projects produced a row.
**What didn't work.** Only 23 stepped rows and zero fused rows met the 5% gate in the first sweep.
**What I learned.** The pending runner still calls prepareCross on every stage, which hashes, projects, and relates the intermediate IR. Old validated lowering uses ordinary machine values for these stages. Their check workloads also differ.
**What was tricky.** GC and other activity on the shared host affect individual timings. The run measures total cost and cannot apportion it between causes.
**What warrants a second pair of eyes.** Do not infer the cost of the algebra alone from this comparison.
**Code review instructions.** Inspect scripts/01-r0-cost.mjs and the four raw arrays per project in reference/cost.jsonl.

## 5. Preserve the endpoints and avoid copying execution snapshots

The tuple returned by seq now carries its input, intermediate and output types through run. The manager exposes the check list directly in accepted obligations, avoiding two reads of its execution snapshot.

**Prompt Context.** Step 1.
**What I did.** Added a compile-only probe for a good chain, wrong input and disconnected leaves. Gave J1 evidence its block subject. Split the symbolic selection factory out of backendChain. Exposed the origin to application checks and used the existing checks on the stepped result for the certificate.
**Why.** Checking the certificate for a well-typed chain is possible without erasing the result to Artifact of unknown. Reading prepared.execution eagerly refreshes and freezes a complete snapshot.
**What worked.** npm run check and the endpoint probe passed. Before this change the four dedicated tests passed, including rollback on a planted late failure.
**What didn't work.** The accepted case alone did not distinguish an enforced cover from decorative metadata. Added a negative test using correct selected code with an empty mapping.
**What I learned.** A leaf under attempt needs both its input and its output accepted by its successor.
**What was tricky.** Retaining the block subject through firstDecided, whose aggregate claim has one static id.
**What warrants a second pair of eyes.** The cast from the interpreter's unknown output is justified by the checked sequence and the transformation implementations.
**Code review instructions.** Run scripts/02-chain-types.ts through tsc as specified in its header and inspect c0-chains.test.mjs.

## 6. Force the certificate and audit the store boundary

An untimed corpus pass compared what the timing loop deliberately leaves lazy. All 50 r0 projects matched both reference revisions, four pair sets and the complete evidence tree.

**Prompt Context.** Step 1.
**What I did.** Ran the endpoint probe, case-scope counterexample and corpus comparison. Read the cross-IR publication path again and added the same head/generation capture to fused publication, with a repeated-run assertion. Application now exposes its anchored relation alongside the origin.
**Why.** Publishing a second image to an existing lineage requires a checked head; the initial store test only opened a new lineage.
**What worked.** The initial corpus check found no differences. Emptying the cover mapping was rejected by the manager even with correct selected code.
**What didn't work.** Inspection showed the first fused publication always passed undefined as its base. IRStore explicitly rejects that call on an existing lineage with “already has a head; a prepared revision of another lineage cannot open it”. Added the final candidate's head and generation before its checks.
**What I learned.** The check-only claim and the transaction that publishes it have separate lifetimes. The manager can reject a contract before any prepared handle exists.
**What was tricky.** The plan interpreter and store are separate; capture the head at candidate preparation, not after awaiting the entire plan.
**What warrants a second pair of eyes.** Group commit for two independent v6 executions remains outside this prototype.
**Code review instructions.** Compare the repeat-publication assertion in c0-chains with the cross branch of runTransformation.

## 7. Qualify the final source

The final build retained the repeated-publication fix and passed the compile-only endpoint probe. Its separate 50-project certificate comparison matched both images, both modes' full evidence and the composed pairs.

**Prompt Context.** Step 1.
**What I did.** Rebuilt, repeated the entire timing sweep, ran the forced-map corpus comparison, and reran the focused checks. Committed the final source and probes at e656f94.
**Why.** The qualification needed to exercise the final store behavior without timing the corpus comparison.
**What worked.** Nine newly activated laws and five additional tests passed. The third timing sweep yielded +3.77% stepwise and +60.31% fused at the median across projects, with 27/50 and 0/50 passing the per-project gate.
**What didn't work.** An attempted queued tmux shell command left no final timing file. Inspecting with `tmux -L irwb081c list-sessions` returned “no server running on /tmp/tmux-1000/irwb081c”. No shell diagnostic for that session was retained. Running the commands through scripts/07-qualify.sh under Bash with its own capture produced the final evidence.
**What I learned.** Improving a formerly unknown proof can overturn an earlier sampled hold. Probe 05 demonstrates why the information-order monotonicity sentence does not apply to prioritized mixed-strength evidence.
**What was tricky.** The gate compares individual project medians. An overall median inside 5% does not certify all projects.
**What warrants a second pair of eyes.** Interpret the cost gap alongside the different check workloads and report the shared-host uncertainty.
**Code review instructions.** Recreate the table with script 04, then run script 06 separately to force all maps.

## 8. Close the evidence record

All five requested CPU suites completed against the final build, and the coordinator's oracle printed `no differences`. The negative performance result remains the deciding migration constraint.

**Prompt Context.** Step 1.
**What I did.** Checked the five summaries, the baseline and site receipts, the final corpus comparison, the reproducible cost table and the diff against the validated source commit. Recorded the file inventory and qualification in the report.
**Why.** Existing baselines do not compare evidence or manager records. The dedicated and corpus checks cover those separately.
**What worked.** 672 tests passed, zero failed, three existing Candela gates skipped and one phase-5 TODO remained. The design, report and diary passed docmgr frontmatter validation. The final script printed “Qualification complete”.
**What didn't work.** The per-project cost gate failed for 23 stepped projects and all 50 fused projects. No oracle differences or suite failures needed repair.
**What I learned.** One common invocation can preserve the checks if the application coordinates staged publication. Evidence alone cannot replace the manager protocol.
**What was tricky.** The surface TODO appears under Node's failing-test diagnostics while its process succeeds. The printed counts distinguish it from a failed acceptance test.
**What warrants a second pair of eyes.** The proposed lazy intermediate mechanism needs an independent performance experiment before adoption.
**Code review instructions.** Start with the report's cost table and manager comparison, inspect the repeated-publication and empty-cover tests, then reproduce the final sweep with Bash scripts/07-qualify.sh from the worktree root.
