---
Title: 'Diary'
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
ExternalSources: []
Summary: "Working diary of lane 4C, one step per significant action, with the prompt context quoted in step 1."
LastUpdated: 2026-11-28
WhatFor: "Reviewing how the error-bound move was made."
WhenToUse: "When checking a decision, a failure or a measurement this lane reported."
---

# Diary — IRWB-087-A (lane 4C: the error bound into `stdlib/num`)

## Step 1 — the brief, the guide, and the ticket

**Summary.** Read the lane brief, the intern guide's sections 1-3 and 7.1, and the current code;
created this ticket with docmgr; wrote the design note; verified the pre-change state (build,
baselines, tolerance-test timing).

**Prompt Context.** The task (quoted once, as given):

> Your ticket is IRWB-087-A. This is a **library move with two cells**, in one session of up to two hours. […]
> ## Your task: lane 4C, the error bound into `stdlib/num` (guide section 7.1; decision D4)
> `src/tensor/error-bound.ts` is a running rounding-error bound (Higham) for binary32. It is standard theory, and round 7's tensor cores will need it for another format.
> 1. **Move it** to `src/stdlib/num/error-bound.ts` with a **format parameter** `{ u, eta, max, round }` (guide finding 11):
>    - `round` is the format's rounding function, which today is `Math.fround` in `constantBound`.
>    - Today's `U` is widened by 2^-26, so it is not binary32's unit roundoff. Keep the widening as part of the binary32 format value, and say why in a comment.
>    - Include T11's `fmaBound` and `fusedSumBound`.
> 2. **The Tix side:** the tree walk stays in `tensor/evaluate.ts`. `tensor/error-bound.ts` becomes the binary32 instance and re-exports the same names, so `evaluate.ts` and `contract.ts` are unchanged.
> 3. **Test the format parameter** with a second format, for example binary16 or bfloat16's `u` and `max`: bounds must be valid upper bounds on random evaluations, checked against higher precision.

**What I did.** Read the intern guide (sections 1-3, 7.1, 9, 10) and the design's lane table as it
applies to 4C; read `src/tensor/error-bound.ts` (all 115 lines), its callers (`evaluate.ts`'s tree
walk, the tests' imports, `contract.ts`'s comment), the library barrel's num block and the layering
test; created the ticket; wrote the design note (committed first, as the brief requires); probed
Node 24 for `Float16Array` and timed the tolerance test before any change.

**Why.** The brief names the guide as required reading and the design note as the first artefact;
the pre-change measurements (baselines, timing) only mean something if taken before the change.

**What worked.** `node -e "…new Float16Array([65520])[0]"` → `Infinity`, `1.1` → `1.099609375`:
Node v24.18.0 has `Float16Array` with round-to-nearest-even, so binary16 rounding needs no
hand-rolled bit-twiddling. Pre-change state: `npm run build` clean;
`node …/02-baselines.mjs check` → `no differences`; `tests/tensor/tolerance.test.mjs` passes,
wall ~2.2-2.3s (`duration_ms` 2198, 2188 on two runs).

**What didn't work.** Nothing yet.

**What I learned.** Guide findings 12 and 13 were both right by inspection: `constantBound` calls
`Math.fround` (so the format needs `round`), and the `fma` move is already done
(`src/stdlib/num/fma.ts`, barrel line 47). `contract.ts` only mentions the bound in a comment at
line 27, so keeping `tensor/error-bound.ts`'s exported names really does leave both it and
`evaluate.ts` untouched. The current file's only import is the `Op` type — but the library may
import nothing from a domain, so the library must spell out its own `BoundOp` union (exactly
`Exclude<Op, 'fma'>`).

**What was tricky.** The brief's "keep the widening as part of the binary32 format value" reads
two ways (widen the library's `BINARY32.u`, or keep the widened `u` in Tix's format value); the
guide's 7.1 resolves it: the library's `BINARY32` holds the plain `2^-24`, Tix's `CHECKING`
carries the widening with today's comment, and "BINARY32 differs from that format only in `u`"
is the acceptance test. I followed the guide.

**What warrants a second pair of eyes.** The binary16 test's rounding path: `round16(y)` via
`Float16Array` is a double rounding (binary64 → binary16), innocuous because 53 ≥ 2·11 + 2 — but
only for the single-rounding rules the bound models; the test asserts against it anyway, which is
the point.

