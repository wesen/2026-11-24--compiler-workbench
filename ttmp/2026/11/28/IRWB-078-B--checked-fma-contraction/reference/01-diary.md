---
Title: Diary
Ticket: IRWB-078-B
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
LastUpdated: 2026-11-28T14:01:49.326154769-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Choose the representation

The guide and emitter show that the GEMM schedule reads the product children directly. The flag keeps that schedule usable.

- Prompt Context.

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.
>
> Your ticket is IRWB-078-B. This is a **research lane on the GPU**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.
>
> This is a research lane with two cells working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next. **The GPU** (an NVIDIA GB10 on a remote machine, reached by `tools/cuda-remote.mjs` over ssh) is shared with one other lane this round. Correctness runs may overlap; **every timing run must use `--timed`**, which holds an exclusive lock on the GPU for the run. Keep runs short, and do not run the whole GPU suite more than you need to.
>
> ## Your task: T11, checked FMA contraction (BACKLOG T11)
> A fused multiply-add rounds once where the f32 meaning rounds twice, so it changes results; it halves the instruction count of a multiply-add and is the last factor of about 2 between an exact kernel and cuBLAS on large matrices (T6).
>
> 1. **An `fma` operation** in Tix's IR and model (`src/tensor/ir.ts`, `model.ts`) with an **exact f32 meaning** in the evaluator (`src/tensor/evaluate.ts`): the product of two f32 values is exact in double, but adding a third rounds to double and then to f32, which can round twice; use an error-free transformation (TwoSum/TwoProduct, Dekker and Knuth) or a correct-rounding argument, and test it against exhaustive or adversarial cases.
> 2. **A `contract` pass** (`src/tensor/passes.ts`, a new pass) that marks multiply-add pairs as fused, checked against the origin under the derived bound. **The GEMM case has no `+` node:** in `sum(k) a[i,k] * b[k,j]` the addition is implicit in `reduce`, so contraction there is a *fused accumulation* (a marking of the reduction, or an equivalent form you design), not only an `fma` op for explicit `a*b + c`.
> 3. **The bound:** first settle, by a test, whether today's bound already admits FMA evaluations against the origin. The guide (section 8.3) argues it does, because the rounding model allows a product to round with zero error, which is what an FMA does; IRWB-073-B's report (section 6) says a rule is needed. An **FMA rule** in `src/tensor/error-bound.ts` (one rounding instead of two) is still needed to bound programs that *contain* `fma`.
> 4. **The lowering** emits `__fmaf_rn` exactly where marked, so it stays **exact against the contracted program**: the `fma` emission and the `sum` fold in `src/tensor/cuda-source.ts`, and the GEMM accumulation line in `src/tensor/cuda-contraction.ts` (`acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264; the split-K lane owns the rest of that file).
> 5. Behind the new pass: existing pipelines and CUDA stay as they are.
>
> **Measure:** TFLOP/s on T6's kernels with and without contraction (`--timed`); error against f64 and against the uncontracted f32 meaning; the derived bound's tightness on the contracted programs.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** the exactness tests of the f32 `fma` meaning; the timing table; the error table; both relations hold on the corpus; the design note.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: existing pipelines and CUDA source are byte-identical.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/tensor/ir.ts`, `src/tensor/model.ts` (the `fma` operation), `src/tensor/evaluate.ts`, `src/tensor/error-bound.ts`, `src/tensor/passes.ts` (the new pass), `src/tensor/cuda-source.ts` (the `fma` emission and the `sum` fold only), `src/tensor/cuda-contraction.ts` (the accumulation line only), and tests. Not `src/tensor/schedule.ts`, `strategy.ts` or the rest of `cuda-contraction.ts` (the split-K lane changes those now), `src/framework/` or `src/typed/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-078-B:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.


- What I did. Read the intern guide, inspected the model, scalar writer, tile writer and running bound. Probed Node (v24.18.0) and docmgr ticket creation, then created the design and diary.
- Why. The origin gate and the contracted-program bound answer different questions.
- What worked. Docmgr created the requested dated directory.
- What didn't work. `ls -d node_modules dist` reported “No such file or directory” for both. Install lockfile dependencies before building.
- What I learned. The ordinary sum bound counts n−1 additions because its first term is already rounded.
- What was tricky. A fused first term still rounds its product.
- What warrants a second pair of eyes. Gradual underflow and f64 cancellation in the reference.
- Code review instructions. Compare the design with guide sections 8.2–8.5 and the scalar and tiled accumulator paths.

## 2. Commit the design and implement both kinds of FMA

Design commit 9b385b0 precedes every code change. The compiler can express one rounding at an explicit addition and inside each iteration of a reduction.

- Prompt Context. Step 1, items 1–4.
- What I did. Added the data model, validator, exact f32 operation, term patterns, bounds, and scalar and tiled emission. Used the existing transformation builder for edits and correspondence.
- Why. The register tile must see its original load expressions. Signed underflow can leave the accumulator at −0, so a padded lane must skip its update.
- What worked. The Node build used the lockfile installation. The term matcher binds both product operands and the addend.
- What didn't work. The initial git add reported “Unable to create .../index.lock: Read-only file system”. A scoped escalation allowed the requested commit. An initial npm run build gave “TS2322 ... missing the following properties ... requires, preserves”. Passing the gate through the transformation builder fixed the incomplete obligation record.
- What I learned. A staged row can contain rounded product terms. A fused fold must read its factors directly.
- What was tricky. TwoSum preserves the original signed zero by returning immediately on zero residual.
- What warrants a second pair of eyes. Verify the guard on the last partial register tile.
- Code review instructions. Compare the ordinary and marked scalar writers and inspect the single changed tiled update.

## 3. Measure both relations and repair the timing harness

The running gate accepted all six programs; the exact GPU gate accepted all generated variants of each. The corpus measurement records the contracted and original bounds separately.

- Prompt Context. Step 1, measurement and acceptance.
- What I did. Ran scripts/01-corpus.mjs --gpu. Started paired T6 benchmarks, alternating separate and fused binaries with benchmark enabled on each call.
- Why. CPU error against the f64 origin and GPU exactness against the contracted f32 program have different references.
- What worked. The original arithmetic rules admitted all the contracted outputs. Four targeted tests passed, including a BigInt oracle that found 65,536 errors in naive double rounding.
- What didn't work. Importing T6's 03-bench.mjs from scripts/02-timed.mjs raised “SyntaxError: The requested module '../../../../../../dist/tensor/cuda-source.js' does not provide an export named 'variantCount'”. Copied its shape and input definitions and used the current batch runner.
- What I learned. The six programs include a negative control (softmax). Its outputs did not change.
- What was tricky. Finite bounds and matching nonfinite outputs need separate accounting.
- What warrants a second pair of eyes. Confirm each timed call sets benchmark, which appends --timed.
- Code review instructions. Compare scripts/02-timed.mjs to T6's five-call seed-20 protocol.

## 4. Expose cancellation of a binary64 reference product

An adversarial explicit FMA exposed an omission in the guide's proposed formula. The f64 reference multiplies first and can round before a nearly complete cancellation.

- Prompt Context. Step 1, item 3.
- What I did. Evaluated (1.5 + 2^-52) × 1.5 − 2.25. The f32 answer is zero. Charged one binary64 product ulp when either reference factor is not binary32 and added a full evaluator regression.
- Why. A rounding allowance on the final small result cannot absorb error from the preceding large reference product.
- What worked. Two binary32 factors still incur zero reference product allowance.
- What didn't work. The old fmaBound returned 3.3306695370966196e-16 for an observed 4.440892098500626e-16 error (node --input-type=module with the operands above).
- What I learned. Single rounding describes the subject, while the reference uses JavaScript binary64 multiplication and addition.
- What was tricky. The f32 result is exactly representable, so relative error on the small output alone misses the bug.
- What warrants a second pair of eyes. The product allowance propagates through fused reductions as well.
- Code review instructions. Run the cancellation regression and inspect productError.

## 5. Commit the validated arithmetic and exercise GPU edge words

Implementation commit d890a9c contains the seven compiler files, regression tests and numbered probes. The corrected reference allowance passed the cancellation test.

- Prompt Context. Step 1, exactness and lowering evidence.
- What I did. Ran npm run build, npm run check, the five FMA tests and scripts/03-gpu-edges.mjs. Rechecked the six corpus lowerings with the final bound.
- Why. Ordinary generated input streams rarely land next to a subnormal tie. A direct GPU check can expose a sign change when a partial register tile is padded.
- What worked. All four variants preserved 0x80000000. Opposite residuals around a midpoint produced 0x3fc00002 and 0x3fc00001 on the GPU.
- What didn't work. No edge mismatch. The first combined host-suite run started before the new FMA test file was created, so it requires separate accounting.
- What I learned. The padding guard matters even for a one-term sum.
- What was tricky. GPU checks force variants explicitly at shapes where the launch rule normally selects plain scalar code.
- What warrants a second pair of eyes. Inspect the oracle's handling of exact negative zero and the missing first-rounding shortcut for a fused sum.
- Code review instructions. Run script 03 and compare the four printed hexadecimal scalar results with the evaluator.

## 6. Complete the T6 timing table

The seventh workload was conv2d. Its affine convolution is another tiled sum of products. Adding it to the harness completed the comparison with T6's contraction table.

- Prompt Context. Step 1, GPU measurement.
- What I did. Ran scripts/02-timed.mjs for both square GEMMs and the attention and MLP contractions, then scripts/02-timed.mjs conv2d. Recorded every call and computed each side's median.
- Why. The historical table includes conv2d alongside the six matrix products. Using the same schedule isolates the effect of the marked instruction and its tail treatment.
- What worked. All 70 timings used the exclusive GPU lock. At 4096³ the median moved from 15.619 to 12.678 ms.
- What didn't work. The hypothesis that contraction alone would double large-GEMM throughput did not hold. Attention-out and conv2d lost roughly 3%.
- What I learned. Replacing two arithmetic instructions by one is insufficient to predict whole-kernel throughput.
- What was tricky. The ordinary product-add tile can process padded zeros unconditionally. Fused accumulation needs to preserve a possible negative zero.
- What warrants a second pair of eyes. Inspect tile assembly and counters before inferring a bottleneck from elapsed time.
- Code review instructions. Recompute 2MNK divided by median milliseconds and 10^9 from the raw logs.

## 7. Check the compatibility oracle and host suites

The baseline checker reported no differences. The existing host files finished with 627 passes, three skips and zero failures; the five new FMA tests also passed.

- Prompt Context. Step 1, baseline and suite acceptance.
- What I did. Ran the coordinator's read-only baseline command and the file list from the report. Inspected the Node summaries, the complete timing table and git diff --check.
- Why. GPU timings do not establish compatibility of the other pipelines.
- What worked. The reference CUDA sources and revisions, RV32 images, counts and edits matched. The five new regressions and all enabled existing host tests passed.
- What didn't work. No acceptance failure. The historical timing harness's removed export and the initial f64 cancellation counterexample are documented above.
- What I learned. The informational timing line is independent of the baseline verdict.
- What was tricky. Summing the initial existing-suite run and the later five-test run avoids double counting.
- What warrants a second pair of eyes. The CPU suite contains three pre-existing skips. The GPU relation is exact on its generated cases.
- Code review instructions. Review the design at 9b385b0, the implementation at d890a9c, then the corpus, timing and baseline logs in this ticket.
