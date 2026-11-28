---
Title: 'Design note: a running error bound for the Tix tolerance gate, and mutants to calibrate it'
Ticket: IRWB-073-A
Status: active
Topics:
    - tensor
    - verification
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:55:28.59060754-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: a running error bound for the Tix tolerance gate, and mutants to calibrate it

## 1. The question

Tix's `split-sum` reassociates sums, so its meaning gate (`meaningGate(origin, 'tolerance')`) compares the candidate's f32 result with the origin's f64 result under a fixed bound, `|c − r| ≤ 2e-6 + 2e-5·|r|`. Which bug classes hide inside that bound, how does the miss rate depend on the bound's size and on the number of cases, and does a bound derived from the computation (F15) do better without rejecting any pass the gate accepts today?

## 2. Supported input domain

- **Programs:** Tix modules that `TixIR` validates; the corpus (`corpus/tensor/*`) and the tensor tests' programs.
- **Cases:** the gate's own sampled cases (`cases()` in `contract.ts`): finite f32 inputs, every tensor at most 4096 elements, at most 10⁶ evaluator steps per reference (the existing `OutsideSample` limits). The bound is derived and claimed only there.
- **Legal candidates the bound must accept:** any candidate whose f32 evaluation differs from the origin's only by the association order of the terms of `sum` reductions (split-sum is one; permuting a multi-axis sum's axes is another), composed with exact passes (`inline`). Reassociating a chain of binary `+` or `*` outside a reduction is *not* covered (§4.4).

## 3. Today's rule and the two remedies

| Rule | Allowed difference at an element | Non-finite reference | Origin's own f32 |
|---|---|---|---|
| (a) `fixed` (today, the default) | `2e-6 + 2e-5·|r|` | case skipped | not looked at |
| (c) `fixed` + `originCheck` | as (a) | kept; identical non-finite values agree | a case where the origin's f32 fails the rule is *inconclusive* |
| (b) `running` | `E·(1 + 2⁻²⁷)`, `E` the running bound of §4 | kept; identical non-finite values agree; an element with `E = ∞` is not compared, and a case is inconclusive when every element has `E = ∞` at a finite reference | — |
| (b+c) `running` + `originCheck` | as (b) | as (b) | as (c): with a sound `E` this never fires; it is a self-check |

The options live on the gate: `meaningGate(origin, relation, { rule, originCheck, draws, streams })`; `tixMeaning` (the obligation every Tix pass carries) reads them from the application's `inputs.tolerance`. With no options the gate is today's, character for character, so `optimizeTix`, the plans and the baselines are untouched.

## 4. The running bound

### 4.1 Model

`evaluate(fn, inputs, 'f32')` computes every operation as `fround(op_f64(args))`. Write `f` for a value the f32 evaluator computes (origin or candidate), `r` for the value the f64 evaluator computes on the same inputs (the reference), and `E` for a bound on `|f − r|`. Let `u = 2⁻²⁴` (f32 unit roundoff), `v = 2⁻⁵³` (f64), `η = 2⁻¹⁵⁰` (half the smallest f32 subnormal).

- For `+ − × ÷ √`, `fround(op_f64(a, b))` is the correctly rounded f32 result (double rounding through f64 is innocuous for these operations because 53 ≥ 2·24 + 2): `f = φ(f_a, f_b)(1 + δ₁) + η₁`, `|δ₁| ≤ u`, `|η₁| ≤ η` (and `η₁ = 0` for `+ −`, whose underflowed results are exact). The reference: `r = φ(r_a, r_b)(1 + δ₂)`, `|δ₂| ≤ v`.
- For `exp log tanh`, V8's libm is within 1 ulp of f64, so `|δ₂| ≤ 2v` and `|δ₁| ≤ u + 2v + 2uv ≤ u(1 + 2⁻²⁷)`.

Then for a node with operation `φ` and propagated difference `P ≥ |φ(f_a, f_b) − φ(r_a, r_b)|`:

```text
|f − r| ≤ |φ(f) − φ(r)| + |δ₁|·|φ(f)| + |δ₂|·|φ(r)| + η
        ≤ P(1 + μ) + |r|·(μ + 2v)/(1 − 2v) + η          with μ = u(1 + 2⁻²⁷)
        ≤ (1 + ū)·P + ū·|r| + η                          with ū = u(1 + 2⁻²⁶)
```

### 4.2 Propagation, per node

`a = r_a`, `b = r_b` are the reference's operand values, `e_a`, `e_b` their bounds.

