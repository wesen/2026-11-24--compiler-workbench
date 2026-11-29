---
Title: "Report: lane 4A', a rewrite driver in stdlib/term"
Ticket: IRWB-085-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/stdlib/term/rewrite.ts
    - Path: src/tensor/passes.ts
    - Path: src/tensor/split-k.ts
    - Path: src/stdlib/index.ts
    - Path: tests/stdlib/rewrite.test.mjs
    - Path: tests/tensor/split-k.test.mjs
ExternalSources: []
Summary: "What IRWB-085-B changed, file by file; the driver's strategy and API; the split-k behaviour kept and the experiment that shows the pinned test pins it; the acceptance results (baselines, 683 tests in 106 files, tsc, build-site); what was left out and where the brief is in tension with itself."
WhatFor: "Review IRWB-085-B and hand it to the merge; give lane 2C the choice it inherits."
WhenToUse: "Before merging IRWB-085-B; when 2C or 1C asks why split-k's signature is not the shared one, or what the driver does and does not do."
LastUpdated: 2026-11-28T18:26:51.261207454-05:00
---

# Report: lane 4A′, a rewrite driver in `stdlib/term`

## What the lane is

IRWB-083 phase 1, lane 4A′ (guide section 5). `src/stdlib/term` could match a rule at one node
(`firstMatch`) and build its replacement (`instantiate`), but nothing said *where in a term* to try rules or how
often, so Tix wrote that loop four times as a `mapExpr` callback, and `split-k.ts` held a fourth copy of the Tix
term signature. This lane adds the driver, ports the four loops onto it, exports the signature, and pins the one
behaviour the shared signature would have changed.

The design note is `design-doc/01-…` (written and committed before any code, commit `6feab44`); the diary is
`reference/01-diary.md`.

## What changed, file by file

| File | Change |
|---|---|
| `src/stdlib/term/rewrite.ts` (new, 90 lines) | `rewriteBottomUp(sig, rebuild, index, t, options)`: Stratego's `bottomup(try(s))` over any `Signature` — children first, the first matching rule once per node, the output not revisited; `Rebuild<T>` for the domain's constructor; `RewriteOptions` with `holds`, `build`, `onRewrite` and `onVisit`. A node none of whose children changed is returned as it is. |
| `tests/stdlib/rewrite.test.mjs` (new, 7 tests) | The strategy clause by clause on a toy signature: children before parents, first rule wins, output not revisited (twice), guards, template build and the refusal without a build, the two hooks, identity/rebuild, input not mutated. Imports `dist/stdlib/term/rewrite.js` directly, not the barrel. |
| `src/tensor/passes.ts` | `exprSig` is exported; `exprRebuild: Rebuild<Expr>` added; `rewriteWith`, `inline`'s substitution and `contractExpr` are one `rewriteBottomUp` call each (two `rhs as …` casts and the `firstMatch`/`instantiate` imports deleted). |
| `src/tensor/split-k.ts` | The 24-line private signature copy is deleted; `splitSig` is `exprSig` with `op` overriding a reduce to `reduce:<op>` (a fused sum matches `reduce:sum`), with a comment naming the choice and lane 2C; `split`'s loop is one call with `onRewrite` (site count) and `onVisit` (the already-split check). 170 → 157 lines. |
| `src/stdlib/index.ts` | Term block only: `rewriteBottomUp`, `Rebuild`, `RewriteOptions`, the eleven `poly` functions and the three `poly` types, plus the `term/` line of the "What exists now" comment. |
| `tests/tensor/split-k.test.mjs` | One new test: `contract` then `split-k` on matmul, mlp and attention, with the `{sums, fused, split}` counts before and after. |

Nothing under `src/framework/`, `src/typed/`, `src/workbench/` or `ttmp/2026/11/27/IRWB-039--*` was touched.

## The driver, in one paragraph

