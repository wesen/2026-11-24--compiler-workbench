---
Title: 'Report: lane 1B, Typed adopts the framework''s evidence (IRWB-089-A)'
Ticket: IRWB-089-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 1B of IRWB-083: the rule verifier, the backend validators, J1's selection check, Program.check and compareOn answer the framework's Evidence. Images, revisions and every corpus CheckResult are unchanged (baselines: no differences; probes 03 and 04: 100 J1 checks, 50 program checks and 59 mutants identical to the base). Three framework gaps are reported: premises do not reach the runner's record, ensures checks are not given the facts, and the differential has no early stop."
LastUpdated: 2026-11-28T22:00:00.000000000-05:00
WhatFor: "Merging lane 1B and briefing 1D, 2B and the framework lane that follows."
WhenToUse: "When merging c1w2-1b-op/irwb-089-a, or reading Typed's evidence after phase 1."
---

# Report: lane 1B, Typed adopts the framework's evidence (IRWB-089-A)

Branch `c1w2-1b-op/irwb-089-a`, from `88c1a88` (wave 1 merged). Design note: `design-doc/01-design-note.md`;
diary: `reference/01-diary.md`; probes and their outputs: `scripts/`.

## 1. What was built

1. **The rule verifier answers `Evidence`** (`typed/rules/verify.ts`). `MethodResult.verdict` is `Verdict`
   (`n/a` is `unknown`); a rule's evidence has verdict `holds`/`fails`, strength `proved`/`sampled`, the deciding
   method, premises (the width argument; the evaluator for a fold; the bool domain of an exhaustive check), and the
   counterexample as `witness`. The recorded tables stay format v1 (`RuleRecord`) and are read by `fromRuleRecord`,
   through the same two functions the verifier's `done()` uses, so the mapping exists once:

   | Recorded | verdict | strength | method | premises |
   |---|---|---|---|---|
   | `proof` | holds | proved | first passed of symbolic-linear, bitwise-w1, symbolic-polynomial, shift-amount-congruence | — |
   | `exhaustive` | holds | proved | exhaustive-32 | its detail, if any (bool variables) |
   | `reduced-width+argument` | holds | proved | exhaustive-w8 | the width argument |
   | `by-construction` | holds | proved | by-construction | `BY_CONSTRUCTION_PREMISE` |
   | `sampled` | holds | sampled | random-32 / f32-special | — |
   | `unsound` | fails | proved | the counterexample's method, else the failed method | — |

   Over the 110 recorded rules: 40 by construction, 17 symbolic-linear, 21 bitwise-w1, 7 symbolic-polynomial, 3
   shift-amount-congruence, 6 exhaustive-32, 16 exhaustive-w8 under the argument; every one proved.
2. **`verifyAlgebraRule` is a `firstDecided`** (`decide.ts`): over the verifier when its decision is proved, the two
   decision procedures, then the verifier's own sample; the verifier runs once. The procedures now run only when the
   verifier did not prove the rule.
3. **The validators answer proved evidence** (`steps.ts`): `equationsEvidence`, `encodingEvidence`, with their stated
   assumptions as premises (`EQUATIONS_PREMISES`, `DECODES_PREMISES`); `checkEquations`, `checkEncoding` are their
   `toCheckResult` views, so the obligations' records are today's plus `verdict`. The early refusals (stages that
   do not line up) are now `fails/proved` with their reason; the runner read them as `fails/sampled` before.
