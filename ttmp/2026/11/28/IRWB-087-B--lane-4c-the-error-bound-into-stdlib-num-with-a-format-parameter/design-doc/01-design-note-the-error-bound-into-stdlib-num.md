---
Title: '01-design note: the error bound into stdlib/num'
Ticket: IRWB-087-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
    - numerics
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/stdlib/index.ts
      Note: the shared barrel; num block only
    - Path: repo://src/tensor/contract.ts
      Note: the meaning gate that reads the bound through evaluate.ts (unchanged)
    - Path: repo://src/tensor/error-bound.ts
      Note: the module that moves; becomes the binary32 binding
    - Path: repo://src/tensor/evaluate.ts
      Note: the tree walk that calls the bound (unchanged)
    - Path: repo://tests/tensor/fma.test.mjs
      Note: imports fmaBound and fusedSumBound; must pass unchanged
    - Path: repo://tests/tensor/tolerance.test.mjs
      Note: imports seven of the bound's names; must pass unchanged
ExternalSources: []
Summary: 'Design note for lane 4C of IRWB-083: move the running rounding-error bound (Higham) from src/tensor/error-bound.ts to src/stdlib/num/error-bound.ts parameterized over a floating-point format { u, eta, max, round }, keep src/tensor/error-bound.ts as the binary32 instance that re-exports the same names so evaluate.ts and contract.ts do not change, and test the parameter with a second format (binary16) against higher precision.'
LastUpdated: 2026-11-28T18:30:00-05:00
WhatFor: Reviewing the shape of the library boundary for lane 4C before the code lands, and checking what it does and does not change for binary32.
WhenToUse: Before reviewing or merging IRWB-087-B; when a later lane (round 7 tensor cores, Tix adopting a second format) asks what the library's format parameter looks like.
---

# Design note: the error bound into `stdlib/num`

Lane 4C of IRWB-083 (guide section 7.1, design decision D4). One session, two cells: move the bound, and
parameterize it over a format.

## 1. Goal and the input domain

Today `src/tensor/error-bound.ts` is a running rounding-error bound for **binary32** only: it hard-codes
`U = 2^-24 * (1 + 2^-26)`, `ETA = 2^-150`, `FLT_MAX = (2 - 2^-23) * 2^127` and the rounding `Math.fround`. The
rules are standard theory (Higham §2.2, §3.3, §4.2) and mention no Tix type except the type of an operator name
(`Op`, `src/tensor/model.ts`). The lane moves them into `src/stdlib/num/error-bound.ts` with those four numbers
supplied by the caller as a `FloatFormat`, and leaves a binary32 instance behind in the tensor directory.

**Input domain, stated explicitly.** The library works on the real numbers representable as JavaScript
(binary64) doubles. Its claims are:

- for a format `F = { u, eta, max, round }` whose arithmetic is fl(x op y) = (x op y)(1 + δ) + η with
  |δ| ≤ u and |η| ≤ eta (η = 0 for + and −), and whose largest finite value is `max`;
- for operands given as (value, bound) pairs with value a binary64 number;
- for expression trees built from `+ - * / neg max min exp log sqrt tanh`, `fma`, and `sum` / `fused sum`.
  A bound of `Infinity` means "no claim" (possible overflow, a divisor that may be zero, an argument of log or
  sqrt that may be negative, a NaN bound). The value may itself be non-finite; the rules do not claim anything
  about such a case beyond what today's code claims, and no rule is specified for an operand whose format
  arithmetic is not the model above (for example a flush-to-zero format).

**What is out of scope.** This lane changes no bound for binary32: every arithmetic path keeps the same
operations in the same order, so the doubles are bit-identical (the baselines check that the RV32 images, the
CUDA sources and the `optimizeTix` revisions are unchanged). The per-product propagated error that
`src/tensor/evaluate.ts:142-146` writes inline (decision 4C-2) stays there, because it is in a file this lane
does not own.

## 2. Today's code, by line (`src/tensor/error-bound.ts`, 115 lines)

