---
Title: 'Design note: split-K and parallel reductions, exact against the split program'
Ticket: IRWB-077-A
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "A split-k pass (any width, sums under the running bound, maxes exact), a split-aware schedule strategy whose contraction kernels run split-K in two phases (chunk partials in parallel, an ordered fold), and today's block-mode term pass reused unchanged for split row reductions."
LastUpdated: 2026-11-28T14:20:00-05:00
WhatFor: "Read before reviewing IRWB-077-A's code."
WhenToUse: "Comparing the T10 cells; extending split lowering."
---

# Design note: split-K and parallel reductions, exact against the split program

Written before any code change, at `0a6f5d6` (r6-base). Section numbers "guide §x" refer to the IRWB-074 intern guide.

## 1. The question and the input domain

Can the lowering choose block- and warp-level parallel reductions from the split structure of a Tix program alone,
stay exact against that split program, and how much faster is it on attention's skinny GEMM (1024 × 64 × 1024)
and on the row reductions (softmax, layernorm at 4096 × 1024)?

Supported input: Tix programs of today's model at r6-base. A split is a `sum` (or `max`) over one `dim` axis `k`,
rewritten to `reduce(s in blocks(K, ceil, C)) reduce(l in tail(K, s, C)) body[k := C·s + l]` with a constant
width `C ≥ 1` (`extentWidth`, IRWB-074). Everything else lowers as today.

## 2. What the code allows (facts found while reading, probe 01)

1. **One split level is expressible; a nested split is not.** A second level splits a lane axis `l`, whose length is
   `min(C, K − C·s)`. The inner `blocks`/`tail` extents would need that length as their `dim`, and a `dim` is an
   affine form over the shape symbols (`ir.ts` `checkForm(e.dim, shapes)`). The same holds for splitting the
   chunk axis `s` (its count `ceil(K/C)` is not affine). So a tree of splits cannot be written over a symbolic
   `K` without changing `model.ts`/`evaluate.ts`/`ir.ts`, which this lane does not own. The pass rejects a nested
   split with an ordinary error; the infrastructure change is proposed in §7.
2. **Today's block mode already lowers a split row sum in two phases** (probe 01, `scripts/01-probe-split-rows.mjs`
   on softmax with `C = 32`). A split sum's outer body is a reduction, so `fusion.ts` stages its terms
   (`work(reduce) = Infinity`): all threads of the block compute the chunk partials, each in order from `+0`, into
   the term buffer, and thread 0 folds them in order. That is exactly the split program's order. No new emission
   is needed for row reductions: the split alone makes them parallel. The critical path of a row of `K` goes from
   `K` dependent additions to `C + ceil(K/C)`, minimal near `C = √K` (32 for 1024).
3. **A `max` reassociates exactly.** `MINMAX.max` (IEEE 754-2019 `maximum`) is a semilattice join on f32 with NaN
   absorbing and `−0 < +0`: associative, commutative and idempotent, so `max(s) max(l) x` equals `max(j) x` bit for
   bit. A max split is therefore a pass with relation `exact`, checked by today's exact gate. Softmax and
   attention have a row max before their row sum; without splitting it, thread 0's sequential max would remain.
4. **`contractionForm` refuses split programs**, so a split matmul falls back to variant-0 scalar code today.

## 3. Design

### 3.1 The pass: `src/tensor/split-k.ts`

`splitKPass` (`tensor.split-k`, relation `tolerance`) and `splitMaxPass` (`tensor.split-max`, relation `exact`),
each a `transformation` over `TixIR` with params `{ width: number; statements?: string[] }` and the shared
obligation `tixMeaning` (passes.ts), so the split is checked against the origin; with
`inputs.toleranceRule = 'running'` under the derived bound (sound for every width, guide §6.3). The rewrite is a
`TermRule` over Tix's expression signature, matched with the term library, as `SPLIT_SUM` is. Selected statements
whose reduction is already split raise `split-k: … is already split …` (fact 1).

*Simplest alternative:* extend `split-sum` with a width. Rejected: `passes.ts` belongs to T11, and `split-sum`'s
baseline revisions must not change.

### 3.2 Split contractions in the schedule IR (`schedule.ts`)

`contractionForm(s, members, { split: true })` also accepts `sum(s in blocks) sum(l in tail(s)) X * Y` with `X`, `Y`
loads. Its dims are `b = [...batch axes, s]`, `m`, `n`, `r = [l]`. That is, phase 1 is an ordinary contraction whose
batch includes the chunk index and whose reduction is the lane axis. The dependence argument of
`accumulationViolation` applies unchanged: each chunk's partial is a fresh accumulator over `l` (vector
`(0,0,0,1)`), and nothing is carried across `s` inside phase 1, because the program itself says the partials are
independent sums. The fold over `s` is phase 2: one thread per output adds the partials in the order
`s = 0, 1, …` from `+0`, then runs the kernel's epilogue (the other members). The kernel records this as
`split: { chunk, fold: 'serial' }`. Variant 0 stays the scalar code of the whole split statement.

*Simplest alternative:* a fifth dim `s` with its own loop levels and a fold dependence. That needs a new bind
rule for "parallel, because materialized" and changes `validateVariant` for every kernel; treating the chunk as a
batch reuses the checked legality as it is.

### 3.3 The strategy entry (`strategy.ts`)

