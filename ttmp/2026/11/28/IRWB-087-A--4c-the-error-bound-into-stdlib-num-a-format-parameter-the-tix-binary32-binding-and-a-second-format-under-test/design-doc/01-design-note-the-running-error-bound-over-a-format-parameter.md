---
Title: 'Design note: the running error bound over a format parameter (lane 4C)'
Ticket: IRWB-087-A
Status: active
Topics:
    - tensor
    - stdlib
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - src/tensor/error-bound.ts
    - src/stdlib/num/error-bound.ts
    - src/stdlib/index.ts
ExternalSources: []
Summary: "Moves the Tix running rounding-error bound (Higham) from src/tensor/error-bound.ts into src/stdlib/num/error-bound.ts with a format parameter { u, eta, max, round }; Tix keeps a thin binary32 instance with the widened U so evaluate.ts and contract.ts are unchanged; a binary16 instance in the new tests checks that bounds are valid upper bounds on random evaluations against binary64."
LastUpdated: 2026-11-28
WhatFor: "Reviewing and implementing lane 4C of IRWB-083 phase 1 (decision D4)."
WhenToUse: "Before changing src/tensor/error-bound.ts or src/stdlib/num/error-bound.ts."
---

# Design note: the running error bound over a format parameter (lane 4C)

IRWB-083's intern guide, section 7.1, is this lane's brief; findings 12 and 13 and decision D4
are its inputs. Everything here restates only what this lane builds.

## 1. The problem and the theory

`src/tensor/error-bound.ts` (115 lines) computes, next to an expression's value in higher
precision, a number `e` such that every binary32 evaluation of the expression is within `e` of
it. The model is Higham's (*Accuracy and Stability of Numerical Algorithms*, 2nd ed., §2.2):
`fl(x op y) = (x op y)(1 + δ) + η` with `|δ| ≤ u`, `|η| ≤ eta`, and `η = 0` for `+` and `-`.
Each rule bounds the propagated error exactly and adds one rounding; a sum of `n` terms in any
order is within `γ(n−1)` of the sum of magnitudes, `γ(k) = ku/(1−ku)` (§4.2, eq. 4.4).
Infinity means "no claim".

The rules mention no Tix type. Their only import is the `Op` type. The format enters in
exactly four places: the unit roundoff `u`, the subnormal absolute error `eta`, the largest
finite value `max` (the overflow test in `claim`), and the rounding of a constant to the
format (`constantBound`, today `Math.fround`). Round 7's tensor-core lane needs the rules for
another format; that is the second client the library's admission rule (D4, a working default)
counts.

## 2. Supported input domain

The moved functions assume what today's assume, and say nothing new:

- operand values `a`, `b`, `c` and the reference result `y` are finite binary64 numbers, and
  the reference evaluation is exact or within the widening the caller's format accounts for;