| What | Lines | Role |
|---|---|---|
| header | 1-13 | the model, the meaning of Infinity, the line "a candidate for src/stdlib/num once a second client exists" |
| `U`, `ETA`, `FLT_MAX` | 22-25 | the format: unit roundoff (widened), subnormal half-ulp, largest finite value |
| `claim`, `rounded` | 28-34 | the overflow test against `FLT_MAX`, and "propagated error + one rounding" |
| `constantBound` | 36-38 | rounds the constant with `Math.fround` and bounds the difference |
| `opBound` | 40-74 | one case per operator; only place that uses `U`, `ETA`, `FLT_MAX` per operator |
| `sumBound` | 80-85 | γ(n−1)·Σ|term|, Higham eq. 4.4 |
| `fmaBound`, `fusedSumBound` | 91-115 | T11's fused rules (IRWB-078-A) |

The format enters in exactly four places: `u` in every `rounded`/`sumBound`/`fusedSumBound`, `eta` in
`rounded` and `fusedSumBound`, `max` in `claim`, `round` in `constantBound`.

Callers: `src/tensor/evaluate.ts:4` (the tree walk, which stays), `src/tensor/contract.ts` (through it), and
the tests `tests/tensor/tolerance.test.mjs:9` and `tests/tensor/fma.test.mjs:11`, which import
`U`, `ETA`, `constantBound`, `opBound`, `sumBound`, `fmaBound`, `fusedSumBound` from
`dist/tensor/error-bound.js`. Those ten names must keep their values and signatures, or those two test files
change, which this lane's acceptance forbids.

## 3. The library interface

```ts
// src/stdlib/num/error-bound.ts (new)
export interface FloatFormat {
  readonly u: number;            // unit roundoff: |δ| <= u in fl(x op y) = (x op y)(1 + δ) + η
  readonly eta: number;          // |η| for a rounded result in the subnormal range: half the smallest subnormal
  readonly max: number;          // the largest finite value: the overflow test's threshold
  round(x: number): number;      // x rounded to the format (binary32: Math.fround)
}
export const BINARY32: FloatFormat;   // { u: 2**-24, eta: 2**-150, max: (2 - 2**-23) * 2**127, round: Math.fround }
export type BoundOp = '+' | '-' | '*' | '/' | 'neg' | 'max' | 'min' | 'exp' | 'log' | 'sqrt' | 'tanh';
export function constantBound(format: FloatFormat, c: number): number;
export function opBound(format: FloatFormat, op: BoundOp, a: number, ea: number, b: number, eb: number, y: number): number;
export function sumBound(format: FloatFormat, n: number, magnitudes: number, errors: number): number;
export function fmaBound(format: FloatFormat, a: number, ea: number, b: number, eb: number, c: number, ec: number, y: number): number;
export function fusedSumBound(format: FloatFormat, n: number, magnitudes: number, errors: number): number;
```

The bodies are today's, with `U`, `ETA`, `FLT_MAX` replaced by `format.u`, `format.eta`, `format.max` and
`Math.fround` in `constantBound` replaced by `format.round`. Nothing else moves: same argument order, same
expression order inside each rule, so the binary64 results are identical.

## 4. Decisions, each with the simplest alternative that would serve the goal

**4C-A. The format is a plain object of four members with the parameter first.**

- *Simplest alternative:* a curried factory, `binary32Bound(format)` returning `{ opBound, sumBound, … }`, or a
  class with the four numbers as fields and the rules as methods. It reads better at a call site
  (`const b = bounds(F); b.opBound(...)`), and it is what a "per-format bound" most obviously looks like.
- *Why it falls short here:* the tensor binding must re-export functions whose signatures are today's, i.e. the
  format cannot appear at the call site there (`opBound(op, a, ea, b, eb, y)`); a factory would give the tensor
  side a wrapper per rule anyway, so the factory saves nothing where it matters and adds a captured value per
  client. A class adds a `this` to every rule of what is pure arithmetic. The plain parameter is also what the
  rest of `src/stdlib` does (`liveness(blocks, scope)`, `stronglyConnected(graph)`, `minmax(profile, rep)`).
- *What it costs:* one extra argument at every library call site, and the reader has to look up what `u`, `eta`
  and `max` mean. The interface's doc comments carry that.

