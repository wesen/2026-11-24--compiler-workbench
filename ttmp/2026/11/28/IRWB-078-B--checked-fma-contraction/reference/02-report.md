---
Title: Report
Ticket: IRWB-078-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/error-bound.ts
      Note: Contracted-program error bound
    - Path: repo://src/tensor/evaluate.ts
      Note: Exact binary32 FMA and fused fold
    - Path: repo://src/tensor/passes.ts
      Note: Opt-in running-gated contraction
    - Path: repo://tests/tensor/fma.test.mjs
      Note: Independent dyadic oracle and regressions
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:10:27.251826598-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

## Question and method

Can Tix state precisely where multiplication and addition round together, validate that decision against its source, and lower the decision exactly on the GB10? The opt-in entry point is `contractPass` from `src/tensor/passes.ts`. Script 01 shows the complete invocation with `applyTransformationSync` and `inputs.origin`. The pass selects the running rule even if a caller omits the rule option.

The two addition patterns prefer the left product when both operands qualify. The sum pattern preserves the axes, traversal order and product children, and marks the accumulator. This keeps the tiled contraction recognizable. Existing term matching, transformation publication, adapter correspondence and meaning gates handle the rewrite. Correspondence identifies the edited statement. Tix expressions are attributes of statements in this adapter.

## Arithmetic and accuracy

Two binary32 significands need at most 48 bits for their exact product. For finite operands even the smallest nonzero product, 2^-298, is normal in binary64. Knuth TwoSum recovers the binary64 addition residual. When that residual is nonzero, the evaluator chooses the adjacent odd binary64 significand in its direction if the rounded sum has an even significand. Every binary32 midpoint, including the overflow threshold, is representable in binary64 with low zero bits. This odd intermediate preserves the side of a midpoint. An exact tie keeps the original sum for ties-to-even. Exact cancellation and signed zeros use the native sum when the residual vanishes.

`node --test tests/tensor/fma.test.mjs` compared 131,072 perturbed midpoints against an independent integer oracle that aligns values at 2^-298 and directly rounds the significand. All agreed. Plain `Math.fround(a*b+c)` missed 65,536. The Cartesian product of 18 signed edge values added 5,832 finite cases, including cancellation, signed zero, subnormal ties, overflow and its cancellation. Separate special-value assertions cover infinities and NaNs. The GPU edge probe forced every GEMM variant on a partly padded tile with a final negative underflow zero. All four returned 0x80000000. The scalar kernel returned adjacent binary32 words 0x3fc00002 and 0x3fc00001 on opposite sides of the same midpoint.

**The uncontracted origin needs no new rule on the corpus.** Its existing product error includes the possibility of an exact product. The ordinary sum bound also charges each product's rounding. A fused instruction can round into the subnormal range even when the product is kept exact. The existing absolute product allowance matters there. The corpus test executes the original operator and sum rules on the original IR, then separately evaluates the contracted IR. The two sets of rules were implemented in the same work period before this corpus test was run.

For a contracted origin, the explicit FMA bound propagates both factors' errors and the addend's error, then charges one binary32 rounding and half a subnormal ulp. The f64 reference can itself round a product with a non-binary32 operand, an effect exposed by cancellation in `1.5000000000000002 × 1.5 − 2.25`. A conservative relative allowance of 2^-52 on such a reference product covers that error. For n fused accumulation steps we charge gamma(n) times the sum of perturbed term magnitudes and n absolute underflow allowances scaled by 1/(1−nu). The first fused iteration rounds too. This differs from summing already rounded inputs from +0, where the first addition is exact.

### Error and checked lowering

Script 01 ran the framework's seed and generated running-rule cases. The two error columns are maxima of absolute differences from the uncontracted references. Tightness is the maximum elementwise absolute error divided by that element's contracted bound. Finite comparisons exclude nonfinite results or bounds, listed under “excluded”. The meaning gate itself retains its usual nonfinite verdicts. Both the running gate and the exact GPU lowering gate accepted every row. These are sampled results.

