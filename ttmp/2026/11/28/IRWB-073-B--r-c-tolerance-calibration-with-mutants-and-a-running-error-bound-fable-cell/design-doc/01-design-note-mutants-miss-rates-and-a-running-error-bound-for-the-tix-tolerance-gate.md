---
Title: 'Design note: mutants, miss rates and a running error bound for the Tix tolerance gate'
Ticket: IRWB-073-B
Status: active
Topics:
    - tensor
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:50:19.893018169-05:00
WhatFor: ""
WhenToUse: ""

# Design note: mutants, miss rates and a running error bound for the Tix tolerance gate

Written before any code changed (diary step 2). Section 7 records what changed while building.

## 1. The question

Tix's `split-sum` reassociates a sum, so its meaning gate (`meaningGate(origin, 'tolerance')`, `src/tensor/contract.ts`) accepts a candidate's f32 result `b` against the origin's f64 result `a` when `b` is finite and `|a − b| ≤ 2e-6 + 2e-5·|a|`. Which bug classes does that accept, how does the miss rate depend on the tolerance and on the number of cases, and does a bound derived from the computation do better while still accepting every pass accepted today?

## 2. Supported domain

- Programs: the six corpus programs (`corpus/tensor/*/main.tix`) and their `split-sum` output. Operators: Tix's eleven (`+ - * / neg exp log sqrt tanh max min`) and the two reductions.
- Inputs: finite f32 tensors, as the gate's `cases()` generates. The new rule also states what happens when the f64 reference is not finite (section 4.4), because BACKLOG F15 asks for it.
- The candidate is evaluated by the interpreter (`evaluate(fn, inputs, 'f32')`): every operation is one `Math.fround` of the double result. The GPU is outside this lane.

## 3. The measurement

### 3.1 Mutants

A mutant is the `split-sum` output of a corpus program with one change at one site: a tolerance pass with one bug. The generator (`tests/tensor/mutants.mjs`) enumerates sites in a fixed order (statement order, expression pre-order). Classes and operators:

