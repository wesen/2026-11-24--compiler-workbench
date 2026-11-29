---
Title: '01-report: lane 4C, the error bound into stdlib/num with a format parameter'
Ticket: IRWB-087-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
    - numerics
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/stdlib/num/error-bound.ts
      Note: the library module in its final shape
    - Path: repo://src/tensor/error-bound.ts
      Note: Tix's binary32 instance over it
    - Path: repo://tests/stdlib/error-bound.test.mjs
      Note: the eight tests, binary16 and binary32
ExternalSources: []
Summary: 'Report for lane 4C of IRWB-083: src/tensor/error-bound.ts moves to src/stdlib/num/error-bound.ts with a FloatFormat { u, eta, max, round } argument; the tensor module stays as Tix''s binary32 instance re-exporting the same ten names (so evaluate.ts and contract.ts are unchanged and every binary32 bound is bit-identical); a binary16 format tests the parameter, with format mutants measuring that the tests can fail and cost measurements showing the binding is free on the real path. Acceptance: baselines print ''no differences'', 683 tests pass across the five suites, tsc clean, build-site builds.'
LastUpdated: 2026-11-28T19:50:00-05:00
WhatFor: Reviewing and merging lane 4C of the phase 1 consolidation; seeing what the library's format parameter is, what it does not change, and what the evidence for both is.
WhenToUse: When merging IRWB-087-B; when a later lane (round 7 tensor cores, Tix adopting a second format) needs the error bound for another format.
---

# Report: lane 4C, the error bound into `stdlib/num`

Lane 4C of IRWB-083 (guide section 7.1, design decision D4). Branch `c1-4c-ds-x-irwb-087-b`; design note in this
ticket's `design-doc/01-…`, diary in `reference/01-diary.md`.

## 1. What the two cells are, and what they now are

**Cell 1, the move.** The running rounding-error bound was 115 lines of `src/tensor/error-bound.ts` with binary32's
four numbers written into it. It is now `src/stdlib/num/error-bound.ts`, with the format supplied by the caller as

```ts
interface FloatFormat { readonly u: number; readonly eta: number; readonly max: number; round(x: number): number }
```

