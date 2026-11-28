---
Title: 'Report: checked FMA contraction on the GPU'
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
Summary: "T11, Opus cell: an exact binary32 fma (stdlib/num, three oracles agree on 50,788 adversarial cases), an fma op and fused sums in Tix, a checked `contract` pass, FMA bound rules, and __fmaf_rn exactly at the marks. 1.21-1.33x on the GEMMs (11.6 TFLOP/s at 4096^3, 1.66x cuBLAS), no gain on the two small attention GEMMs; error against f64 unchanged within a few per cent; today's bound already admits contracted evaluations."
LastUpdated: 2026-11-28T16:30:00-05:00
WhatFor: "The coordinator's comparison of the two T11 cells; anyone extending contraction."
WhenToUse: "Reviewing IRWB-078-A or deciding what to merge."
---

# Report: checked FMA contraction on the GPU

IRWB-078-A, lane T11 of round 6 (IRWB-074), Opus cell. Base `r6-base` = `0a6f5d6`. The design note is `design-doc/01-...md`, the diary `reference/01-diary.md`; every number below comes from a script in `scripts/`, with its output in `scripts/results/`.

## 1. The question and the answer

**Can multiply-add pairs be fused into FMA instructions by a checked pass, with an exact f32 meaning for the fused operation, and how much faster and how accurate is that?**

- **Yes, checked end to end.** A `contract` pass marks `x * y + z` as `fma(x, y, z)` and a sum of products as a *fused accumulation*; it is accepted on all six corpus programs under both tolerance rules. The CUDA lowering emits `__fmaf_rn` exactly at the marks and is exact against the contracted program on the GB10 for every corpus program, in both lowerings, also after `split-sum` (24 of 24 checks).
- **The exact meaning:** `fmaF32` (TwoSum, then rounding to odd, then one rounding to binary32) agrees with an independent `BigInt` oracle and with the GB10's `__fmaf_rn`, word for word, on 50,788 adversarial cases; `Math.fround(x*y + z)` is wrong on 2,035 of the 4,096 midpoint cases.
- **Speed:** 1.21 to 1.33 times faster on the GEMMs from 512³ up (11.6 TFLOP/s at 4096³ against 8.75 exact; 1.66 times cuBLAS's time, from 2.20), 1.17 to 1.21 on mlp's GEMMs, 1.10 on conv2d, 1.07 on layernorm, 1.14 on mlp; **no gain on attention's two small GEMMs** (1.01 and 0.98). The instruction count halves exactly (431 `FMUL` + 431 `FADD` become 431 `FFMA` in matmul's cubin), but the time does not halve: **FMA is not "the last factor of about 2" to cuBLAS**; after it, the 4096³ kernel is still 1.66 times cuBLAS's time.
- **Accuracy:** contraction changes 34% to 91% of the output elements, mostly by a few ulps, and moves the error against f64 by a few per cent, mostly down (matmul 4096³: median componentwise error 1.10e-8 against 1.15e-8).
- **The bound:** today's running bound of the origin already admits every contracted evaluation (settled by test; IRWB-073-B's section 6 was wrong on this point, the guide's 8.3 right, with one refinement about underflow, section 4). The FMA rules are needed only to bound programs that contain the marks, and they give the same bound as today's rules give the origin (ratio 1 on every program).

## 2. The chains and their end-to-end relations

