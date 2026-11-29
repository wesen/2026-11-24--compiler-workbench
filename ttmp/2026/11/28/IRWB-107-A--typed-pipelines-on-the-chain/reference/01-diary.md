---
Title: Diary
Ticket: IRWB-107-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T16:44:33.959282059-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Establish the migration boundary

Read the phase guide, round design, merged chain and port reports, then traced the four entry points. The branch starts at 717f183.

**Prompt Context** > Replace them with one term builder and one runner, as guide 7.1 sketches:

**What I did** Created this dated ticket with docmgr and recorded the design before editing source.

**Why** Baseline checks must isolate the change made by each migration.

**What worked** Node v24.18.0, npm run build and the c0 census worked. The start is 384 framework names and 42,358 combined lines.

**What didn’t work** npm ci --offline --no-audit --no-fund initially failed with “spawnSync …/node_modules/esbuild/bin/esbuild EPERM”. The approved offline retry installed six packages.

**What I learned** The merged outcome uses result.artifact. The SSA loop preserves 300 characters of raw error text.

**What was tricky** Fused prepares and checks can finish out of order. Stepwise revisions need immediate publication.

**What warrants a second pair of eyes** Review callback order and timestamps with unchanged or ineligible steps between deferred steps.

**Code review instructions** Read the design alongside runChain and the original entry points.

## 2. Move the artifact entry point

runPipeline now builds a sequence of checked attempts and projects the certificate into its existing public step records. Deleted the unused plan module and its sole test.

**Prompt Context** Step 1, migration one.

**What I did** Used the merged strategy API and orThrow, retaining the supplied start, origin, manager and raw rejection text.

**Why** The runner already handles analysis needs, publication and the refusal phase filter.

**What worked** The build passed. Four refusal-matrix tests ran at this boundary, including the three entry points still on their original loops. All seven outcome-consumer tests passed.

**What didn’t work** git rm src/typed/strategy.ts initially reported “index.lock: Read-only file system”. The authorized retry staged the deletion. tmux -L irwb107a new-session initially reported “Operation not permitted”; the approved dedicated session ran the oracle.

**What I learned** The frozen pass registries still permit scoped test plants in the nested obligations.

**What was tricky** An unchanged or refused step must report the preceding revision, including a non-r0 start.

**What warrants a second pair of eyes** Inspect the no-result projection and the preservation plant, which computes loops before applying lvn.

**Code review instructions** Compare each PipelineStep field with the old loop and run tests/typed/outcome-consumers.test.mjs.

## 3. Deliver completed step reports

The framework now times a step and sends its certificate report to an optional observer. The project migration was committed at cf46ccd after baseline1.log recorded no differences.

**Prompt Context** Step 1, decision 2D-2.

**What I did** In stepwise mode the callback runs after publication and cleanup. In fused mode the runner buffers durations and delivers completed reports in term order during final cleanup.

**Why** In fused mode unchanged or ineligible results may arrive before an earlier prepared step discharges.

**What worked** The callback test observed accepted, ineligible, unchanged, accepted under both modes and both drivers. Every callback received the original certificate report.

**What didn’t work** No callback test failed.

**What I learned** Preparation and discharge need separate timing intervals in fused mode to exclude time spent on other candidates.

**What was tricky** The default path should avoid clock reads when nobody subscribes.

**What warrants a second pair of eyes** Fused timing measures each step’s work and excludes the shared final publication.

**Code review instructions** Review the three timing points in runChain and the mixed-status test in program.test.mjs.

## 4. Record Program revisions from the chain

Program.pipeline shares the single-application revision writer, with timing from the chain and check counts from the typed.optimization evidence part.

**Prompt Context** Step 1, migration two.

**What I did** Built enabled entries with their original positions and resolved transformations. Added the gate switch and resolver used by the remaining hosts. Shared the meaning contract between application and pipeline construction.

**Why** An observer writes the accepted prefix immediately, even if another step refuses. Mapping the certificate after the run could lose the prefix on a fault.

**What worked** The eight Program tests passed, including complete revision equality with a single apply apart from ms, and 40/40 counts.

**What didn’t work** npm run build initially reported TS1345: An expression of type 'void' cannot be tested for truthiness and TS2322: Type 'void' is not assignable. A newline after return in meaningContract triggered automatic semicolon insertion. Putting the expression on the return line fixed the build.

**What I learned** The count belongs to the contract evidence part, which carries counts for its single counted invariant.

**What was tricky** Skipped entries occupy public result positions but never reach name resolution or the runner.

**What warrants a second pair of eyes** Inspect the snapshots of assumptions and correspondence when reviewing the shared writer.

**Code review instructions** Compare recordStep with the former applyWithOutcome body and run the two outcome and Program test files.
