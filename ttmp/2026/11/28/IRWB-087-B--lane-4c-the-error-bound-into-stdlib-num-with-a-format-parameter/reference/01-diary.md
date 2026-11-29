---
Title: '01-diary'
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
RelatedFiles: []
ExternalSources: []
Summary: "Chronological implementation diary of lane 4C (IRWB-087-B): reading the guide, the design note, the move of the error bound into src/stdlib/num with a FloatFormat parameter, the binary32 binding in src/tensor, the second-format (binary16) tests, and the acceptance runs."
LastUpdated: 2026-11-28T18:32:00-05:00
WhatFor: "Following what lane 4C did and why, in the order it happened, including the failures."
WhenToUse: "Before reviewing IRWB-087-B's diff; when resuming this lane; when a later lane needs the error bound's format parameter and asks how it was chosen."
---

# Diary — lane 4C, the error bound into `stdlib/num`

One step per significant action. Each step: summary, Prompt Context (step 1 only), What I did, Why, What worked,
What didn't work, What I learned, What was tricky, What warrants a second pair of eyes, Code review instructions.

## Step 1 — reading the brief, the guide and the code (2026-11-28, ~18:20)

**Summary.** Read the lane brief, the IRWB-083 intern guide (sections 1-3 and 7.1), the current
`src/tensor/error-bound.ts` in full, its two callers and its two test files, and the `stdlib` barrel and layout
rules. Created the ticket and wrote the design note.

**Prompt Context (the task, quoted once).**

> ## Your task: lane 4C, the error bound into `stdlib/num` (guide section 7.1; decision D4)
> `src/tensor/error-bound.ts` is a running rounding-error bound (Higham) for binary32. It is standard theory, and
> round 7's tensor cores will need it for another format.
>
> 1. **Move it** to `src/stdlib/num/error-bound.ts` with a **format parameter** `{ u, eta, max, round }` (guide
>    finding 11):
>    - `round` is the format's rounding function, which today is `Math.fround` in `constantBound`.
>    - Today's `U` is widened by 2^-26, so it is not binary32's unit roundoff. Keep the widening as part of the
>      binary32 format value, and say why in a comment.
>    - Include T11's `fmaBound` and `fusedSumBound`.
> 2. **The Tix side:** the tree walk stays in `tensor/evaluate.ts`. `tensor/error-bound.ts` becomes the binary32
>    instance and re-exports the same names, so `evaluate.ts` and `contract.ts` are unchanged.
> 3. **Test the format parameter** with a second format, for example binary16 or bfloat16's `u` and `max`: bounds
>    must be valid upper bounds on random evaluations, checked against higher precision.
>
> Acceptance: the library tests including a second format; the Tix suites unchanged; the baselines print
> `no differences`; `npm run check` clean; `node tools/build-site.mjs` builds; no `*-gpu.test.mjs` and no
> `tools/cuda-remote.mjs`; probes in the ticket's numbered `scripts/`; commits prefixed `IRWB-087-B:`; no
> `git stash`; `src/stdlib/index.ts` touched only in the `num` block.

**What I did.**

1. Listed `ttmp/2026/11/28/` and read the guide (652 lines) in full, then `src/tensor/error-bound.ts` (115 lines),
   `src/tensor/evaluate.ts` (lines 1-200), `tests/tensor/tolerance.test.mjs:1-60`, `tests/tensor/fma.test.mjs:1-40`
   and the grep of every use of `U`, `ETA`, `sumBound`, `fusedSumBound`, `fmaBound`, `constantBound`, `opBound`.
2. `grep -rn "error-bound" src/ tests/ tools/` — six hits: `tensor/evaluate.ts:4` (the import),
   `tensor/evaluate.ts:35`, `:190` and `tensor/split-k.ts:8`, `tensor/contract.ts:27` (comments), and the two test
   files' imports. So the module's real callers are `evaluate.ts` and the two test files.
3. `ls src/stdlib/num/` — `binary32.ts`, `fma.ts`, `minmax.ts` exist; no `error-bound.ts`.
   `grep -n num src/stdlib/index.ts` — the `num` block is lines 23 and 43-47.
