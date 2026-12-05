---
Title: 'Design note: Typed adopts the framework''s evidence (lane 1B)'
Ticket: IRWB-089-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 1B of IRWB-083 phase 1: the rule verifier answers Evidence (MethodResult verdicts are Verdict; the five-valued Strength maps onto proved/sampled with the method as text and the width argument as a premise; verifyAlgebraRule is a firstDecided); the backend validators answer proved evidence; J1's sampled fallback is byParts(firstDecided(symbolic, sampled)) in steps.ts, one implementation for the runner and the chain; Program.check runs the differential; compareOn decides cases with the differential's decideCase and answers Evidence."
LastUpdated: 2026-11-28T20:30:00.000000000-05:00
WhatFor: "Agreeing the changes of lane 1B before the code changes, and reviewing them afterwards."
WhenToUse: "Before reviewing the diff of IRWB-089-A; when reading old rule records through the mapping."
---

# Design note: lane 1B, Typed adopts the framework's evidence

Written before any source change, against `88c1a88` (wave 1 merged: 1A, 4A′, 4B, 4C). The guide is IRWB-083's
intern guide (sections 2, 3 and 8.1); the round's design is IRWB-079's (4.3, decision D2). Probe 02
(`scripts/02-what-typed-checks-report.mjs`, output `.before.txt`) records what every Typed check reports through the
runner today; probe 01 the line and export counts.

**Supported input domain.** Everything below is about the checks Typed has today, on the inputs they take today:
rule tables of `typed/rules/form.ts`, the four backend steps on `typed.blocks` revisions, `Program.check` on a
program and `compareOn` on two stores and a case list. The recorded tables (`evidence.json`, `evidence-algebra.json`,
`evidence-identities.ts`) are records of format v1 and are not regenerated.

## 1. The rule verifier (`typed/rules/verify.ts`, `decide.ts`)

### 1.1 Vocabulary

| Today (verify.ts) | Becomes |
|---|---|
| `MethodResult.verdict: 'pass' \| 'fail' \| 'n/a'` | `Verdict`: `holds`, `fails`, `unknown` (a method that does not apply, or an incomplete procedure that missed, has decided nothing) |
| `RuleEvidence.verdict: 'sound' \| 'unsound'` | `Evidence.verdict`: `holds`, `fails` (the verifier always decides: the 32-bit sample runs whenever the structural check passes) |
| `Strength`, five values | `Evidence.strength` (`proved`, `sampled`) plus `method`, the deciding method's name, plus `premises` |
| `RuleEvidence.argument` | `premises[0]` |
| `RuleEvidence.counterexample` | `witness` (typed `Counterexample`) |

`RuleEvidence` becomes `interface RuleEvidence extends Evidence { rule; version; fingerprint; methods:
MethodResult[]; witness?: Counterexample }`, with `claim = rule:<name>`. The old record type stays as the stored
format, renamed `RuleRecord` (with `RecordedStrength`, `RecordedMethod`), because the tables are records of it and
`listing.ts` and `edit-classes.ts` read them as such; those two files change only their type import (section 6).

### 1.2 The mapping (decision D2, stated whole)

`fromRuleRecord(rec)` reads a stored record as evidence; the verifier's `done()` produces the same evidence directly.

| Recorded | verdict | strength | method | premises |
|---|---|---|---|---|
| `sound`, `proof` | holds | proved | the first passed of `symbolic-linear`, `bitwise-w1`, `symbolic-polynomial`, `shift-amount-congruence` | none |
| `sound`, `exhaustive` | holds | proved | `exhaustive-32` | its method's detail when it states one (bool variables range over {0, 1}) |
| `sound`, `reduced-width+argument` | holds | proved | `exhaustive-w8` | the width argument (`argument`) |
| `sound`, `by-construction` | holds | proved | `by-construction` | "the replacement is the evaluator's value of the matched operator; the guard excludes every input on which it traps" |
| `sound`, `sampled` | holds | sampled | `random-32` or `f32-special` | none |
| `unsound` | fails | proved | the counterexample's method, else the method that failed | none |

Why each row. `proof`: a decision procedure on the rule's whole domain. `exhaustive`: every assignment at 32 bits.
`reduced-width+argument`: D2 says it is a proof *under a premise*; the 8-bit enumeration is complete at 8 bits, and
the argument is what carries it to 32. `by-construction`: the right side is the evaluator's own function of the left
side's constants, so equality holds by definition, relative to the evaluator; the guard's trap exclusion is
checked on 8-bit exhaustive and 32-bit boundary inputs, which contain every trapping input of the operators the fold
table matches (division and remainder trap exactly at `b = 0` and at `(MIN, -1)`), and that is the stated premise.
`unsound`: a counterexample at 32 bits is a proof of failure (design 4.3, the comparison is exact equality of
outcomes, which is sound); a structural reason or a symbolic difference of degree-one normal forms decides too.

The simplest alternative was to keep the five values and only add a `strength()` view. It falls short of D2: the
distinctions are methods (exhaustive against symbolic) and premises (the width argument), and the framework's
`all` and `firstDecided` order only the three strengths.

