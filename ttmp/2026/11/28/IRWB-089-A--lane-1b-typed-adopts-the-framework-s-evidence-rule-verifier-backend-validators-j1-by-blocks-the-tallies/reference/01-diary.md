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

## Step 2: the rule verifier answers Evidence; verifyAlgebraRule is a firstDecided

The verifier's vocabulary is replaced by the framework's, and the recorded tables are read through the mapping.
Commit `b6bab6d`.

### What I did

- `verify.ts`: `MethodResult.verdict` is `Verdict`; the method bodies' `'pass' | 'fail' | 'n/a'` became
  `holds | fails | unknown` (a `sed` over the body's line range; the four `res.verdict === 'fail'` that read the
  standard library's campaign results were left alone, they are `stdlib/term/verify.ts`'s vocabulary).
  `RuleEvidence extends Evidence` (claim `rule:<name>`, `witness` for the counterexample). The old record became
  `RuleRecord` (`RecordedStrength`, `RecordedMethod`). `done()` keeps today's classification precedence, then
  `sound()` / `failed()` turn it into evidence; `fromRuleRecord` reads a record through the same two functions, so
  the mapping exists once.
- `decide.ts`: the two procedures answer `holds`/`unknown`; `verifyAlgebraRule` is `firstDecided(claim,
  verifier-when-proved, symbolic-polynomial, shift-amount-congruence, verifier)`, the verifier run once.
- `listing.ts`, `evidence.ts`, `evidence-algebra.ts`, `evidence-identities.ts`: the type import only
  (`RuleEvidence` → `RuleRecord`, `Strength` → `RecordedStrength`), because tsc refused the literal records as the
  new `RuleEvidence`.
- Tests: updated the assertions on the verifier's *output* vocabulary in `rules.test.mjs` (the re-run test now
  compares verdict, strength, method and premises with `fromRuleRecord` of the record, which is stronger than the
  old strength comparison; the unsound tests read `witness` and `fails`; the f32 test `holds`/`fails`),
  `eqsat.test.mjs` (re-run test against the mapped record; the decision-procedure tests `holds`/`unknown`/`fails`,
  `proved`), `guards.test.mjs` (the identities test's re-run line `holds`; the division test `fails`, `witness`).
  The record assertions (`e.fingerprint`, `e.version`, `e.verdict === 'sound'`, `e.strength === 'proof'` on the
  tables) are untouched.

### Why

The records are format v1 and are not regenerated, so they keep their type; everything the verifier computes now is
evidence. One mapping function for both directions of reading keeps the stored and the computed answers comparable,
which the updated re-run tests check on all 67 + 40 rules.

### What worked

`rules`, `eqsat`, `guards`: 12 + 24 pass after the test updates. The re-run tests pass with the stronger comparison
(method and premises), which confirms the mapping reproduces what the verifier computes now, rule by rule.

### What didn't work

`npx tsc` after the type change:

```
src/typed/rules/evidence-identities.ts(14,5): error TS2322: Type '"sound"' is not assignable to type 'Verdict'.
src/typed/rules/listing.ts(12,51): error TS2305: Module '"./verify.js"' has no exported member 'Strength'.
```

Fixed by the record type rename in those four files (type imports only).

The first eqsat run still failed at two lines I had missed (`:81` an `'n/a'` of `shiftAmountMethod`, `:182` a
planted rule's `'unsound'`); fixed.

### What I learned

The guards test named as a fingerprint test also re-runs the verifier; its one re-run line had to change.

### What was tricky

`verifyAlgebraRule` as `firstDecided`: a plain `firstDecided(verifier, poly, shift)` would stop at the verifier's
sampled `holds`, and `firstDecided(poly, shift, verifier)` would skip the verifier's structural check (a dropped
impure variable is a polynomial identity). The verifier appears twice: first only when its decision is proved, last
as itself.

### What warrants a second pair of eyes

The 5 algebra rules whose re-run no longer lists `symbolic-polynomial` (the verifier proved them first); the eqsat
re-run test now expects exactly that.

### Code review instructions

`git show b6bab6d -- src/typed/rules/verify.ts src/typed/rules/decide.ts`; then the three test diffs.

## Step 3: the validators answer proved evidence; J1 by blocks, one implementation

Commit `173c755`.

### What I did

- `equationsEvidence` and `encodingEvidence` (new) answer `Evidence`, proved either way, with
  `EQUATIONS_PREMISES` / `DECODES_PREMISES`, the first problem as witness and today's record as `detail`;
  `checkEquations` / `checkEncoding` are `toCheckResult` of them, so the obligations' `evidence` is byte for byte
  today's, plus `verdict`. The early refusals are now `fails/proved` with their reason (before: no record, read by the
  runner as `fails/sampled`).
- `symbolicSelection` moved from `chain.ts` to `steps.ts` as a `Check<SelectionContext>` (`{ before, candidate,
  facts }`), with per-run state in closures instead of `WeakMap`s keyed by the application. `checkSelectionSymbolic`
  is its `toCheckResult`; its `detail` is today's record (method from the strength). `chain.ts` re-exports it and
  adapts an `Application` to the context (`onApplication`).
- `machAgrees` (new, private): `rv32.mach-agrees`'s differential on one function or all, its failure located.
  The sampled part of J1 and `firstDisagreement` both use it: the third hand loop over cases is gone.
- Probe 03 (`scripts/03-j1-old-and-new.mjs`): the base build's and the lane's `checkSelectionSymbolic` on the same
  selected code, all 50 projects at r0 and after O2.

### Why

Two implementations of one check (the runner's and the spike's) and three copies of the case loop. The `WeakMap`
`selectedWith` stays: `EnsuresContext` has no `facts` (`transformation.ts:108-114`).

### What worked