| Class | Operators |
|---|---|
| `drop-term` | an addend of `+`/`-` dropped; a factor of `*`, the divisor of `/` dropped; the last term of a sum dropped (extent − 1); the block count rounded down (`ceil` → `floor`, split-sum's tail lost) |
| `dup-term` | an addend counted twice; a sum over one term too many (extent + 1); overlapping blocks (stride 3 instead of 4) |
| `off-by-one` | a read index + 1 or − 1; the lane extent always full (4, not the tail's length); stride 5 (terms skipped) |
| `wrong-op` | `+`↔`-`, `*`↔`/`, `max`↔`min`, `sum`↔`max` reduction, a unary operator dropped |
| `sign` | a read or a literal negated |
| `swap` | operands of `-` or `/` exchanged; the first two indices of a read exchanged; a read of another tensor of the same rank; block and lane exchanged in the split address |
| `perturb` | a statement's value, a sum's body or a literal multiplied by `1 + 2^-k`, k ∈ {23, 22, 20, 18, 16, 14, 12, 10, 8, 4} (1 ulp up to 6 %) |
| `legal` (must be accepted) | `split-sum` itself (whole program and each sum alone), with and without `inline`; reassociated `+` and `*` chains; a division distributed into a sum |

`perturb` is the calibration class: its miss rate against the magnitude is the gate's detection threshold. *Simplest alternative:* hand-written mutants per program. It falls short because the miss rate needs a population per class.

A mutant the IR validator rejects is discarded (the gate never sees it). A mutant is **equivalent** when its f64 result stays within `2^-20·e` of the origin's f64 result on every element of every pool case, `e` being the element's derived bound (section 4): the difference is then a million times below the f32 rounding bound, and f64 rounding noise is at most about `2^-28·e`, so no f32 comparison can see it. Equivalent mutants are excluded from the rates and listed.

### 3.2 Rules and case sets

Rules: `fixed` (today's), `running` (section 4), and each with its bound multiplied by a scale `c` (the sweep that shows how the miss rate depends on the tolerance; `c < 1` for `running` is unsound and is measured only to show the slack).

Case sets:
- **today**: the gate's own cases, judged by the gate itself.
- **random pool**: the same three streams (`signed`, `positive`, `half-ulp`) over shapes with every symbol drawn from 1..8. For a mutant killed by `k` of the pool's `P` cases, the expected miss rate of a random `N`-case subset is exactly `C(P−k, N)/C(P, N)`, so no resampling is needed. *Alternative:* draw fresh sets per `N`; it adds sampling noise for nothing.
- **scale pool**: streams the fixed bound was not tuned on: inputs × 2^-20 (`tiny`), × 2^20 (`huge`), 1024 + noise (`offset`, cancellation after centring), alternating-sign large values (`alternating`). It answers F22 (the absolute term) and F15 (ill-conditioned cases).

Output: per class, the count, the equivalents, and the miss rate under each rule at each case count; the false rejections of the legal class.

## 4. The derived bound

### 4.1 Model

Standard model (Higham, *Accuracy and Stability of Numerical Algorithms*, §2.2): `fl(x op y) = (x op y)(1 + δ) + ν`, `|δ| ≤ u`, `|ν| ≤ η`, with `u = 2^-24` and `η = 2^-150` (half the smallest f32 subnormal: the rounding error of a result in the subnormal range; `ν = 0` for `+` and `-`, which are exact there).

The reference evaluation computes, next to each f64 value `v`, a number `e` with the invariant

> every f32 evaluation of the expression, with every `sum` added in **any order**, gives `v̂` with `|v̂ − v| ≤ e`.

"Any order" is what makes the bound cover reassociation: the origin does not know how the candidate grouped its sums. `e = ∞` means "no claim" (a possible overflow, a division whose divisor may be zero, a `log` or `sqrt` whose argument may be negative).

### 4.2 Rules (a, b the operands' values; ea, eb their bounds; y the op's exact result on a, b)

Write `R(y, p) = p + u·(|y| + p) + η` for "propagated error `p`, then one rounding".

| Expression | e |
|---|---|
| literal `c` | `|fround(c) − c|` (exact) |
| shape symbol, input read | 0 |
| read of a statement's tensor | that element's e |
| `a + b`, `a − b` | `ea + eb + u·(|y| + ea + eb)` |
| `a · b` | `R(y, |a|·eb + |b|·ea + ea·eb)` |
| `a / b` | `R(y, (ea + |y|·eb)/(|b| − eb))` if `eb < |b|`, else ∞ |
| `neg a` | `ea` |
| `max`, `min`, `max` reduction | `max(ea, eb)` (both are 1-Lipschitz in the max norm, and exact) |
| `exp a` | `R(y, y·expm1(ea))` |
| `log a` | `R(y, −log1p(−ea/a))` if `ea < a`, else ∞ |
| `sqrt a` | `R(y, √a − √(a − ea))` if `ea ≤ a`, else ∞ (0 at `a = ea = 0`) |
| `tanh a` | `R(y, ea·(1 − tanh²(max(0, |a| − ea))))` (mean value theorem; the derivative is largest nearest 0) |
| `sum` of n terms xᵢ with bounds eᵢ | `Σeᵢ + γ(n−1)·Σ(|xᵢ| + eᵢ)`, `γ(k) = k·u/(1 − k·u)` |

Each propagated term is the exact (not first-order) bound for the operator: e.g. `|âb̂ − ab| ≤ |a|eb + |b|ea + ea·eb`; for the quotient, `|â/b̂ − a/b| = |(â − a) − (a/b)(b̂ − b)|/|b̂| ≤ (ea + |y|eb)/(|b| − eb)`.

The sum rule is Higham's bound for recursive summation in any order (§4.2, eq. 4.4: `|Ŝ − S| ≤ γ(n−1)·Σ|x̂ᵢ|` for every ordering with n − 1 additions), applied to the perturbed terms `x̂ᵢ`, `|x̂ᵢ| ≤ |xᵢ| + eᵢ`. The interpreter's first addition `0 + x₁` is exact, and `split-sum`'s blocked form also does exactly n − 1 inexact additions (its inner sums start from 0).

Overflow: if `|v| + e > FLT_MAX` (for a sum: `(1 + γ)·Σ(|xᵢ| + eᵢ) > FLT_MAX`, which bounds every partial sum in every order) then `e = ∞`. A NaN `e` (from `0·∞`) is ∞.

### 4.3 The constant

`u` is replaced by `U = u·(1 + 2^-26)`. Three things the model above leaves out are each below `2^-28` relative to `e`, and `e` grows at least linearly in `u`:
- the reference is f64, not exact: its error obeys the same rules with `2^-53` for `u`, and `Math.exp/log/tanh` are within 1 ulp (2·2^-53), so at most `2^-28·e`;
- the candidate's `exp/log/tanh` are `fround` of a double within 1 ulp of exact: `u·(1 + 2^-28)`;
- `e` itself is computed in f64 from non-negative terms, with at most 10^6 operations per case (the sampler's work limit): relative error below `10^6·2^-53 < 2^-33`.

The sum is below `2^-27`; `2^-26` is the next power of two with a factor of two to spare. No other constant enters: the gate's multiplier is 1.

*Simplest alternative:* keep a fixed relative bound and tune it. It falls short on both sides: a cancelling sum makes any bound relative to `|a|` reject the origin's own f32 evaluation (F15), and the absolute term accepts anything at small scale (F22). *Alternative: a bound for split-sum's own order* (chain length `w + ⌈n/w⌉ − 2` in place of `n − 1`). It is tighter by about `n/(w + n/w)`, but it certifies one grouping; the next tolerance pass (T10's split-K) would need its own constant. The scale sweep measures what a tighter constant would buy.

### 4.4 The rule (`running`)

For each element, with reference `a`, bound `e`, candidate `b`:
1. `a` not finite: `b` identical (same infinity, or both NaN) agrees; anything else is inconclusive.
2. `e = ∞`: inconclusive.
3. otherwise agree iff `b` is finite and `|a − b| ≤ e`.

A case is conclusive if some element reaches step 3. The gate rejects on any disagreement, and requires for each function one case with every extent non-empty that is conclusive (today's coverage rule, plus "conclusive"). F15's "inconclusive when the origin fails the bound" is step 2: by the invariant the origin's f32 evaluation cannot fail a finite `e`; the harness checks that as a soundness test (origin f32 and split f32 against `e` on every pool case), which tests the derivation itself.

### 4.5 Where it lives

- `src/tensor/error-bound.ts`: the operator rules (pure functions of numbers).
- `src/tensor/evaluate.ts`: `evaluate` gains an optional tracking mode (one interpreter; `evaluateBounded` returns the f64 data with its bounds). *Alternative:* a second interpreter for the bound; rejected, one path per job.
- `src/tensor/contract.ts`: `meaningGate(origin, relation, { rule })`, default `'fixed'`: existing callers and baselines unchanged. `tixMeaning` (`passes.ts`) reads `inputs.toleranceRule`, so a plan or `applyTransformationSync` can opt in without touching `index.ts`.

The operator rules are domain-independent (a running error analysis over a scalar signature). They belong in `src/stdlib/num/` once a second client exists (the library's admission rule): candidates are the CUDA contract's future tolerance stages (T10–T12) and Typed's f32 passes. This lane's scope excludes `src/stdlib/`, so they start in `src/tensor/`.

## 5. Acceptance of this design

- Every corpus pass accepted today (`inline`, `split-sum`, both orders) is accepted under `running`, on today's cases and on both pools.
- Baselines unchanged (default rule unchanged).
- The mutant table, before and after, at each case count.

## 6. Left out; later

- Lower-precision accumulation mutants (the IR has one precision).
- Mutants of the CUDA source (the gate here is the interpreter's; the lowering is checked exactly, F17).
- A bound specific to a declared grouping (a pass stating its depth).
- Moving the operator rules to `src/stdlib/num/` (needs a second client).
- Making `running` the default (a baseline-neutral change in acceptance, but the coordinator's decision).

## 7. Changes while building

- **A rejection counts only where the rule accepts the base.** Not in the plan. The first tables credited the fixed rule for rejecting mutants on cases where it also rejects the legal `split-sum` output. Probe 2 now records both counts; the tables use the clean one for mutants and the raw one for the legal class.
- **A fifth probe, by stream.** The structural survivors turned out to be one class (the softmax shift), visible only on large inputs, so I measured them stream by stream.
- **conv2d's pools are smaller** (24 shape draws, not 120): one of its cases costs about 40 ms in the interpreter.
- **The untracked `op` case of the interpreter is the line it was**, behind `if (!track)`; only the tracked path evaluates the operands into locals.
- **The gate's coverage rule for `running`** says "No conclusive case for f" when no case with non-empty extents has an element with a finite reference and a finite bound.
- **Not built:** the large-magnitude stream in the gate (measured in probe 5, recommended in the report). Adding it would have changed the case set between "before" and "after", and the comparison in the report is cleaner with the same cases under both rules.
- The script output directory is `scripts/results/` (`out/` is in `.gitignore`).