The framework does not compose relations; each chain below is stated as its two checked steps (the coordinator's rule 3).

**Chain A: `contract`, then the CUDA lowering.**

```text
origin ──contract (tolerance, tix.meaning-gate)──► contracted program ──tensor.lower-cuda (exact, tensor.cuda-meaning)──► CUDA unit
```

1. *contracted ≈ origin:* on the gate's cases, every element of the contracted program's f32 result is within the origin's running bound `e` of the origin's f64 result (`running`), or within `2e-6 + 2e-5·|a|` of it (`fixed`, the default). Both hold on the corpus (`tests/tensor/fma.test.mjs`, "contract is accepted under the fixed and the running rule").
2. *CUDA = contracted, bit for bit:* the unit's output words equal the contracted program's f32 meaning (with `fmaF32` at the marks) on the lowering's cases, NaN as a class, each tiled variant forced (`scripts/05-check-lowering.mjs`, `results/05-lowering.jsonl`; also before every timed run in script 03).
3. *End to end, stated, not composed:* on the cases where both checks ran, the CUDA output's words are those of an f32 evaluation of the contracted program, and that evaluation is within the origin's running bound of the origin's f64 result. Because the second step is bitwise equality, the CUDA output inherits the first step's relation on the cases of the first step's shapes; on other inputs the claim is the sampled one of each step.

**Chain B: `split-sum`, then `contract`, then the lowering.** `split-sum` (tolerance against the origin) → `contract` (tolerance against the *same origin*, not against the split program) → lowering (exact against the split-and-contracted program). Both tolerance steps are judged against the origin, so the second does not add to the first's error budget: the end-to-end relation to the origin is again the last tolerance step's (within the origin's bound), and the CUDA output equals the final program bit for bit. All three steps hold on the corpus (scripts 05; `fma.test.mjs`, "the bound question, settled", which checks split-then-contracted results against the origin's bound).

## 3. What was built

| File | Change |
|---|---|
| `src/stdlib/num/fma.ts` (new) | `fmaF32(x, y, z)`: the binary32 fma on numbers, by TwoSum and rounding to odd (Boldo and Melquiond 2008); exported from `src/stdlib/index.ts`. Domain-independent; a second client would be Typed's RV32F `fmadd.s` |
| `src/tensor/model.ts` | `Op` gains `'fma'` (ternary); a `reduce` gains `fused?: true` (a sum whose body is a product, each step `acc = fma(x, y, acc)`) |
| `src/tensor/ir.ts` | the IR check: `fma` has three arguments; `fused` only on a `sum` of a two-argument product |
| `src/tensor/evaluate.ts` | `fma` and fused sums: `fmaF32` in f32; in f64 the same binary64 operations as the unfused form, so the f64 meaning is unchanged bit for bit; tracked bounds through the new rules |
| `src/tensor/error-bound.ts` | `fmaBound` (propagated error of `x·y + z`, one rounding with its absolute part) and `fusedSumBound` (`γ(n)`, `n·ETA`); `opBound` now takes `Exclude<Op, 'fma'>` |
| `src/tensor/passes.ts` | `contractPass` (`tensor.contract`, relation `tolerance`, obligation `tix.meaning-gate`): three `TermRule`s over `exprSig`, matched by the term library; `fma-add` (both operand orders) has a template right-hand side built with `instantiate`, `fused-sum` a domain function. `exprSig` names a fused sum `reduce:sum:fused`, so `split-sum` does not match it and drop the mark |
| `src/tensor/cuda-source.ts` | `case 'fma'` emits `__fmaf_rn(x, y, z)`; a fused sum's fold emits `acc = __fmaf_rn(x, y, acc)`; block mode does not stage a fused sum's terms (they are exact products, not binary32 values) |
| `src/tensor/cuda-contraction.ts` | the accumulation line: `acc[i][j] = __fmaf_rn(a[i], b[j], acc[i][j])` when the contraction's reduce is fused, today's line otherwise |
| `tests/stdlib/fma.test.mjs`, `tests/stdlib/fma-oracle.mjs` (new) | the exactness tests of `fmaF32` against the `BigInt` oracle, the adversarial families |
| `tests/tensor/fma.test.mjs` (new) | IR, pass, f64 identity, the fused fold, both tolerance rules, the bound question, the FMA rules and their soundness, the emission |
| `tests/tensor/fma-gpu.test.mjs` (new, for the coordinator's GPU suite; not run by me) | the contracted corpus lowers exactly; `__fmaf_rn` = `fmaF32` on the adversarial cases |

Nothing else changed. No existing pipeline runs `contract`, and an unmarked program takes exactly today's paths in the evaluator and both emitters: the baselines print `no differences`.

**Domain machinery (the standing instructions' question).** None that duplicates a framework concept: the pass uses `transformation`, its obligation and the term library's rules, matching and instantiation. Two things the framework or library could provide: (1) a rewrite *driver* — `contractExpr` (bottom-up `mapExpr` plus `firstMatch`) is the third copy of the loop in `passes.ts` (`rewriteWith`, `inline`), and `src/stdlib/term` has matching but no "rewrite everywhere, children first" schedule; (2) the term-staging refusal for fused sums sits in `cuda-source.ts`'s `emitGroup` because `fusion.ts`, which decides staging and records refusals with reasons, is outside this lane.

## 4. The bound, settled

**The argument** (design note section 5). A fused step `fl(x̂·ŷ + s)` is the model's two-rounding evaluation with the product rounded by `d = 0, n = 0`; its one rounding is within `U·|result| + ETA`. The ETA part is new: unlike a binary32 `+`, the sum of an exact product and a binary32 value can underflow *inexactly* (the product has bits below 2^-149). The origin's bound allots each product `U·|x̂ŷ| + ETA`, which the fused evaluation no longer spends, so it still covers the step. `sumBound`'s `γ(n−1)` covers the additions for real-valued addends.

**The test** (`tests/tensor/fma.test.mjs`, "the bound question, settled"): on the gate's running cases of all six programs, every element of the contracted f32 result, and of the split-then-contracted result, is within the origin's running bound (no `differ` verdict; some elements agree on every program). A constructed case where a fused step rounds by 2^-150 in the subnormal range (`2^-126 + (−(1 − 3·2^-24))·2^-126 = 3·2^-150`, rounded to 2^-148) is within it too. So **no new rule is needed for the gate**; IRWB-073-B's report (section 6) said one was.

**The FMA rules** are needed to bound programs that *contain* the marks (`evaluateBounded` of a contracted program). Their soundness test: on the same cases, every contracted f32 result is within the contracted program's own bound. Their tightness, against today's rules on the origin, is the same to three digits on every program (table 3, last column): for a worst-case bound in any order, a fused sum still lets each term pass through `n` roundings, `γ(n)` against `U + γ(n−1)`, so fusing tightens nothing a priori. An order-specific bound (the fused fold's order, in which the first term passes through `n` roundings and the last through one) would be tighter, but it would not hold for every order, which is the property that lets the gate admit reassociations.

## 5. Measurements

### 5.1 Timing

T6's protocol (IRWB-033-D `scripts/03-bench.mjs`): per case, one checked run per side (`runTixCuda`: `tensor.lower-cuda` checks the unit against its program on the GPU first; all 22 accepted), then 5 alternating `benchmark: true` calls per side, each holding the GPU lock (`--timed`), median. Inputs `0.2·random − 0.1`, seed 20. Each side's output was identical across its calls; the two sides' outputs differ (contraction changes results). cuBLAS times are T6's (FP32, pedantic math; its contraction table). Command: `node scripts/03-bench.mjs all > results/03-bench.jsonl`; table: `node scripts/09-report-tables.mjs`.

| Case | Exact ms (calls) | TFLOP/s | Contracted ms (calls) | TFLOP/s | Speed-up | cuBLAS ms (T6) | Contracted / cuBLAS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| matmul-512 | 0.046 (0.0456, 0.0463, 0.0456, 0.0502, 0.046) | 5.84 | **0.0369** (0.037, 0.0373, 0.0369, 0.0362, 0.0364) | 7.27 | 1.247 | 0.0329 | 1.12 |
| matmul-2048 | 2.0675 (2.0616, 2.0707, 2.0627, 2.0675, 2.0716) | 8.31 | **1.7148** (1.7148, 1.7114, 1.7161, 1.7192, 1.7133) | 10.02 | 1.206 |  |  |
| matmul-4096 | 15.7083 (19.338, 15.7083, 15.8273, 15.3448, 15.4361) | 8.75 | **11.8537** (12.4139, 12.2738, 11.4844, 11.8537, 11.6064) | 11.59 | 1.325 | 7.16 | 1.66 |
| attention-score | 0.0331 (0.0331, 0.0321, 0.0333, 0.032, 0.0332) | 4.05 | **0.0328** (0.0321, 0.0329, 0.033, 0.0328, 0.0327) | 4.09 | 1.009 | 0.0177 | 1.85 |
| attention-out | 0.0472 (0.0463, 0.0472, 0.0463, 0.0474, 0.0475) | 2.84 | **0.0483** (0.0483, 0.0486, 0.0482, 0.0483, 0.0484) | 2.78 | 0.977 | 0.0216 | 2.24 |
| mlp-h | 0.0782 (0.0779, 0.0784, 0.0785, 0.078, 0.0782) | 6.87 | **0.067** (0.0679, 0.0682, 0.0668, 0.067, 0.067) | 8.01 | 1.167 | 0.0424 | 1.58 |
| mlp-y | 0.0844 (0.0855, 0.0842, 0.0844, 0.0845, 0.0844) | 6.36 | **0.07** (0.07, 0.072, 0.07, 0.07, 0.07) | 7.67 | 1.206 | 0.0475 | 1.47 |
| conv2d | 0.0994 (0.0988, 0.0994, 0.1003, 0.1023, 0.0986) | 2.85 | **0.0905** (0.0905, 0.0905, 0.0906, 0.0906, 0.0884) | 3.13 | 1.098 |  |  |
| layernorm | 0.1653 (0.1653, 0.1659, 0.1602, 0.1633, 0.1769) |  | **0.155** (0.1594, 0.1548, 0.155, 0.1623, 0.1529) |  | 1.066 |  |  |
| attention | 0.185 (0.185, 0.1854, 0.1835, 0.1838, 0.1864) |  | **0.1838** (0.1837, 0.1838, 0.1837, 0.1845, 0.2065) |  | 1.007 |  |  |
| mlp | 0.2171 (0.2171, 0.2202, 0.2166, 0.2172, 0.2163) |  | **0.1906** (0.1904, 0.1897, 0.1939, 0.1908, 0.1906) |  | 1.139 |  |  |

- **The GEMMs from 512³ up gain 1.21 to 1.33 times**, and the gain grows with size (4096³: 8.75 → 11.59 TFLOP/s; T6 measured 8.72 for the exact kernel). mlp's GEMMs gain 1.17 and 1.21.
- **Attention's GEMMs do not gain** (1.01, 0.98): attention-score has K = 64 (a short loop dominated by the tile loads) and attention-out launches 64 blocks on 48 SMs (T6's report; the split-K lane's case). The multiply-add is not their bottleneck.
- **The whole programs gain what their GEMMs gain**, diluted: mlp 1.14, attention 1.01. Layernorm gains 1.07 although its variance is no longer term-staged (thread 0 folds it with fused steps): the fused `y` and variance save more than the lost staging costs, at this shape. conv2d gains 1.10.
- **Why not 2.** `scripts/08-sass-count.mjs` compiles matmul's unit for sm_121 and counts: exact 431 `FMUL` and 431 `FADD`, contracted 431 `FFMA` and neither of the others (`results/08-sass.jsonl`). The arithmetic instructions halve; the time drops by a quarter. The kernel is not bound by FP32 issue alone: the shared-memory loads of the operand tiles and the accumulator's register traffic remain, and cuBLAS's remaining 1.66 times comes from its tiling and memory pipeline, not from contraction (cuBLAS's FP32 path uses FFMA too).

### 5.2 Error against f64 and against the uncontracted f32 meaning

**In the evaluator, every corpus program** at moderate shapes, two input streams (`scripts/04-error-and-tightness.mjs`, `results/04-error.jsonl`; the GPU computes the same words, by chain A's second step). Normwise error is max|ŷ − y| / max|y| against the f64 result; "max ulps apart" is between the contracted and uncontracted f32 results (large values only on near-zero elements of signed sums).

| Program | Stream | f32 max err | f32 normwise | contracted max err | contracted normwise | elements differing | max ulps apart |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| matmul | signed | 5.54e-7 | 0.00000151 | 4.64e-7 | 0.00000127 | 0.872 | 4868 |
| matmul | positive | 0.00075 | 0.00000179 | 0.00075 | 0.00000179 | 0.349 | 3 |
| attention | signed | 6.21e-9 | 6.78e-7 | 6.21e-9 | 6.78e-7 | 0.833 | 61 |
| attention | positive | 7.67e-7 | 0.00000118 | 8.27e-7 | 0.00000127 | 0.574 | 5 |
| mlp | signed | 3.25e-8 | 2.35e-7 | 3.13e-8 | 2.26e-7 | 0.647 | 768 |
| mlp | positive | 0.00388 | 4.46e-7 | 0.00388 | 4.46e-7 | 0.42 | 3 |
| layernorm | signed | 7.37e-8 | 2.74e-7 | 6.8e-8 | 2.53e-7 | 0.339 | 1340 |
| layernorm | positive | 0.00000349 | 0.00000132 | 0.00000348 | 0.00000131 | 0.372 | 2016 |
| conv2d | signed | 4.29e-8 | 3.36e-7 | 2.8e-8 | 2.19e-7 | 0.73 | 3306 |
| conv2d | positive | 0.0000132 | 4.12e-7 | 0.000012 | 3.74e-7 | 0.394 | 4 |
| softmax | signed | 2.38e-9 | 0.0000011 | 2.38e-9 | 0.0000011 | 0 | 0 |
| softmax | positive | 3.16e-9 | 0.00000111 | 3.16e-9 | 0.00000111 | 0 | 0 |

**On the GPU at T6's sizes** (`scripts/07-gpu-error.mjs`, `results/07-gpu-error.jsonl`; untimed runs; 2,048 sampled elements per case with an f64 reference). Componentwise error is |ŷ − y| / Σ_k |a_k b_k|, the quantity `γ(K)` bounds a priori.

| Case | K | exact: max, median componentwise | contracted: max, median | γ(K) | elements differing |
| --- | ---: | --- | --- | ---: | ---: |
| matmul-512 | 512 | 1.19e-7, 1.21e-8 | 1.5e-7, 1.13e-8 | 0.0000305 | 0.846 |
| matmul-2048 | 2048 | 1.68e-7, 1.2e-8 | 1.62e-7, 1.17e-8 | 0.000122 | 0.893 |
| matmul-4096 | 4096 | 1.15e-7, 1.15e-8 | 1.22e-7, 1.1e-8 | 0.000244 | 0.911 |
| attention-out | 1024 | 1.26e-7, 1.19e-8 | 1.38e-7, 1.15e-8 | 0.000061 | 0.873 |
| attention-score | 64 | 1.45e-7, 1.3e-8 | 1.14e-7, 1.21e-8 | 0.00000381 | 0.726 |
| mlp-h | 256 | 1.57e-7, 1.13e-8 | 1.54e-7, 1.07e-8 | 0.0000153 | 0.683 |
| mlp-y | 1024 | 1.4e-7, 1.17e-8 | 1.26e-7, 1.16e-8 | 0.000061 | 0.817 |

Contraction leaves the error where it was: the median componentwise error drops by 1% to 7% on every GEMM, the maximum moves by up to 26% either way (a sample maximum). It changes 68% to 91% of the output elements. The error is three to four orders of magnitude below `γ(K)`.

### 5.3 The bound's tightness on contracted programs

`|error| / bound` over elements with a finite bound, max and median (`results/04-error.jsonl`), for the uncontracted and contracted f32 results against the origin's running bound, the contracted result against its own bound (the FMA rules), and the ratio of the two bounds.

| Program | Stream | f32 / origin bound (max, median) | contracted / origin bound | contracted / own bound | own bound / origin bound (max, median) |
| --- | --- | --- | --- | --- | --- |
| matmul | signed | 0.00376, 0.000197 | 0.00316, 0.000197 | 0.00316, 0.000197 | 1, 1 |
| matmul | positive | 0.0301, 0.00542 | 0.0301, 0.00542 | 0.0301, 0.00542 | 1, 1 |
| attention | signed | 0.00389, 0.000443 | 0.00389, 0.000431 | 0.00389, 0.000431 | 1, 1 |
| attention | positive | 0.0249, 0.00433 | 0.0269, 0.0044 | 0.0269, 0.0044 | 1, 1 |
| mlp | signed | 0.000954, 0.000136 | 0.000902, 0.000149 | 0.000902, 0.000149 | 1, 1 |
| mlp | positive | 0.0217, 0.00452 | 0.0217, 0.00432 | 0.0217, 0.00432 | 1, 1 |
| layernorm | signed | 0.221, 0.00154 | 0.221, 0.00141 | 0.221, 0.00141 | 1, 0.999 |
| layernorm | positive | 0.035, 0.00404 | 0.035, 0.00403 | 0.035, 0.00403 | 1, 1 |
| conv2d | signed | 0.0489, 0.00289 | 0.0356, 0.00268 | 0.0356, 0.00268 | 1, 1 |
| conv2d | positive | 0.115, 0.019 | 0.101, 0.0192 | 0.101, 0.0192 | 1, 1 |
| softmax | signed | 0.0367, 0.00612 | 0.0367, 0.00612 | 0.0367, 0.00612 | 1, 1 |
| softmax | positive | 0.0388, 0.00935 | 0.0388, 0.00935 | 0.0388, 0.00935 | 1, 1 |

The observed errors use 0.09% to 22% (max) and 0.01% to 2% (median) of the bound; the largest share is layernorm's on signed inputs, where the centered values cancel. The contracted program's own bound equals the origin's (section 4).

### 5.4 The exactness of `fmaF32`

`tests/stdlib/fma.test.mjs` and `scripts/02-gpu-fma-oracle.mjs` (`02-gpu-fma-oracle.out.txt`), on eight families generated by `tests/stdlib/fma-oracle.mjs` (seed 78): midpoint (an odd 25-bit product and an addend below half a binary64 ulp: the double-rounding cases), near-midpoint (addends around that threshold), cancellation (`z = −fl(x·y)` and its neighbours), subnormal, zeros (every sign combination), overflow, special (infinities and NaN, all 512 combinations of eight values) and random bit patterns; 50,788 cases.

| Family | Cases | fmaF32 ≠ oracle | GPU ≠ fmaF32 | GPU ≠ oracle | fround(x·y + z) wrong |
|---|---:|---:|---:|---:|---:|
| midpoint | 4,096 | 0 | 0 | 0 | 2,035 |
| near-midpoint | 4,096 | 0 | 0 | 0 | 753 |
| cancellation | 12,288 | 0 | 0 | 0 | 0 |
| subnormal | 8,192 | 0 | 0 | 0 | 0 |
| zeros | 100 | 0 | 0 | 0 | 0 |
| overflow | 5,120 | 0 | 0 | 0 | 0 |
| special | 512 | 0 | 0 | 0 | 0 |
| random | 16,384 | 0 | 0 | 0 | 0 |

The case counts are not a statistical claim: each family is a construction aimed at one place the argument could fail, and the midpoint family is the one the naive formula fails about half of (the expected rate: the tie goes to even, the right answer toward the addend's sign). The oracle shares nothing with `fmaF32` (exact integers and hand rounding); the hardware shares nothing with either.

## 6. What held and what did not

**Held:**
- The two-mark representation: the `fused` flag is ignored by code that does not know it (`contractionForm` still tiles a fused GEMM), and the f64 meaning is unchanged, so the gate's reference is the same before and after.
- Exactness against the contracted program, on the GPU, for every corpus program and both lowerings; and `fmaF32` against two independent oracles.
- The guide's 8.3 argument, by test, with the underflow refinement.
- Baselines unchanged.

**Did not hold:**
- **"FMA is the last factor of about 2 to cuBLAS"** (BACKLOG T6, T11, the brief): the arithmetic halves, the time drops by 25% at 4096³, and the kernel stays 1.66 times cuBLAS's time. The remaining gap is the tiling and memory pipeline.
- **Fusing tightens the a-priori bound:** it does not (section 4).
- **A gain on attention's GEMMs:** none; they are bound by tile loads (K = 64) or by too few blocks.

**Negative result, the approach I tried beyond the brief:** the order-specific bound for the fused fold (section 4) is tighter but unsound for other orders, so I did not build it; the any-order rule is what the gate needs.

## 7. Acceptance on the last commit

- **The fma exactness tests:** `node --test tests/stdlib/fma.test.mjs` (3 tests pass) and `tests/tensor/fma.test.mjs` (8 tests pass).
- **The timing, error and tightness tables:** section 5.
- **Both relations on the corpus:** chain A and B, section 2.
- **The design note:** `design-doc/01-...md`, committed first (`b67e879`).
- **Baselines:** `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check` after `npm run build`: `no differences` (`scripts/results/10-baselines.txt`).
- **Suites** (`bash scripts/06-run-suites.sh`, one file at a time, no `*-gpu.test.mjs`; `scripts/results/06-suites.txt`): typed 43 files, 233 tests; framework 27 files, 221; workbench 6 files, 31; stdlib 10 files, 70; tensor 14 files, 83; 0 failures. No existing test was changed.
- `npm run check` is clean; `node tools/build-site.mjs` builds (`src/stdlib/` changed).

## 8. What I left out, and what I would do next

Left out (each would add surface no corpus program needs):
- `x·y − z` and `z − x·y` as `fma` (exact rewrites; no corpus use).
- Registering `contract` in `optimizeTix`'s pass table (one line in `index.ts`, outside the lane's files); the tests and scripts apply the pass directly.
- An order-specific bound for fused folds (section 6).

Later:
- Term staging of fused sums as operand pairs, decided (and refused with a reason) in `fusion.ts`.
- A rewrite driver in `src/stdlib/term` ("everywhere, children first"), replacing the three loops in `passes.ts`.
- Composition of relations in the framework (the coordinator's plan), which would state chain A's end-to-end relation as a record.
- Next for speed: the 1.66 times to cuBLAS at 4096³ is now in the kernel's memory pipeline (double-buffered tiles, larger register tiles; T7's autotuning), not in rounding; split-K (T10) for attention-out, combined with fused accumulation in each chunk.