### 1.3 `verifyAlgebraRule` as a `firstDecided`

Today (`decide.ts:132-144`): run `verifyRule`; if unsound, return it; otherwise run the two decision procedures,
and if the verifier only sampled and one proves, the strength is `proof`. That is `firstDecided` over four checks of
the claim `rule:<name>`, strongest first:

```text
firstDecided(claim, proofOf(verifier), symbolic-polynomial, shift-amount-congruence, verifier)
```

`verifier` runs `verifyRule` once (shared by its two uses); `proofOf(verifier)` answers the verifier's evidence when
its strength is `proved` (a proof, or a counterexample, which is a proved failure) and `unknown` otherwise. The two
procedures answer `holds/proved` or `unknown`. The precondition of the law (guide 2.6) holds: strengths are
non-increasing, and the three proved checks cannot disagree, since all are sound and `proofOf(verifier)` answers only
when the verifier decided. The result is the deciding check's verdict, strength, method and premises, with the
rule's fields from the verifier and `methods` = the verifier's methods followed by the procedures that ran.

What changes: a procedure runs only when the verifier did not prove. In the recorded algebra table, 5 of 40 rules
have a `symbolic-polynomial` pass recorded beside a verifier proof (`symbolic-linear` or `bitwise-w1`); a re-run no
longer lists it. Their strength and verdict are unchanged. The eqsat test that compares passed method lists
(`tests/typed/eqsat.test.mjs`, "the verifier, re-run with fewer samples, reproduces every recorded strength") is
updated to expect exactly that. The simplest alternative, keeping today's code and computing the strength with
`firstDecided` afterwards, runs every check whatever decides and is not a `firstDecided`.

### 1.4 What stays

The order and code of the verifier's methods (structural, by-construction, symbolic-linear, bitwise-w1,
exhaustive-w8, the 32-bit sample, exhaustive-32) are unchanged: they all run, as today, and only the final
classification (`done()`) is rewritten to produce evidence. `verifyRule` is not itself made a `firstDecided`: its
sample runs before `exhaustive-32` and every method is recorded, which the tables' re-run tests rely on.

## 2. The backend's validators (`typed/backend/steps.ts`)

`rv32.equations` and `rv32.decodes` already reach the runner as `proved` (probe 02), but only because their record
names a method `strengthOfMethod` knows (`exact`, `exhaustive`); their early refusals (`the functions differ`, `the
image lays out other functions`) carry no record and are read as `fails/sampled`. New:

```ts
export function equationsEvidence(before: Rv32Mach, after: Rv32Mach): Evidence;   // claim rv32.equations
export function encodingEvidence(mach: Rv32Mach, image: Rv32Image): Evidence;     // claim rv32.decodes
export const checkEquations = (b, a) => toCheckResult(equationsEvidence(b, a));   // the obligation's view
```

Every answer, the refusals included, is `holds/proved` or `fails/proved`, method `exact` (equations: translation
validation per function) or `exhaustive` (every word decoded), with the premises the files state: equations.ts's
calling-convention assumptions, and for the decoder "the disassembler is correct; the encoder is not trusted". The
first problem is the witness; `detail` is today's record (validator, counts, problems), so `toCheckResult` gives
the obligation today's `evidence`, byte for byte, plus `verdict`.

**A framework gap, reported, not designed around:** the runner reads a function obligation's strength from its
record's `method` (`fromCheckResult`, `check/application.ts`) and sets `premises: []`, so the premises of these
checks do not reach `ObligationEvidence.check`. The proposal: `fromCheckResult` takes `verdict`, `strength` and
`premises` from a `CheckResult` that carries an `Evidence` (a `toCheckResult` result). One line in 1A's file; not
done here.

## 3. J1: the sampled fallback as `byParts(firstDecided(symbolic, sampled))`

Today `checkSelectionSymbolic` (`steps.ts:698-765`) runs the decision procedure on every block and then, for the
functions with an inconclusive block, its own loop over `check`'s cases: the loop of `firstDisagreement`
(`:1016-1036`) again. The spike's `symbolicSelection` (`chain.ts:68-153`) is the same check as the core's
combinators. Two implementations of one job; the lane keeps one:

- `symbolicSelection(check)` moves to `steps.ts`, as a `Check<SelectionContext>` where `SelectionContext` is
  `{ before, candidate, facts }` (an `Application` is one). Per run it validates once and runs each function's
  sampled differential once (state local to the run, not `WeakMap`s keyed by the application): `byParts('rv32.select',
  blocks, firstDecided('rv32.select.block', symbolic, sampled), 'block')`. `chain.ts` re-exports it.
- `checkSelectionSymbolic(blocks, mach, facts, check)` is `toCheckResult` of that evidence, whose `detail` is
  today's record: `method` (`exact` when the evidence is proved, else `sampled`, the same values as today on every
  accepted application), the block counts, the inconclusive blocks, coverage, derivation, the sampled functions,
  and `problems`: the witnesses of the failing blocks, proved ones first, each once.

