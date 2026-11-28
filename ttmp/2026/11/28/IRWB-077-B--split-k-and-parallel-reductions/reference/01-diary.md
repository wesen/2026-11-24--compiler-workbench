---
Title: Diary
Ticket: IRWB-077-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:02:28.172126344-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1 — Read the task and commit the design

The guide describes the two-phase contraction and the warp mapping. The checked-in model already supports per-extent widths. I narrowed tree recognition to a balanced expression built from existing sums and additions.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.
>
> Your ticket is IRWB-077-B. This is a **research lane on the GPU**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.
>
> This is a research lane with two cells working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next. **The GPU** (an NVIDIA GB10 on a remote machine, reached by `tools/cuda-remote.mjs` over ssh) is shared with one other lane this round. Correctness runs may overlap; **every timing run must use `--timed`**, which holds an exclusive lock on the GPU for the run. Keep runs short, and do not run the whole GPU suite more than you need to.
>
> ## Your task: T10, split-K and parallel reductions (BACKLOG T10)
> `split-sum` (`src/tensor/passes.ts`) reassociates a sum explicitly, checked under tolerance; since round 5 the tolerance can be the **derived bound** (`src/tensor/error-bound.ts`, `meaningGate(origin, relation, { rule: 'running' })` in `src/tensor/contract.ts`). A split-K GEMM is a split-sum program lowered with one block per partial sum; a warp-parallel tree reduction is a nested split.
>
> **The split model (read before designing):** the split width is now **per extent** (`width` on `blocks`/`tail` extents, `extentWidth` in `src/tensor/model.ts`, checked by `ir.ts`; the default is still 4, so existing programs are unchanged; `tests/tensor/split-width.test.mjs`). `split-sum`'s guard accepts only a sum over one whole `dim` axis, so splits do not nest today, and `contractionForm` (`cuda-contraction.ts`) refuses split programs, so a split matmul falls back to scalar code. Write your `split-k` pass (any width, nested splits for tree reductions) **in its own module** under `src/tensor/`, not in `passes.ts`. The FMA lane changes one line of `cuda-contraction.ts` (the accumulation, `acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264); leave that line to it.
>
> **The question:** can the lowering choose block- and warp-level parallel reductions from the split structure alone, stay **exact against the split program**, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain?
> - Lower split programs (through the schedule IR, `src/tensor/schedule.ts`, `strategy.ts`, `cuda-source.ts`, `cuda-contraction.ts`) to split-K and warp-shuffle or shared-memory tree reductions.
> - The lowering is checked **exact** against the split program (the existing `tensor.cuda-meaning`); the split is checked against the origin under the derived bound.
> - Behind an option or a new strategy entry: today's lowering and its CUDA source stay as they are.
>
> **Measure:** GPU time (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions (softmax, layernorm where present) against today's kernels and cuBLAS; whether both relations hold on every corpus program.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** the timing table (kernel, today, yours, cuBLAS where it applies); both relations hold on the corpus; the design note.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: CUDA source of the existing lowering is byte-identical.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/tensor/schedule.ts`, `src/tensor/strategy.ts`, `src/tensor/cuda-contraction.ts`, new reduction-lowering modules under `src/tensor/`, `src/tensor/cuda-source.ts` (the reduction emission only), and tests. Not `src/tensor/passes.ts`, `evaluate.ts`, `error-bound.ts`, `ir.ts` or `model.ts` (the FMA lane adds an operation there now; the per-extent split width you need is already there), the accumulation line of `cuda-contraction.ts` (the FMA lane), `src/framework/` or `src/typed/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-077-B:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

### What I did
Read IRWB-074, parsed the current model/evaluator and schedule entry points, created this ticket with docmgr and ran `npm ci` and `ssh -o BatchMode=yes -o ConnectTimeout=5 manuel@bling true`.

### Why
The design needed to respect the scope boundary while accommodating dynamic and ragged reduction lengths.

### What worked
Node v24.18.0, dependency installation, docmgr ticket creation with the fixed date path, and SSH succeeded.

### What didn't work
`ls -d node_modules` initially printed `ls: cannot access 'node_modules': No such file or directory`. Running `npm ci` installed the locked dependencies.

### What I learned
A tail extent binds one enclosing block index. The strided leaf bound avoids a multi-binder tail.

### What was tricky
The contraction's epilogue must run after the fold, never on each partial.

### What warrants a second pair of eyes
Compare the tree order in the note against the emitter and include cases with fewer than 32 terms.

### Code review instructions
Start with the design note and guide section 7, accounting for the already-landed width change.

## Step 2 — Implement the split and the schedule

The pass builds contiguous chunk folds for contractions. It builds a neighbor-first tree of strided lane folds for single-axis row sums. Both forms use the ordinary Tix evaluator.

### Prompt Context
See step 1. Existing passes, schedule strategy, and CUDA source are the baseline.

### What I did
Added `split-k.ts` and `split-reduction.ts`. Added a schedule strategy with an analysis decision and a checked plan application. Reused the old tiled variants within a chunk and the old dependence check for each chunk's serial lane fold.

### Why
Block z numbers independent chunks. By retaining the old serial direction inside a chunk, there is no need to teach the affine dependence library about reductions with multiple accumulators.

### What worked
The schedule assigns both attention contractions to tiled chunks and the denominator to a warp. Layernorm maps mean and variance to separate warps per output.

### What didn't work
`npm run build` found `TS4104: The type 'readonly ScheduleKernel[]' is 'readonly' and cannot be assigned to the mutable type 'ScheduleKernel[]'.` It also found `TS7023` and `TS7022` in the recursive `warpSite` inference. Cloning a mutable array and annotating the return type resolved these.

### What I learned
For a ragged row, floor((K + 31 - lane) / 32) is equivalent to ceil((K - lane) / 32) and its numerator is nonnegative. This lets the unchanged scalar printer act as a fallback.

### What was tricky
The schedule must validate the shape of the source tree. Recognizing one lane and regenerating the full tree rejects a changed bound, leaf, or association.

### What warrants a second pair of eyes
Check the tree recognizer's inverse affine substitution and the identity of the split block bound to block z.

### Code review instructions
Read `chunkForm`, `warpForm`, and `parallelSumsPass`. Verify that the root of the epilogue's reduction is preserved.

## Step 3 — Compile and run the two mappings on GB10

The smoke test accepted a tiled split score and a warp row sum. The ordered finish kernel consumes the partial buffer and executes the score's division once per output.

### Prompt Context
See step 1. The existing exact GPU meaning contract supplies the cases.

### What I did
Added the CUDA printer paths and opt-in entry point. Ran `node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 16 attention-score row-sum`.

### Why
The smoke run isolates one emitter path at a time before the mixed corpus run.

### What worked
The check accepted both splits under the running bound and accepted exact CUDA for both cases, including the contraction's forced variants.

### What didn't work
The first sandboxed detached tmux session disappeared. A later `tmux -L irwb077b list-sessions` printed `no server running on /tmp/tmux-1000/irwb077b`. I used a private tmux server through escalation for the longer GPU job. The initial `git add` and `git commit` also failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/r6-t10-sl-irwb-077-b/index.lock': Read-only file system`. The escalated design commit succeeded as `01625bf`.

### What I learned
Each split contraction can expose the existing scalar path as variant zero and a parallel chunk path as variant one. The CUDA contract exercises both.

### What was tricky
A benchmark may produce a different hash from today's kernel because its Tix program uses a different association. It must repeat its own hash and pass validation against its own program.

### What warrants a second pair of eyes
Review tail padding and signed zero in the tiled accumulator, and verify complete warp participation before the mask is used.

### Code review instructions
Start in `cuda-contraction.ts` at the partial store and ordered finish, and in `cuda-source.ts` at the shuffle loop.

## Step 4 — Extend the split to the multi-axis corpus case

The first GPU corpus check passed exact on all six programs. Conv2d was an identity, so the pass runner correctly skipped its tolerance obligation. I made the transformation split the outer axis of a multi-axis fold and retain the remaining axes in the inner fold.

### Prompt Context
See step 1. The corpus criterion asks for both relations.

### What I did
Updated the split rule to run its actual right-hand side through the term matcher. Generalized the contiguous split builder to preserve the remaining axes. Removed the warp recognizer's dependency on an axis-name suffix.

### Why
The multi-axis split is expressible in the existing reduction IR, even though the experimental tiled kernel only handles one-axis contractions. Recognition should depend on the structure, including extents and affine indices.

### What worked
The first corpus run produced five running-bound acceptances and six exact CUDA acceptances.

### What didn't work
`node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 16 corpus` reported `"tolerance":"identity"` for conv2d. The updated split requires fresh evidence for that case.

### What I learned
Conv2d's three-axis reduction can preserve serial order inside each partial by retaining its two suffix axes.

### What was tricky
The scalar fallback must evaluate the transformed multi-axis program using its nested association.

### What warrants a second pair of eyes
Check the conv2d chunk's inner axes and the gate's evidence on origin-derived cases.

### Code review instructions
Read `chunkSum` and run the corpus command in the report after building.

## Step 5 — Alternate timed kernels on the shared GPU

I measured two chunk widths on each skinny contraction and measured the reduction alone and both whole row pipelines. Every measured call took the remote runner's exclusive timing lock.

### Prompt Context
See step 1. T6 uses five alternating calls per side and reports the median GPU event time.

### What I did
Ran `01-gpu.mjs --timed 16,64 attention-score`, `01-gpu.mjs --timed 64,256 attention-out`, and `01-gpu.mjs --timed 64 row-sum softmax layernorm` under the private GPU tmux session. Used T6's seeded inputs and same CUDA event timer. Repeated hashes are checked per side.

### Why
At K=64, width 64 isolates the extra partial write and finish of the single-chunk case, and width 16 shows the cost of four partials. At K=1024, widths 64 and 256 test 16 and four chunks, each a multiple of the existing K tile size.

### What worked
Attention-out improved from 0.04746 ms to 0.03814 ms at width 64. Isolated row sum improved from 0.11315 ms to 0.01181 ms. Each side gave one stable output digest.

### What didn't work
Attention-score increased from 0.03309 ms to 0.04851 ms at width 64 and to 0.11312 ms at width 16. Softmax increased from 0.38832 ms to 0.69472 ms.

### What I learned
Adding chunk blocks helps the 64-tile output case enough to pay for temporary storage. The score already has 1,024 tiles. It loses even with only one partial per output. A large isolated row-kernel gain can disappear when its schedule changes the surrounding kernels.

### What was tricky
Today's whole-program row kernels use a fusion gate. These totals compare the delivered pipelines and cannot isolate the cost of a particular surrounding kernel.

### What warrants a second pair of eyes
Review whether the softmax result calls for adding a warp schedule inside existing row fusion.

### Code review instructions
Read `scripts/01-gpu.mjs` beside T6 script 03. Inspect the raw GPU timings in the report.

## Step 6 — Verify the final split shapes and the focused tests

The corpus now exercises a changed revision in every program. The generated CUDA cases accepted both forced split-K variants, while the row-sum cases exercised the single scheduled warp implementation.

### Prompt Context
See step 1. Conv2d must pass the running-bound and exact checks alongside the two specialized mappings.

### What I did
Rebuilt, ran `01-gpu.mjs check 16 corpus`, and checked the isolated attention and row programs at all timed widths. Ran the non-GPU tensor suite, including the new ragged tail, signed-zero, cancellation and modified-tree assertions.

### Why
One width verifies the mixed corpus. Checking each timed width on the isolated program confirms that the timed lowering has the same exact contract coverage.

### What worked
Six of six corpus splits passed the running bound and six of six CUDA units passed exact. All five isolated width/shape pairs passed both checks. The tensor suite passed 77 tests.

### What didn't work
Prettier initially reported `[error] src/tensor/split-k.ts: SyntaxError: ')' expected. (57:14)` after a duplicate closing block in the rule edit. `npm run build` then reported `src/tensor/split-reduction.ts(39,76): error TS2304: Cannot find name 'rest'.` Removing the duplicate block and explicitly destructuring the suffix axes fixed the build.

### What I learned
Preserving the suffix axes is sufficient for the multi-axis split to satisfy the existing running check. Exact lowering still uses the scalar emitter for that schedule.

### What was tricky
The test cases check output semantics, while the structural test rejects a tree that swaps two groups of leaves even when the particular test inputs could make that swap invisible.

### What warrants a second pair of eyes
Inspect the final acceptance rows, especially the distinction between exact as a relation and the generated-case method.

### Code review instructions
Run `node --test tests/tensor/parallel-sums.test.mjs` after the build, and compare `scripts/01-correctness.out.jsonl` with the report.

## Step 7 — Commit the implementation and collect a local cuBLAS reference

The implementation and its probes are committed. A separately locked cuBLAS probe gives a reference from this session on the same card and inputs.

### Prompt Context
See step 1. The timing table includes cuBLAS where it applies.

### What I did
Committed the code as `dfc03ab`. Ran `node ttmp/2026/11/28/IRWB-077-B*/scripts/02-cublas.mjs --timed`. The probe uploads the same seeded f32 words and uses column-major SGEMM for the transposed row-major result.

### Why
This removes the need to use T6's archived times as the principal cuBLAS comparison and keeps the comparison reproducible within the worktree.

### What worked
cuBLAS medians were 0.021728 ms for score and 0.023968 ms for out. The runner compiled and linked the probe with `--link cublas`, and ran every sample with `--timed`.

### What didn't work
No build or execution failures in this probe.

### What I learned
This session's cuBLAS numbers were higher than the archived references. Both opt-in contraction paths still take longer than cuBLAS.

### What was tricky
Score multiplies query by the transpose of key and scales by 1/8. The probe must apply both operations when passing column-major buffers to SGEMM.

### What warrants a second pair of eyes
Review the transpose flags and leading dimensions against the input tensor shapes.

### Code review instructions
Read `scripts/02-cublas.mjs` and compare the five samples per case in `scripts/02-cublas.out.jsonl`.

## Step 8 — Check byte identity, formatting and the unaffected suites

The baseline oracle accepted the worktree's existing outputs. The new compiler changes are confined to the tensor lane, and the four completed non-Typed suites reported zero failures.

### Prompt Context
See step 1. The coordinator's baseline files are the oracle.

### What I did
Ran `npm run build`, `npm run check`, Prettier on all seven changed TypeScript files, and the coordinator's `02-baselines.mjs check`. Ran each requested test directory through `node --test --test-concurrency=1`, excluding the tensor GPU tests. Also ran the focused parallel-sums test file on its own.

### Why
The oracle protects byte-level output and edit records. The non-GPU suites cover the existing toolchain and the new structural input cases.

### What worked
The oracle printed `no differences`. TypeScript and formatting passed. The focused tests passed 2/2. Tensor passed 77, framework 221, Workbench 31, and stdlib 67, all with zero failures. Workbench's existing opt-in Candela case was skipped.

### What didn't work
No failures in these completed gates. The Typed suite was still in progress at this checkpoint.

### What I learned
The new schedule kernel kind and optional split fields are absent on the legacy route, and the baseline checks confirmed the resulting CUDA source remained byte-for-byte identical.

### What was tricky
The test logs report skipped opt-in cases separately from passes. Count them explicitly.

### What warrants a second pair of eyes
Check that the touched array of paths contains neither the baseline oracle nor the FMA accumulation line.

### Code review instructions
Run the commands in the report's acceptance section. The scope during build and tests was the compiler tree in commit `dfc03ab`.

## Step 9 — Finish acceptance and publish the report

The Typed run completed with zero failures. I recorded each suite's counts and the locked timing results in the final report.

### Prompt Context
See step 1. The final commit must carry the report and the supporting evidence.

### What I did
Waited for the Typed test pane to exit after its corpus, backend and chess-search cases. Recorded the validation commands and counts, linked the evidence from the ticket index, and checked Markdown frontmatter and the final diff.

### Why
Reporting both skips and passes keeps the acceptance claim tied to the commands actually run.

### What worked
Typed passed 233 tests and skipped two opt-in cases. Across the five suites, 629 executed tests passed, zero failed, and three opt-in cases skipped. The report links the validated source paths and raw GPU measurements.

### What didn't work
No failures in the final suites. The long Typed run finished in about 15 minutes.

### What I learned
The corpus, both independent check relations, and byte identity can be established together without running the shared GPU test suite.

### What was tricky
CUDA correctness uses sampled inputs. The report identifies the checked exact relation without implying an exhaustive proof.

### What warrants a second pair of eyes
Compare the Tix and cuBLAS score epilogues and the measured widths before deriving a default launch heuristic.

### Code review instructions
Start at the report's timing and acceptance tables. The closing commit contains documentation and captured evidence. The tested compiler files are those in `dfc03ab`.