| Node | `P` | `E` |
|---|---|---|
| input load | — | 0 (the reference reads the same f32 data) |
| load of a computed tensor | — | the stored element's `E` |
| shape symbol | — | 0 (an integer below 2²⁴) |
| literal | — | `|fround(r) − r|`, exactly |
| `neg` | `e_a` | `e_a` (exact in both precisions) |
| `max`, `min` | `max(e_a, e_b)` | the same (the result is an operand; no rounding) |
| `+`, `−` | `e_a + e_b` | `(1 + ū)P + ū|r|` |
| `×` | `|a|e_b + |b|e_a + e_a e_b` | `(1 + ū)P + ū|r| + η` |
| `÷` | `(|b|e_a + |a|e_b) / (|b|(|b| − e_b))`, if `e_b ≤ |b|/2` | as `×`; `∞` otherwise |
| `√` | `min(√e_a, e_a/√a)`, if `e_a ≤ a/2`; `√e_a` if `a = e_a = 0` | as `×`; `∞` otherwise |
| `exp` | `exp(a)·expm1(e_a)` | as `×` |
| `log` | `−log1p(−e_a/a)`, if `e_a ≤ a/2` | as `×`; `∞` otherwise |
| `tanh` | `e_a` (tanh is 1-Lipschitz) | as `×` |
| `sum` over `n` terms `r_i`, `e_i` | — | `Σe_i + γ₃₂(n−1)(S + Σe_i) + γ₆₄(n−1)S`, `S = Σ|r_i|` |
| `max` reduction | — | `max e_i` (0 when empty: both sides are `−∞` exactly) |

`γ₃₂(k) = ku/(1 − ku)`, `γ₆₄(k) = kv/(1 − kv)`. Any node whose `E` comes out NaN, whose reference is non-finite after a rounding operation, or for which `|r| + E` reaches the f32 overflow threshold `2¹²⁸(1 − 2⁻²⁵)` gets `E = ∞` (the f32 side may have overflowed or produced a NaN the reference does not have).

### 4.3 Why the sum bound holds for every reassociation (the key step)

Higham (*Accuracy and Stability*, §4.2, eq. 4.3–4.4): any summation of `n` terms in any order computes `ŝ = Σ x̂_i(1 + θ_i)` with `|θ_i| ≤ γ(n_i)`, where `n_i` is the number of rounded additions on term `i`'s path through the summation tree, and `n_i ≤ n − 1` for every tree with `n` leaves. The evaluator starts each accumulator at 0, and `0 + x` is exact, so a split sum with blocks of `k ≤ 4` lanes over `m = ⌈n/4⌉` blocks has `n_i ≤ (k − 1) + (m − 1) ≤ n − 1`. So the candidate satisfies `|ŝ − Σf_i| ≤ γ₃₂(n−1)Σ|f_i|`, the reference satisfies `|r − Σr_i| ≤ γ₆₄(n−1)Σ|r_i|`, and `|Σf_i − Σr_i| ≤ Σe_i`; with `|f_i| ≤ |r_i| + e_i` that is the row above.