- bounds `ea`, `eb`, `ec`, `errors` are non-negative (Infinity allowed: "no claim");
- `magnitudes` is non-negative; `n` is a non-negative integer;
- a format's `u`, `eta`, `max` are the format's true constants with `0 < u < 1`, and `round`
  is its round-to-nearest (the rules' one rounding per operation).

Outside this domain (a negative bound, an `n` with a fractional part) the behaviour is
whatever the arithmetic does; no check is added.

## 3. The design

### 3.1 The library module: `src/stdlib/num/error-bound.ts`

```ts
export interface FloatFormat {
  readonly u: number;                      // unit roundoff
  readonly eta: number;                    // rounding error of a result in the subnormal range
  readonly max: number;                    // largest finite value
  readonly round: (x: number) => number;   // x rounded to the format
}
export const BINARY32: FloatFormat;
export type BoundOp = '+' | '-' | '*' | '/' | 'neg' | 'max' | 'min' | 'exp' | 'log' | 'sqrt' | 'tanh';
export function constantBound(f: FloatFormat, c: number): number;
export function opBound(f: FloatFormat, op: BoundOp, a: number, ea: number, b: number, eb: number, y: number): number;
export function sumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number;
export function fmaBound(f: FloatFormat, a: number, ea: number, b: number, eb: number, c: number, ec: number, y: number): number;
export function fusedSumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number;
```

The five functions are today's bodies verbatim with `U`, `ETA`, `FLT_MAX` and `Math.fround`
read from `f` (`u`, `eta`, `max`, `round`). `BINARY32` holds binary32's true constants
(`u = 2^-24`, `eta = 2^-150`, `max = (2 - 2^-23) * 2^127`, `round: Math.fround`). The module
imports nothing, so the library layering test (`tests/stdlib/layering.test.mjs`) holds.

`BoundOp` is spelled out in the library rather than imported from Tix's `Op`: the library
resolves no import outside `src/stdlib`. The union is exactly `Exclude<Op, 'fma'>`, so Tix's
binding passes its op straight through with no conversion.

**Why a format value and not a format table by name.** The simplest alternative is a nominal
parameter (`opBound('binary32', ...)`) with the library holding a table of known formats. It
falls short because the one client today (Tix's checker) does not use binary32's true `u`: its
`U` is widened by `2^-26` (the reference is binary64, the target's `exp`, `log` and `tanh` are
within one ulp, and the bound itself is computed in binary64 — the existing comment says why).
A table would need a "checking" variant per format, and round 7's tensor-core format would need
the same. A value takes the variant as data.

### 3.2 The Tix binding: `src/tensor/error-bound.ts`

The file stays and becomes the binary32 instance, keeping every name today's importers use
(`U`, `ETA`, `FLT_MAX`, `constantBound`, `opBound`, `sumBound`, `fmaBound`, `fusedSumBound`)
with the same signatures and values, so `evaluate.ts` (the tree walk, which stays) and
`contract.ts` (a comment) are unchanged:

```ts
export const U = 2 ** -24 * (1 + 2 ** -26);   // widened: the comment from today's :16-21 stays
export const ETA = 2 ** -150, FLT_MAX = (2 - 2 ** -23) * 2 ** 127;
const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround };
export const constantBound = (c: number) => lib.constantBound(CHECKING, c);
export const opBound = (op: Exclude<Op, 'fma'>, a, ea, b, eb, y) => lib.opBound(CHECKING, op, a, ea, b, eb, y);
// sumBound, fmaBound, fusedSumBound likewise
```

**Why the widening stays in Tix (decision 4C-1, hand-written format).** The alternative, a
library helper `widened(format, factor)`, puts a fact about Tix's checking setup (its binary64
reference and its transcendental functions' accuracy) into the library, which has no other
client for it. Tix writes its format by hand and keeps today's comment on `U`.

**Why the library's `BINARY32` is not Tix's format.** The brief says to keep the widening as
part of the binary32 format value Tix passes, and the guide is explicit that the library's
`BINARY32` holds the plain `2^-24`: `BINARY32` is the format, `CHECKING` is one checker's
binding of it to a reference precision.

### 3.3 What this lane does not build

- The per-product propagation inline in `evaluate.ts`'s fused-sum loop (decision 4C-2): it
  edits `evaluate.ts`, which no 4C file may touch.
- The `fma` move is already done (`src/stdlib/num/fma.ts`, exported from the barrel).
- A `BINARY16` library instance: the admission rule wants two clients; binary16 lives in this
  lane's tests only, as a consumer of the format parameter.

## 4. Tests: `tests/stdlib/error-bound.test.mjs`

Imports `dist/stdlib/num/error-bound.js` directly (not the barrel; the coordinator resolves
the barrel at merge). Four groups:

1. **Bit-identity through the binding.** On generated operands (a seeded RNG, ~200 draws),
   `Object.is` between the library under Tix's checking format (written out in the test) and
   the Tix binding's exports, for every function. This catches a wiring mistake (a swapped
   argument, the wrong format field) even though the binding delegates by construction.
2. **`BINARY32` is the format, `CHECKING` the variant.** They differ only in `u`;
   `BINARY32.u` is the plain `2^-24`; `eta`, `max` and `round` agree (`Object.is`).
3. **A second format: binary16.** `u = 2^-11`, `eta = 2^-25` (half the smallest subnormal,
   `2^-24`), `max = (2 - 2^-10) * 2^15 = 65504`, `round` via Node 24's `Float16Array`
   (probed: it exists on this Node, v24.18.0, and rounds to nearest even; binary64 → binary16
   double rounding is innocuous since 53 ≥ 2·11 + 2). For every op, and for the sums:
   - `opBound`: random binary16 operands `a`, `b` (exact: `ea = eb = 0`), the binary64 result
     `y`, the format evaluation `r = round16(y)`; when the bound is finite, `|r - y| ≤ e`.
     Operands are drawn in each op's domain (`log`, `sqrt` positive; `exp` small enough not
     to overflow). Where the bound is Infinity ("no claim"), there is nothing to assert.
   - `constantBound`: `|round16(c) - c| ≤ e`, and `e = 0` for a representable `c`.
   - `fmaBound`: `r = round16(a·b + c)` (exact in binary64: a product of two binary16 values
     is exact, and the sum with a binary16 value is exact), `|r - y| ≤ e`.
   - `sumBound`: `n ≤ 64` random terms, added in binary16 in a shuffled order, against the
     exact binary64 sum; `magnitudes = Σ|x_i|`, `errors = 0`.
   - `fusedSumBound`: each step `acc = round16(x·y + acc)` from `+0` (one rounding per step,
     the fma model), against the exact sum of products.
   - overflow: `sumBound` with `magnitudes` above `max` is Infinity, and a format evaluation
     near the overflow threshold is left to the bound (an `exp` whose result exceeds `max`
     gives Infinity).
4. **Layering** (`tests/stdlib/layering.test.mjs`) still passes: the new module imports nothing.

The binary32 values themselves stay pinned where they are today, byte for byte, by
`tests/tensor/tolerance.test.mjs` and `tests/tensor/fma.test.mjs`, which import the binding and
do not change. That, and the baselines (bounds for binary32 are bit-identical, so no CUDA
source, revision or RV32 artifact can move), is the "no behaviour change" acceptance.

## 5. Acceptance

The common acceptance (intern guide 3.2): the baselines check prints `no differences`; the
suites (`tests/typed`, `tests/framework`, `tests/workbench`, `tests/stdlib`,
`tests/tensor` except `*-gpu.test.mjs`) pass file by file; `npm run check` is clean;
`node tools/build-site.mjs` builds (stdlib changed). Additionally: a timing of
`tests/tensor/tolerance.test.mjs` before and after the binding (decision 4C-3), reported in
the ticket's diary and report: the binding adds one call level to a per-element path.