`bottomup(try(s))` (Visser, Benaissa, Tolmach, ICFP 1998) with `s` = "the first rule of the index that matches
here": each node's children are rewritten before the node is tried; at most one rule applies per node, in table
order, guards read through the caller's `holds`; a term a rule builds is not visited. That last clause is what
separates it from `innermost`, which would re-split `split-sum`'s own output. The library knows nothing about a
domain's types: terms are read through a `Signature` (as matching already was) and rebuilt through a `Rebuild` the
domain supplies, because `terms.ts` states that building is a callback, not a signature method. `split-k`'s two
extra duties ride on `onRewrite` (count rewritten sites) and `onVisit` (a node no rule matched — for the
"already split" error). The note's D5 records why two callbacks rather than a returned record.

## The behaviour kept: `split-k` on a fused sum

`passes.ts:43` names a fused sum `reduce:sum:fused` (IRWB-078-A), `split-k`'s copy named it `reduce:sum`. So
today `split-k` after `contract` splits a fused sum and its right-hand side builds a fresh unfused reduction,
dropping the mark. With the shared signature it would not match those sums at all. The lane keeps today's
behaviour (guide decision 4A-1(a)) — it moves a loop, it does not change what a pass means — and the same
signature is derived in two lines from the shared one rather than copied:

```ts
const splitSig: Signature<Expr> = { ...exprSig, op: e => (e.kind === 'reduce' ? `reduce:${e.op}` : exprSig.op(e)) };
```

`tests/tensor/split-k.test.mjs` pins it: after `contract`, matmul has `{sums 1, fused 1, split 0}`, mlp `{2,2,0}`,
attention `{3,2,0}`; after `split-k` at width 4 they are `{2,0,2}`, `{4,0,4}`, `{6,0,6}`. Those are IRWB-083's
probe-02 numbers.

**The experiment that shows the test pins something.** Swapping `splitSig` for `exprSig` in `split`, rebuilding and
running the file gives:

```text
✖ IRWB-085-B: split-k after contract still splits the fused sums and drops the mark (pinned)
  AssertionError: matmul: contract leaves a sum for split-k — actual: false, expected: true
ℹ pass 8  ℹ fail 1
```

reverting the edit and rebuilding gives 9/9. It fails at exactly the change the shared signature would make, and
no other test in the repository fails on that change.

## Acceptance results (on the last commit)

| Check | Result |
|---|---|
| `npm run build` (`tsc` into `dist/`) | clean |
| `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` | `no differences` (run 3× over the session: once before any change, twice after) |
| `tests/typed/*.test.mjs` | 45 files, 248 tests, all pass |
| `tests/framework/*.test.mjs` | 28 files, 232 tests, all pass |
| `tests/workbench/*.test.mjs` | 6 files, 31 tests, all pass |
| `tests/stdlib/*.test.mjs` | 11 files, 77 tests, all pass (incl. the new `rewrite.test.mjs`, 7 tests) |
| `tests/tensor/*.test.mjs` minus the 8 `*-gpu.test.mjs` | 16 of 24 files, 95 tests, all pass |
| **all five suites together** | **106 files, 683 tests, 0 failures** |
| `npm run check` (`tsc --noEmit`) | clean |
| `node tools/build-site.mjs` | `dist/site built in 796 ms: app.js 3529 KiB, app.css 80 KiB, 50 projects, 17 chapters, 151 source files` |
| `npm run format:check` | the six files that did not conform before this lane, and none of mine |
| `tests/framework/c0-laws.test.mjs` diagnostic: exported names in `src/framework` | 448, unchanged (no framework file edited) |
| `find src/framework src/typed src/tensor -name '*.ts' \| xargs cat \| wc -l` | 42,244 → 42,225 (−19: the deleted loop, signature copy and casts) |
| `src/stdlib` lines | 2,081 |