Behaviour on the corpus is unchanged where something was decided. Two differences, both on inputs no test or
baseline reaches, are deliberate: a function whose every fallback case hits the step limit is now `unknown`
(undecided, rejected by `orThrow` as today's sampled `rv32.mach-agrees` already is) where the old loop accepted it
having decided nothing; and when a block is proved different *and* another function's fallback finds a case, both
are reported (old: only the first). Probe 03 runs both checks on every corpus project at r0 and O2 to measure this.

**The `selectedWith` WeakMap stays.** The runner has the step's `needs` facts (`app.facts`), but an `EnsuresCheck`
receives `EnsuresContext { before, candidate, relation, params, inputs }` (`transformation.ts:108-114`) and
`functionSteps` passes exactly that; the facts do not reach the check. The proposal: `EnsuresContext` gains `facts`
(the runner already computes them, `transformation.ts:389-394`), after which the `WeakMap` and `factsFor` go. It is a
framework change, outside this lane.

## 4. The tallies

**`Program.check`** (`program.ts:617-678`) has its own case loop. It becomes one `runDifferential` per function, on
a spec whose `run` evaluates the origin (or the head, with `against`) and the head (or `against`), `inconclusive` is
the step limit and `compare` is `agrees`, exactly the old rules. The row's `agree`, `total` (decided cases),
`inconclusive` and `status` are read from the tally's `counts` and `status`; `bothTrap` and the counterexamples'
`expected`/`got` come from the outcomes the spec's `run` keeps for the cases of that function. The result also
carries `evidence`: `all('typed.check', ...)` over the per-function tallies. `apply`'s `check` string reads the
gate's `counts` (`holds/(holds+fails)`, equal to today's `agree/(total-inconclusive)`).

**`compareOn`** (`mutate.ts`) cannot be a `runDifferential`: it stops at the first witness (`stopAtWitness`, used by
`tools/mutation-classify.mjs`), it skips the subject when the baseline hit the limit, and it reports divergence (the
subject hit the limit where the baseline finished), which needs both outcomes. The differential has no early stop
and no two-sided observation. So `compareOn` decides each case with the differential's own `decideCase` on a spec
with the gate's rules (`agrees`, the limit), keeps its loop for the early stop and the divergence, and answers
`Comparison extends Evidence`: verdict, strength `sampled`, `counts` in unit `case`, `witness`, with `total`,
`agree`, `disagree`, `inconclusive` and `diverge` kept for the tool and the test that read them. **Reported:** the
loop and its counts remain domain machinery beside the differential's `tally`; the missing framework concepts are an
early stop (`stopAt: n` counterexamples) and an exported `tally` of `Decided[]`.

## 5. Tests (new: `tests/typed/c1-typed-evidence.test.mjs`)

- the mapping: every recorded strength row of section 1.2 on a real record, both tables and the identities;
- the verifier: a proof (`add-zero`, holds/proved, method symbolic-linear), the width argument as a premise
  (`not-lt`), by construction, a sampled pass (a rule only the sample decides), a counterexample (fails/proved,
  witness), and `verifyAlgebraRule` deciding by a procedure (`shl-amount-32`) as a `firstDecided`;
- the validators: holds/proved with premises; a planted fault fails/proved with a witness; an early refusal
  fails/proved; through the runner, `obligations[].check.strength === 'proved'`;
- J1: a proof (regalloc-lab, every block proved), a sampled pass (sha-chacha), a counterexample (a plant), an
  inconclusive case (a fallback function whose every case hits the limit: `unknown`);
- `Program.check` and `compareOn`: rows and evidence agree with the counts, on agreeing and disagreeing heads.

Existing tests that assert the verifier's output vocabulary are updated (section 6); the record assertions of the
fingerprint tests are not touched.

## 6. Files

Owned: `typed/rules/verify.ts`, `decide.ts`, `typed/program.ts`, `typed/mutate.ts`, `typed/backend/steps.ts`,
`chain.ts`. Type imports only, because the record type is renamed: `typed/rules/listing.ts`, `evidence.ts`,
`evidence-algebra.ts`, `evidence-identities.ts` (one `import type` line each; no behaviour). Tests updated where
they assert the verifier's vocabulary: `tests/typed/rules.test.mjs` (the re-run and unsound tests),
`tests/typed/eqsat.test.mjs` (the re-run and decision-procedure tests), `tests/typed/guards.test.mjs` (the
re-run line of the identities test and the division test). Not touched: `src/framework/`, `src/workbench/`,
`src/tensor/`, the JSON tables.

## 7. Left out, and Later

- Later: `fromCheckResult` reads an `Evidence` in a `CheckResult` (premises reach the runner's record).
- Later: `EnsuresContext.facts`; then `selectedWith` goes.
- Later: a differential with an early stop and an exported `tally`; then `compareOn` is a differential.
- Later: `listing.ts` and `edit-classes.ts` read the tables through `fromRuleRecord` (labels from method and
  strength), and the tables are regenerated in the new format.
- Left out: the 13 `PassError` code matches in `steps.ts` and `program.ts` (guide 8.3: 1D's, given those lines).