Probe 03: `same 100, different 0`; 6 programs use the sampled fallback (lz-roundtrip, regex-nfa, sha-chacha, at r0
and O2); total time 768 ms (base) and 849 ms (lane). `backend-chain` 5, `select-symbolic` 8, `backend-steps` 11,
`lowering` 5 pass, unchanged.

### What didn't work

- tsc refused the spike's cast in `chain.ts`: `Conversion of type 'Check<SelectionContext>' to type
  'Check<Application<any, any>>' may be a mistake`. I replaced the cast with an explicit adapter.
- Probe 03's first run skipped every program: `noVendor: typedWasm is not loaded`. The base build's copy has its own
  vendor slot; the probe now hands it the scripts `installVendor` loaded (`setVendor` of the base's `vendor.js`).

### What I learned

The runner's strength for a function obligation comes only from the record's `method` string, and premises are
dropped (`fromCheckResult`); probe 02 after the change still shows `premises: 0` at the runner, as predicted.

### What was tricky

Keeping `problems` as today's: the failing blocks' witnesses, proved first, each once (a function's sampled witness
is shared by its open blocks).

### What warrants a second pair of eyes

The two deliberate differences of the design note (3), neither reached by the corpus: an all-limited fallback is now
`unknown`, and a proved difference plus a sampled one report both problems.

### Code review instructions

`git show 173c755 -- src/typed/backend/steps.ts src/typed/backend/chain.ts`; `scripts/03-j1-old-and-new.out.txt`.

## Step 4: the tallies

Commit `ab44a2b`.

### What I did

- `Program.check`: one `runDifferential` per function (the old rules: step limit inconclusive, else `agrees`); the
  row's numbers from the tally's `counts` and `status`; `bothTrap` and the counterexamples' outcomes from the runs
  the differential made (kept by the spec's `run`); the result gains `evidence`, `all('typed.check', ...)`.
  `apply`'s `check` string reads the gate's `counts`.
- `compareOn`: each case decided by the differential's `decideCase` on a spec with the gate's rules; the loop stays
  for `stopAtWitness` and divergence; the result is `Comparison extends Evidence` with `counts`, the old fields kept.
- Probe 04 (`scripts/04-tallies-old-and-new.mjs`): both builds, `p.check` on all 50 projects after O2, and on 59
  mutants of five projects `p.check` and three `compareOn` variants (all cases, stop at witness, rerun).

### Why

The brief's item 4. `compareOn` cannot be a `runDifferential`: no early stop, no two-sided observation.

### What worked

Probe 04: part 1 `same 50, different 0` (570 ms base, 636 ms lane); part 2 `same 236, different 0`, the mutants
47 disagreeing, 1 diverging, 11 agreeing. `program`, `dfe`, `strategies`, `project-meta`, `mutate` pass.

### What didn't work

A rename slip (`const all_` left in place while the uses said `entries`): `error TS2304: Cannot find name
'entries'`, and four test files failed on the stale build until it was fixed.

### What I learned

`runDifferential` does not validate `count` (only `differential()` does), so a function with no generated case
gives an `inconclusive` tally, as the old row did.

### What was tricky

`bothTrap` is not a differential count; it is computed from the outcomes the spec's `run` kept, with the same
`agrees`.

### What warrants a second pair of eyes

`compareOn`'s counting loop remains domain machinery beside the differential's `tally` (reported).

### Code review instructions

`git show ab44a2b`; `scripts/04-tallies-old-and-new.out.txt`.

## Step 5: the lane's tests, and acceptance

Commit `82144a6` (tests), then this diary and the report.

### What I did

- `tests/typed/c1-typed-evidence.test.mjs`, 10 tests: the mapping on real records and over the three tables (110
  records by deciding method); the verifier's proof, width premise, fold, sample and counterexample;
  `verifyAlgebraRule`'s parts; the validators (pass, two planted faults, an early refusal, the runner's records);
  J1's proof, sampled pass, counterexample (a plant, blamed on its instruction) and inconclusive case (limits of 1
  step); `Program.check` agreeing, disagreeing (a mutant) and inconclusive (an engine that never finishes);
  `compareOn` agreeing, diverging and disagreeing with `stopAtWitness`.
- Acceptance runs: build, baselines, the suites one file at a time under bash, tsc, Prettier on the changed files.

### What didn't work

- The table-distribution test first ended with `...by` inside the expected object, which made it trivially true; I
  computed the real distribution and pinned it.
- The divergence site was not found by `s.text`; `mutate.test.mjs` finds it by `showStmt` with the liveness view,
  which I copied (`Error [TxError]: [unsupported] mutant needs params.site` before).

### What worked

Baselines: `no differences` (`scripts/00-baselines-final.txt`). `npm run check` clean. `npm run format:check`
warns on six files this lane did not touch (`framework/core/data.ts`, `framework/ir/store.ts`,
`typed/candela-render.ts`, `typed/evaluate.ts`, `typed/ir.ts`, `typed/model.ts`); every changed file is clean.
Counts (probe 01): lines 42,506 → 42,798; exported names of `src/framework` 459 → 459.

### Code review instructions

Run `node --test tests/typed/c1-typed-evidence.test.mjs` after `npm run build`; read the report.

## Step 6: the suites, and the report

### What I did

Ran every suite one file at a time under bash (`scripts/05-suites.out.txt`, about 25 minutes on a machine shared
with other agents' runs): typed 260 pass, framework 239, workbench 31, stdlib 93, tensor (no GPU files) 95, labs 67;
0 fail anywhere. Filled in the report (`reference/02-report.md`).

### What warrants a second pair of eyes

The report's section 5 (three framework gaps) and section 7 (where the brief cannot hold literally).

### Code review instructions

Read `reference/02-report.md`; the probes' `.out.txt` files hold every number it quotes.