The baselines check's timing line moved (`0.562 → 1.278 ms` before the change; `3.049`, `2.508`, `2.774` after) —
machine load, not this lane: `scripts/01-rewrite-timing.mjs` times the deleted loop and the driver back to back in
one process and finds the driver 5–33% slower **per statement**, i.e. 2–4 µs for a corpus program's whole statement
list, against a ~20 ms `inline` application on the same machine (the gate's differential dominates). The number is
reported, not tuned away.

## Numbers and thresholds

No threshold, tolerance or size in this lane is a round number. The only quantity is the driver's overhead, measured
(above) rather than assumed.

## What I left out

- **A strategy combinator library.** One strategy, one rule index per call, no composition; `rewriteBottomUp` is
  the whole of what four call sites need, and a `bottomup(try(…))` combinator is a later one-line change.
- **An iterative walk.** `mapExpr` recursed and no caller has a deep term.
- **The semantic question itself**: whether `split-k` should split a fused sum, leave it, or split it and keep the
  mark. That is 2C's (guide 4A-1(b)/(c)); this lane records the current answer in a test.
- **Typed as a client.** Typed's rule visitor (`typed/rules/compile.ts`) runs inside Typed's transaction and
  allocates ids, so it is not a client of this driver (guide 5.7). The library's admission rule is met by four call
  sites in one domain, the reading the library already accepted for liveness.
- **`poly.ts` consumers.** It is exported now (IRWB-083 finding 9); its two clients read the module path and are
  untouched.

## Where the brief is in tension with itself, or thinner than the code

1. **"`split-k.ts` has no copy of the signature" (guide 5.5) against "keep a separate matching signature" (the
   brief, item 2, and decision 4A-1(a)).** Both are satisfiable only if the separate signature is *derived*, which
   is what the lane does: two lines, `{ ...exprSig, op: … }`, with the choice and its owner named. A reviewer
   should read `splitSig` as the record of today's behaviour, not as a second copy.
2. **The guide's `RewriteOptions` has no hook for `split-k`'s "already split" check.** That check reads the nodes at
   which *no* rule matched, which neither `Rebuild` nor `onRewrite` sees. I added `onVisit` (note D5) rather than
   widen the return type; it is the only part of the driver with one client, and `split-k` keeps it under either
   answer to 4A-1.
3. **`src/tensor/passes.ts` was not Prettier-clean before this lane** (one line, in the imports it already had).
   I formatted only my own added line, so `format:check` still reports six pre-existing files and none of mine;
   "clean" was not a reachable state here and reformatting the file would have put an unrelated hunk in the diff.
4. **The pinned test counts one function per program** (`functions[0]`), where IRWB-083's probe counted every
   function. Each of the three corpus programs has one function, so the numbers agree; a `functions.map` in the test
   would be marginally stronger.
5. **No framework concept was duplicated.** The framework's older rewrite engine (`src/framework/ir/patterns.ts`,
   `rewrites.ts`) is transaction-based, and `terms.ts`'s header already states why it is not the basis for a rule
   engine that must run inside a domain's own transaction with many applications per pass. This driver is library
   machinery beside it, not a second copy of it; nothing here belongs in `src/framework/`.

## What warrants a second pair of eyes

- `splitSig`: confirm by diffing against the deleted copy that `op` was the only difference (it was: `args`,
  `constant` and `attr` were byte-identical).
- Test 3 of `tests/stdlib/rewrite.test.mjs` (the no-revisit clause): confirm the two rules really would oscillate
  under `innermost`, which is what makes the test load-bearing.
- The barrel hunk, shared with lanes 4B, 4C and 4D.

## For lane 2C

`split-k` matches fused sums through `splitSig` and drops the mark; `tests/tensor/split-k.test.mjs`'s last test is
the one to change, and its comment says so. The shared `exprSig` (which leaves fused sums alone) is
`export const exprSig` in `src/tensor/passes.ts`; replacing `splitSig` with it is the whole of option (b).

## References

- IRWB-083 intern guide, sections 2.1, 5, 9 (finding 7); its `scripts/02-split-k-after-contract.mjs`.
- IRWB-079 design doc, sections 6.1, 6.2, 7.1.
- This ticket: `design-doc/01-…` (the design note), `reference/01-diary.md`, `scripts/01-rewrite-timing.mjs`.
- E. Visser, Z. Benaissa, A. Tolmach. *Building Program Optimizers with Rewriting Strategies*. ICFP 1998.
