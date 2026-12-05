---
Title: Diary
Ticket: IRWB-131-B
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological implementation, failures, tests and measurements."
LastUpdated: 2026-12-01T07:18:15.202154505-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Establish the contract and the starting census

The first checkpoint fixes the design before changing the runner.

**Prompt Context.**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-122 (T7)). Your step is one of them.
>
> Your ticket is IRWB-131-B. This is a **framework design lane (two cells are building this in parallel; a blind review chooses one)**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md` is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/` (run the CPU ones if useful; do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane 7B, `choose` and `bind` on the chain (T7 guide sections 6.2, 6.3, 6.6, 6.11, 7.6; decisions T7-1, T7-2, T7-5)
> **Wave 1 has merged** (read the reports in `ttmp/2026/12/01/IRWB-125--*` to `IRWB-130--*` that concern you): 7A `src/framework/check/compare.ts` (`compareSampled`, `compareExact`, `hodgesLehmann`, `mannWhitneyCounts`), 7M `src/framework/measure/` (`Observation`, `Session`, `ObservationStore`, `memoryStore`, `Cost`, `exactCost`, `sampledCost`) and `src/framework/node.ts` (`fileStore`), 7C-1 `CudaLoweringParams.schedule`, Q-FW (`composeRelation` refuses unknown kinds; the differential's opt-in `exhaustive` and `soundCompare`; `rewriteInnermost` in `src/stdlib/term/rewrite.ts`), Q-A (`src/query/parser.ts`, `bind.ts`, `print.ts`, `corpus/query/`), Q-B (`src/query/values.ts`, `evaluate.ts`, `observe.ts`, `generate.ts`, `contract.ts`, `normal-form.ts`). The coordinator then moved `exactSum` and `BINARY64` into `src/stdlib/num/` and gave an integral FLOAT literal a `type: 'float'` in the IR (`literalType` in `src/query/ir.ts`). **Wave 2 runs three lanes, four cells** (7B twice, Q-D, Q-E1); they share only `src/framework/index.ts`, where a lane adds exactly the names a domain or domain test of its own imports, one per line (the public-API test refuses a name nothing outside the framework imports). Build `ChooseTerm`, `choose`, `Alternative`, `Proposer`, `ChooseOptions`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation in `src/framework/strategy/chain.ts`, with the decision in a new `src/framework/strategy/choose.ts` that uses 7A's comparisons and 7M's costs (an exact cost: least value, ties to the earlier alternative, margin 0, `proved` with the cost model as premise; a sampled cost: the incumbent stays unless a comparison `holds`, looks 5/10/15, alpha 0.05, margin 2 %). `flatten` must stop at a `choose`. Alternatives run as nested chains without a store and the winner is published once; a `choose` is a discharge point in fused mode; under `pending` the incumbent's pending outcome with reason `pending`.
> **The interface agreed with IRWB-123** (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--*/reference/01-diary.md` step 2, points 1–5), which this lane must meet:
> 1. each refused alternative's record carries its refusing **evidence** (`ChoiceRecord.alternatives[].evidence`), not only a reason string;
> 2. the certificate's relation is the chosen alternative's (law L1), and each alternative's relation is in the record;
> 3. `choose` runs under `runSync` when its cost is exact (no promise anywhere on that path); a sampled cost is async only, and `runSync` given one throws a clear error;
> 4. `bind` records the decided value in the step's report;
> 5. `step()` refuses a relation `transformation()` would refuse (IRWB-123 finding 2; Q-FW did the `composeRelation` half in `relation.ts`).
> Tests `tests/framework/c7-choose.test.mjs`, on the CPU with toy or Typed transformations and scripted costs: the laws L1–L8 of 6.3, each a test; refusals of each kind dropped and recorded with evidence; none accepted; `pending`; the certificate (`choices` absent when no `choose` ran, so no existing certificate test changes); `bind`; point 5. Do not add barrel names (no domain imports these yet: 7T and Q-F will, with their first import). Two cells build this lane independently; write your report so a reviewer can compare designs: every choice you made where the guide left one open, and why.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** as above; every existing chain and driver test unchanged.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. No existing term contains a `choose`, and `choices` is absent unless one ran: the baselines cannot move. Run the check after the change and at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/strategy/chain.ts`, `src/framework/strategy/choose.ts` (new), `src/framework/strategy/index.ts`, `tests/framework/c7-choose.test.mjs` (new). Not `check/`, `measure/` (report a needed change), not any domain file, not `src/framework/index.ts`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-131-B:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did.** Read the intern guide, the reconciled interface, wave-one reports and the runner, cost and comparison implementations. Created the ticket with docmgr. Probed Node, installed the lockfile offline, built the initial checkout and ran c0-laws.
**Why.** The guide's publication alternatives depend on what a storeless pass actually commits.
**What worked.** Node 24.18.0. Twelve census/law tests passed with --test-isolation=none. Framework declarations 383, public names 192, query lines 2424, chain.ts 566 lines, choose.ts absent.
**What didn't work.** `ls -d node_modules dist` reported “No such file or directory” for both. `npm ci --offline --no-audit --no-fund` encountered “spawnSync .../node_modules/esbuild/bin/esbuild EPERM”. Escalated offline installation succeeded. The isolated sandboxed Node test command summarized one file and omitted its diagnostics, so the in-process census was used.
**What I learned.** Publication.commit can run even without an IRStore. A checked branch must own its contract records as well as its candidate.
**What was tricky.** A replay may receive more samples than the first run requested. Slice observations at each look.
**What warrants a second pair of eyes.** Fused publication and nested spanning claims.
**Code review instructions.** Read the design against guide sections 6.2–6.6 and the coordinator's step 2.

## Step 2. Commit the design and implement one-look decisions

The design checkpoint is fa92384. The first implementation splits observing from deciding, so evidence can be recomputed without a sampler.

**Prompt Context.** Step 1.
**What I did.** Committed the note, then implemented exact ranking and the sampled median challenger in choose.ts. The acquiring loop requests prefix sizes from the existing cost.
**Why.** A cached session can already contain 15 samples when replay examines its first five. Sample slicing fixes the look and the evidence counts.
**What worked.** Offline installation and the initial TypeScript build succeeded. No Node-only module is needed by the new strategy.
**What didn't work.** `git add ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters` failed with “fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/r7-7b-am-irwb-131-b/index.lock': Read-only file system”. Escalated staging and commit succeeded.
**What I learned.** Exact observations identify the cost input by its content hash. Sampled keys and deduplication already belong to sampledCost.
**What was tricky.** A shared observation must count for every proposal even when the sampler sees it once.
**What warrants a second pair of eyes.** Early stopping when the best-looking challenger fails rather than returning unknown.
**Code review instructions.** Compare decide and rank with the pseudocode in guide section 6.4.

## Step 3. Carry private publications through the existing runner

Implemented recursive alternatives and bound steps. The fused runner can prepare its suffix on the checked winner while waiting to fold the prefix evidence in order.

**Prompt Context.** Step 1.
**What I did.** Added a private holder for speculative applications, preserved correspondence laziness and added the ordinary step relation check. Bound steps snapshot the decided parameter and record its fingerprint.
**Why.** Replaying a selected term could call an untrusted decider twice. Transferring the held check records makes the checked revision the published one.
**What worked.** Prettier formatted both files. The TypeScript build passed after the name fix.
**What didn't work.** `npm run check` first reported “src/framework/strategy/chain.ts(529,15): error TS2367: This comparison appears to be unintentional because the types '"attempt" | "step"' and '"choose"' have no overlap.” A loop-local term shadowed the outer term. Capturing the outer predicate before the loop fixed it.
**What I learned.** A standalone step's outcome evidence and its certificate evidence can differ in grouping. A standalone choice must return its selected outcome intact.
**What was tricky.** Keeping winner reports in term order when the prefix has reserved slots but has not discharged.
**What warrants a second pair of eyes.** Winner publication, owed applications and cleanup when a check or cost throws.
**Code review instructions.** Follow a two-step alternative through each mode, then follow the losing records through rollback.

## Step 4. Exercise the laws with real expression IR revisions

Fourteen focused tests now pass. They compare revision, relation, evidence, step order and correspondence, and observe actual store history.

**Prompt Context.** Step 1.
**What I did.** Added one test per law plus refusal, pending/owed, certificate, bind, relation validation and sampled driver cases. Built a checked rename transformation on the existing expression adapter. Tried oversupplying twelve samples per call to a 1/5/10 look policy.
**Why.** Counting sampler calls and reading the store detects both hidden remeasurement and speculative publication.
**What worked.** The oversized batch stopped after two looks. The two comparison sample sizes were exactly [1,1] and [5,5], and replay took zero new samples. Stepwise history held the prefix, winner and suffix; fused history held the suffix alone after the origin.
**What didn't work.** `node --test --test-isolation=none tests/framework/c7-choose.test.mjs` initially gave “TypeError: Cannot use 'in' operator to search for 'strength' in true”. The fixture returned a boolean from eligible. Returning ordinary Evidence fixed the fixture and all 14 tests passed.
**What I learned.** Testing the unchanged singleton alongside accepted and refused singletons exposes distinctions between a step's own evidence and its chain conjunction.
**What was tricky.** Exact ties must preserve proposal order even when nested choices change the grouping.
**What warrants a second pair of eyes.** Check replay with observations extending beyond the last requested look.
**Code review instructions.** Start with L5 and L7 for the chain, L2 and L8 for the decision.

## Step 5. Check the implementation checkpoint against the corpus and CPU suites

Committed the first working law suite in f622aa5. The first unchanged-corpus gate passed. Ran all seven CPU suite groups against this build.

**Prompt Context.** Step 1.
**What I did.** Ran the IRWB-039 oracle after the build. Ran the numbered CPU acceptance script in a uniquely named tmux session. Each suite got explicit file arguments excluding every GPU test.
**Why.** Typed and Tix already exercise ordinary step, sequence, attempt and both drivers.
**What worked.** Baseline output was “no differences from .../various/baselines/main.json”. The informational inline timing was 0.562 → 0.924 ms. Passes at this checkpoint: Typed 274, framework 325, workbench 35, stdlib 98, labs 73, query 52, tensor 117. Zero failures; three gated skips.
**What didn't work.** `tmux new-session -d -s irwb-131-b-cpu 'bash ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters/scripts/01-cpu-acceptance.sh'` reported “error connecting to /tmp/tmux-1000/default (Operation not permitted)”. Escalation allowed this named session and subprocess-dependent tests to run.
**What I learned.** The full file-based runs with subprocess permission print individual test counts, unlike the sandbox's isolated census.
**What was tricky.** Keeping GPU suites out while still exercising all seven directories.
**What warrants a second pair of eyes.** Use the final report's counts for the final code; this checkpoint had fourteen new tests.
**Code review instructions.** Read the test file selection loop and the independently maintained baseline script's output.

## Step 6. Audit nested evidence and publication

Review found that reconstructing a winner's obligations from leaf reports loses nested spanning checks. Collecting obligations by position preserves their order, including those checks. A cost may also await a concurrent destination-head change.

**Prompt Context.** Step 1.
**What I did.** Snapshotted output heads before measurement, kept nested obligations as a unit, and retained earlier look inputs when the cost replaced them. Applied the comparison policy to the public generator path as well as runSync. Added tests for held records, nested spanning evidence, stable snapshots of source and destination generations, and all-unknown comparisons.
**Why.** Publication must commit exactly the measured winner. The meaning certificate has to survive embedding in another sequence.
**What worked.** Twenty focused tests passed; site build succeeded. Tests forced a two-advance ABA at the input and a competing write at an output lineage during scoring. Both modes refused those stale writes. A fresh cost replaced [20,10] by [40,20] between looks; replaying the recorded look inputs reproduced both comparisons.
**What didn't work.** Code inspection showed that the first checkpoint appended only leaf obligations and read a cross-lineage target head after timing. Both would lose information. The added tests cover those cases.
**What I learned.** sampledCost with fresh enabled restarts acquisition on every observe call. A single final observation cannot always replay an earlier comparison.
**What was tricky.** The speculative path may have completed real contract checks even when the enclosing fused spanning check eventually refuses.
**What warrants a second pair of eyes.** The optional earlierLooks data appears only when the earlier values cannot be reconstructed by slicing the final observations.
**Code review instructions.** Check the tests for the two generation races, and inspect which publication owns each held record on success and refusal.

## Step 7. Follow a cross-IR winner through a fused suffix

Extending the destination-race test with a same-lineage suffix reproduced a store collision. The suffix must publish against the destination generation observed at selection.

**Prompt Context.** Step 1.
**What I did.** Passed the selected publication operation across same-lineage suffix steps, replacing it when a step enters another lineage. Distinguished a native fork's new lineage from a lowering's existing destination. Tested populated-store replay in fused mode and the independent synchronous driver of runSteps.
**Why.** Recomputing a publication base after timing could silently overwrite another writer. Treating the destination as new refuses a valid revision.
**What worked.** The twenty focused tests passed again. The cross-lineage test now runs a suffix in both modes and exercises both success and a stale destination.
**What didn't work.** `node --test --test-isolation=none --test-name-pattern='cross-lineage' tests/framework/c7-choose.test.mjs` reported “IRError: other already has a head; a prepared revision of another lineage cannot open it” before the fix.
**What I learned.** Fused prepareApplication normally uses the outer input as its publication base. After a selected lowering, that can name a different lineage from the suffix's output.
**What was tricky.** Preserving the generation across several steps while leaving future cross-lineage publications to their own prepared applications.
**What warrants a second pair of eyes.** The last publication callback in fused mode, especially when the winner and suffix share a destination distinct from the origin.
**Code review instructions.** Run the cross-lineage test, then inspect the same-lineage and cross-lineage branches of the final publication.

## Step 8. Measure held publication against rerunning the winner

Committed the publication fixes in be4d03a. A numbered probe measured the two implementation choices on a bound step whose untrusted proposer returns a different legal value on its next call.

**Prompt Context.** Step 1.
**What I did.** Built and ran the probe, using a separate IRStore for the experimental rerun. Started the final CPU acceptance on the committed implementation.
**Why.** The guide leaves rerun versus held publication to the lane. A cached meaning check cannot make a stateful proposer repeat a plan.
**What worked.** Held publication made two preparations for two alternatives, called the decider once and advanced the head once to value 1. Rerunning the selected term increased preparations to three and decider calls to two. Its value was 2 and the revision differed.
**What didn't work.** The rerun did not reproduce the measured revision. This is the negative result of the comparison, with no command failure.
**What I learned.** The distinction is observable without a GPU, even when the cost function itself is synchronous and deterministic.
**What was tricky.** Separating the hypothetical second application from the alternative evaluation so the production runner's counts stand on their own.
**What warrants a second pair of eyes.** The two implementations in the guide are equivalent only with extra assumptions about proposals.
**Code review instructions.** Run node on scripts/02-publication-probe.mjs from the repository root after building.

## Step 9. Submit the verified implementation and review report

The final implementation passed all requested CPU groups, build checks and the corpus comparison. The report gives the choice policy, publication experiment, census and one entry for each new test.

**Prompt Context.** Step 1.
**What I did.** Ran the seven groups on be4d03a with explicit file lists. Rechecked the c0 census, build, tsc, changed-file formatting, site build and baseline oracle. Recorded compact per-suite receipts. Closed both docmgr tasks and the lane ticket.
**Why.** The first full suite preceded the extra publication and replay cases. Acceptance applies to the final source.
**What worked.** 980 passed, zero failed, three existing skips. All 20 choice tests passed. The final source check again printed “no differences from .../various/baselines/main.json”; the informational timing was 0.562 → 1.024 ms. The site built 50 projects and 17 chapters. Framework declarations 393 and public names 192. Query lines remained 2424.
**What didn't work.** An interim log inspection using `tail -1` on multiple files reported “tail: option used in invalid context -- 1”. Reading each complete suite summary individually supplied the final counts. No final validation command failed.
**What I learned.** The ten additional framework declarations include internal-module exports used to replay and acquire observations. No domain importer needs to change in this lane.
**What was tricky.** Keeping full diagnostics on a failed run while committing only the counts from successful CPU groups.
**What warrants a second pair of eyes.** The report describes the provenance fields unavailable through 7M and the eligibility evidence currently exposed by the application runner.
**Code review instructions.** Read reference/02-report.md, reproduce scripts/02-publication-probe.mjs and the c7 suite, then use scripts/01-cpu-acceptance.sh and the unchanged IRWB-039 oracle for the full CPU gate. The submission commit after be4d03a changes ticket files only.
