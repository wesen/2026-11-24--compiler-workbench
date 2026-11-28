---
Title: 'Report: the error bound into stdlib/num (IRWB-087-A, lane 4C)'
Ticket: IRWB-087-A
Status: active
Topics:
    - tensor
    - stdlib
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - src/stdlib/num/error-bound.ts
    - src/tensor/error-bound.ts
    - src/stdlib/index.ts
    - tests/stdlib/error-bound.test.mjs
ExternalSources: []
Summary: "Lane 4C done: the running error bound (Higham) moved to src/stdlib/num/error-bound.ts over a format parameter { u, eta, max, round }; Tix's tensor/error-bound.ts is now the binary32 binding with the widened U and every old exported name, so evaluate.ts and contract.ts are unchanged; tests/stdlib/error-bound.test.mjs checks bit-identity with the binding and binary16 validity against binary64. Baselines: no differences. All suites pass."
LastUpdated: 2026-11-28
WhatFor: "Reviewing the lane 4C delivery of IRWB-083 phase 1."
WhenToUse: "When merging wave 1 or reviewing the error-bound move."
---

# Report: the error bound into `stdlib/num` (IRWB-087-A, lane 4C)

## 1. What was built

The running rounding-error bound (Higham, §2.2, §3.3, §4.2) that lived in
`src/tensor/error-bound.ts` is now a library module over a **format parameter**, with Tix keeping
a thin binary32 binding. Design note: `design-doc/01-design-note-….md`; diary:
`reference/01-diary.md`.

- **`src/stdlib/num/error-bound.ts` (new)** — `FloatFormat { u, eta, max, round }`, the plain
  `BINARY32` (`u = 2^-24`, `eta = 2^-150`, `max = (2-2^-23)·2^127`, `round: Math.fround`), the
  `BoundOp` union (exactly `Exclude<Op, 'fma'>`, spelled in the library because the library
  imports nothing), and the five rules — `constantBound`, `opBound`, `sumBound`, `fmaBound`,
  `fusedSumBound` — as today's bodies reading the format from the parameter. T11's two fused
  rules are included. The module imports nothing.
- **`src/tensor/error-bound.ts` (rewritten)** — the binary32 *instance* Tix checks with:
  `CHECKING = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround }` with the widened
  `U = 2^-24·(1+2^-26)` and today's comment (kept verbatim: the widening is Tix's account of its
  binary64 reference, its one-ulp transcendentals, and the bound's own binary64 computation).
  Every exported name keeps its value and signature, so `evaluate.ts` (the tree walk) and
  `contract.ts` (a comment) are untouched, as the brief requires.
- **`src/stdlib/index.ts`** — two export lines in the num block (`BINARY32`, the five functions,
  the two types) and the num line of the "What exists now" comment. The barrel is shared; the
  coordinator resolves it at merge.