`scheduleSplitFunction(fn, fuse)` runs a second plan, `tix.schedule.split`, with the same four nodes. Its two
decisions use the split-aware form: fission of split contractions as today's `chooseFusion` does for tileable ones,
and the same tile variants for split kernels. `loopsPass` reads the form named by the plan entry
(`KernelLoops.split`), so `loopsEligible` checks a split plan with the same code. `scheduleFunction`,
`schedulePlan`, `chooseFusion` and `chooseLoops` are unchanged, and so is every existing source.

### 3.4 Emission (`cuda-contraction.ts`)

For a split kernel the tiled template writes `partial[blockIdx.z][m][n] = acc` (blockIdx.z enumerates batch × chunk,
chunk fastest). The lane extent `min(C, K − C·s)` is computed after the chunk index is decoded. A second kernel
`<name>_fold` folds and runs the epilogue. The host allocates the partial buffer outside the timed region, skips
phase 1 when there are no chunks, and launches both kernels in order. The accumulation line (T11's) is not touched.

### 3.6 Added after the first measurements (diary steps 5 and 6)

- **A launch rule for split kernels** (`splitSelection`, strategy.ts). Its term count is the lanes per chunk, and
  variant 2 starts at 64 lanes instead of 256. Measured on attention-out: variant 2 was fastest at 64, 128 and 256
  lanes.
- **Warp lanes for one-statement kernels.** Today a split reduction in a one-statement kernel (a row sum alone, or a
  one-statement rows kernel) is printed as stage-2 code: one thread per element, so the split gains nothing.
  `warpPass` (schedule.ts, a plan pass like `fusePass`; decision `chooseWarps`, a fifth and sixth node of
  `splitSchedulePlan`) marks such kernels. The emitter (`kernelWriter`'s reduce case, `emitKernel`; cuda-source.ts)
  then prints one warp per element. Round by round, lane `t` computes chunk `base + t`'s partial in order from the
  reduction's start value, and every lane folds the round's partials in chunk order with `__shfl_sync`. That is the
  program's order exactly, so this needs no dependence argument. Only outermost split reductions use the lanes,
  because a shuffle inside a lane's own loop would diverge. *Simplest alternative:* put the statement in block mode
  (`fusion.ts`, not this lane's file), which would use the existing term pass. A warp needs no shared memory and no
  barrier.

### 3.5 The check chain

```text
origin ──split-k(C) (tolerance, running bound) / split-max(C) (exact)──► split program ──tensor.lower-cuda (exact)──► CUDA
```

End to end (coordinator rule 2): split ≈ origin within the derived bound `e`, and kernel = split bit for bit, so
kernel ≈ origin within `e` (tolerance under the running bound). For `split-max`: exact, then exact, so exact. The
framework does not compose relations yet, so the report states this composition and the code does not record it.

The rewrite is a `TermRule` matched through `src/stdlib/term` (`indexRules`, `firstMatch`) with a guard and a
right-hand side built by a domain function, as `SPLIT_SUM` is (coordinator rule 1). It is not a hand-written walk.

The lowering's unit is checked with today's `tensor.cuda-meaning`, by `checkCudaLowering(program.current, fn, unit)`
(the supplied-unit path) and `runCudaUnit`. A new module `src/tensor/split-lowering.ts` builds the unit from
`scheduleSplitFunction`. The clean integration, an option on `tensor.lower-cuda`'s params, lives in
`cuda-contract.ts`/`index.ts`, which this lane does not own (proposed in §7).

## 4. Numeric choices and how they will be justified

- **Widths:** chosen by measurement. For rows, `C` near `√K` minimizes the critical path. Candidates are
  `C ∈ {16, 32, 33, 64}`; 33 is a candidate because a stride of 32 floats puts every lane of a warp on one shared-memory
  bank in the term pass. For attention-out, `S = ceil(1024 / C)` chunks multiply 64 tiles to `64·S` blocks. The GB10
  has 48 SMs, and `C ∈ {128, 256}` gives `S ∈ {8, 4}`.
- **Launch rule for split kernels:** today's `selection` first, then measured per variant with `--variant=N`.
- **Check strength:** the corpus cases have extents up to 11, so a width above 11 gives one chunk per case. The
  exactness runs therefore also use `C ∈ {2, 3}` on every corpus program, which gives several chunks and short tails.

## 5. Measurements planned

T6's protocol (5 alternating `benchmark: true` calls, median, `--timed` lock): attention-out, attention-score,
softmax and layernorm at the harness shapes, today against split, plus cuBLAS figures from T6's report for the
GEMMs (0.0216 and 0.0177 ms). The relations on every corpus program: split against origin under `running`, and
the lowering exact on the GPU.

## 6. Left out

- Tree reductions by nested splits (fact 1), and warp-shuffle folds. With one split level the fold is sequential
  over at most `ceil(K/C)` partials in shared memory. A shuffle chain does not shorten a sequential fold.
- Serial split-K (last block folds, behind a semaphore). The two-kernel form is measured first.
- Multi-axis sums (conv2d): a split over a flattened index needs division in load indices.

## 7. Later (each needs a feature not built here)

- A `blocks`/`tail` extent whose length is an enclosing axis's extent (`dim: { axis: 'l' }`), in model, evaluator
  and IR check. With it, nested splits express warp and block trees.
- A `split` option on `tensor.lower-cuda`'s params (`cuda-contract.ts`, `index.ts`) instead of the supplied-unit
  path.
- Export `exprSig` from `passes.ts`, so that `split-k.ts` need not copy it.
