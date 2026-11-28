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

