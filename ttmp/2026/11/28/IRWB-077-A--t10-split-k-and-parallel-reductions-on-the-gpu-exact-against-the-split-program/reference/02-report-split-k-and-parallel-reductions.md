---
Title: 'Report: split-K and parallel reductions, exact against the split program (IRWB-077-A, T10, Opus cell)'
Ticket: IRWB-077-A
Status: active
Topics:
    - tensor
    - gpu
    - research
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "A split-k/split-max pass at any width, a split-aware schedule strategy with two-phase split-K contraction kernels and warp-lane reductions, all exact against the split program on the GPU. attention-out drops from 0.047 ms to 0.030 ms (cuBLAS 0.0216). A row sum drops from 0.114 ms to 0.022 ms, layernorm by about 14%, and softmax by about 1%, because softmax's time is in its f64 exp. Nested splits (trees) are not expressible in today's model."
LastUpdated: 2026-11-28T16:30:00-05:00
WhatFor: "The coordinator's comparison of the T10 cells; whoever extends split lowering."
WhenToUse: "Reviewing IRWB-077-A, or deciding the model change for nested splits."
---

# Report: split-K and parallel reductions, exact against the split program

Branch `r6-t10-op/irwb-077-a` from `r6-base` (`0a6f5d6`). Design note:
`design-doc/01-design-note-split-k-and-parallel-reductions.md`. Diary: `reference/01-diary.md`. Every number below
was produced by a script in `scripts/`, and its output is committed beside the script.

## 1. The question

Can the lowering choose block- and warp-level parallel reductions from the split structure of a Tix program alone,
stay exact against the split program, and how much do attention's skinny GEMM (1024 × 64 × 1024) and the row
reductions gain?

**Short answer.** Yes for one level of split. The split states the order. Three lowerings compute that order
exactly, and the GPU check confirms each one bit for bit on every corpus program:
- block-mode term staging, which already existed, for fused rows;
- two-phase split-K, which is new, for contractions;
- warp lanes, which are new, for one-statement reductions.

The skinny GEMM gains 1.57× and a lone row sum 5.1×. Fused rows gain little: layernorm about 14%, softmax 1%,
because softmax's time is in its f64 `exp`. A tree (nested splits) cannot be written in today's model.

## 2. The check chain, and the composed relation (coordinator rule 2)

```text
origin ──split-k(C): tolerance, running bound e──► split program ──tensor.lower-cuda: exact (bit for bit)──► CUDA unit
origin ──split-max(C): exact──────────────────────► split program ──tensor.lower-cuda: exact──────────────► CUDA unit
```

- **split-k chain:** split ≈ origin within the derived bound `e` (`meaningGate(origin, 'tolerance', { rule:
  'running' })`), and kernel = split bit for bit (`tensor.cuda-meaning`, NaN as a class). The end-to-end relation
  is **kernel ≈ origin within `e`**: tolerance against the origin under the running bound. This composition holds
  because the second link is exact, so the kernel's words are the split program's f32 values, and the first link
  bounds exactly those. The framework does not compose relations yet. This chain is a test case for that
  composition, and the code here does not record it.
- **split-max chain:** exact then exact, so **kernel = origin exactly**. The full-size runs show it: `row-max`'s
  split kernels give the same words as today's unsplit kernel (digest `19288973219c` on every side, §4.3).

## 3. What was built

