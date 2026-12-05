---
Title: Diary
Ticket: IRWB-078-A
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of IRWB-078-A (T11, checked FMA contraction, Opus cell)."
LastUpdated: 2026-11-28T14:12:00-05:00
WhatFor: "Following how the T11 Opus cell was built, and reviewing it."
WhenToUse: "Reviewing IRWB-078-A."
---

# Diary

## Step 1: read the brief and the guide, create the ticket

I read the brief and the round 6 intern guide (IRWB-074 design doc 01), then the T11 files: `model.ts`, `ir.ts`, `evaluate.ts`, `error-bound.ts`, `passes.ts`, `contract.ts`, the scalar code and `emitGroup` of `cuda-source.ts`, `emitContraction` of `cuda-contraction.ts`, `contractionForm` in `schedule.ts`, `index.ts`, `tests/tensor/tolerance.test.mjs` and T6's `scripts/03-bench.mjs`. I created the ticket with docmgr.

### Prompt Context

The task (the brief, `various/prompts/r6-t11/claude/IRWB-078-A.md` under IRWB-039), quoted in its own words for the part that defines the work:

> Your task: T11, checked FMA contraction (BACKLOG T11). A fused multiply-add rounds once where the f32 meaning rounds twice, so it changes results; it halves the instruction count of a multiply-add and is the last factor of about 2 between an exact kernel and cuBLAS on large matrices (T6).
> 1. An `fma` operation in Tix's IR and model with an exact f32 meaning in the evaluator ... use an error-free transformation (TwoSum/TwoProduct, Dekker and Knuth) or a correct-rounding argument, and test it against exhaustive or adversarial cases.
> 2. A `contract` pass that marks multiply-add pairs as fused, checked against the origin under the derived bound. The GEMM case has no `+` node ... contraction there is a fused accumulation.
> 3. The bound: first settle, by a test, whether today's bound already admits FMA evaluations against the origin ... An FMA rule in `src/tensor/error-bound.ts` is still needed to bound programs that contain `fma`.
> 4. The lowering emits `__fmaf_rn` exactly where marked ... the `fma` emission and the `sum` fold in `cuda-source.ts`, and the GEMM accumulation line in `cuda-contraction.ts`.
> 5. Behind the new pass: existing pipelines and CUDA stay as they are.
> Measure: TFLOP/s on T6's kernels with and without contraction (`--timed`); error against f64 and against the uncontracted f32 meaning; the derived bound's tightness on the contracted programs.

Acceptance: the fma exactness tests, the timing table, the error table, both relations on the corpus, the design note; baselines `no differences`; the typed, framework, workbench, stdlib and non-GPU tensor suites pass; `npm run check` clean.

### What I did
- Read the files above. Probed the GPU: `ssh -o BatchMode=yes manuel@bling nvidia-smi --query-gpu=name,utilization.gpu --format=csv` printed `NVIDIA GB10, 0 %`.
- `docmgr ticket create --ticket IRWB-078-A ...`, then `docmgr doc add` for the design note and this diary.

### Why
The guide names the representation question (an `fma` op, a flag on `reduce`, or both) and the bound question (8.3) as the lane's decisions; both depend on details of `evaluate.ts`, `error-bound.ts` and the emitters.