4. **J1 by blocks, one implementation.** `symbolicSelection` (`byParts` over blocks of `firstDecided(symbolic,
   sampled)`) moved from `chain.ts` to `steps.ts`; `checkSelectionSymbolic` (the runner's `rv32.select-symbolic`)
   is its view, and the spike's chain uses it through an adapter. The sampled part and `firstDisagreement` both run
   `rv32.mach-agrees`' differential (`machAgrees`): the fallback loop and `firstDisagreement`'s loop are gone.
5. **The tallies.** `Program.check` runs one `runDifferential` per function and reads its `counts` and `status`
   (its result gains `evidence`, the `all` over them); `apply`'s `check` string reads the gate's `counts`.
   `compareOn` decides each case with the differential's `decideCase` and answers `Comparison extends Evidence`
   with `counts`; its loop stays (section 5).

## 2. Vocabularies removed

| Name | File | Replacement |
|---|---|---|
| `MethodResult.verdict: 'pass' \| 'fail' \| 'n/a'` | `typed/rules/verify.ts` | `Verdict` |
| `Strength` (five values) | `typed/rules/verify.ts` | framework `Strength` + `method` + `premises`; kept only as `RecordedStrength`, the stored tables' label, which `fromRuleRecord` maps |
| `RuleEvidence.verdict: 'sound' \| 'unsound'`, `argument`, `counterexample` | `typed/rules/verify.ts` | `Evidence.verdict`, `premises`, `witness` (the stored records keep theirs as `RuleRecord`) |
| hand-written `firstDecided` | `typed/rules/decide.ts` (`verifyAlgebraRule`) | `firstDecided` |
| `verdict(problems, evidence)`, a `CheckResult` builder | `typed/backend/steps.ts` | `Evidence` + `toCheckResult` |
| J1's block tally and fallback loop | `typed/backend/steps.ts` (`checkSelectionSymbolic`) | `byParts(firstDecided(symbolic, sampled))` |
| the spike's second `symbolicSelection` | `typed/backend/chain.ts` | the one in `steps.ts` |
| `firstDisagreement`'s case loop | `typed/backend/steps.ts` | `rv32.mach-agrees`' differential |
| `Program.check`'s agree/inconclusive counters | `typed/program.ts` | `runDifferential`'s `counts` |
| `compareOn`'s verdict rules and result shape | `typed/mutate.ts` | `decideCase`; `Evidence` with `counts` |

Counts (probe 01): lines of `src/framework` + `src/typed` + `src/tensor` 42,506 → 42,798 (+292); exported names of
`src/framework` 459 → 459. Per file, lines and exports: `verify.ts` 594 → 704, 9 → 13 (+`RuleRecord`,
`RecordedStrength`, `RecordedMethod`, `BY_CONSTRUCTION_PREMISE`, `fromRuleRecord`; −`Strength`); `decide.ts` 152 →
204, 6 → 6; `steps.ts` 1,266 → 1,410, 26 → 32 (+`equationsEvidence`, `encodingEvidence`, `EQUATIONS_PREMISES`,
`DECODES_PREMISES`, `SelectionContext`, `symbolicSelection`); `chain.ts` 200 → 105, 4 → 4; `program.ts` 741 → 770,
7 → 7; `mutate.ts` 682 → 734, 16 → 16. The growth is the mapping table and the stored-format types (verify.ts),
the premises, and doc comments; `symbolicSelection` moved rather than grew (steps.ts +144, chain.ts −95).

## 3. Files

| File | Change |
|---|---|
| `src/typed/rules/verify.ts` | `Verdict` in `MethodResult`; `RuleEvidence extends Evidence`; `RuleRecord`; `sound`, `failed`, `fromRuleRecord` |
| `src/typed/rules/decide.ts` | procedures answer `holds`/`unknown`; `verifyAlgebraRule` as `firstDecided` |
| `src/typed/rules/listing.ts`, `evidence.ts`, `evidence-algebra.ts`, `evidence-identities.ts` | type import only: `RuleRecord`, `RecordedStrength` |
| `src/typed/backend/steps.ts` | `equationsEvidence`, `encodingEvidence` and premises; `symbolicSelection`, `machAgrees`; `checkSelectionSymbolic` and `firstDisagreement` on them |
| `src/typed/backend/chain.ts` | re-exports `symbolicSelection`; `onApplication` adapter |
| `src/typed/program.ts` | `Program.check` on `runDifferential`; `apply`'s check string from `counts` |
| `src/typed/mutate.ts` | `compareOn` on `decideCase`, `Comparison extends Evidence` |
| `tests/typed/c1-typed-evidence.test.mjs` (new) | 10 tests (section 4) |
| `tests/typed/rules.test.mjs`, `eqsat.test.mjs`, `guards.test.mjs` | assertions on the verifier's output vocabulary (section 4) |

The four type-import files are outside the brief's scope list; the rename of the record type forced them (tsc), and
nothing else in them changed. Not touched: `src/framework/`, `src/stdlib/`, `src/tensor/`, `src/workbench/`, the
JSON tables.

## 4. Acceptance

On the last code commit (`82144a6`); `src/` is unchanged after it.

| Check | Result |
|---|---|
| `tests/typed/c1-typed-evidence.test.mjs` (new) | 10 pass, 0 fail |
| `02-baselines.mjs check` | `no differences` (`scripts/00-baselines-final.txt`) |
| `tests/typed/*.test.mjs` | 260 pass, 0 fail (`scripts/05-suites.out.txt`) |
| `tests/framework/*.test.mjs` | 239 pass, 0 fail |
| `tests/workbench/*.test.mjs` | 31 pass, 0 fail |
| `tests/stdlib/*.test.mjs` | 93 pass, 0 fail |
| `tests/tensor/*.test.mjs` without `*-gpu` | 95 pass, 0 fail |
| `tests/labs/*.test.mjs` (guide 3.2) | 67 pass, 0 fail |
| `npm run check` | clean |
| Prettier | every changed `src` file clean; `format:check` warns on six files this lane did not touch |
| `node tools/build-site.mjs` | not run: no file under `src/framework`, `src/stdlib` or `src/workbench` changed |

**The new tests**: the mapping on a real record per row and over all 110 records; the verifier's proof
(`add-zero`), width premise (`not-lt`), fold, sampled pass (`shl-amount-32` alone), counterexample
(`div-pow2-shr`) and structural failure; `verifyAlgebraRule`'s parts in the three cases; the validators' pass, two
planted faults, an early refusal and the runner's records; J1's proof (regalloc-lab), sampled pass (sha-chacha),
counterexample (a plant, blamed on its instruction) and inconclusive case (step limits of 1); `Program.check`
agreeing, disagreeing and inconclusive; `compareOn` agreeing, diverging and disagreeing.

**Existing tests updated** (each asserts the verifier's output vocabulary, which this step replaces; the record
assertions of the fingerprint tests are unchanged):

- `tests/typed/rules.test.mjs`: "the fast methods, re-run, agree with the recorded evidence" compares verdict,
  strength, method and premises with `fromRuleRecord` of the record (before: verdict and strength strings; now
  stronger); "deliberately unsound rules" reads `fails` and `witness`; the `fadd-neg-zero` test reads `holds`/`fails`.
- `tests/typed/eqsat.test.mjs`: "the verifier, re-run with fewer samples, reproduces every recorded strength"
  compares with the mapped record and expects the decision procedures' passes only where the verifier did not
  prove the rule (5 of 40 records list a procedure pass the `firstDecided` no longer runs); the two
  decision-procedure tests and the planted-rule test read `holds`/`unknown`/`fails`, `proved`.
- `tests/typed/guards.test.mjs`: the identities test's re-run line reads `holds` (its record assertions are
  unchanged); the division test reads `fails` and `witness`.

