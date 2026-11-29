---
Title: Diary
Ticket: IRWB-102
Status: active
Topics:
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:17:21.101218214-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Locate the lane guide

The worktree is clean at 2b32508 on p2-c1-am/irwb-102. The named phase 2 guide and probes are absent. I asked for the guide or authorization to use the lane instructions supplied directly.

### Prompt Context

> 1. **The split lowering as a parameter:** `CudaLoweringParams` gains `split?: boolean` (`cuda-contract.ts:109-112`); `lowerTix` calls `scheduleSplitFunction` when it is set; `lowerSplitCuda` (`split-lowering.ts`) becomes a call of the lowering with `split: true`, and the unit's correspondence comes from the composed schedule chain, not the manifest. `LoweringOptions` in `tensor/index.ts` gains the field. **Decision 2C-1a (the coordinator's):** add a `split` port to the lowering contract and change its version, since its inputs change.
> 2. **The fused-sum staging refusal into `fusion.ts`:** one more `refuse(...)` in `fusionPlan`'s term staging for `r.fused`, with the reason the comment in `cuda-source.ts:533-536` states; delete the filter in `emitGroup`.
> 3. **`split-k` on a fused sum. Decision 2C-1b (the coordinator's):** `split-k` leaves fused sums alone (use the shared `exprSig`, delete `splitSig` in `split-k.ts:39-50`), keeping `contract`'s one-rounding-per-term claim. This **changes the pinned test** `tests/tensor/split-k.test.mjs:200-226` ("today's behaviour", decision 4A-1 of phase 1): update its expectations and say in your report exactly what changed and why.

### What I did

Checked the requested path, tracked files and the local ticket directory. Read the coordinator's available round design and created this ticket with docmgr and the explicit November 28 path template.

### Why

The guide sets ownership and required evidence. The worktree is the only authorized source.

### What worked

The docmgr CLI created the ticket and diary. The starting TypeScript line count across framework, Typed and Tix is 42,220.

### What didn't work

`cat ttmp/2026/11/29/IRWB-099*/design-doc/01-*.md` returned `zsh:1: no matches found: ttmp/2026/11/29/IRWB-099*/design-doc/01-*.md`. Searching ignored files and tracked paths found no copy.

### What I learned

The supplied checkout includes the round design and baseline oracle. The installed Node version is v24.18.0.

### What was tricky

The missing documentation has to come from the coordinator within the worktree restriction.

### What warrants a second pair of eyes

Verify the intended guide is supplied for this checkout.

### Code review instructions

Inspect the starting revision and the ticket directory for November 29. No source edits in this step.

## Step 2. Prepare the baseline measurement

Installed the locked dependencies locally to compile and count exports before the lane changes.

**Prompt Context.** See step 1.

**What I did.** Ran `npm ci --offline --no-audit --no-fund` on the original source.

**Why.** Tests import the compiled tree, and neither dist nor node_modules was present.

**What worked.** The approved retry installed six packages from cache.

**What didn't work.** The initial install reported `spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-c1-am-irwb-102/node_modules/esbuild/bin/esbuild EPERM` during the esbuild version check. Retried the same offline command with escalation.

**What I learned.** The locked toolchain is available offline.

**What was tricky.** npm executed the binary and still reported a sandbox process error.

**What warrants a second pair of eyes.** Count exports on the original sources.

**Code review instructions.** Use the C0 laws test on the compiled checkout.

## Step 3. Record the design and starting measurements

The two scheduling functions return the same Scheduled structure, so the split decision can reuse the lowering's existing composition. Attention contains both product reductions and a plain normalization sum. Its regression should distinguish the two.

**Prompt Context.** See step 1.

**What I did.** Inspected scheduleWith, lowerTix, the staging plan, the split signature, corpus attention and the pinned test. Wrote the design note before editing production or test files.

**Why.** Compare the old and new entry points on identical inputs and preserve the arithmetic contract for each fused reduction.

**What worked.** `npm run build` passed. `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` printed 384 exports, 10 passed, zero failed and one existing TODO.

**What didn't work.** Plain `node --test tests/framework/c0-laws.test.mjs` printed a single passing file without the export diagnostic. The in-process reporter exposed the test cases and measurement.

**What I learned.** Both schedule choices expose each changed pass's correspondence. The default and split schedules have distinct memo keys.

**What was tricky.** A split transformation on a whole program can legitimately change the revision while preserving its fused reductions.

**What warrants a second pair of eyes.** The shared LoweringOptions type also appears on checkLowering, outside the explicit index.ts ownership list. Confirm intended API coverage against the missing guide.

**Code review instructions.** Start with the design note, then read scheduleWith and the attention corpus before reviewing the pinned test.

## Step 4. Preserve a source oracle before changing the producer

Committed the design as efab7eb, then captured the old split API's source digest for each corpus function and a warp row sum. The report records the blocked checkpoint.

**Prompt Context.** See step 1.

**What I did.** Ran the numbered source probe on plain and split-k revisions with both settings of fuse. It prints the SHA-256 of the complete source. Its parameter mode will make the same measurement via lowerTixCuda.

**Why.** Comparing two API calls that later share an implementation could allow the same regression on both sides.

**What worked.** The probe produced 28 rows. The four rows per function cover the two boolean choices independently.

**What didn't work.** Staging the design with `git add -- "$d"` and committing with `git commit -m 'IRWB-102: record split lowering design and starting measurements'` initially reported `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p2-c1-am-irwb-102/index.lock': Read-only file system`. The scoped escalated retry succeeded.

**What I learned.** Pre-change source evidence is available for split and unsplit input independently of the coordinator's default-mode baseline.

**What was tricky.** Unsplit inputs alone cannot distinguish the two scheduling choices. The split-k matmul and row sum exercise the contraction and warp paths.

**What warrants a second pair of eyes.** Confirm the guide or its approved replacement before editing.

**Code review instructions.** Run scripts/01-split-source.mjs from the repository root and compare stdout against scripts/01-split-source.before.txt.

## Step 5. Resume on the documented base

The guide and its probes are present. The rebased design commit is ac242ca and the source oracle is ce9ed4c.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Read the guide, lane ownership, design corrections and existing ticket. Checked the runner, split strategy and public wrappers.

**Why.** Confirm both semantic decisions and recover a pre-change oracle before touching source.

**What worked.** The guide confirms the ticket design. Node reports v24.18.0.

**What didn't work.** `tmux -L irwb102-c1 new-session -d -s probe 'exit 0'` printed `error connecting to /tmp/tmux-1000/irwb102-c1 (Operation not permitted)`. The escalated retry exited zero.

**What I learned.** The generated candidate path can use schedule correspondence on both pending and checked applications.

**What was tricky.** Two general checked helpers manually reconstruct options outside lane ownership.

**What warrants a second pair of eyes.** Coordinator input requested on forwarding split in these helpers.

**Code review instructions.** Compare guide §6.1 with the design and the historical source hashes.

## Step 6. Make split scheduling a lowering input

Both split entry points now use the existing lowering and its schedule-chain correspondence. Checked split generation prepares the unit on the runner.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Added the split port and parameter, versioned both declarations at 4, delegated the three split helpers and tested historical source construction and composed correspondence.

**Why.** A single producer should own the unit, its correspondence and the owed or executed check.

**What worked.** `npm run build` passed. The lowering test printed 6 pass and 0 fail. Both source probe modes exactly matched the 28 saved digests. Prettier ran on changed files.

**What didn't work.** No source or test mismatch. The coordinator baseline is running in tmux.

**What I learned.** The existing schedule result contains all links for both strategies, including warp scheduling.

**What was tricky.** The split option chooses a schedule for an already chunked input. Running split-k is a separate pass.

**What warrants a second pair of eyes.** Review the explicit false binding for omitted split and the default fusion choice.

**Code review instructions.** Compare the test’s historical construction with lowerTixCuda, then run the source probe in both modes.

## Step 7. Move the rounding refusal to the fusion plan

The mixed-reduction test exposed the original plan/emitter disagreement. The plan now records the scalar fused sum’s arithmetic reason and stages the neighboring max.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Added the regression before editing, placed the guard after row occupancy classification, then removed only the fused predicate in emitGroup.

**Why.** Storing the exact product in a binary32 term buffer would round it before accumulation.

**What worked.** After rebuilding, all 15 fusion tests passed. Item 1’s baseline printed `no differences` (exit 0). Committed the lowering as f946ad3 and launched the second baseline.

**What didn't work.** `node --test --test-isolation=none --test-name-pattern='a fused product' tests/tensor/fusion.test.mjs` failed on the original with `AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal`, actual `[]`. An overly broad edit then made `node_modules/.bin/prettier --write src/tensor/{cuda-source,fusion}.ts tests/tensor/fusion.test.mjs` report `SyntaxError: Statement expected. (365:4)`. Reapplied only the intended hunk from the current commit, formatted and rebuilt. The first git add and commit also hit the same read-only index.lock diagnostic as step 4 and succeeded with escalation.

**What I learned.** The scalar accumulation and neighboring max staging can be exercised by one group and observed directly in the plan.

**What was tricky.** A row member may count as heavy regardless of staging eligibility. The row-work check stays ahead of the new guard.

**What warrants a second pair of eyes.** Review the reason, reduction ordinal, and neighboring max in the test.

**Code review instructions.** Inspect git diff for cuda-source.ts, then run fusion.test.mjs.

## Step 8. Pin the expression that split-k must preserve

The new expectation fails on the previous matcher for matmul. It compares fused expression trees and checks the only surviving ordinary sum in attention.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Replaced the phase 1 expectation on its original three programs. Deleted splitSig and matched with exprSig. Advanced only the split-k transformation version to 2 because the same input can now yield a different artifact.

**Why.** Removing the fused mark introduced an extra binary32 rounding. Preserving the whole fused node retains the original in-order multiply-add fold.

**What worked.** The shared signature already has a distinct operator for a fused reduction. `npm run check` and formatting of all six TypeScript files passed. The staging commit is 446ca0d.

**What didn't work.** `node --test --test-isolation=none --test-name-pattern='split-k after contract' tests/tensor/split-k.test.mjs` failed against the previous matcher with `AssertionError [ERR_ASSERTION]: matmul`, actual `[]` for the fused nodes.

**What I learned.** matmul and mlp have only fused sums after contract. attention also has the normalization sum z.

**What was tricky.** A whole-program unchanged assertion for attention would hide the intended split of z.

**What warrants a second pair of eyes.** The final checks should exercise both blocks and tail for z and preserve both score and out.

**Code review instructions.** Compare the pinned test on 3879b3f with the new one. Inspect exprSig.op and splitRule’s left-hand side.

## Step 9. Validate the three changes together

The second baseline matched the oracle, and the four requested targeted test files passed on the rebuilt third item. The third baseline and full CPU run are in private, self-terminating tmux sessions.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Ran the C0 measurement, source line count, both formatting and type checks, the build and the four targeted files. Started the suite driver with one Node process per file to keep test counts and file isolation.

**Why.** The three requested semantic properties need direct coverage in addition to an unchanged default-mode corpus.

**What worked.** Targeted tests: 33 passed, 0 failed. C0: 384 exports, 10 passed plus one existing TODO. Source: 42,205 lines versus 42,220. Item 2 baseline: no differences, exit 0.

**What didn't work.** No additional diagnostic.

**What I learned.** The two source-size measures can be reported independently: only tensor source changed.

**What was tricky.** The plain C0 command in the first session summarized the file. The per-file in-process TAP reporter exposes pass and TODO counts.

**What warrants a second pair of eyes.** Review archive receipts by file, including the C0 TODO, and check that no GPU test is present.

**Code review instructions.** Run scripts/02-cpu-suite.sh with bash and one suite name. The wrapper records summaries and preserves the diagnostic on failure.

## Step 10. Check the oracle and the first four suites

The final implementation commit dc84f2b matched the third baseline. Tensor, framework, workbench and standard-library CPU suites completed. Typed continues in its own session.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Inspected the exit markers and counts in archive/, repeated the historical digest comparison on the final build, and audited the six changed production paths against ownership.

**Why.** An unchanged oracle says nothing about the new split cases, while source equality alone does not establish that the earlier default-mode coverage survived.

**What worked.** All three baseline receipts say no differences and exit 0. Both digest comparisons were empty. Tensor 103 passed, framework 234 passed plus one TODO, workbench 34 passed and stdlib 93 passed. All four reported zero failures.

**What didn't work.** An intermediate log-tail command `tail -10` across multiple files reported `tail: option used in invalid context -- 1`; `tail -n 10` worked.

**What I learned.** The workbench suite also built the standalone site through its usual test entry point.

**What was tricky.** Device execution is reserved for merge. The ordinary checkLowering helper still drops split at the explicit ownership boundary.

**What warrants a second pair of eyes.** Verify the documented distinction between the generated split checker and the supplied-unit checker.

**Code review instructions.** Inspect archive/baseline1.log through baseline3.log and compare the tested file names in the receipts against the requested CPU globs.

## Step 11. Close the ticket with the final CPU counts

All 116 requested files completed. Their test summaries total 727 passes, zero failures, three existing opt-in Candela skips and one existing C0 TODO.

**Prompt Context.** See step 1 and the coordinator’s continuation on base 3879b3f.

**What I did.** Compared the sorted test filenames in the logs against the requested non-GPU globs, wrote the report, completed the docmgr tasks and closed the ticket.

**Why.** An exit code alone would miss an accidentally omitted file, a skip or a TODO.

**What worked.** The filename diff was empty. Both suite sessions exited 0. `tmux -L irwb102-c1 list-sessions` reported `no server running on /tmp/tmux-1000/irwb102-c1`. No background process remains.

**What didn't work.** No acceptance failure. GPU checks were deliberately reserved for the coordinator.

**What I learned.** All three skips cover Candela, including the image agreement case in the Typed f32 backend file.

**What was tricky.** Compile-time acceptance of a split option on generic checked paths is broader than the permitted edits to index.ts. The report identifies the two affected sites.

**What warrants a second pair of eyes.** Review the outstanding forwarding limitation before exposing split uniformly through the generic checker.

**Code review instructions.** Read the lane report, inspect the three implementation commits in order and compare archive receipts with the requested CPU file list.
