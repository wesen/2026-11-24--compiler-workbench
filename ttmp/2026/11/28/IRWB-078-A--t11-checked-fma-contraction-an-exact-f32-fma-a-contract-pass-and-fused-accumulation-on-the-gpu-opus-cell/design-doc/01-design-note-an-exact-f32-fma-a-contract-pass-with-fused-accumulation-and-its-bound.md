---
Title: 'Design note: an exact f32 fma, a contract pass with fused accumulation, and its bound'
Ticket: IRWB-078-A
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "T11 (Opus cell): a ternary fma op and a fused flag on sum reductions in Tix, an exact f32 meaning by TwoSum and rounding to odd, a checked tolerance pass `contract`, an FMA rule for the running bound, and a lowering that emits __fmaf_rn exactly at the marks."
LastUpdated: 2026-11-28T14:10:00-05:00
WhatFor: "Read before reviewing IRWB-078-A's code."
WhenToUse: "Comparing the two T11 cells; extending contraction."
---

# Design note: an exact f32 fma, a contract pass with fused accumulation, and its bound

Written before any code changed (diary step 2), at `r6-base` = `0a6f5d6`. Section 8 records what changed while building.

## 1. The question

Can multiply-add pairs in Tix be fused into FMA instructions by a checked pass, with an exact f32 meaning for the fused operation, so that the CUDA lowering stays bit-exact against the contracted program? How much faster are T6's kernels with it, how much does it change results, and how tight is the derived bound on contracted programs?

**Supported input domain.** Tix programs as the parser and the existing passes produce them (the corpus and the test programs), f32 inputs of any value including subnormals, zeros of both signs, infinities and NaN. The GPU is the GB10 with `nvcc -O3` and no `--use_fast_math` (no flush to zero), as today.

## 2. Representation (decision 1)

Two marks, both new and both absent from every existing program, so that every existing revision, its CUDA source and its baselines stay byte-identical:

- **`{ kind: 'op', op: 'fma', args: [x, y, z] }`**, a ternary `Op`: one rounding of `x·y + z`. It covers explicit pairs in pointwise code (layernorm's `… * gamma[j] + beta[j]`, mlp's `h + ((0.044715·h)·h)·h`).
- **`{ kind: 'reduce', op: 'sum', fused: true, axes, body: x * y }`**: a *fused accumulation*. The body must be a product (`op '*'`, two args). The meaning is `acc := +0; for each point in order: acc := fma(x, y, acc)`. This covers the GEMMs, where the addition is the reduction's and there is no `+` node.

*Simplest alternative:* only the ternary op. It cannot express the GEMM case, because the accumulator is not an expression; the speed-up the brief measures would be unreachable. *Another:* a new reduce operator `'fsum'`. That changes `op`'s type and every `e.op === 'sum'` test in files I do not own (`fusion.ts`, `schedule.ts`'s `contractionForm`); a flag is ignored by them, so `contractionForm` still recognizes a fused contraction and the tiled kernels apply unchanged. The flag is chosen.

`ir.ts` validates both: `fma` has three arguments; `fused` appears only on a `sum` whose body is a two-argument product. The term signature `exprSig` gives a fused sum the operator `reduce:sum:fused`, so rules written for `reduce:sum` (`split-sum`) do not match it and silently drop the mark.

## 3. The exact f32 meaning (decision 2)

`fmaF32(a, b, c)` in `evaluate.ts`, for binary32 `a, b, c`:

