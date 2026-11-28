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
Summary: ""
LastUpdated: 2026-11-28T16:29:06.508795914-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Choose the experiment

The two reference backend implementations use different observations for selection. Sharing their summaries would obscure that difference.

**Prompt Context.** “can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)?” The requested evidence includes both chains, the coordinator's laws, r0 timings, the CPU suites and byte-identical baselines.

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