- **`tests/stdlib/error-bound.test.mjs` (new, 5 tests)** — imports the module path directly
  (`dist/stdlib/num/error-bound.js`), per the wave's barrel rule. It checks (a) bit-identity
  (`Object.is`) of the library under Tix's checking format with the binding on 300 seeded draws
  over all five functions and all eleven ops; (b) that `BINARY32` differs from the checking format
  only in `u`; and (c) the format parameter with **binary16** (`u = 2^-11`, `eta = 2^-25`,
  `max = 65504`, `round` via Node 24's `Float16Array`, probed in `scripts/01-float16-probe.mjs`):
  for every op, exact operands (one rounding) and perturbed format operands (propagation);
  `constantBound`; `fmaBound` including a subnormal result where the absolute `eta` part is what
  bounds it; `sumBound` over shuffled binary16 additions and `fusedSumBound` over
  `acc = round16(x·y + acc)` steps — each an upper bound on the binary64 evaluation; plus
  overflow "no claim" (`Infinity`) asserts.
- **Ticket scripts** — `01-float16-probe.mjs` (+ output), `02-timing-ab.mjs` (+ output).

Admission rule: the second client is round 7's tensor-core lane (decision D4, a working default);
the module header says so.

## 2. Decisions

| # | Decision | Why |
|---|---|---|
| 1 | The format is a value `{ u, eta, max, round }`, not a format name | Tix's checker widens `u` by `2^-26`; a named table would need a "checking" variant per format, and round 7 will too. The value takes the variant as data (guide finding 12: `round` is the fourth format input — `constantBound` rounds). |
| 2 | The widening stays in Tix, written by hand with its comment (4C-1) | It is a fact about Tix's checking setup (binary64 reference), not about the format; the library has no other client for a widening helper. |
| 3 | The library's `BINARY32` is the plain format | The brief's "keep the widening as part of the binary32 format value" is the value Tix passes (`CHECKING`); the guide's acceptance is "`BINARY32` differs from that format only in `u`", which pins both. |
| 4 | `BoundOp` is spelled out in the library | The layering rule: no stdlib source imports outside stdlib; the union is `Exclude<Op, 'fma'>` so Tix passes ops through unconverted. |
| 5 | `BINARY16` lives in the tests only | The admission rule wants two clients before a library instance; binary16 tests the *parameter*, which is the brief's item 3. |

## 3. The timing (decision 4C-3)

Wall timings are not measurable responsibly in this session: the shared machine's load rose from
~1 to 15.10 on 8 cores (other agents; `uptime` in diary step 4), and `tolerance.test.mjs` read
~2.2 s before and ~10.6-11.4 s after — as did the baselines script's own informational timing line
(`0.562 -> 0.864` before the change, `0.562 -> 3.274` after, never compared by the check). The
interleaved A/B probe (`scripts/02-timing-ab.mjs`, arm order alternated per batch, identical
draws, `agree: true` on every run) isolates the change: **~110 ns per bound call before, ~145 ns
after — the one delegation level costs ~35 ns, a 1.23-1.34x factor on the bound calls themselves**
(stable across three runs). In context that is a handful of calls per element beside the
reference evaluation, case generation and comparison. If it ever matters, the fix is the inverse
binding — `evaluate.ts` calling the library directly with a module-level format — which edits
`evaluate.ts` and is out of this lane's scope (4C-2's file).

## 4. Acceptance (on the last commit)

| Check | Result |
|---|---|
| `npm run build` / `npm run check` | clean |
| Baselines `02-baselines.mjs check` | `no differences` (bounds for binary32 are bit-identical) |
| `tests/typed/*.test.mjs` | 45 files, 244 tests, 0 fail |
| `tests/framework/*.test.mjs` | 28 files, 232 tests, 0 fail |
| `tests/workbench/*.test.mjs` | 6 files, 31 tests, 0 fail |
| `tests/stdlib/*.test.mjs` | 11 files, 75 tests, 0 fail (incl. the new 5) |
| `tests/tensor/*.test.mjs` (non-gpu) | 16 files, 94 tests, 0 fail |
| `tests/tensor/tolerance.test.mjs`, `fma.test.mjs` | unchanged, 8/8 each |
| `node tools/build-site.mjs` | builds (stdlib changed) |
| Prettier on changed TS files | clean |

No existing test was weakened or edited: the binary32 values are bit-identical, so the two Tix
suites that pin them pass unedited, which was the point of keeping every exported name.

## 5. What is left out, and one note on the brief

- The per-product propagation inside `evaluate.ts`'s fused-sum loop stays (4C-2: it edits
  `evaluate.ts`, out of scope).
- No `BINARY16` library instance (admission rule; the tests define it locally).
- End-to-end timing: not measurable under this session's machine load; the A/B probe stands in
  (section 3).
- **On the brief's wording**: "keep the widening as part of the binary32 format value" reads two
  ways — widen the library's `BINARY32.u`, or keep the widened `u` in the binary32 format value
  Tix passes. I followed the guide's 7.1 (the second reading): the library's `BINARY32` holds the
  plain `2^-24`, Tix's `CHECKING` carries the widening with today's comment, and the acceptance
  test pins that they differ only in `u`. If the first reading was meant, the change is
  one line in `BINARY32` plus the test's group 2.
- The probe's first design (each arm drawing its own operands) produced a false `agree: false`
  and, with fixed arm order, a *negative* result (the new arm measured 2x faster — first-arm
  scheduler noise). Both are recorded in diary step 4; the final design alternates arm order per
  batch.