**4C-B. `round` is a field, not something the library derives from `u`.** The only client today is
`constantBound`, which rounds a binary64 constant into the format; a bound cannot be computed without it, and
deriving "round a double to a format with unit roundoff u" needs the format's precision and exponent range as
well. The guide's finding 12 records this correction to the design's `{ u, eta, max }` sketch.

**4C-C. Which format value carries the widening 2^-26.**

- The widening of `U` is *not* a property of binary32: the comment at `:16-21` says it covers the binary64
  reference (2^-53 in its own model), one-ulp `exp`/`log`/`tanh` in the candidate (2^-28), and the bound's own
  binary64 computation (2^-33), summing under 2^-27. It is a property of *Tix's checking setup*: reference
  binary64, candidate `exp`/`log`/`tanh` within one ulp.
- So the library's `BINARY32.u` is the plain `2^-24`, and `src/tensor/error-bound.ts` builds its own
  `CHECKING` format with the widened `U`, keeping the comment that says why. A round 7 tensor-core lane that
  checks a CUDA kernel against a binary64 reference will want its own widening for that format; putting today's
  widening into `BINARY32` would silently widen it twice.

**4C-D. The tensor file stays, as the binary32 instance, instead of the tree walk taking a format.** The
alternative is the honest long-term shape: `src/tensor/evaluate.ts` builds a format from its `precision`
argument and passes it down, and `tensor/error-bound.ts` disappears. It falls short *in this lane* because
`evaluate.ts` is a file 1C and 2C want (guide section 3.3 forbids wave 1 lanes from editing it), and because
`precision: 'f64'` has no format today: bounds are only computed for f32 trees, and inventing an f64 format
would be a new claim, not a move. So the tree walk keeps calling the same names and the tensor module becomes a
thin binding, exactly as guide section 7.1 proposes.