1. `p = a·b` is exact in binary64 (two 24-bit significands make at most 48 bits; the exponent stays in [−298, 256]).
2. `s = p + c` rounds to binary64; TwoSum (Knuth) gives `t` with `p + c = s + t` exactly (no overflow is possible in binary64 here, so TwoSum is exact).
3. Round to odd (Boldo and Melquiond 2008): if `t ≠ 0` and the last significand bit of `s` is 0, step `s` one binary64 ulp toward `t` (the bracketing neighbour on `t`'s side, which is odd). The result is `RO64(p + c)`.
4. `Math.fround` of it is `RN32(p + c)`, because binary64 has at least `24 + 2` bits and a wider exponent range (their theorem). Subnormal binary32 results, overflow to infinity and ties to even follow from `fround`'s correct rounding of the odd value, which is never a binary32 rounding boundary unless exact.
5. Non-finite `s` (an infinite or NaN operand) returns `fround(s)`; IEEE's `0·∞ + c` and `∞ − ∞` give NaN in both. A zero result keeps IEEE's sign: `p + c` in JavaScript is the IEEE sum of the exact product, so `fma(+0, −1, +0) = +0` and `fma(−0, 1, −0) = −0`.

The bits of `s` are read and stepped through one `Float64Array`/`BigUint64Array` pair over the same buffer (probe first that this aliasing works on Node 24).

*Simplest alternative:* `Math.fround(a·b + c)` — wrong by double rounding (BACKLOG: fails 65,536 constructed near-midpoint cases). *Another:* exact rational arithmetic in `BigInt` — correct and simple, but about two orders of magnitude slower in the evaluator's inner loop. It is used as the **test oracle**, an implementation independent of the TwoSum argument.

**Tests** (`tests/tensor/fma.test.mjs`): `fmaF32` against the `BigInt` oracle on (a) constructed near-midpoint cases, where `a·b + c` lies within a few binary64 ulps of a binary32 midpoint (the cases `fround(a·b + c)` gets wrong; the test also asserts that it gets many wrong, so the set is adversarial); (b) subnormal results and operands; (c) cancellation to zero with every sign combination; (d) overflow and the largest finite results; (e) infinities and NaN; (f) uniformly random bit patterns. A second oracle is the hardware: a probe script runs the same cases through `__fmaf_rn` on the GB10 and compares words.

In `'f64'` precision `fma` is `x·y + z` and a fused step is `acc + x·y`, rounded to binary64 as the origin's f64 evaluation rounds them, so **contraction does not change a program's f64 meaning, bit for bit**. The tolerance gate's reference is therefore the same before and after.

## 4. The `contract` pass (decision 3)

`contractPass = pass('contract', 'tolerance', contract)` in `passes.ts`, with the same helper, obligation (`tixMeaning`) and relation as `split-sum`. Two rules over `exprSig`, written as `TermRule`s and matched with the term library, applied bottom-up by `mapExpr`:

```text
fma-add:     +( *(x, y), z )  ->  fma(x, y, z)        and   +( z, *(x, y) ) -> fma(x, y, z)   (+ is commutative in IEEE)
fused-sum:   reduce:sum( *(x, y) )  ->  the same reduce with fused: true
```

Subtraction (`x·y − z`, `z − x·y`) is exact to rewrite too (negation is exact) but appears nowhere in the corpus; it is left out ("Later"). When both operands of `+` are products, the left one is fused. The pass is registered nowhere by default: existing pipelines and `optimizeTix`'s pass table are unchanged (adding the name there is one line in `index.ts`, outside this lane's files: "Later").

## 5. The bound (decision 4)

**First, settle by test whether today's bound admits contracted evaluations against the origin.** The argument (guide 8.3), made precise: in a fused step `fl(x̂ŷ + s)` the product is exact, which is the model's product rounding with `d = 0, n = 0`; the step's single rounding is at most `U·|result| + ETA` (ETA because the exact product is not a binary32 number, so the sum can underflow inexactly, which a binary32 `+` never does). The origin's bound allots, per product, `U·|x̂ŷ| + ETA` that the fused evaluation no longer spends, and `sumBound`'s `γ(n−1)` covers the additions for real-valued addends (Higham's proof of 4.4 does not need the addends to be floating-point numbers). The first fused step `fma(x, y, +0)` is the product's rounding. So the origin's bound should cover fused accumulation; the open point is the ETA of a fused step, which the product's unused ETA covers. **Test:** the corpus soundness test of IRWB-073-B extended with contracted forms (every contracted f32 result within the origin's bound on the gate's cases), and a constructed subnormal case where a fused step rounds inexactly in the subnormal range. If it holds, the gate needs no new rule, and the report says IRWB-073-B's section 6 was wrong on this point.

**Second, an FMA rule for programs that contain the marks** (`evaluateBounded` of a contracted program, e.g. as the origin of a later tolerance pass, and to measure tightness):