| Program | Finite | Changed f32 words | Max vs f64 | Max vs f32 | Max error/bound | Excluded |
|---|---:|---:|---:|---:|---:|---:|
| attention | 294 | 82 | 9.832e-8 | 1.192e-7 | 0.1875 | 27 |
| conv2d | 4425 | 1539 | 1.111e-5 | 5.722e-6 | 0.1630 | 0 |
| layernorm | 269 | 32 | 1.229e-7 | 1.192e-7 | 0.3695 | 1 |
| matmul | 357 | 77 | 2.976e-7 | 4.768e-7 | 0.5101 | 0 |
| mlp | 321 | 69 | 2.349e-6 | 1.907e-6 | 0.2310 | 0 |
| softmax | 270 | 0 | 4.203e-8 | 0 | 0.3230 | 0 |

## GB10 performance

Script 02 uses the seven T6 contraction workloads, identical schedules and seed-20 inputs on both sides. Each median covers five alternating calls per side, following T6. Every call uses `runCudaBatch(..., {benchmark: true})`, which appends `--timed` to the remote command. Times are GPU milliseconds. Throughput counts 2MNK operations, including for statements with an epilogue. Raw calls are in `timing.log` and `conv2d-timing.log`.

| Workload | Separate ms | Contracted ms | Separate TFLOP/s | Contracted TFLOP/s | Speedup |
|---|---:|---:|---:|---:|---:|
| matmul-512 | 0.04547 | 0.04154 | 5.903 | 6.463 | 1.095× |
| attention-score | 0.03315 | 0.03322 | 4.049 | 4.041 | 0.998× |
| attention-out | 0.04685 | 0.04826 | 2.865 | 2.781 | 0.971× |
| mlp-h | 0.07837 | 0.07021 | 6.851 | 7.647 | 1.116× |
| mlp-y | 0.08483 | 0.08019 | 6.329 | 6.695 | 1.058× |
| matmul-4096 | 15.61859 | 12.67843 | 8.800 | 10.840 | 1.232× |
| conv2d | 0.09962 | 0.10272 | 2.845 | 2.759 | 0.970× |

On 4096³, replacing the arithmetic pair increased throughput by 23%. T6 reported 19.2 TFLOP/s for cuBLAS on that shape. Our 10.84 TFLOP/s leaves a 1.77× gap to that historical number. Contraction alone did not close it. Attention-score's median times differ by less than their within-side spread. Conv2d and attention-out both slowed by about 3%. The timings alone cannot attribute those changes to occupancy, scheduling, memory traffic or the last-tile predicate.

## Reproduction

Run from the worktree root on Node 24. The GPU scripts use the repository runner and the default GB10 host. Script 02 accepts workload names for a partial run. Script 03 checks exact words without benchmarking.

```sh
d=ttmp/2026/11/28/IRWB-078-B--checked-fma-contraction
npm ci
npm run build
npm run check
node --test tests/tensor/fma.test.mjs
node "$d/scripts/01-corpus.mjs" --gpu
node "$d/scripts/03-gpu-edges.mjs"
node "$d/scripts/02-timed.mjs"
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
node --test $(rg --files tests/typed tests/framework tests/workbench tests/stdlib tests/tensor -g '*.test.mjs' -g '!*-gpu.test.mjs')
```

## Later

- Profile the 4096³ tile's instruction issue and memory stalls, then measure a form that preserves signed zero on padding without predicating each FMA.
- Revisit staged row terms if performance requires them. The scalar fold recomputes the two factors because a buffer holding only their rounded product has already discarded the necessary bits.

The pass is available through the framework runner. Registering a string in the public optimizer, changing schedule selection and measuring a fresh cuBLAS reference were outside this lane. Existing test assertions were preserved.

## Acceptance

The five new tests passed. Across the requested CPU suites including those tests, 632 passed, zero failed and three existing tests skipped. The existing 98 files account for 627 passes and the three skips. The build and TypeScript no-emit check passed. The coordinator's baseline checker printed `no differences` for its full oracle. Its separate wall-time line is informational. The two corpus relations and the additional GPU edge checks passed as described above.
