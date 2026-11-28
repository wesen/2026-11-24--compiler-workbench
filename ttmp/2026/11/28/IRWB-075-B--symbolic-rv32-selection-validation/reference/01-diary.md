---
Title: Diary
Ticket: IRWB-075-B
Status: active
Topics:
    - verification
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:50.324786422-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide and choose the validation boundary

I read the round 6 guide, inspected selector tiling and both lowering entry points, and created the ticket with docmgr.

**Prompt Context**

> **The question:** can selection be validated exactly per run, by symbolic evaluation per block (translation validation, Necula), and how much does it cost?
> - Evaluate each `typed.blocks` block and the machine code selected for it symbolically into terms over the same inputs (the block's live-in values and memory), and compare them up to the RV32 bit-vector semantics: normalize both with the term library (`src/stdlib/term`) and the decision procedures round 5 added (`src/typed/rules/decide.ts`: polynomial normal forms over Z/2^32, shift congruence), with memory as a sequence of loads and stores.
> - Where the comparison cannot decide (a construct the normal forms do not cover), say so: the result is *inconclusive*, and the sampled check stays as the fallback for that block. Report the share of blocks decided.
> - A bug is located to the first instruction whose term differs.
> - **Normal forms over terms:** `polynomial` in `decide.ts` reads rule patterns (`Pat | Tpl`), not arbitrary terms, so you need a term-generic version (domain-independent parts in `src/stdlib/term`).
> - **Range facts are premises:** selection drops division-by-zero and overflow tests where value ranges prove them unnecessary, so the check is exact *relative to those facts*: record them as the check's premises (which analysis, which fact), not as silent assumptions.

**What I did.** Ran `node -v`, probed `docmgr ticket create-ticket --help`, then created the ticket and two documents.

**Why.** The pass runner already has the needed publication gate and analysis needs.

**What worked.** Node reported v24.18.0. Docmgr accepted the fixed date path template.

**What didn't work.** No failed commands.

**What I learned.** Prologue code precedes block labels and can define constant homes used later.

**What was tricky.** Instruction provenance can locate a mismatch but cannot be a premise for equality.

**What warrants a second pair of eyes.** The distinction between unequal normal forms and a proved error.

**Code review instructions.** Start with the sibling design note and the selection contract in steps.ts.

## Step 2 — Commit the design and establish the build

The design commit landed before implementation. The linked-worktree Git index and esbuild postinstall needed the escalated executor.

**Prompt Context.** See step 1.

**What I did.** Committed `949a71d` with the ticket, then installed the locked packages with `npm ci --offline`.

**Why.** The user required the design to be committed first and the build uses the local lockfile.

**What worked.** Both operations succeeded with escalation. The subsequent TypeScript build passed.

**What didn't work.** The first `git add` reported `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/r6-j1-sl-irwb-075-b/index.lock': Read-only file system`. Sandboxed `npm ci --offline` reported `spawnSync .../node_modules/esbuild/bin/esbuild EPERM`.

**What I learned.** The shared Git object directory's writability does not imply that the linked checkout's index lock is writable.

**What was tricky.** The failed index operation must stop code changes until the design commit exists.

**What warrants a second pair of eyes.** Verify the design commit precedes the implementation.

**Code review instructions.** Inspect the design commit and compare its supported domain to the report.

## Step 3 — Implement parallel block evaluation and integrate the obligation

The implementation uses canonical word terms and an ordered effect trace, with a deliberately narrow recognizer for trap guards and register-only calls. The check runs only when explicitly enabled.

**Prompt Context.** See step 1.

**What I did.** Added the term-generic polynomial kernel, block term arena and selector validator. Hooked the same validator into both lowering entry points and reused the differential invariant for the unresolved functions.

**Why.** A term mismatch is incomplete evidence. Each reported error carries a concrete block-boundary witness, and uncertainty retains sampled checks.

**What worked.** Both endpoints use the same selection checker. The plain TypeScript check passed during implementation.

**What didn't work.** An early `node --test --test-isolation=none tests/typed/selection-symbolic.test.mjs` started before the new build finished. The old output reported `actual 'rv32.mach-agrees', expected 'rv32.symbolic-selection'`. The first draft of the test also accessed `result.evidence.find` and reported `TypeError: Cannot read properties of undefined (reading 'find')`. The runner exposes `result.obligations`, and the updated command builds before testing.

**What I learned.** The runner's direct obligation callback lacks the declared facts in its context. The opt-in checker reads the same facts from the manager cache. The existing differential invariant accepts a rooted case generator.

**What was tricky.** Division overflow's two branches skip the same trap. Intermediate registers may be defined on only one successful path, so those bindings are invalidated at the join.

**What warrants a second pair of eyes.** Review partial proof boundaries for memory faults, trap guards and register-only call effects.

**Code review instructions.** Start at `validateSelection`, then follow `checkBlock`, then inspect the opt-in integration in `steps.ts`.

## Step 4 — Test the fault sites and narrow range premises

The first fresh focused run rejected all five mutations. The branch and guard were located correctly, while the arithmetic faults were attributed to the following ABI result move.

**Prompt Context.** See step 1.

**What I did.** Ran `npm run build && node --test --test-isolation=none tests/typed/selection-symbolic.test.mjs`. Changed localization to preserve the earlier producer when consecutive writes under the same cover carry the same term. Changed range handling to consume a fact only when skipping its source guard in effect order.

**Why.** A copy must not hide the producer. A fact at one source site must not silently simplify machine guards at another site.

**What worked.** Inverted branch, missing zero guard, range-premise evidence, rooted fallback, and an equivalent change of 32 to a variable shift amount all passed in the initial fresh run.

**What didn't work.** The three arithmetic localization assertions reported `The input did not match the regular expression /instruction 4 /.`, with actual text `bb:f.0, instruction 5 (addi): block observation differs`.

**What I learned.** A return's ABI move can share both statement and value IDs with the arithmetic instruction.

**What was tricky.** Multi-instruction tiles carry the same cover on partial computations. The diagnostic must distinguish a new completed value from a transparent copy.

**What warrants a second pair of eyes.** Check the difference between source-site proof premises and machine diagnostics.

**Code review instructions.** Read the plant assertions and the candidate selection in `checkBlock`.

## Step 5 — Probe the corpus and prove signed power-of-two division

The first r0 measurement exposed a missing premise beyond trap removal. The five flagged clean blocks contained a bare arithmetic shift selected for division by a power of two, under a nonnegative-dividend range.

**Prompt Context.** See step 1.

**What I did.** Ran `node ttmp/2026/11/28/IRWB-075-B--symbolic-rv32-selection-validation/scripts/01-measure.mjs r0`. Inspected the `ra[0] >= 0` branch in the selector and added the signed-power-of-two identity. The source proof uses the sign-derived bias for an unrestricted dividend and records the analysis interval when using the nonnegative shortcut.

**Why.** Comparing the bare shift for arbitrary signed words manufactured block states outside the condition selection used.

**What worked.** The initial corpus run built 50 byte-identical images and every full and rooted sample accepted. It established 1505 of 1845 block proofs before the extra arithmetic identity.

**What didn't work.** The initial run printed `"different": 5`, including `bb:meter.2, instruction 9 (srai): block observation differs` and four blocks in chess-search. Its rejection witnesses were outside the selector's nonnegative premise. The report uses the rerun after fixing this.

**What I learned.** Range-dependent arithmetic needs named premises as much as range-dependent trap elimination.

**What was tricky.** Negative signed inputs need a bias of 2ᵏ − 1 so that arithmetic shifting rounds toward zero. The bias is harmless for overflow because it is only added to a negative dividend.

**What warrants a second pair of eyes.** Check the zero, negative endpoints and negative-divisor case in the power-of-two proof.

**Code review instructions.** Read `powerOfTwo` in selection-symbolic.ts and the test for the nonnegative premise.

## Step 6 — Qualify the focused checker and measure the corpus

The final built validator passed all focused tests. The 50-project r0 probe established 1535 of 1845 blocks with zero clean-program rejections.

**Prompt Context.** See step 1.

**What I did.** Ran `npm run build`, `node --test tests/typed/selection-symbolic.test.mjs`, and the r0 command in step 5. Ran the long corpus and suite commands in ticket-specific tmux sessions.

**Why.** The focused tests pin the actual mutated instruction index in both lowering paths. The corpus run measures isolated stage costs, fallback work, premises and image identity.

**What worked.** Nine focused tests passed. All five mutations were reported at selected item 4 in their fixture. The probe had no failures and asserted that all 50 images exactly matched direct compilation. Range premises were recorded in nine blocks.

**What didn't work.** The first final-build pane's `status=$?` assignment used Zsh's read-only status parameter. The pane exited before writing the build status marker. Restarting the command with `build_rc=$?` unblocked the qualification panes.

**What I learned.** The signed-power-of-two identity increased exact coverage by 30 blocks against the preceding experiment, including the five blocks that had invalid witnesses.

**What was tricky.** These are isolated check timings inside a single corpus process. The end-to-end lowering paths also pay for framework obligations and whatever extra image check the caller requests.

**What warrants a second pair of eyes.** Check the address model, the prologue's constant-home rule, and the narrow control-flow recognizer before considering a default switch.

**Code review instructions.** Reproduce the plant table and coverage with the commands in the report.

## Step 7 — Commit the implementation and identify the remaining arithmetic

Commit `d3477f0` records the implementation and focused tests. The repeat corpus probe traced all three residual arithmetic blocks to multiply-high division by 7 or 10.

**Prompt Context.** See step 1.

**What I did.** Committed the working implementation, extended `scripts/01-measure.mjs` to print the relevant opcodes and literal divisors, and reran its r0 command.

**Why.** The generic unresolved-term label alone did not identify which construct held back the last three blocks outside frame functions.

**What worked.** The second sweep returned the same coverage and zero failures, with all three remaining sites containing `mulh`.

**What didn't work.** The first Python edit of the probe expected the formatted loop to span two lines and failed with `AssertionError`. The replacement was corrected to match the Prettier output.

**What I learned.** Stack frame arrays account for 307 of 310 unresolved blocks. General magic division would close only three more r0 blocks.

**What was tricky.** Concurrent load materially changed wall times. The report identifies each sweep and gives ratios as well as absolute times.

**What warrants a second pair of eyes.** Compare the two timings as measurements of this checkout rather than a stable performance guarantee.

**Code review instructions.** Read the report's coverage table and reproduce the probe from the ticket's scripts directory.

## Step 8 — Close qualification and record the decision

The final build, baseline oracle, five requested suites, type check and site build all exited successfully. Exact block coverage clears the research threshold.

**Prompt Context.** See step 1.

**What I did.** Ran the baseline oracle and each area's explicit test file list under `node --test --test-concurrency=1`, filtering out `*-gpu.test.mjs`. Ran `npm run check`, `node tools/build-site.mjs`, and the targeted Prettier check. Recorded the results and limitations in the report.

**Why.** The opt-in obligation must preserve existing images, revisions and correspondence records.

**What worked.** The oracle printed `no differences`. Typed passed 242, framework 221, workbench 31, stdlib 67, and non-GPU tensor 75, all with zero failures. TypeScript and the site build succeeded.

**What didn't work.** No final qualification command failed. Two Typed Candela tests and one workbench Candela test were skipped by their existing opt-in conditions.

**What I learned.** Rooted fallback retains sample coverage for the unresolved functions while avoiding most of the full sample cost at r0.

**What was tricky.** The corpus target can prove a block's exact boundary without proving every internal subterm. Diagnostic localization can be less precise on compound tiles.

**What warrants a second pair of eyes.** Revisit the frame-address relation before adding frame proofs and validate multiply-high division independently of the selector.

**Code review instructions.** Read the qualification, plant, coverage and cost tables in the report, then inspect the implementation commit and the nine focused tests.
