---
Title: Report
Ticket: IRWB-077-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contraction.ts
      Note: Split-K tile and ordered finish
    - Path: repo://src/tensor/cuda-source.ts
      Note: Warp-shuffle CUDA emission
    - Path: repo://src/tensor/cuda-split.ts
      Note: Opt-in entry points and exact CUDA check
    - Path: repo://src/tensor/split-reduction.ts
      Note: Contiguous and warp split forms
    - Path: repo://ttmp/2026/11/28/IRWB-077-B--split-k-and-parallel-reductions/scripts/01-gpu.mjs
      Note: Reproduces corpus checks and locked Tix timings
    - Path: repo://ttmp/2026/11/28/IRWB-077-B--split-k-and-parallel-reductions/scripts/02-cublas.mjs
      Note: Reproduces locked cuBLAS timings
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:02:28.707914808-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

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

## Question and result

Can a CUDA scheduler recover parallel execution from the split program's floating-point association? On the GB10, independent tiled chunks helped attention-out, and neighbor-first shuffles helped the isolated row sum. Attention-score already had a much larger tile grid and regressed. The sum improvement did not carry over to either whole row pipeline when the strategy replaced its fused groups with one statement per group.

## Design and supported inputs

The opt-in entry points are `splitTix(program, width)` and `lowerParallelSums(splitProgram, fn)` in `src/tensor/cuda-split.ts`. The split accepts valid Tix over nonnegative extents with finite f32 inputs and affine coefficients representable after substitution. Chunk width is a positive safe integer. The entry points return the split pass result, the checked schedule result and a CUDA unit with statement-to-kernel correspondence. Call the unit's `check()` or use the existing `runCudaUnit` with the split program to exercise `tensor.cuda-meaning`. The original pipeline entry points and options remain separate.

- Contiguous split-K uses a tiled launch along block z, with a serial f32 sum in each chunk. A second launch folds partials from positive zero in ascending chunk order and applies the epilogue. This preserves the literal Tix nesting. A scalar variant handles launch shapes outside the tiled grid.
- Single-axis row sums use 32 strided, serial partial sums and a balanced tree of explicit additions. A lane's bound is `floor((K+31-lane)/32)`. The schedule reconstructs the tree from its first leaf and matches the complete expression before binding it to warp lanes. Shuffles use offsets 1, 2, 4, 8 and 16. Each partial begins at positive zero, and only lane zero reaches the output epilogue.
- A multi-axis sum splits its first axis and preserves the remaining axes in the inner fold. Conv2d uses scalar emission of that split IR. Batched split contractions also use scalar emission.
- The pass runner checks transformed programs against the origin with the running bound. The inherited CUDA relation is exact against the transformed f32 program, with signed zero respected and NaNs compared by class. The checks use generated cases.

The pass uses the term library, Tix meaning obligation, transformation transactions, schedule plan and CUDA contract. `split-k.ts` has a minimal local term signature because the existing richer Tix signature is private to `passes.ts`, a file outside this lane. The tree recognition and row binding are domain-specific. The existing dependence check still enforces the serial order within a contraction chunk. The independence of chunks follows from the nested sum, and the finish owns their ordered fold.

## GB10 measurements

Times are median GPU milliseconds from five alternating calls per side, using T6's seeded input recipe, shapes and CUDA event timer through `runCudaBatch`. Every call set `benchmark: true`, which passes `--timed` to the remote runner and takes its exclusive lock. The benchmark compares stable digests within each side. The split can legitimately change the digest across sides. cuBLAS references were measured separately in the same session with `cublasSgemm`, the same seeded f32 inputs, one warm launch, and the median of three CUDA events per call. The score reference uses alpha 1/8 to produce the score's scaled result. Upload, allocation and download are outside the timer for both implementations. T6's earlier references were 0.0177 ms for score and 0.0216 ms for out. [T6 table inputs](../../../27/IRWB-033-D--a-schedule-ir-and-exact-tiled-contractions-through-it/scripts/07-report-tables.mjs)