| File | Change |
|---|---|
| `src/tensor/split-k.ts` (new) | `splitKPass` (`tensor.split-k`, tolerance) and `splitMaxPass` (`tensor.split-max`, exact), params `{ width, statements? }`. The rewrite is a `TermRule` (lhs `reduce:<op>(body)`, a one-`dim`-axis guard, a domain right-hand side substituting `k := C·s + l`) matched by `indexRules`/`firstMatch` from `src/stdlib/term` (coordinator rule 1). The obligation is `tixMeaning`. `hasSplit`. |
| `src/tensor/schedule.ts` | `contractionForm(…, { split })`: a split sum is a contraction whose chunk axis is the last batch dim and whose lane axis is the reduction. Adds `ContractionKernel.split`, `KernelLoops.split`, the validation of split kernels, `isSplitReduce`, `WarpLanes`, `warpViolation` and `warpPass` (a plan pass). |
| `src/tensor/strategy.ts` | `chooseFusion`/`chooseLoops` options, `splitSelection` (a measured launch rule), `chooseWarps`, and `splitSchedulePlan` (`tix.schedule.split`, six nodes: decide and apply fusion, loops, warps). Adds `scheduleSplitFunction`. |
| `src/tensor/cuda-contraction.ts` | For a split kernel: phase 1 stores chunk partials, a `<name>_fold` kernel adds them in chunk order from `+0` and runs the members, and the host gets a partial buffer and the two launches. The accumulation line (T11's) is untouched. |
| `src/tensor/cuda-source.ts` | Reduction emission only: `kernelWriter(…, warp)` prints an outermost split reduction on warp lanes, and `emitKernel(…, warp)` maps a warp per element. |
| `src/tensor/split-lowering.ts` (new) | `lowerSplitCuda`, `checkSplitLowering` (today's `tensor.lower-cuda` with this unit supplied) and `runSplitCuda`. |
| `tests/tensor/split-k.test.mjs` (new) | 8 CPU tests. |
| `tests/tensor/split-k-gpu.test.mjs` (new) | 3 GPU tests, for the coordinator's GPU run. |

Today's pipelines, options and CUDA source are unchanged: the baselines check prints `no differences`. Also, the
split strategy on a program without a split gives byte-identical source on all six corpus programs (a test).

### 3.1 Why each lowering is exact against the split program

The split program `reduce(s in blocks(K, C)) reduce(l in tail(K, s, C)) body` means the following:
`acc = start; for s in order: acc = acc ⊕ (start ⊕ body(s,0) ⊕ body(s,1) …)`, rounding after each operation. Here
`start` is `+0` for a sum and `−inf` for a max.

- **Block mode (fused rows).** This was already there (probe 01). The outer body is a reduction, so `fusion.ts` stages
  its terms. All threads compute the chunk partials, each in order from `+0`, and thread 0 folds them in order.
- **Split-K (contractions).** Phase 1 is T6's tiled kernel with the chunk index as a batch dim. Each partial is a fresh
  accumulator over the lanes in order, so `accumulationViolation` judges it unchanged: binding the lane loop to a
  block index is still rejected (a test). Tiles are zero-padded, and a `+0` product added to a sum that started at
  `+0` changes nothing. Phase 2 (`_fold`) adds the partials in chunk order from `+0`, then runs the members.
- **Warp lanes (one-statement kernels).** Round by round, lane `t` computes the partial of chunk `base + t` from
  `start`. Then every lane folds the round's partials in chunk order through `__shfl_sync`, so every lane holds the
  program's value, and lane 0 stores it. Only the outermost split reductions use the lanes.

## 4. Measurements

Protocol (T6's, `scripts/05-bench.mjs`): 5 `benchmark: true` calls per side, the sides alternating, the median.
Every timed call holds the GPU lock (`--timed`). Inputs are uniform in [−0.1, 0.1), seed 20, as in T6's harness.
Each side's unit is checked once by `tensor.cuda-meaning` before its timed calls (all `exact`). Sides:
- `today`: the origin, today's lowering;
- `split-today`: the split program, today's lowering (scalar fallback);
- `split`: the split program, the split strategy.

cuBLAS figures are T6's (IRWB-033-D report, FP32 pedantic math); I did not rerun them.

### 4.1 GEMMs (ms)

Commands: `05-bench.mjs --variants attention-out:256`,
`05-bench.mjs --variants --no-split-today attention-out:128 attention-out:64 attention-out:512`, and
`05-bench.mjs attention-out:128 attention-out:256 attention-score:32 mlp-y:256 dot-4096:256 gemv-4096x1024:256
'attention:out=256,z=32:shift=32' attention:out=256 mlp:256`.

| Kernel (M × N × K) | width (chunks) | today | split-today | **split** | cuBLAS |
|---|---|---:|---:|---:|---:|
| attention-out (1024 × 64 × 1024) | 256 (4) | 0.0475 | 0.0974 | **0.0301** | 0.0216 |
| attention-out | 128 (8) | 0.0473 | 0.0966 | **0.0300** | 0.0216 |
| attention-score (1024 × 1024 × 64) | 32 (2) | 0.0333 | 0.6197 | 0.0628 | 0.0177 |
| mlp-y (1024 × 256 × 1024) | 256 (4) | 0.0845 | 0.3812 | 0.0822 | — |
| gemv (4096 × 1 × 1024) | 256 (4) | 0.0681 | 0.1161 | **0.0447** | — |
| dot (1 × 1 × 4096) | 256 (16) | 0.0972 | 0.1028 | 0.1027 | — |
| attention, whole program | out 256, z 32, max shift 32 | 0.1838 | 0.1816 | **0.1633** | — |
| attention, whole program | out 256 | 0.1837 | 0.1989 | 0.1692 | — |
| mlp, whole program | every sum 256 | 0.2182 | 0.8707 | 0.2533 | — |

Forced variants of the split attention-out (`--variants`), in ms:

| width | v0 scalar | v1 128×64 | v2 32×32/4×4 | v3 32×32/2×2 |
|---|---:|---:|---:|---:|
| 64 | 0.0954 | 0.0392 | **0.0321** | 0.0382 |
| 128 | 0.0967 | 0.0363 | **0.0300** | 0.0363 |
| 256 | 0.0967 | 0.0405 | **0.0301** | 0.0383 |
| 512 | 0.0967 | 0.0691 | 0.0423 | **0.0410** |

Today's launch rule gives variant 2 only with 256 terms. A split kernel's terms are its lanes per chunk, so at
widths 64 and 128 the rule took variant 3. `splitSelection` (variant 2 from 64 lanes, the smallest measured width
at which it won) fixes this; the first table is after it.

### 4.2 Row reductions in fused kernels (ms, `x: [4096, 1024]`)

Command: `05-bench.mjs --no-split-today softmax:32:32 softmax:33:33 softmax:16:16 softmax:64:64 softmax:32
layernorm:32 layernorm:33 layernorm:16 layernorm:64 …`. For these programs, `split-today` and `split` are the same
source.

| Program | sums, maxes | today | split |
|---|---|---:|---:|
| softmax | 16, 16 | 0.3853 | 0.3810 |
| softmax | 32, 32 | 0.3873 | 0.3822 |
| softmax | 33, 33 | 0.3876 | 0.3818 |
| softmax | 64, 64 | 0.3865 | 0.3823 |
| softmax | 32, none | 0.3863 | 0.3815 |
| layernorm | 16 | 0.1580 | 0.1303 |
| layernorm | 32 | 0.1496 | 0.1361 |
| layernorm | 33 | 0.1418 | 0.1292 |
| layernorm | 64 | 0.1397 | **0.1195** |

### 4.3 Lone row reductions on warp lanes (ms, `x: [4096, 1024]`)

Commands: `05-bench.mjs row-sum:32 row-sum:8 row-sum:1 row-sum:64 row-max:none=1:32 row-max:none=1:8` and
`05-bench.mjs --no-split-today row-sum:4 row-sum:16 row-max:none=1:4`.

| Program | width | today | split before warp lanes (step 5) | **split, warp lanes** |
|---|---:|---:|---:|---:|
| row sum | 1 | 0.1137 | — | 0.0843 |
| row sum | 4 | 0.1138 | — | 0.0271 |
| row sum | 8 | 0.1137 | — | **0.0224** |
| row sum | 16 | 0.1137 | — | 0.0320 |
| row sum | 32 | 0.1130 | 0.1131 | 0.0464 |
| row sum | 64 | 0.1132 | — | 0.0425 |
| row max | 4 | 0.1131 | — | 0.0494 |
| row max | 8 | 0.1131 | — | **0.0291** |
| row max | 32 | 0.1130 | 0.1131 | 0.0444 |

In each row, every split side gives the same output words as `split-today`, which is today's checked scalar lowering
of the same split program. At width 1, and for every row-max, they also equal today's words for the origin. A
split by 1 is the sequential sum, and a max split is exact.

### 4.4 Both relations on the corpus

`scripts/03-corpus-relations.mjs 2,3,32,256` runs six corpus programs × four widths. Every split was accepted against
the origin: split-k under `running`, and split-max exact on softmax and attention, the programs with a max.
Every split unit is `exact` on the GPU (24/24, every variant forced). conv2d is unchanged, because it has a
three-axis sum. The final-code run is `03-corpus-relations.final.out.jsonl`.

The other checks:
- `06-features-relations.mjs 2,3` (T6's feature fixture: batch dims, transposed operands, epilogues, a chain):
  12/12 exact.
- `08-warp-relations.mjs 1,2,3,32` (warp kernels): 16/16 exact.
- `04-plants.mjs 3`: a reversed fold and a fold with chunks 1 and 2 swapped are both rejected.

## 5. What held and what did not

**Held.**
- The order is stated by the program and computed exactly by all three lowerings.
- `accumulationViolation` needed no change for split-K: the chunk is a batch dim.
- The GPU check rejects an out-of-order fold.
- The skinny GEMM went from 2.2× cuBLAS to 1.39× cuBLAS.
- A lone row sum went from 0.114 to 0.022 ms.

**Did not hold, or gained little.**
1. **Trees (nested splits) cannot be written.** A second level would split a lane axis of length `min(C, K − C·s)` or
   the chunk axis of count `ceil(K/C)`, and neither is an affine form over shapes, which an extent's `dim` must be
   (`ir.ts`). The pass rejects a named, already-split statement with an error. Consequence: a fold over chunks is
   sequential. With one level, the critical path is `C + ceil(K/C)`, and the warp rounds bring it to
   `C·ceil(K/32C) + ceil(K/C)`.
2. **Softmax gains 1%.** Its time is in 4M `exp` evaluated in double (the exact choice IRWB-019 made), not in its
   reductions.
3. **Splitting where the grid is already full loses.** attention-score (1,024 tiles, K = 64) goes from 0.033 to 0.063,
   and mlp with every sum split goes from 0.218 to 0.253 (its `h` has K = 256 and 1,024 × 1,024 outputs). The width
   is the program's, chosen before shapes are known, so a pass that splits every sum is a bad default. The
   per-statement choice (out only, or out and the row sums) is what gains.
4. **dot (1 × 1 × 4096): no gain.** Its 16 chunks are 16 blocks, below one per SM, so the launch rule takes the scalar
   variant. A split contraction with one output would want warp lanes as well. They are not built for contraction
   kernels (§7).
5. **The check's cases are small** (extents ≤ 11). Wide splits have one chunk per case, and no case reaches a second
   round of warp lanes. I added widths 2 and 3 to the corpus runs. The multi-round path is covered only by the
   full-size runs, where the words equal the checked scalar lowering's.
6. **The zero stream does not catch a missing `+0` start in phase 1.** The planted `leaf-start` (accumulator
   initialized to `−0.0f`) was accepted. Tile padding adds `+0` products, which normalize `−0`, and no case pairs a
   full 8-lane chunk with all products `−0`. A stream with all products `−0` along a chunk would close this gap. It
   belongs in `contract.ts`'s cases, which are not this lane's file.

## 6. Framework concepts used, and machinery built in the domain

Used:
- the term library for the rewrite (`TermRule`, `firstMatch`);
- `transformation` with params and the shared `tixMeaning` obligation;
- strategy plans with decisions as data (`splitSchedulePlan`), and `planPass` with `eligible`/`prepare`/`conforms`
  for `warpPass`;
- the affine direction-vector legality (`accumulationViolation`) for split-K;
- today's `tensor.lower-cuda` contract for the check.

Built in the domain, to report:
- **A copy of `exprSig`** (passes.ts does not export it). Proposal: export it from `passes.ts` (T11's file).
- **The lowering option lives in `split-lowering.ts`** (a supplied-unit check) instead of a `split` param on
  `tensor.lower-cuda` (`cuda-contract.ts`, `index.ts`: outside this lane's scope). The supplied-unit path gives the
  same check, but its correspondence comes from the unit's manifest, not from the composed schedule chain.
  Proposal: add `split?: boolean` to `CudaLoweringParams` and pass it to `scheduleFunction`.
- **Relation composition** (§2) is stated here, not computed. The coordinator plans the framework concept.

## 7. What I would do next

- **Extents relative to an enclosing axis** (model, evaluator, IR check): a `blocks`/`tail` extent whose `dim` is
  "the length of axis `l`". With it, nested splits express warp and block trees, the pass's nested-split error goes
  away, and the fold over chunks becomes a tree. The emitters already print `blocks`/`tail` from `bound()`.
- **Choose the width from the grid**, as the launch rule chooses a variant, by splitting a statement only when its
  output tiles are under about 2 per SM. Today the program's author or the pass's caller chooses.
- **Warp lanes for contraction kernels' variant 0**, for dot-like shapes with too few output tiles.
- **Serial split-K** (the last block of a tile folds): it saves the second launch, which is part of the remaining
  gap to cuBLAS on attention-out.

## 8. Left out, and why

- Trees: §5.1.
- Atomics: they fix no order, so they cannot be exact.
- Multi-axis sums (conv2d): a flattened split needs division in load indices.
- A shared-memory tree for the fold: it would need a tree order in the program.
- cuBLAS reruns: T6's numbers are cited instead.
