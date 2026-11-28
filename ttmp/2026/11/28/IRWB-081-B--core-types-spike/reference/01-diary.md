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

**Prompt Context** — “Prototype the types additively” and “can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)?”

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