### What worked
- `r6-base` already has the optional `width` on split extents (IRWB-074's base change), so T10 does not need my files for that.
- `emitContraction` finds the contraction's `reduce` itself (`red`, line 104), so the accumulation line can read a flag on it without any other change in that file.
- `contractionForm` tests `r.op !== 'sum'` and the body's shape, so a flag on the reduce does not stop a fused GEMM from being tiled.

### What didn't work
Nothing yet.

### What I learned
- The scalar emitter's `switch (e.op)` has no default: an op it does not list falls through into `case 'reduce'`. A new op must get its own case.
- Block mode stages a reduction's *terms* in shared memory (`emitGroup`, IRWB-030-E). A fused term is an exact product, not a binary32 value, so it cannot be staged; layernorm's variance is such a reduction.
- In f64 precision `x*y + z` and `acc + x*y` are the same binary64 operations whether fused or not, so contraction can leave the f64 meaning bit-identical.

### What was tricky
- The ownership boundary: term staging is decided in `fusion.ts`, which is outside the lane. I chose to filter fused reductions out of the staged terms in `emitGroup` (cuda-source.ts) and to report that the refusal belongs in `fusion.ts`.

### What warrants a second pair of eyes
- Whether the fused-sum flag is the right representation versus a new reduce operator (design note section 2).

### Code review instructions
Nothing to review yet.

## Step 2: the design note

I wrote the design note (`design-doc/01-design-note-...md`) before changing code: the two marks (`fma` op and `fused` sum), `fmaF32` by TwoSum and rounding to odd with a `BigInt` oracle and a hardware oracle, the `contract` pass as two term rules, the bound question to settle by test and the FMA rule for marked programs, the emission, and the measurements.

### Prompt Context
As in step 1.

### What I did
Wrote the note; committed it with this diary as the first commit.

### Why
The brief requires the design note before code.

### What worked
Writing out the bound argument found a point the guide's 8.3 does not mention: a fused step can round inexactly in the subnormal range (the exact product is not a binary32 value), which binary32 addition never does; the argument still holds because the origin's bound allots an ETA to each product, which the fused evaluation does not spend. A test with a constructed subnormal case is planned.

### What didn't work
Nothing.

### What I learned
See "What worked".

### What was tricky
Stating the fused-sum bound for any order: every term passes through at most `n` roundings, so `γ(n)` and `n·ETA` bound it.

### What warrants a second pair of eyes
The argument in design note section 5.

### Code review instructions
Read the design note.

## Step 3: the marks, the exact fma, the FMA rules and the emission

I added the `fma` op and the `fused` flag (`model.ts`), their IR checks (`ir.ts`), `fmaF32` and the evaluator's two new cases (`evaluate.ts`), `fmaBound` and `fusedSumBound` (`error-bound.ts`), the `__fmaf_rn` emission and fused fold (`cuda-source.ts`), the fused accumulation line (`cuda-contraction.ts`), and the `contract` pass (`passes.ts`).

### Prompt Context
As in step 1.

### What I did
- Probe `scripts/01-probe-float-bits.mjs`: a `Float64Array` and a `Uint32Array` over one buffer alias the bits; the machine is little-endian; incrementing the low word of 1.0 gives `1 + 2^-52`; the borrow into the high word gives `pred(2)`. Output: `1.0 words 0 3ff00000`, `little-endian true`, `1 + ulp true`, `pred(2) true`, `node v24.18.0`.
- `fmaF32`: TwoSum, then rounding to odd by stepping the low word, then `Math.fround`.
- `contract`: three `TermRule`s over `exprSig` (two `fma-add` with a template right-hand side built through the term library's `instantiate` and a `Build` for Tix expressions; one `fused-sum` with a domain function, because it marks a binder-carrying node), applied bottom-up with `mapExpr` as `split-sum` is. `exprSig` gives a fused sum the operator `reduce:sum:fused`.
- In `emitGroup`, fused reductions are filtered out of the staged terms (design note section 6).

### Why
Design note sections 2 to 6.

### What worked
`npm run check` was clean after one fix (below).

### What didn't work
- First `npm run check` after the evaluator change: five errors in `cuda-source.ts`, e.g. `src/tensor/cuda-source.ts(283,30): error TS2345: Argument of type '{ kind: "op"; op: Op; args: Expr[]; } | { kind: "reduce"; ...` — the scalar emitter's op switch falls through into `case 'reduce'` for an op it does not list, as step 1 predicted. Adding `case 'fma'` fixed it.
- `opBound`'s switch is exhaustive over `Op`, so it now takes `Exclude<Op, 'fma'>`; the fma has its own `fmaBound` (three operands).

### What I learned
The term library's `instantiate` with a `Build` builds Tix expressions from a template directly; split-sum did not need it because its right-hand side substitutes binders.

### What was tricky
In the fused fold the body node is not evaluated as a node (its product must not round), so the evaluator calls `tick()` for it by hand to keep the sampling work count the same.

### What warrants a second pair of eyes
The low-word step in `fmaF32` (the borrow when the low word is 0, and the claim that an even low word never carries).

### Code review instructions
`git diff b67e879 -- src/tensor src/stdlib`.

## Step 4: three oracles agree on the fma; the coordinator's placement rules

I wrote an independent oracle (`tests/stdlib/fma-oracle.mjs`: the exact sum as a BigInt times a power of two, rounded to binary32 by hand) and eight adversarial families. `fmaF32` agrees with it on all 50,788 cases; `Math.fround(x*y + z)` gets 2,035 of the 4,096 midpoint cases and 753 of the 4,096 near-midpoint cases wrong. Then the GB10's `__fmaf_rn` (`scripts/02-gpu-fma-oracle.mjs`, an untimed correctness run) agreed with both on every case, word for word (`scripts/02-gpu-fma-oracle.out.txt`).

The coordinator then asked for three placement rules: `fmaF32` in `src/stdlib/num` (next to `binary32.ts`) and tested there; the contract rewrite as term rules (it already was); and the report to state each chain's end-to-end relation explicitly, without composing relations in the framework. I moved `fmaF32` to `src/stdlib/num/fma.ts` (exported from the library index), moved its tests to `tests/stdlib/fma.test.mjs` with the oracle, and left the Tix-level tests in `tests/tensor/fma.test.mjs`.

### Prompt Context
As in step 1, plus the coordinator's message: "1. Put the exact f32 fused multiply-add meaning ... in src/stdlib/num, domain-independent, next to binary32.ts. Test it there. ... 2. Write your contract rewrite as a term rule through src/stdlib/term ... 3. In your report, state the end-to-end relation of each chain explicitly ... Don't add the composition yourself."

### What I did
- `node scripts/02-gpu-fma-oracle.mjs`: `cases 50788`, every family `gpuVsFmaF32 0`, `gpuVsOracle 0`; `gpuVsNaive` 2035 (midpoint) and 753 (near-midpoint).
- Moved the function and its tests; `src/stdlib/` changed, so `node tools/build-site.mjs` is now part of the acceptance.
- Ran `node --test tests/stdlib/fma.test.mjs tests/tensor/fma.test.mjs`: 10 of 11 passed; the IR test failed with `TypeError: Cannot read properties of undefined (reading '0')` because I read `origin.value` (the module) as a function; fixed with `.functions[0]`.

### Why
Three oracles that share nothing: TwoSum with rounding to odd, exact integers, and the hardware.

### What worked
All three agree. The bound test settles the question of design note section 5: the origin's running bound admits every contracted f32 evaluation on the gate's cases of all six programs (contracted, and split then contracted), and the constructed subnormal case (a fused step that rounds by 2^-150 in the subnormal range) is within it.

### What didn't work
The test slip above.

### What I learned
The midpoint construction (an odd 25-bit product and an addend below half a binary64 ulp) fails the naive formula in 49.7% of cases, which is the expected half: the tie goes to even, and the right answer goes toward the addend's sign.

### What was tricky
Nothing beyond the construction.

### What warrants a second pair of eyes
Whether the oracle's subnormal handling (the ulp exponent `max(e + bits - 24, -149)`) is right independently of `fmaF32`; the hardware agreeing on the 8,192 subnormal cases is the evidence.

### Code review instructions
`node --test tests/stdlib/fma.test.mjs`; `node <ticket>/scripts/02-gpu-fma-oracle.mjs` (needs the GPU).

## Step 5: the second relation on the GPU, and the error and tightness tables

The contracted corpus lowers exactly. `scripts/05-check-lowering.mjs` checks, on the GB10, every corpus program contracted and split-then-contracted, in both lowerings (fused kernels and one kernel per statement), through `checkLowering` (`tensor.lower-cuda`, whose `tensor.cuda-meaning` compares words with the contracted program's f32 meaning on its cases, each tiled variant forced): 24 of 24 accepted, relation `exact` (`results/05-lowering.jsonl`). The same checks are in `tests/tensor/fma-gpu.test.mjs` for the coordinator's GPU suite; I did not run that file (the brief).

Then the error, in the evaluator at moderate shapes (`scripts/04-error-and-tightness.mjs`, `results/04-error.jsonl`) and on the GPU's outputs at T6's sizes (`scripts/07-gpu-error.mjs`, `results/07-gpu-error.jsonl`, untimed runs).

### Prompt Context
As in step 1.

### What I did
- `node scripts/05-check-lowering.mjs > results/05-lowering.jsonl`
- `node scripts/04-error-and-tightness.mjs > results/04-error.jsonl`
- `node scripts/07-gpu-error.mjs > results/07-gpu-error.jsonl`

### Why
The brief's measurements: error against f64 and against the uncontracted f32 meaning, and the bound's tightness on contracted programs.

### What worked
- Contraction changes 34% to 91% of the output elements (softmax: none, it has no multiply-add), and the error against f64 moves by a few per cent either way: at matmul 4096³ the median componentwise error is 1.10e-8 contracted against 1.15e-8 uncontracted, the max 1.22e-7 against 1.15e-7.
- The observed errors are 0.3% to 22% (max over elements) of the running bound; the medians are 0.01% to 2%.

### What didn't work
Nothing failed.

### What I learned
- **The FMA rules give the same bound as today's rules on every corpus program** (the ratio of the contracted program's own bound to the origin's: max 1, median 1 to three digits). The fused fold rounds once per term instead of twice, but a worst-case bound for any order still lets every term pass through `n` roundings: `γ(n)` against `U + γ(n−1)`. The rules are needed to bound programs that contain the marks, not to tighten anything.
- At T6's sizes the a-priori `γ(K)` is three to four orders of magnitude above the observed componentwise error (2.4e-4 against 1.2e-7 at K = 4096).

### What was tricky
The relative error per element is meaningless where signed sums cancel, so the tables use normwise (max|e| / max|y|) and componentwise (|e| / Σ|a_k b_k|) errors; the ulps between the two f32 results are large (up to 4,868) only on such near-zero elements.

### What warrants a second pair of eyes
Whether 2,048 sampled elements per GEMM (script 07) are enough for the max column; the medians are stable, the max is a sample maximum.

### Code review instructions
Run the three scripts (05 and 07 need the GPU; 04 runs locally in about two minutes).

## Step 6: timing, the instruction count, and the report

I timed T6's kernels with and without contraction (`scripts/03-bench.mjs all`, T6's protocol, every timed call under `--timed` through `benchmark: true`), counted the SASS instructions of matmul's unit (`scripts/08-sass-count.mjs`), and wrote the report (`reference/02-report-...md`) with its tables generated by `scripts/09-report-tables.mjs`.

### Prompt Context
As in step 1.

### What I did
- `node scripts/03-bench.mjs all > results/03-bench.jsonl` (about 40 minutes: matmul 4096³ dominates). Each case starts with one checked run per side (`tensor.lower-cuda` on the GPU, all 22 accepted), then 5 alternating timed calls per side with the check marked pending for that reason.
- `node scripts/08-sass-count.mjs`: compiles the unit on the GPU machine to a cubin and runs `cuobjdump -sass` (an ssh probe of my own, in a fresh `mktemp -d` that it removes).
- The report; `node tools/build-site.mjs` (built, `dist/site` only).

### Why
The brief's timing measurement, and a check of the "two instructions per multiply-add" premise.

### What worked
- 1.21 to 1.33 times on the GEMMs from 512³ (4096³: 15.71 to 11.85 ms, 11.59 TFLOP/s, 1.66 times cuBLAS's 7.16 ms).
- The SASS count is exact: 431 `FMUL` + 431 `FADD` become 431 `FFMA`.

### What didn't work
- The premise that FMA is the last factor of about 2: the instruction count halves, the time drops by 25%. Attention's GEMMs gain nothing (1.01, 0.98).
- The first `scripts/02` path depth was wrong (`../../../../../` resolves to `ttmp/dist`): `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../ttmp/dist/tensor/index.js'`; six levels are needed from a ticket's `scripts/`.

### What I learned
After contraction the exact 4096³ kernel is limited by its tile loads and accumulator traffic, not by FP32 issue; the next factor is in the memory pipeline.

### What was tricky
Keeping timing honest on a shared GPU: every timed call holds the lock; the checked runs are untimed and come first.

### What warrants a second pair of eyes
The 4096³ exact side's first call (19.34 ms) is an outlier; the median is unaffected.

### Code review instructions
`node scripts/09-report-tables.mjs` regenerates the report's tables from `results/`.

## Step 7: acceptance on the last commit

I rebuilt, ran the acceptance suites file by file (`scripts/06-run-suites.sh`) and the baselines check, and recorded both in `scripts/results/`.

### Prompt Context
As in step 1.

### What I did
- `npm run build`; `npm run check` (clean); `node tools/build-site.mjs` (built).
- `bash scripts/06-run-suites.sh > scripts/results/06-suites.txt`: 100 files, typed 233, framework 221, workbench 31, stdlib 70, tensor 83 tests, 0 failures.
- `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check`: `no differences` (`scripts/results/10-baselines.txt`, the worktree path stripped).
- `npm run format:check` warns on six files I did not touch (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, four in `src/typed/`); the files I changed are formatted.

### Why
The brief's acceptance.

### What worked
Everything above.

### What didn't work
The suites took about 80 minutes on the shared machine; the first baselines check (step 3) overlapped a rebuild, so I repeated it on the final build.

### What I learned
Nothing new.

### What was tricky
Nothing.

### What warrants a second pair of eyes
`tests/tensor/fma-gpu.test.mjs` has not been run as a file (the brief reserves GPU test files for the coordinator); scripts 02 and 05 ran the same checks.

### Code review instructions
`git log --oneline 0a6f5d6..HEAD`; the report's section 7.