**4C-E. The library's `BoundOp` is a new type, not the tensor's `Op`.** The library may not import a domain type
(`tests/stdlib/layering.test.mjs`), so the eleven operator names are written out. The two unions are the same
string literals, so `Exclude<Op, 'fma'>` is assignable to `BoundOp` and the binding needs no cast. Duplicating a
union of eleven names is smaller than a generator over them, and the test asserts the two agree on every
operator name the tensor side exports (`Op`'s members are checked by the binding compiling).

**4C-F. Names and the barrel.** The module is `src/stdlib/num/error-bound.ts`; the six exports above enter the
barrel's `num` block only (the dir's own block, per the coordinator's merge rule). The new test imports
`dist/stdlib/num/error-bound.js` directly, so no lane depends on the barrel at merge.

## 5. The second format, and what "valid bound" is checked against

The format parameter is tested with **binary16**: `u = 2^-11`, `eta = 2^-25` (half the smallest subnormal
2^-24), `max = (2 - 2^-10) * 2^15 = 65504`, and `round = x => new Float16Array([x])[0]`. Every one of those is
IEEE 754-2019 binary16's own value, not a made-up number, so the test exercises the interface with a format
whose `u`, `eta` and `max` all differ from binary32's by ratios of 2^13, 2^125 and 2^111; a bound that mixed up
two fields would fail immediately.

Node 24 has `Float16Array`, whose element conversion is round-to-nearest, ties-to-even (probed:
`new Float16Array([65520])[0]` is `Infinity`, `new Float16Array([2**-25])[0]` is `0`,
`new Float16Array([2**-24])[0]` is `2^-24`). That conversion is the format's `round` and, applied to both
operands, the format's arithmetic: `x + y` in binary16 is `round(x + y)` for binary16 operands, because
binary64 holds the exact sum of two binary16 values that is not an overflow (11 + 11 bits, and the exponent
range of binary16 is inside binary64's by far). Products are exact in binary64 as well (22 bits); quotients are
not, which is why division is checked with the reference's own error folded into the tolerance argument below.

**What the test checks.** For each rule, generated cases compare the format-rounded evaluation with the
binary64 evaluation and assert `|format value − reference value| <= bound`:

- constants (`constantBound`), each operator in `opBound` with random operands and random propagated bounds
  (including operands whose bound is 0), `sumBound` and `fusedSumBound` over random term lists in random orders;
- a small set of hand-picked cases that pin each rule's *value* (not just validity), e.g. a binary16 sum of 3
  terms equals `γ(2)·Σ|term|` with binary16's γ;
- the same for binary32 through `BINARY32` where the reference is binary64 (u = 2^-24 leaves 29 bits of margin,
  so plain binary64 is a valid higher precision).

**Threshold: why plain `<=` and not a factor.** The reference is binary64, whose own arithmetic error in one
operation is at most 2^-53 relative; the smallest bound a rule can return is `u·|y|` at `u = 2^-11` (binary16)
or `2^-24` (binary32, plain). The reference's error is therefore at most 2^-42 of the smallest claimed bound in
the binary16 case and 2^-29 of it in the binary32 case, i.e. 42 and 29 bits below the thing being tested, so
the inequality cannot be made to hold or fail by the reference's error. No tolerance factor is used: an honest
upper bound either covers the case or is not one. The only place a factor would be needed is a bound computed
for a format *wider* than binary64, which is not in the input domain (§1).

**Case counts.** A 2^-11-scale bound can only fail by a rounding-scale error, so a case must hit a
near-midpoint rounding to be interesting; 2000 random cases per rule put ~1 near-tie case per rule per binade
sampled, and the seeds are fixed so a failure is reproducible. Hand-picked cases carry the exact-value pins.

## 6. Files

| Action | File |
|---|---|
| new | `src/stdlib/num/error-bound.ts` |
| new | `tests/stdlib/error-bound.test.mjs` |
| edit | `src/tensor/error-bound.ts` (becomes the binding; keeps all ten exported names) |
| edit | `src/stdlib/index.ts` (`num` block: one comment line, export lines) |
| new | this ticket's `scripts/01-…` probes |

Not edited: `src/tensor/evaluate.ts`, `src/tensor/contract.ts`, any framework file, any other domain.

## 7. Acceptance run for this lane

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check      # must print: no differences
node --test tests/stdlib/error-bound.test.mjs
node --test tests/tensor/{tolerance,fma}.test.mjs                     # and the rest of the suites, one file at a time
npm run check
node tools/build-site.mjs                                             # src/stdlib changed
```

Plus, as the guide asks (decision 4C-3), a timing of `tests/tensor/tolerance.test.mjs` before and after the
binding: the binding adds one call level per rule on a per-element path, and `dist/tensor/error-bound.js`'s
functions are now one-liners over the library.

## 8. Left for later

- `evaluate.ts` taking a format from its `precision` (decision 4C-D): one line here, listed so it is not lost.
- The inline per-product propagation at `evaluate.ts:142-146` as a library function (decision 4C-2).
- An f64 `FloatFormat` derived from a reference in higher precision (`Float64Array` has no higher precision in
  JavaScript; such a bound needs a double-double reference) — round 7's problem.
- Non-IEEE formats (flush-to-zero, bfloat16's `u = 2^-8`) are in the interface's domain only if their rounding
  obeys the model; the library states the model and specifies nothing outside it.

## 9. What warrants a second pair of eyes

1. `BINARY32.u` being the plain `2^-24` while the tensor binding's `CHECKING.u` is widened: two `FloatFormat`
   values in the repository differ in one field, deliberately (§4C-C). A reader who greps for `2 ** -24` near
   `error-bound` must find the comment that explains both.
2. `Object.is` equality between the library-under-`CHECKING` results and the old `dist/tensor` results on
   generated operands: this is the "bit-identical for binary32" claim of the brief, tested rather than argued.
3. The binary16 validity test's use of `Float16Array` as both the format's rounding and its arithmetic: correct
   for +, −, × and comparisons on binary16 operands, and for ÷ only up to the reference error argued in §5.
4. `eta` for binary16 (`2^-25`) is half the smallest subnormal, not `u`·(smallest normal): a rule that used `u`
   where `eta` belongs would pass a relative-error test and fail the subnormal one, so the test includes a
   subnormal case.