and takes it as its first argument: `constantBound`, `opBound`, `sumBound`, `fmaBound` (T11's) and
`fusedSumBound` (T11's). `BINARY32` is the format value for IEEE 754-2019 binary32.

**Cell 2, the Tix side.** `src/tensor/error-bound.ts` is now Tix's instance of that library: `U`, `ETA`, `FLT_MAX`
as before, `const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: BINARY32.round }`, and the five
functions as one-line wrappers. `src/tensor/evaluate.ts` and `src/tensor/contract.ts` are untouched, and
`tests/tensor/tolerance.test.mjs` and `tests/tensor/fma.test.mjs` pass without an edit.

**Cell 3, the second format.** `tests/stdlib/error-bound.test.mjs` runs every rule under IEEE binary16
(`u = 2^-11`, `eta = 2^-25`, `max = 65504`, rounding through `Float16Array`) and under binary32, and checks each
returned bound against binary64 on generated cases.

## 2. File by file

| File | Change | Lines |
|---|---|---|
| `src/stdlib/num/error-bound.ts` | **new**: `FloatFormat`, `BINARY32`, `BoundOp`, `constantBound`, `opBound`, `sumBound`, `fmaBound`, `fusedSumBound`; the rules are today's expressions with `format.u`, `format.eta`, `format.max` and `format.round` in place of the constants | +129 |
| `src/tensor/error-bound.ts` | the module is now Tix's binary32 instance: keeps `U` (widened), `ETA`, `FLT_MAX`, the comment saying why `U` is widened, `CHECKING`, and five wrappers with today's signatures. Every name the two test files and `evaluate.ts` import survives | 108 → 67 |
| `src/stdlib/index.ts` | `num/` line in the "What exists now" comment; two export lines (`BINARY32`, the five functions; `BoundOp`, `FloatFormat`) after `fmaF32`, in the `num` block only | +4/−1 |
| `tests/stdlib/error-bound.test.mjs` | **new**, 8 tests, imports `dist/stdlib/num/error-bound.js` directly (not the barrel) | +350 |
| `ttmp/…/scripts/01-error-bound-mutants.mjs`, `.out.txt` | probe: the validity check under four mutant formats, and which static pin each mutant breaks | new |
| `ttmp/…/scripts/02-binding-cost.mjs` | probe: per-call cost, pre-move body against binding against library | new |
| `ttmp/…/scripts/03-bounded-eval-cost.mjs` | probe: end-to-end cost, `evaluateBounded` over the tensor corpus | new |

No framework file, no `evaluate.ts`, no `contract.ts`, no other domain, no `tools/`.

## 3. The decisions, each with the simplest alternative it rejects

| # | Decision | Simplest alternative | Why not |
|---|---|---|---|
| 4C-A | The format is a plain four-member object, the first parameter of each rule | a factory `bounds(format)` returning the five functions, or a class | the tensor binding must keep functions whose signatures have no format (`opBound(op, a, ea, b, eb, y)`), so a factory still needs one wrapper per rule there, and a class puts `this` into pure arithmetic; the rest of `src/stdlib` already passes small shape arguments (`liveness(blocks, scope)`, `stronglyConnected(graph)`, `minmax(profile, rep)`) |
| 4C-B | `round` is a field | derive rounding from `u` | a bound cannot be computed without the format's rounding, and deriving it needs the precision and exponent range, not `u` alone (finding 12) |
| 4C-C | `BINARY32.u` is the plain `2^-24`; the widening by `2^-26` lives in Tix's `CHECKING.u`, with the comment that explains it | put the widened value in `BINARY32` | the widening is a property of Tix's *checking setup* (binary64 reference, one-ulp `exp`/`log`/`tanh`, the bound's own binary64 arithmetic), not of binary32; a round 7 lane checking a kernel against a binary64 reference would widen a second time. The brief's "keep the widening as part of the binary32 format value" is read this way — the format value *Tix* uses for binary32 — following guide finding 12; if the coordinator meant `BINARY32.u` itself, it is a one-line change plus the comment |
| 4C-D | `tensor/error-bound.ts` stays as the binding; the tree walk keeps calling the same names | thread a format through `evaluate.ts` from its `precision` argument and delete the tensor module | that edits `evaluate.ts`, which guide section 3.3 forbids wave 1 lanes to touch (1C and 2C want it), and `precision: 'f64'` has no format today — inventing one is a new claim, not a move |
| 4C-E | The library declares `BoundOp` (the eleven operator names) | import `Op` from `src/tensor/model.ts` | `tests/stdlib/layering.test.mjs` forbids it; the two unions are the same string literals, so `Exclude<Op, 'fma'>` is assignable to `BoundOp` and the binding needs no cast (the build confirms it) |
| 4C-F | The barrel gets two export lines in the `num` block; the new test imports the module path | export from the barrel and import from it in the test | the barrel is shared by four lanes; per the coordinator's merge rule, each lane touches its own block and its tests resolve the module |

## 4. Measurements

**The tests can fail (probe 01, `scripts/01-error-bound-mutants.out.txt`).** The same validity check under four
mutant formats of binary16, 22000 cases each, and the twelve static pins:

| Format | Decided cases | Bound violations | Caught by |
|---|---|---|---|
| binary16, correct | 17617 of 22000 | 0 | — |
| binary32, correct | 16693 of 22000 | 0 | — |
| `u` of binary32 (too small) | 9036 | **158** | the random validity check |
| `eta` of binary32 | 9036 | **3** | the random check, and the `*` subnormal pin |
| `eta = 0` (no absolute term) | 9036 | **5** | the random check, and the `*` subnormal pin |
| `max` of binary32 | 9068 | 0 | the six "no claim" pins only |
| `round` of binary32 | 11110 | 0 | the `constantBound` pin only |

The last two rows are the finding: the random validity check sees `u` and `eta`, because those change how big a
finite claim is, but a too-large `max` only turns a "no claim" into a finite one, and a wrong `round` only moves a
constant. The overflow pins added after this probe (`*(300, 300)`, `/(1e5, 1e-5)`, `exp(12)`, `constantBound(1e9)`,
per format) carry those two fields.

**The binding costs nothing measurable on the real path (probes 02 and 03).**

- Per call, in a tight loop over a table of operands (`scripts/02-binding-cost.mjs`, 10^7 calls):
  `+ ` 17.1 ns (pre-move body) → 35.6 ns (binding) → 37.3 ns (library, format as an argument); `*` 23.6 → 47.7 ns;
  `sumBound` 28.0 → 28.4 ns. So one extra call level costs about 13–24 ns per call in a loop where nothing else
  happens — and the library call without a wrapper already costs the same, which says the cost is the polymorphic
  format argument, not the wrapper.
- End to end, `evaluateBounded` over the six tensor corpus programs at shape 8, four evaluations each
  (`scripts/03-bounded-eval-cost.mjs`, run against both builds): CPU time 1661/1737 ms with the binding against
  1720/1725 ms with the body in place — the difference is inside this shared machine's noise and changes sign
  between rounds. Whole-file wall times of `tests/tensor/tolerance.test.mjs` say the same and less: 6.7/6.9/8.7 s
  after, 9.4/11.6/10.9 s before, i.e. the load on the machine dominates whatever the change does. Reported so the
  decision (4C-3) has a number, not to claim a speedup.

**Bit-identity for binary32** is a test, not an argument: `tests/stdlib/error-bound.test.mjs` compares the library
under `CHECKING` with the tensor binding's functions on 4400 generated operator cases and 1000 generated
constant/fma/sum cases, with `Object.is`, including NaN, ±infinity, subnormals, zero and infinite bounds.

**Why binary64 is a valid "higher precision" for binary16** (test header, design note §5): one binary64 operation
errs by at most 2^-53 relative, which is 42 bits below binary16's smallest claim (`u|y|`, `u = 2^-11`) and 29 bits
below binary32's. No tolerance factor is used; the two summation rules are additionally checked in a range where
binary64 holds every intermediate exactly, so those checks rest on no argument at all.

## 5. Acceptance, on the last commit

| Check | Result |
|---|---|
| `npm run build` | clean |
| `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` | `no differences from …/various/baselines/main.json` |
| `node --test tests/stdlib/error-bound.test.mjs` | 8 pass, 0 fail |
| `tests/framework/*.test.mjs` (no `*-gpu`) | 232 pass, 0 fail |
| `tests/stdlib/*.test.mjs` | 78 pass, 0 fail (includes the 8 above) |
| `tests/workbench/*.test.mjs` | 31 pass, 0 fail |
| `tests/tensor/*.test.mjs` (no `*-gpu`) | 94 pass, 0 fail |
| `tests/typed/*.test.mjs` | 248 pass, 0 fail |
| `npm run check` | clean |
| `node tools/build-site.mjs` | `dist/site built in 725 ms: app.js 3529 KiB, app.css 80 KiB, 50 projects, 17 chapters, 151 source files` |
| `npm run format:check` | 6 files unformatted, none of them mine (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `evaluate.ts`, `ir.ts`, `model.ts`); the three files this lane touched pass |

The two numbers guide section 3.2 asks for: **448** exported names in `src/framework` (the diagnostic of
`tests/framework/c0-laws.test.mjs`; the guide's round-start figure was 404, so other lanes' merges account for the
difference), and **42,196** lines in `src/framework` + `src/typed` + `src/tensor` (42,244 at `e85d23b`; this lane
removes 75 of them from `src/tensor` and adds 129 to `src/stdlib`).

No existing test was weakened or edited. No `*-gpu.test.mjs` and no `tools/cuda-remote.mjs` was run.

## 6. What I left out, and one thing in the brief I read differently

**Left for later** (one line each):

- `src/tensor/evaluate.ts` building a format from its `precision` and passing it down, so the tensor module
  disappears (decision 4C-D; blocked by the file's ownership in wave 1).
- The per-product propagated error inline at `evaluate.ts:142-146` as a library function (decision 4C-2).
- An `f64` `FloatFormat`: JavaScript has no reference wider than binary64, so such a bound needs a double-double
  reference — round 7's problem.
- bfloat16 and flush-to-zero formats: they are in the interface's domain only if their arithmetic obeys the model
  `fl(x op y) = (x op y)(1 + d) + n`; the library states the model and specifies nothing outside it.

**The brief's line I read differently.** "Keep the widening as part of the binary32 format value" — I kept it in
Tix's binary32 format value (`CHECKING.u`), not in the library's `BINARY32.u`, following the guide's finding 12,
which says the widening is a property of Tix's checking setup and that `BINARY32` holds the plain `2^-24`. Both
values are asserted against each other in the test (`TIX_U === BINARY32.u * (1 + 2 ** -26)`), so the choice is
visible rather than implicit.

**One pre-existing corner, unchanged by this lane.** The rules take `y` = the operation's value on the reference
operands, but `evaluate.ts` passes the *format-rounded* result. The two differ by at most `u|y|`, which every rule's
rounding term already covers — except when the result *underflows* and the accumulated operand bound `ea` is huge:
there `y·expm1(ea)` computed from a rounded-to-zero `y` is 0 where the exact value would be enormous, so the rule
claims only `eta`. Reaching it needs an `exp` whose argument's error dwarfs its value, which no rounding-error
accumulation in this repository produces; nothing in this lane changes it, and it is listed here rather than fixed
because the fix changes binary32 bounds (the brief requires them bit-identical).

**Duplication I introduced.** The library's `BoundOp` repeats the eleven operator names of `src/tensor/model.ts`'s
`Op`. That is not a missing framework concept — operator names are a domain's vocabulary — but it is a copy, kept
because the layering test forbids the library importing a domain type. If a second domain ever needs the same
union, the union belongs in `src/stdlib/num` and both domains should import *it*.

## 7. What warrants a second pair of eyes

1. §4C-C, the two `u` values — the one place where the brief and the guide differ.
2. The strict `<=` with no tolerance factor in the validity tests, licensed by the 42-bit argument in §4.
3. The three-to-five-violation rate of the `eta` mutants: the subnormal pin is what reliably catches a missing
   absolute term, and it is worth keeping if the test is ever trimmed for speed.
4. The binding: five wrappers that must keep today's parameter order, because `evaluate.ts` calls positionally.