- `fma`: the propagated error of `x·y + z`, `|x|·ey + |y|·ex + ex·ey + ez`, then one rounding (`rounded`, which adds `U·(|r| + p) + ETA`).
- a fused sum of `n` terms: each term an exact product with propagated error `|x|·ey + |y|·ex + ex·ey`; `n` roundings (the first `fma` with `+0` is one), each `≤ U·|partial| + ETA`. In any order where every term passes through at most `n` roundings: `errors + γ(n)·magnitudes + n·ETA·(1 + γ(n))`. A new `fusedSumBound(n, magnitudes, errors)` in `error-bound.ts`, beside `sumBound`.

Its soundness test is the round 5 kind: on the gate's cases, every contracted f32 result is within the contracted program's own bound.

*Simplest alternative:* no rule, rejecting `evaluateBounded` on marked programs. Then contracted programs cannot be the origin of anything and the tightness the brief asks for cannot be measured.

## 6. The lowering (decision 5)

- `cuda-source.ts` `kernelWriter.scalar`: `case 'fma'` emits `__fmaf_rn(x, y, z)`; the `sum` fold emits `acc = __fmaf_rn(x, y, acc)` for a fused reduce, evaluating the body's two operands instead of the body. Unmarked programs take exactly today's paths, so their source is byte-identical.
- **Staged terms.** In block mode (`emitGroup`), all threads compute a reduction's *terms* into shared memory and thread 0 folds them (IRWB-030-E). A fused term is not a binary32 value (it is an exact product), so it cannot be staged. `emitGroup` leaves a fused reduction out of the staged terms, and thread 0 folds it with the scalar code. Layernorm's variance is the one corpus case; the report measures it. The honest place for this refusal is `fusion.ts`'s term-staging decision, with a reason; that file is outside the lane, so the report lists it.
- `cuda-contraction.ts` line 264: `acc[i][j] = __fmaf_rn(a[i], b[j], acc[i][j])` when the contraction's reduce is fused, today's line otherwise. Variant 0 uses the scalar code, so it gets the fused fold from `cuda-source.ts`. The padding argument still holds: tiles are zero beyond the extents and `fma(0, 0, acc) = acc` for every `acc` the fold can hold (an accumulator that starts at `+0` never becomes `−0` in round-to-nearest).

The lowering's own check, `tensor.cuda-meaning`, is unchanged: it compares words against the current revision's f32 meaning, which is now `fmaF32` at the marks. So the chain is: contracted ≈ origin within the bound (the pass's gate), and kernel = contracted program bit for bit (the lowering's check).

## 7. Measurements

- **Timing** (`--timed`, through `runTixCuda(..., { benchmark: true })`; T6's protocol: 5 alternating calls per side, median): matmul 512³, 2048³ and 4096³, attention-score, attention-out, mlp-h, mlp-y, conv2d and the corpus programs at T6's shapes; sides `exact` (today's lowering) and `contracted`. TFLOP/s = 2·M·N·K / time. cuBLAS from T6's report.
- **Error**: for each corpus program at the gate's cases and at a large shape (matmul 512³ and the attention GEMMs on the GPU output): max and median relative error against f64 for the uncontracted and the contracted f32 results, and the contracted result against the uncontracted one (elements that differ, max ulps).
- **Tightness**: `observed error / bound`, for the origin's bound and for the contracted program's own bound, median and max over elements.

## 8. Changes while building

- **`fmaF32` lives in `src/stdlib/num/fma.ts`**, not `evaluate.ts`, on the coordinator's placement rule (diary step 4): it is domain-independent IEEE arithmetic, exported from the library index and tested in `tests/stdlib/fma.test.mjs` with the oracle. The Tix evaluator imports it. `src/stdlib/` therefore changed, so `node tools/build-site.mjs` is part of the acceptance.
- **The `fma-add` rules have a template right-hand side** (`{ op: 'fma', args: [x, y, z] }`), built through the term library's `instantiate` with a `Build` for Tix expressions; only `fused-sum` keeps a domain function, because it marks a node that carries binders.
- **The coordinator asked that the report state each chain's end-to-end relation** explicitly, without composing relations in the framework; the report does so in its section 2.

## Later

- `x·y − z` and `z − x·y` as `fma` (exact rewrites; no corpus use).
- Register `contract` in `optimizeTix`'s pass table (`index.ts`).
- Term staging of fused reductions as operand pairs, decided in `fusion.ts`.