| Kernel or pipeline | Shape | Today (ms) | Opt-in (ms) | cuBLAS (ms) |
| --- | --- | ---: | ---: | ---: |
| Attention-score | M=1024, N=1024, K=64 | 0.03309 | 0.11312 at width 16, 0.04851 at width 64 | 0.02173 |
| Attention-out | M=1024, N=64, K=1024 | 0.04746 | 0.03814 at width 64, 0.03846 at width 256 | 0.02397 |
| Isolated row sum | 4096 × 1024 | 0.11315 | 0.01181 | — |
| Softmax | 4096 × 1024 | 0.38832 | 0.69472 | — |
| Layernorm | 4096 × 1024 | 0.15875 | 0.31773 | — |

The score has 1,024 output tiles at 32×32. Width 64 pays for one partial and an extra launch, while width 16 increases scratch traffic with four partials. Even width 64 slowed the score by 47%. Attention-out starts at 64 output tiles. Widths 64 and 256 expose 1,024 and 256 independent tiles. The faster width 64 reduced median time by 20%, and both widths remained slower than the cuBLAS time. The isolated row kernel speedup was 9.6×. The whole softmax and layernorm elapsed times rose by 79% and 100%, respectively. Those whole-pipeline timings include fission and all the surrounding pointwise and max kernels, so they do not isolate which kernel dominated the regression.

```sh
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs --timed 16,64 attention-score
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs --timed 64,256 attention-out
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs --timed 64 row-sum softmax layernorm
node ttmp/2026/11/28/IRWB-077-B*/scripts/02-cublas.mjs --timed
```

[Raw Tix samples, widths and digests](../scripts/01-timings.out.jsonl) · [Raw cuBLAS samples](../scripts/02-cublas.out.jsonl)

## Checked relations

| Corpus program | Running bound | Exact CUDA | Mappings |
| --- | --- | --- | --- |
| Attention | Pass | Pass | Split-K score and out, warp denominator |
| Conv2d | Pass | Pass | Scalar multi-axis split |
| Layernorm | Pass | Pass | Warp mean and variance |
| Matmul | Pass | Pass | Split-K |
| MLP | Pass | Pass | Split-K hidden and output contractions |
| Softmax | Pass | Pass | Warp denominator |

Both relations also passed for the isolated row sum and the four GEMM width/shape pairs in the timing table. The exact checks exercised the advertised contraction variants. The [case results](../scripts/01-correctness.out.jsonl) record each decision.

```sh
npm run build
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 16 corpus
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 16,64 attention-score
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 64,256 attention-out
node ttmp/2026/11/28/IRWB-077-B*/scripts/01-gpu.mjs check 64 row-sum
```

## Acceptance commands

```sh
npm run build
npm run check
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
for d in tensor framework workbench stdlib typed; do
  find tests/"$d" -maxdepth 1 -name '*.test.mjs' ! -name '*-gpu.test.mjs' -print0 |
    xargs -0 node --test --test-concurrency=1
done
node --test tests/tensor/parallel-sums.test.mjs
```

The baseline oracle printed `no differences`. The build, type check and changed-file Prettier check passed. The focused tests passed 2/2 and are included in the tensor count. No existing assertions changed. All compiler changes are under `src/tensor/`, so the conditional site-build gate does not apply. The Workbench suite itself exercised the site build.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 233 | 0 | 2 |
| Framework | 221 | 0 | 0 |
| Workbench | 31 | 0 | 1 |
| Stdlib | 67 | 0 | 0 |
| Tensor excluding GPU files | 77 | 0 | 0 |
The three skipped tests are the pre-existing opt-in Candela cases. All 629 executed tests passed.

## Later

- Keep today's fusion around row reductions and compare scheduling the warp tree within those groups. Measure max separately if it still dominates softmax.
- Add a measured launch rule that tries split-K on sparse tile grids where the partial storage and extra launch can be amortized.
- Consider a standard extent that accepts affine combinations of enclosing binders before implementing a contiguous multi-level tree with ragged leaves. This lane uses nested binary additions over strided leaf sums.
- Extend tiled support to multi-axis and batched contractions if target workloads justify it. The scalar path already respects their split order.
