---
Title: 'Diary: lane 1B, Typed adopts the framework''s evidence'
Ticket: IRWB-089-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of IRWB-089-A (IRWB-083 lane 1B): reading, the design note, each change, the measurements and the acceptance runs."
LastUpdated: 2026-11-28T20:30:00.000000000-05:00
WhatFor: "Reviewing how lane 1B was done, what failed and why each decision was taken."
WhenToUse: "When reviewing the IRWB-089-A diff or continuing the lane."
---

# Diary: lane 1B, Typed adopts the framework's evidence

## Step 1: reading, the measurements before, and the design note

I read the brief, the IRWB-083 intern guide (sections 1-4, 8 and 9), the IRWB-079 design's sections 4.3 and 7.2
(D2), the 1A report, and the code the lane owns. Before writing the design note I recorded the base: the baselines
check, the counts, and what every Typed check reports through the runner today.

### Prompt Context

The task, quoted once (from `ttmp/2026/11/27/IRWB-039--*/various/prompts/c1w2-1b/claude/IRWB-089-A.md`):

> ## Your task: lane 1B, Typed adopts evidence (guide section 8.1; design 7.2)
> Typed has its own vocabularies for verdicts and strengths. This lane replaces them with the framework's `Evidence`,
> so that every Typed check says what it established and how strongly. Behaviour, images and every published
> revision stay unchanged.
>
> 1. **The rule verifier** (`typed/rules/verify.ts`): `MethodResult`'s verdicts `'pass' | 'fail' | 'n/a'` (`:59`)
>    become `Verdict`. Its five-valued `Strength` (`:74`) maps onto the three strengths (D2):
>    `reduced-width+argument` is `proved` with the width argument as a **premise**. State the whole mapping in your
>    design note. `verifyAlgebraRule` (`decide.ts`) is a hand-written `firstDecided`: make it one. **The recorded
>    evidence tables** (`typed/rules/evidence.json`, `evidence-algebra.json`) are **not regenerated** (the verifier
>    takes over an hour). Read old records through the mapping, and keep the fingerprint tests passing unchanged.
> 2. **The backend's validators** report `proved`: `rv32.equations` and `rv32.decodes` (`typed/backend/steps.ts`),
>    as function obligations whose evidence says so.
> 3. **J1's sampled fallback** repeats `firstDisagreement`'s loop (`steps.ts`, about `:1016`). Replace it with
>    `byParts(firstDecided(symbolic, sampled))` over blocks, as the spike's `symbolicSelection` does
>    (`typed/backend/chain.ts`). If the runner's `Application.facts` reach the check, drop the `selectedWith`
>    `WeakMap` (`steps.ts`, about `:684`). If they do not, say why.
> 4. **The tallies:** `Program.check` (`typed/program.ts`) and `mutate.ts`'s `compareOn` use the differential's
>    evidence and its `counts` instead of their own counts.
> 5. **Report:** each vocabulary you removed (name, file, its replacement); line and export counts before and after.
>
> Acceptance: tests for each Typed check's verdict and strength (a proof, a sampled pass, a counterexample, an
> inconclusive case); the strength mapping; the rule-record fingerprint tests unchanged; the design note; the
> baselines check prints `no differences`; the typed, framework, workbench, stdlib and tensor (non-GPU) suites pass;
> `npm run check` is clean.

### What I did

- Created the ticket with `docmgr ticket create --ticket IRWB-089-A ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.
- Ran the baselines on the base build: `no differences` (`scripts/00-baselines-base.txt`, 82 s).
- Wrote probe 01 (`scripts/01-counts.mjs`): 42,506 lines in framework + typed + tensor, 459 exported names in
  `src/framework` (`01-counts.before.txt`).
- Wrote probe 02 (`scripts/02-what-typed-checks-report.mjs`): the evidence each Typed check reaches the runner with.
  Output `02-what-typed-checks-report.before.txt`. The validators already come out `proved` (their record's method
  is `exact` / `exhaustive`), with no premises; J1 is `proved` or `sampled` by its `method` string; the rule
  verifier answers `sound`/`proof`, `reduced-width+argument`, `by-construction`.
- Analysed the two JSON tables (67 and 40 records; every record sound; 8 `n/a` and 89 `n/a` method results; in the
  algebra table 5 rules have a `symbolic-polynomial` pass beside a verifier proof).
- Wrote the design note `design-doc/01-design-note.md`.

### Why

The brief asks for the design note first and for the mapping stated whole; the before-measurements are what the
after-measurements are compared with.

### What worked

The baseline and both probes ran on the base build as is.

### What didn't work

Probe 02's first version applied `lvn` to `blend`, which changes nothing there, so `apply`'s `check` string was
`undefined`; I switched it to `fold` (`"40/40"`).

### What I learned

- The runner's `fromCheckResult` takes a function obligation's strength from its record's `method` string and always
  sets `premises: []`. So premises a domain states never reach `ObligationEvidence.check`. A framework gap.
- `EnsuresContext` has no `facts`; the runner builds `app.facts` but does not hand it to an `EnsuresCheck`. So the
  `selectedWith` `WeakMap` cannot go in this lane.
- `compareOn` stops at the first witness and reports divergence; the differential can do neither.
- `tests/typed/guards.test.mjs`'s identities test, a fingerprint test, also re-runs `verifyRule` and asserts
  `verdict === 'sound'`; that one line asserts the verifier's vocabulary, which this lane changes.

### What was tricky

The tension between "the verifier's vocabulary is replaced" and "the fingerprint tests unchanged": the records stay
format v1 (renamed `RuleRecord`), the verifier answers `Evidence`, and the record assertions are left alone while
the re-run assertions are updated.

### What warrants a second pair of eyes

- The `by-construction` row of the mapping (`proved` under a premise, relative to the evaluator).
- `verifyAlgebraRule` no longer runs the two decision procedures when the verifier proved: 5 re-run records list
  fewer methods.

### Code review instructions

Read `design-doc/01-design-note.md`; the probes' `.before.txt` files are the base's numbers.