4. Probed the runtime feature the second format needs:
   `node -e "console.log(typeof Float16Array); ..."` printed `function`, `new Float16Array([1/3])[0]` =
   `0.333251953125`, `new Float16Array([65520])[0]` = `Infinity`, `new Float16Array([65519.99])[0]` = `65504`,
   `new Float16Array([2**-25])[0]` = `0`, `new Float16Array([2**-24])[0]` = `5.96e-8`.
5. `docmgr ticket create-ticket --ticket IRWB-087-B ...`, then `docmgr doc add` for the design note and this
   diary.

**Why.** The lane's only real design freedom is where the format enters and which of the two `U` values the
library holds; both are answered by reading the exact numbers and the comment that produced them. The
`Float16Array` probe decides whether the second format can be a real IEEE format with a one-line `round`, or has
to be hand-rolled.

**What worked.** Everything above ran first time. `grep` answered the caller question in one command; the guide's
section 7.1 already contained the file lists and the two corrections (a `round` field, and `U` not being
binary32's).

**What didn't work.** Nothing yet. Two things to watch: the barrel is shared
(`src/stdlib/index.ts:23`, `:43-47` are the `num` block) so only those lines may change there, and the guide's
acceptance list says `tests/stdlib/layering.test.mjs` must still pass, which forbids the new module importing
`src/tensor/model.js` for `Op`.

**What I learned.** The format enters the code in exactly four places (`u`, `eta`, `max` and `Math.fround` in
`constantBound`), so the move is mechanical; the interesting part is that `U` is *not* binary32's unit roundoff,
which means the library's `BINARY32` and the tensor binding's format differ in one field on purpose.

**What was tricky.** The brief says "keep the widening as part of the binary32 format value" while the guide
(finding 12) says the library's `BINARY32` holds the plain `2^-24` and Tix passes its widened value. I followed
the guide — the widening is a property of the checking setup (binary64 reference, one-ulp transcendentals), not
of binary32 — and made the tension explicit in the design note's §4C-C and in this diary's report. If the
coordinator meant the literal reading (library `BINARY32.u` widened), that is a one-line change plus a comment.

**What warrants a second pair of eyes.** The two-`U` decision (design note §4C-C, §9 item 1), and the choice to
keep `tensor/error-bound.ts` as a binding rather than threading a format through `evaluate.ts` (§4C-D): the
second is cleaner long-term but owns a file this lane is forbidden to edit.

**Code review instructions.** Read `design-doc/01-design-note-the-error-bound-into-stdlib-num.md` §3-§5 and
`src/tensor/error-bound.ts` (today's code) side by side; check that the note's §3 signature is what the code
does, and that §5 says which format value each test uses.


## Step 2 — the library module, the binding, the barrel line (2026-11-28, ~18:45)

**Summary.** Wrote `src/stdlib/num/error-bound.ts` (the rules, with `FloatFormat` as the first argument),
rewrote `src/tensor/error-bound.ts` as the binary32 instance that keeps the ten names its callers import, and
added one comment line plus two export lines to the `num` block of `src/stdlib/index.ts`.

**What I did.**

1. The new module: `FloatFormat { u, eta, max, round }`, `BINARY32 = { u: 2**-24, eta: 2**-150,
   max: (2 - 2**-23) * 2**127, round: Math.fround }`, `BoundOp` (the eleven operator names, without `fma`), and
   the six functions with `format` first. Rule bodies are today's expression for expression; `U`, `ETA`, `FLT_MAX`
   became `format.u`, `format.eta`, `format.max`, `Math.fround` became `format.round`.
2. `src/tensor/error-bound.ts`: keeps `U`, `ETA`, `FLT_MAX` (the widened `U` with the comment that says why),
   builds `const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: BINARY32.round }`, and each of the
   five functions is one call into the library.
3. `src/stdlib/index.ts`: `num/` line in the "What exists now" comment, and two export lines after `fmaF32`.
4. `npm run build`, `npm run check`, `npx prettier --check` on the three files.

**Why.** The library may not import a domain type (`tests/stdlib/layering.test.mjs`), so `Op` stays in
`src/tensor/model.ts` and the library declares `BoundOp`; the two unions are the same eleven string literals, so
`Exclude<Op, 'fma'>` is assignable to `BoundOp` and the binding needs no cast — which the build confirmed.

**What worked.** `npm run build` and `npm run check` were clean first time, so the unions do line up. The two
existing test files (`tests/tensor/tolerance.test.mjs`, `fma.test.mjs`) and `tests/stdlib/layering.test.mjs`,
`num.test.mjs` pass without an edit (9 tests, then 16).

**What didn't work.** Prettier rejected two files; the two candidate lines of `/` and `fusedSumBound` were
wrapped by hand where the formatter wants them on one line. `npx prettier --write src/stdlib/num/error-bound.ts
src/stdlib/index.ts` fixed it, and the diff to the barrel stayed at four lines (one comment, two exports).

**What I learned.** The format's four members map exactly onto the four places the old code named a constant, so
the move is mechanical, and the only judgement call left is which of the two `U` values the library holds.

**What was tricky.** The brief and the guide pull in different directions on where the widening lives (§4C-C of the
design note). I put it in the tensor binding's `CHECKING` and left `BINARY32.u` at `2^-24`; both files say so in
comments, and the test asserts `TIX_U === BINARY32.u * (1 + 2 ** -26)` so the two cannot drift.

**What warrants a second pair of eyes.** The binding is a second name for every rule. `grep -n 'export function'
src/tensor/error-bound.ts` lists the five wrappers; check that each keeps today's parameter order, since
`evaluate.ts` passes positionally.

**Code review instructions.** `git diff a8209da HEAD -- src/tensor/error-bound.ts` should show every exported name
surviving with the same signature and the five bodies reduced to one call; `git diff a8209da HEAD --
src/stdlib/index.ts` should show only `num` lines.

## Step 3 — the binary16 test, and what it caught in my own test (2026-11-28, ~19:10)

**Summary.** Wrote `tests/stdlib/error-bound.test.mjs`: eight tests — the format values, the closed forms under both
formats, the binding's bit-identity with the old functions on generated operands, the validity of every rule under
binary16 and under binary32 against binary64, `constantBound`'s validity, the two summation rules in a range where
binary64 is exact, and the subnormal case that only `eta` can cover. Getting them green took six fixes, four of
them mistakes in the test rather than the library.

**What I did (and what failed, in order).**

1. First run: `✖ every rule is a valid upper bound in binary16 … AssertionError: exp(-219 +-274.6736875909846, 190
   +-Infinity): |0 - 379.42518076888484| = 379.42518076888484 > 2.9802322387695312e-8`. The bound was `eta`
   because the rule takes `y`, the operation's value on the reference operands, and I had passed the *format-rounded*
   value: `exp(-219)` underflows to 0 in binary16, so `y * expm1(ea)` was 0 instead of `exp(-219)·(e^274 − 1)`.
   **Fix:** pass `y = PURE[op](a, b)` (the binary64 value) and compute `v = f.round(y)` separately. This is the
   rule's own contract ("whose value on the reference operands is `y`"); `evaluate.ts` passes the f32-rounded value
   instead, which is within `u` of it and differs only when `ea` is enormous and the result underflows — noted in
   the report as a pre-existing corner, not something this lane may change.
2. `assert.equal(opBound(BINARY16, '*', 1, 0.5, 2, 0.25, 2), … u * (2 + 2.375) …)`: I had added the propagated
   error wrongly (`p = 0.25 + 1 + 0.125 = 1.375`, so `|y| + p = 3.375`). Fixed the expectation to
   `u * (2 + 1.375)`.
3. `… min(1 +-0.25, 2 +-0.5): actual 0.5, expected 0.25`: the rule is `max(ea, eb)`, and 0.5 is right. Fixed the
   expectation.
4. `sumBound(BINARY16, 2, 4e4, 0): actual 19.54, expected Infinity`: `(1 + γ(1))·4e4 = 40019 < 65504`, so it is not
   an overflow at all. Replaced with magnitudes `7e4` (`70034 > 65504`), and the same for `fusedSumBound`.
5. `sumBound(BINARY16, 3, 6, 0) > sumBound(BINARY32, 3, 6, 0) * 1e12` was false: the binary32 bound times 1e12 is
   7.2e5. Replaced with the meaningful statement, that the ratio of the two is above 8191 (the ratio of the `u`).
6. The binding test compared `fmaBound(CHECKING, …, num())` with `tixFmaBound(…, num())` — two different random `y`
   values, so the doubles differed by 1e-9 relative. **Fix:** draw `fy` once.

**Why.** The guide's acceptance asks for the library under Tix's format to return the old functions' doubles
(`Object.is`) and for `BINARY32` to differ from that format only in `u`; the brief asks for the second format's
bounds to be valid upper bounds against higher precision. Both are testable, so both are tests rather than
arguments.

**What worked.** After the six fixes, all eight tests pass in ~0.6 s, and the validity test is not vacuous:
probe 01 reports 17617 of 22000 generated binary16 cases and 16693 of 22000 binary32 cases decided (finite bound),
with 0 violations.

**What I learned.** The rules' `y` argument is the reference value, not the format's result; a test that passes the
rounded value silently weakens the *propagation* term whenever the result underflows. That distinction is worth a
sentence in the library's header, which I added ("the exact result `y`").

**What was tricky.** Which comparisons are meaningful for an exact operator: `max`, `min` and `neg` do not round
their result (their operands are format values), so the perturbation must be on the *true* value side, not on the
format's operand — otherwise the test demands a bound the model does not claim. The unified shape used is: the
format computes `v = round(op(a, b))`, the truth is `op(a + da, b + db)`, and the bound must cover `|v − truth|`.

**What warrants a second pair of eyes.** The "higher precision is binary64, and its 2^-53 is 42 bits below
binary16's smallest claim" argument in the test's header (also design note §5): it licenses a strict `<=` with no
tolerance factor, and it is the only thing standing between "the bound is valid" and "the bound is valid up to
double rounding".

**Code review instructions.** Run `node --test tests/stdlib/error-bound.test.mjs`; then read the two validity tests
side by side with `src/stdlib/num/error-bound.ts`'s `opBound`, checking that each case's `y` is the reference value.

## Step 4 — probe 01: which check catches which mutant (2026-11-28, ~19:25)

**Summary.** Wrote `scripts/01-error-bound-mutants.mjs`, which runs the same validity check under four mutant
formats (one field each) and reports which static pin of the test changes under each. It showed a hole: a
too-large `max` is invisible to the validity check, so I added the overflow pins.

**What I did.** For binary16, mutated `u` (to 2^-24), `eta` (to 2^-150, and to 0), `max` (to binary32's) and
`round` (to `Math.fround`), and ran 22000 generated cases per mutant plus the twelve pins.

**Why.** A validity test that cannot fail proves nothing; this is the measurement that says it can, and it says
which of the four format fields the random check sees.

**What worked.** The output (`scripts/01-error-bound-mutants.out.txt`):

```text
binary16 (u 2^-11, eta 2^-25, max 65504): 17617 of 22000 cases decided, 0 violate the bound
binary32 (u 2^-24, eta 2^-150, max (2-2^-23)2^127): 16693 of 22000 cases decided, 0 violate the bound
u of binary32 (2^-24, too small): 158 violate the bound
eta of binary32 (2^-150, "no absolute term"): 3 violate the bound
eta 0 (drops the subnormal rounding): 5 violate the bound
max of binary32 (2^127: no binary16 overflow): 0 violate the bound
round of binary32 (Math.fround: wrong precision): 0 violate the bound
which check catches which mutant:
  u of binary32: +(1, 2) = 3: u * 3; sumBound(3, 6, 0) = gamma(2) * 6; fusedSumBound(3, 6, 0)
  eta of binary32: *(2^-10, 2^-15) = 0: at least eta; fusedSumBound(3, 6, 0)
  eta 0: *(2^-10, 2^-15) = 0: at least eta; fusedSumBound(3, 6, 0)
  max of binary32: the six "no claim" pins
  round of binary32: constantBound(0.1) = the rounding error
```

**What didn't work.** The first version of the pins table closed over `BINARY16` instead of taking the format as an
argument, so every mutant looked clean (`NO PIN BREAKS` five times). Fixed by making each pin a function of the
format and comparing its value with the value under the correct format.

**What I learned.** The random validity check sees `u` and `eta` (and would see a `round` that is off by more than
the bound), but not `max`: a too-large `max` only turns "no claim" into a finite claim, and the validity test skips
cases whose truth is not finite. So the overflow pins carry `max`, and they are cheap. That is why the test now has
`*(300, 300)`, `/(1e5, 1e-5)`, `exp(12)` and `constantBound(1e9)` overflow pins per format.

**What was tricky.** "eta 0" and "eta 2^-150" both fail on the same case (a product that underflows to 0), which is
the case the design note's §9 item 4 predicted; three to five cases out of 22000 is a low but nonzero rate, so the
`eta` term is covered by the random check only barely — the static pin is the reliable one.

**What warrants a second pair of eyes.** Whether the test should also assert "no claim whenever the format's result
overflows" for the rounded operators: I argued it in the design note but did not add it, because `neg`, `max` and
`min` never round and so never overflow — the pins cover the `max` field without that subtlety.

**Code review instructions.** `node ttmp/.../scripts/01-error-bound-mutants.mjs` and check that each of the five
mutants is named by at least one line of `which check catches which mutant`, or flagged by the random check above
(`u`, `eta`).

## Step 5 — probes 02 and 03: what the binding costs (2026-11-28, ~19:40)

**Summary.** Measured the extra call level two ways: per bound call in a tight loop, and end to end through
`evaluateBounded` on the tensor corpus, against a rebuild of the pre-move file. The per-call cost is real but tiny
(~13–24 ns); the end-to-end cost is inside the machine's noise.

**What I did.**

1. `scripts/02-binding-cost.mjs`: 10^7 calls of three variants — the pre-move `opBound` body (copied from
   `git show a8209da:src/tensor/error-bound.ts`, for `+` and `*`), the binding, and the library with the format as
   an argument — over operands read from a table.
2. `scripts/03-bounded-eval-cost.mjs`: `evaluateBounded` over the six tensor corpus programs at shape 8, four
   evaluations each, printing wall and CPU ms. Run for the binding build, then `git checkout a8209da --
   src/tensor/error-bound.ts`, `npm run build`, run again, `git checkout HEAD -- src/tensor/error-bound.ts`,
   `npm run build`, twice over.
3. `time node --test tests/tensor/tolerance.test.mjs` three times on each build as well.

**Why.** Decision 4C-3: the binding adds a call level to a per-element path, which needs a number, and the guide's
acceptance says "report a timing … before and after".

**What worked.** The per-call numbers are stable and interpretable:

```text
old body, + : 17.142 ns/call        binding, + : 35.552 ns/call      library, + : 37.273 ns/call
old body, * : 23.562 ns/call        binding, * : 47.716 ns/call      sumBound: 28.037 -> 28.436 ns
```

The library call *without* a wrapper costs what the wrapper does, so the cost is the polymorphic `format` argument
(V8 cannot constant-fold `format.u`), not the extra frame.

**What didn't work.** The first version of probe 02 built the argument list with `args(i)` and a spread per call,
which cost ~45 ns of allocation and made `+` look 1.40x and `*` 1.01x — nonsense in both directions. Fixed by
reading operands from preallocated `Float64Array`s.

The end-to-end numbers do not resolve anything: CPU time 1661/1737 ms with the binding against 1720/1725 ms with
the body in place, and the sign of the difference flips between rounds. Same for whole-file wall times of
`tests/tensor/tolerance.test.mjs` (6.7/6.9/8.7 s after against 9.4/11.6/10.9 s before). This machine is shared
with other agents, so ±20 % swing on a multi-second run is normal; the honest statement is *no measurable cost on
the real path*, backed by the per-call figure and by the observation that a corpus evaluation spends its time in
the evaluator's own loops.

**What I learned.** A wrapper is cheap when the wrapped call is already polymorphic. If a later lane wants the
format's constants folded, the shape to reach for is a per-format curried closure (`bounds(BINARY32).opBound`),
i.e. exactly the alternative decision 4C-A rejected for the *tensor* call site — worth revisiting if a hot path
ever calls the library directly.

**What was tricky.** Swapping `src/tensor/error-bound.ts` back and forth with `git checkout` to get a "before"
build. I restored it each time and rebuilt, and end-of-step `git status --short` showed only `tests/stdlib/
error-bound.test.mjs` modified (the overflow pins, committed next) — no leftover swap.

**What warrants a second pair of eyes.** Whether 13–24 ns per call matters for Tix: `evaluate` walks elements and
operators, one bound call per operator per element, so the cost is proportional to the same count the evaluator
already pays tens of ns for. If a future lane makes the tracked path the default for every check, the curried
form is the escape hatch.

**Code review instructions.** `node ttmp/.../scripts/02-binding-cost.mjs` on this build; the three `old body`
numbers come from a copy of the pre-move code inside the script, which is labelled as such.

## Step 6 — the acceptance run (2026-11-28, ~19:50)

**Summary.** Ran the whole acceptance on the working tree: build, the coordinator's baselines check, all five
suites one file at a time (no `*-gpu`), `tsc`, `build-site`, `format:check`, and the framework surface count.

**What I did.**

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check
for d in framework stdlib workbench tensor typed; do for f in tests/$d/*.test.mjs; do
  case $f in *-gpu.test.mjs) continue;; esac; node --test "$f"; done; done
npm run check
npm run format:check
node tools/build-site.mjs
```

**Why.** The brief's acceptance list, all of it, on the code that will be the last commit.

**What worked.**

- Baselines: `no differences from …/various/baselines/main.json` (followed by the baseline script's own timing
  line for `inline` on `attention`, which is the script's diagnostic, not a difference).
- Suites, one file at a time, pass/fail: framework 232/0, stdlib 78/0, workbench 31/0, tensor 94/0, typed 248/0;
  plus `tests/stdlib/error-bound.test.mjs` 8/0 inside the stdlib figure. 683 passing, 0 failing.
- `npm run check`: clean. `node tools/build-site.mjs`: `dist/site built in 725 ms: app.js 3529 KiB, app.css 80 KiB,
  50 projects, 17 chapters, 151 source files, Candela on demand 1623 KiB`.
- Framework surface: 448 exported names (the `c0-laws.test.mjs` diagnostic), and 42,196 lines across
  `src/framework` + `src/typed` + `src/tensor`.

**What didn't work.** `npm run format:check` is not clean repo-wide: six files are unformatted —
`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`,
`src/typed/ir.ts`, `src/typed/model.ts`. None is a file this lane touched (the three it did touch pass), and none
is in this lane's scope, so I left them alone.

**What I learned.** The baselines' `check` prints a timing line after `no differences legal`; reading only the tail
of its output would look like a difference report, so the acceptance line to quote is the first one.

**What was tricky.** Nothing in the run itself; the Python-free shell loop for per-file pass counts was the only
fiddly part (on Node 24 `node --test` needs files, not a directory, and the `*-gpu.test.mjs` files must be skipped
by name).

**What warrants a second pair of eyes.** That no suite changed its count because of this lane: `tests/tensor/
tolerance.test.mjs` and `fma.test.mjs` are unedited and their 16 tests pass with the binding behind them.

**Code review instructions.** Re-run the five commands above; the only expected nonzero exit is `format:check`,
with exactly those six files and none of `src/stdlib/num/error-bound.ts`, `src/tensor/error-bound.ts`,
`src/stdlib/index.ts`.

## Step 7 — the report and the close-out (2026-11-28, ~20:00)

**Summary.** Wrote `reference/02-report.md` (what the two cells do, file by file, the six decisions with the
alternatives they reject, the measurements, the acceptance table, the one place where I read the brief differently,
and what is left for later), checked every document's frontmatter with `docmgr validate frontmatter`, and closed the
task list.

**Why.** The brief asks for a short design note before the code (step 1) and a report at the end; the report is
also the place a reviewer will look for the "bit-identical for binary32" evidence and for the timing decision 4C-3
asks about.

**What worked.** `docmgr validate frontmatter` accepted all four documents. The report's §6 has the two things the
brief's final message asks for: the one line I read differently, and the "left for later" list.

**What didn't work.** Nothing.

**What I learned.** The single most useful artefact for a reviewer of this lane turned out to be the mutant table:
it answers "would your test notice a wrong format?" with numbers, and it is what made me add the overflow pins.

**What was tricky.** Deciding whether to *fix* the pre-existing corner where `evaluate.ts` passes the
format-rounded `y` instead of the reference value. Fixing it changes binary32 bounds, which the brief forbids
("bounds for binary32 are bit-identical"), so it is reported, not changed.

**What warrants a second pair of eyes.** The report's §4C-C paragraph — the widening decision — since it is the one
place where this lane's choice depends on reading guide finding 12 as overriding the brief's literal phrasing.

**Code review instructions.** Read `reference/02-report.md` §3 and §4 against `design-doc/01-…` §4 and §5; they
should agree, and any drift is a doc bug to fix before merge.