This is the *a priori* bound (worst case over orders), not Higham's running bound of §3.3, which sums `|ŝ_k|` over the partial sums of one particular order. The running form is tighter but specific to the origin's order, so it does not bound a reassociated candidate: it would reject legal split-sums. The gate needs a bound that holds for every order the candidate might use, so the order-free `γ(n−1)` is the one that is sound. The per-element part (each term's `e_i`, the operations around the sums) is a running bound in Higham's sense: it is computed alongside the reference, specific to the inputs.

The terms `f_i` of the candidate are the same scalar expressions as the origin's, on the same f32 inputs, so their f32 values are bit-identical to the origin's and the same `e_i` bound them; `inline` (exact) does not change any f32 value. Hence: **for every legal candidate (§2), every element satisfies `|f − r| ≤ E`**, with `E` computed once, from the origin.

### 4.4 What it does not cover

Reassociating `(a·b)·c` into `a·(b·c)` outside a reduction is legal in real arithmetic, but the bound follows the origin's operation tree, so such a candidate may be rejected. No pass does that today. The mutant table measures it (class `legal-reassoc-op`).

### 4.5 The constants

- `ū = 2⁻²⁴(1 + 2⁻²⁶)`: §4.1, the f32 rounding plus the reference's own rounding and the libm's.
- `SLACK = 1 + 2⁻²⁷`, applied once at comparison: `E` is computed in f64. Every bound operation is on non-negative values (the two subtractions `|b| − e_b`, `a − e_a` only where `e ≤ |·|/2`, so their relative error at most doubles that of `e`), with at most 16 roundings per evaluator step and at most 10⁶ < 2²⁰ steps, each rounding within `2v = 2⁻⁵²` relative (libm included). The computed `E` is therefore at least `(1 − 2⁻²⁸)` of the exact one; `SLACK` covers it twice over.
- The cut-offs `e ≤ |·|/2` for `÷`, `√`, `log`: they make the previous item true. An element past them has an operand whose relative error exceeds 50%; its bound would exceed the value itself, so the element is not comparable (inconclusive), not a failure.
- There is no other constant: the guide's `c` in `c·γ(depth)·Σ|terms|` is 1, because `γ(n − 1)` is the exact worst case over trees.

### 4.6 Cost

One extra f64 multiply-add or two per evaluated node of the *reference*, which is computed once per origin and case; the candidate's evaluation is unchanged. Measured in the report.

## 5. Mutants

Mutants are candidates handed to the tolerance gate with the origin as baseline, on every corpus program (`tests/tensor/mutants.mjs`, used by the test and by `scripts/03-mutant-table.mjs`).

- **Pass mutants** (split-sum rewritten wrongly, applied to the inlined program): `floor` block rounding (drops the tail block), tail extent `n − 1` (drops the last term), no tail clamp (reads past the end), stride `w − 1` (overlapping blocks), block offset forgotten, outer accumulator `max` instead of `sum`.
- **Program mutants** (one change at one site of the inlined program, then the correct split-sum): drop the last or the first term of a reduction axis, duplicate a term, extent `+1`, index `±1`, transposed read, wrong operator (`+↔−`, `×↔÷`, `max↔min`), negated read, `sum↔max` accumulator, a literal perturbed by `k` ulps (k = 1, 8, 64), a shape divisor `D → D + 1`.
- **Legal (equivalent) mutants:** the split candidate itself, permuted axes of a multi-axis sum, commuted operands, and reassociated binary chains (§4.4).
- **Equivalence check:** a mutant whose f64 evaluation matches the origin's f64 within `2⁻⁴⁰(1 + |r|)` on every case of the large case set is classified *equivalent* and excluded from miss rates (f64 reassociation noise on these sizes is below 10⁻¹⁴; a one-ulp f32 constant change is about 10⁻⁸).

## 6. Measurement

- **Margins, not verdicts.** For each mutant and each case, the gate's comparison returns the case's margin: the largest ratio of difference to allowed difference over its decided elements (`∞` for a non-finite candidate against a finite reference). A mutant survives the rule scaled by `s` with case set `C` iff every decided case in `C` has margin ≤ `s`. So one evaluation per mutant gives the miss rate at every tolerance scale.
- **Case counts.** Today's case set (`draws = 1`), and a large set (`draws = 16`: sixteen independent draws of each random stream per shape, plus a `tiny` stream of signed values scaled by 2⁻²⁰ for F22). The miss rate at `k` cases drawn uniformly from the large set is computed exactly from each mutant's number of killing cases: `P(survive) = C(N − K, k)/C(N, k)`.
- **Legal passes:** the same margins; a legal mutant with margin > 1 is a false rejection. The soundness claim of §4.3 predicts zero, and the headroom (largest margin) says how tight the bound is.

## 7. Alternatives considered

- **Only the inconclusive rule (c).** Simplest; it removes the false rejections on ill-conditioned cases, but keeps a bound that is ~30× looser than the computation's on short well-conditioned sums and vacuous at small scale (F22). Kept as an option and measured.
- **Higham's running bound over the origin's partial sums.** Tighter, but specific to one order (§4.3), so unsound for a reassociated candidate.
- **A bound per pass (depth `w + n/w` for split-sum).** Tighter for split-sum, but the gate does not know which reassociation a pass made, and a tighter constant for one pass is a second rule to maintain. `γ(n − 1)` holds for all of them.
- **Interval arithmetic for the reference.** Sound without the first-order reasoning, but a second evaluator (one path per job), and intervals over-approximate cancellation the same way.

## 8. Left out

- Mutants in lower-precision accumulation (bf16/f16): not expressible in Tix's IR or evaluator.
- Mutants of the CUDA lowering: the lowering is checked exactly (F17), and GPU runs are out of scope.

## Later

- Order-free bounds for reassociated binary chains (an expression-level reassociation pass would need them).
- Switching the default rule to `running` (a coordinator decision; this note measures it).
