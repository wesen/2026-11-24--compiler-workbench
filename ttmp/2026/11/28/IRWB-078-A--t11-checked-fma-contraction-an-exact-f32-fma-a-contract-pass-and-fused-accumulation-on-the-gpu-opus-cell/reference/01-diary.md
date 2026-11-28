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