**Behaviour on the corpus** (beyond the baselines, which do not cover the backend steps or the rule verifier):
probe 03, `checkSelectionSymbolic` of the base build and the lane on the same selected code for all 50 projects at
r0 and after O2: 100 of 100 CheckResults equal (plus `verdict`), 768 ms against 849 ms in total. Probe 04: `p.check`
after O2 on 50 projects, and `p.check` plus three `compareOn` variants on 59 mutants of five projects (47
disagreeing, 1 diverging, 11 agreeing): 286 of 286 results equal in every old field.

## 5. Framework concepts, and machinery in the wrong place

- **Premises do not reach the runner's record.** `fromCheckResult` (`check/application.ts`) takes a function
  obligation's strength from its record's `method` string and sets `premises: []`, so the validators' and J1's
  premises are in their own evidence but not in `ObligationEvidence.check` (probe 02 after: still `premises: 0`).
  Proposal: `fromCheckResult` takes `verdict`, `strength` and `premises` from a `CheckResult` whose `evidence` is an
  `Evidence` (what `toCheckResult` makes). One function in 1A's file.
- **The `selectedWith` `WeakMap` stays**, because `Application.facts` does not reach an `EnsuresCheck`:
  `EnsuresContext` is `{ before, candidate, relation, params, inputs }` (`transformation.ts:108-114`) and
  `functionSteps` passes exactly that. Proposal: `EnsuresContext.facts`, which the runner already computes
  (`transformation.ts:389-394`); then the `WeakMap` and `factsFor` go. The chain (which builds an `Application`)
  already gives J1 the facts.
- **`compareOn` keeps a counting loop beside the differential's `tally`.** The differential cannot stop at the first
  counterexample (`stopAtWitness`, used by `tools/mutation-classify.mjs`), does not let a check see both outcomes of
  a case (divergence), and does not export `tally`. The cases are decided by the differential's `decideCase`, so the
  verdict rules are the gate's own. Proposal: `runDifferential(spec, inputs, { stopAt })` and an exported tally of
  `Decided[]`; then `compareOn` is a differential plus a divergence scan.
- **`Program.check`'s `bothTrap`** is computed from the outcomes the spec's `run` keeps; the differential has no
  per-case observation. Not worth a framework concept for one count.

## 6. Left out, and Later

- Later: `listing.ts` and `edit-classes.ts` read the tables through `fromRuleRecord` (labels from strength and
  method), and the tables are regenerated in the new format. Until then, a regeneration script that writes
  `verifyRule`'s new output would break `listing.ts`'s labels: the scripts that wrote them (in older tickets) must
  map back or the readers must move first.
- Later: the three framework proposals of section 5.
- Left out: the `PassError` code matches in `steps.ts` (`:931`, `:1087`, `:1109`, `:1237` at the guide's commit) and
  `program.ts` (guide 8.3): 1D's, which the guide recommends briefing with those lines.
- Left out: two behaviours the corpus does not reach changed on purpose (design note 3): a J1 fallback function
  whose every case hits the step limit is `unknown` (before: accepted having decided nothing), and a proved
  difference beside a sampled one reports both problems.

## 7. Anything believed wrong in the brief

- "keep the fingerprint tests passing unchanged" cannot hold literally for `tests/typed/guards.test.mjs`'s
  identities test: besides its record assertions it re-runs `verifyRule` and asserts `verdict === 'sound'`, the
  vocabulary item 1 replaces. That one line was updated; the record assertions were not.
- Item 3 places the repeated loop in `steps.ts:1016` (`firstDisagreement`); J1's fallback loop is in
  `checkSelectionSymbolic` (`:738-762`), a copy of it. Both were replaced.
- Item 4's `compareOn` cannot use the differential's counts without a framework change (section 5); it uses the
  differential's case decision and reports evidence with counts.