**Code review instructions.** Read the design note (`design-doc/01-….md`) against guide 7.1:
check that every exported name the tests import survives in `tensor/error-bound.ts` with the
same signature, that the library module imports nothing, and that the binary16 constants are
right (`u = 2^-11`, `eta = 2^-25` = half of the smallest subnormal `2^-24`,
`max = (2 - 2^-10) * 2^15 = 65504`).

## Step 2 — the move: the library module and the Tix binding

**Summary.** Wrote `src/stdlib/num/error-bound.ts` (the five rules verbatim, reading `u`, `eta`, `max`,
`round` from a `FloatFormat` parameter; `BINARY32` with the plain `u = 2^-24`; the library's own
`BoundOp` union) and rewrote `src/tensor/error-bound.ts` as the binary32 binding (widened `U` kept,
with today's comment; every exported name and signature kept); added the export lines to the num
block of `src/stdlib/index.ts` and the num line of its "What exists now" comment.

**What I did.** The library module's five function bodies are today's with `U`→`f.u`,
`ETA`→`f.eta`, `FLT_MAX`→`f.max`, `Math.fround`→`f.round`, and the two private helpers (`claim`,
`rounded`) gained the format parameter. The binding delegates each name one-to-one to the library
under `CHECKING = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround }`, keeping `U`, `ETA`,
`FLT_MAX`, `constantBound`, `opBound`, `sumBound`, `fmaBound`, `fusedSumBound` exported with the
same signatures.

**Why.** The guide's 7.1 sketch, followed line for line: the library owns the theory, Tix owns its
checking format, `evaluate.ts` and `contract.ts` do not change.

**What worked.** `npm run build` and `npm run check` clean on the first try; the existing Tix suites
that pin the binary32 values pass unchanged: `tests/tensor/tolerance.test.mjs` 8/8,
`tests/tensor/fma.test.mjs` 8/8.

**What didn't work.** Nothing in the move itself.

**What I learned.** The old file's only import was the `Op` type, but the library's layering test
checks sources, so `BoundOp` had to be spelled out in the library; since it is exactly
`Exclude<Op, 'fma'>`, the binding passes Tix ops through with no conversion and `tsc` confirms it.
Prettier reflowed one line of the new module (a long `return` in `sumBound`); `npx prettier
--write` then `--check` clean on all three changed TS files.

**What was tricky.** Keeping the comment provenance readable: the widening account stays on `U` in
the binding (where it belongs: it is a fact about Tix's checking setup), while the library's
`BINARY32` comment states the plain format. The library module header now cites both IRWB-073-B
(origin) and IRWB-083 lane 4C (the move) and names D4 as the admission-rule default.

**What warrants a second pair of eyes.** That the binding's exported `U` comment is still the
original account (binary64 reference, one-ulp transcendentals, 1e6-op bound computation), and that
no exported name's *signature* changed (tests import them positionally).

**Code review instructions.** `git diff HEAD~1 -- src/tensor/error-bound.ts` should show only
delegation and the format constant; the library module against the old file (deleted in the same
commit) should show only `U`→`f.u`-style rewrites.

## Step 3 — the format-parameter test: binary16 as the second format

**Summary.** Wrote `tests/stdlib/error-bound.test.mjs`: bit-identity of the library under Tix's
checking format with the binding on generated operands; `BINARY32` differs from the checking format
only in `u`; and binary16 (`u = 2^-11`, `eta = 2^-25`, `max = 65504`, `round` via Node 24's
`Float16Array`) with bounds checked as valid upper bounds on random format evaluations against
binary64.

**What I did.** Five tests: (1) 300 seeded draws × all 11 ops × the five functions, `Object.is`
against the binding (the checking format is written out in the test, so a binding mistake shows);
(2) the `BINARY32`/`CHECKING` comparison; (3) exact binary16 operands for every op — one rounding,
`|round16(y) − y| ≤ e` whenever `e` is finite — plus `constantBound` and two overflow "no claim"
asserts; (4) perturbed operands (format values within a drawn bound, `ea = |a' − a|` tight) for
`+ - * / exp log sqrt tanh` — propagation plus rounding; (5) `fmaBound` (with a subnormal
`y = x·y + 2^-20` case, where the absolute `eta` part is what bounds the result), `sumBound` over
shuffled binary16 additions, `fusedSumBound` over `acc = round16(x·y + acc)` steps, and overflow
asserts for both sums.

**Why.** The brief's item 3: "bounds must be valid upper bounds on random evaluations, checked
against higher precision". The reference is binary64; the format evaluation is a single binary16
rounding of the binary64 result (the model `evaluate.ts` implements, and the one the widening
comment describes). Double rounding binary64 → binary16 is innocuous (53 ≥ 2·11 + 2), and the
sums'/products' binary64 results are exact, so `Float16Array` gives the correctly rounded format
evaluation.

**What worked.** All five tests pass first run after fixing one syntax error. Runtime ~30ms for the
file.

**What didn't work.** First run: `SyntaxError: Identifier 'c' has already been declared` — two
`const c` in the same block of test 1 (the loop's constant and the `fmaBound` draw). Renamed the
second draw `fa, fb, fc`; passed. (Exact text: `file:///…/tests/stdlib/error-bound.test.mjs:87
c = (rng() * 2 - 1) * 100; ^ SyntaxError: Identifier 'c' has already been declared`.)

**What I learned.** The `+`/`-` rules carry no `eta` term because the sum of two format values in
the subnormal range is exactly representable — so the perturbation test must perturb *to format
values* (`a' = round16(a + da)`), not to arbitrary reals; an arbitrary real `a'` with `eb`-style
slack would break the eta-free `+` rule through no fault of the rule (a real `1.5·2^-24` rounds
with error `2^-25 = eta`, which the rule deliberately omits for format operands). The other ops'
rules include the absolute part, so they are safe either way; I kept every perturbation a format
value for honesty.

**What was tricky.** Drawing operands per op domain (`log`/`sqrt` positive, `exp` below the
overflow threshold, `/` divisor in [0.5, 100] so `eb < |b|` and `y` stays finite) so the "no claim"
paths are hit only where the bound genuinely makes no claim; and asserting `Number.isFinite(r)`
before the inequality, so an overflow-to-Infinity of the format evaluation never reads as a bound
violation.

**What warrants a second pair of eyes.** The strictness of `|r − y| ≤ e` with no slack: the bound
is itself computed in binary64, so the computed `e` can undercut the exact bound by ~a few
2^-53-relative ulps; a failure needs `|r − y|` within that of `e`, probability ~2^-40 per draw
under seeded uniform draws. If this ever fails, add a documented one-ulp slack
(`e * (1 + 2^-40)`) and say why — the same reason Tix widens `U`.

**Code review instructions.** Check the binary16 constants against IEEE 754 (`u = 2^-11`;
smallest subnormal `2^-24`, so `eta = 2^-25`; `max = 65504`), and that every assertion runs only
when `e < Infinity` (a bound of Infinity is "no claim", not a violated claim).

## Step 4 — the timing (decision 4C-3) and the machine-load detour

**Summary.** Measured the binding's cost. Wall timings of `tests/tensor/tolerance.test.mjs` are not
comparable in this session (the shared machine's load rose from ~1 to 15 on 8 cores), so I built an
interleaved A/B probe (`scripts/02-timing-ab.mjs`): the old bodies (copied verbatim from 8bf72fc)
against the new binding (`dist/tensor/error-bound.js`), same draws, one process. Result: ~110 ns
per bound call before, ~145 ns after — the delegation level costs ~35 ns, a ~1.25-1.3x factor on
the bound calls themselves, with bit-identical results on every draw.

**What I did.** First timed `tests/tensor/tolerance.test.mjs` after the change: `duration_ms`
10588, 10707, 11417 — against 2198, 2188 before. Checked `uptime` before believing it: load
average 15.10 on 8 cores, seven node `MainThread`s at ~80-98% CPU: other agents. The baselines
script's own informational line told the same story (its `timing:` line is informational, never
compared — `02-baselines.mjs:12`): `0.562 -> 0.864` before my change, `0.562 -> 3.274` at the last
run, while the check itself printed `no differences` throughout. So I wrote the A/B probe: 12
batches × 200k workload draws per arm, arm order alternated per batch, each draw running all five
functions; both arms' results are collected and must agree bit for bit (`agree: true`).

**Why.** Decision 4C-3 asks for a timing because the binding adds a call level to a per-element
path; a 5x wall regression claim would have been machine load, not the change, and I did not want
to report one as the other.

**What worked.** Three consecutive runs of the final probe: old 123.0/108.6/130.1 ns per call, new
151.2/145.5/167.1 — a stable ratio of 1.23-1.34, and `agree: true` each time (a free re-check that
the binding is a faithful delegate, beyond the test file's `Object.is` suite).

**What didn't work.** Three failures on the way, all probe bugs, worth recording:
1. `ERR_MODULE_NOT_FOUND: …/ttmp/2026/11/28/dist/tensor/error-bound.js` — the import was
   `'../../dist/…'`, but the ticket's `scripts/` is six levels below the root; fixed to
   `'../../../../../../dist/tensor/error-bound.js'`.
2. `TypeError: arm.constant is not a function` — the arm objects keyed `constantBound`, the
   harness called `arm.constant`; renamed the call.
3. The first design had each arm draw its own random operands, so `agree` came back `false` —
   different inputs, not different outputs. Fixed by drawing one workload array per batch and
   running both arms over it. A fourth defect was subtler: with the old arm always first in each
   batch, the new arm measured *faster* (87 vs 172 ns/call, 11 of 12 batches) — the first arm
   absorbed the scheduler's noise. Alternating the arm order per batch exposed the true,
   consistent 1.25-1.3x.

**What I learned.** Under a loaded machine, batch order is a measurement variable, and a
suspicious result in either direction (5x slower, 2x faster) deserves a design check before a
conclusion. The delegation cost is real but small in context: ~35 ns per bound call, a handful of
calls per element, beside the reference evaluation, case generation and comparison the checking
path also pays.

**What was tricky.** Deciding what to claim. The honest statement is narrow: the bound calls
themselves got ~1.25-1.3x slower; no end-to-end number can be measured responsibly in this session
(load 15/8); the baselines, which do compare, are bit-identical.

**What warrants a second pair of eyes.** Whether ~35 ns per bound call matters for the mutant
campaigns (`tolerance.test.mjs` runs many evaluations). If it ever does, the fix is the inverse
binding — `evaluate.ts` calling the library directly with a module-level format object — which is
a change to `evaluate.ts`, explicitly out of this lane's scope (4C-2's file).

**Code review instructions.** `scripts/02-timing-ab.mjs`'s old bodies against
`git show 8bf72fc:src/tensor/error-bound.ts` (must be verbatim); the arm-order alternation at
`batch % 2`; and the printed `.out.txt` for the three runs.

## Step 5 — acceptance on the final state

**Summary.** Ran the common acceptance (guide 3.2) end to end on the last commit's tree:
baselines `no differences`; every suite file passes; `npm run check` clean; `node
tools/build-site.mjs` builds.

**What I did.** `npm run build` + baselines check (`no differences`); all 45 `tests/typed`
files, all 28 `tests/framework`, 6 `tests/workbench`, 11 `tests/stdlib` (including the new
`error-bound.test.mjs`, 5 tests), and all 16 non-gpu `tests/tensor` files, one file at a time
under `bash`; `npm run check` clean; `node tools/build-site.mjs` → `dist/site built … 50
projects, 17 chapters, 151 source files`.

**Why.** The brief's acceptance list, checked on the last commit.

**What worked.** Everything green; no existing test needed an edit (the binary32 values are
bit-identical, so `tolerance.test.mjs` and `fma.test.mjs` pass unedited, as the brief requires).

**What didn't work.** The first attempt to run all suites in one loop hit my own 600 s command
timeout mid-`tests/typed` (the machine is loaded); no failure, just slow. I finished the run in
chunks. No EPERM sandbox failures: nothing I ran spawns `node` from a test.

**What I learned.** Nothing new about the code; operationally, chunked suite runs with per-file
pass/fail lines are the right shape for a loaded shared machine.

**What was tricky.** Nothing.

**What warrants a second pair of eyes.** Nothing in this step; the earlier steps list their own.

**Code review instructions.** The report (`reference/02-report.md`) collects the same numbers;
its acceptance table is the thing to check against this diary.
