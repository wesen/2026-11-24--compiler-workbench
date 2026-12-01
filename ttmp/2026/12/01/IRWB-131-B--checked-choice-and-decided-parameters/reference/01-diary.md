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
Summary: ""
LastUpdated: 2026-12-01T07:18:15.202154505-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Establish the contract and the starting census

The first checkpoint fixes the design before changing the runner.

**Prompt Context.** “Build `ChooseTerm`, `choose`, `Alternative`, `Proposer`, `ChooseOptions`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation in `src/framework/strategy/chain.ts`, with the decision in a new `src/framework/strategy/choose.ts` that uses 7A's comparisons and 7M's costs (an exact cost: least value, ties to the earlier alternative, margin 0, `proved` with the cost model as premise; a sampled cost: the incumbent stays unless a comparison `holds`, looks 5/10/15, alpha 0.05, margin 2 %).”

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
