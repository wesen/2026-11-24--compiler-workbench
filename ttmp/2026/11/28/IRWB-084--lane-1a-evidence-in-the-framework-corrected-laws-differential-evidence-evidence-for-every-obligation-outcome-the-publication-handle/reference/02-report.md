---
Title: Report
Ticket: IRWB-084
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
Summary: "Lane 1A report: the corrected evidence laws stated and tested, the differential tally as Evidence with case counts, every obligation recorded in the result, runApplication returning an Outcome with runTransformation as orThrow over it, and v6 contracts discharged through one shared contract step and the Publication; baselines unchanged, errors identical to the base build on every non-accepted case."
LastUpdated: 2026-11-28T18:46:45.052777576-05:00
WhatFor: "Merging lane 1A and briefing 1B, 1C, 1D and 2A on what the runner now returns."
WhenToUse: "When merging IRWB-084 or building on runApplication, Outcome or ObligationEvidence.check."
---

# Report: lane 1A, evidence in the framework (IRWB-084)

Branch `c1-1a-op/irwb-084`, from c1-base `8bf72fc`. Design note: `design-doc/01-design-note-evidence-in-the-framework.md`;
diary: `reference/01-diary.md`; probes and their outputs: `scripts/`.

## 1. What was built

1. **The corrected laws, stated and tested.** `check/evidence.ts` keeps its code; `firstDecided`'s doc comment now
   states design 13.1's correction 1: monotone in the graded order (`unknown ⊑ x/sampled ⊑ y/proved`), under the
   precondition that each check decides at one strength, the checks are strongest first, and equal-strength checks
   never decide differently, with a proof sketch. `tests/framework/c1-evidence.test.mjs` checks `all`'s `unknown`
   row (weakest undecided part) and `fails` row (strongest failing part, correction 2) over every pair, the
   monotonicity law by enumerating every list of up to three checks meeting the precondition and every improvement
   of it, and the counterexamples showing the precondition is needed (weakest first; two sampled checks that
   disagree) and that the plain information order fails (13.1's own example).
2. **The differential returns `Evidence` with `counts`.** `DifferentialEvidence extends Evidence`; `tally` fills
   `claim`, `verdict`, `strength: 'sampled'` (1A-4), `premises`, `counts` (unit `case`), `witness` and `reason`
   (today's texts, byte for byte). The invariant's `CheckResult` is `toCheckResult(tally)`: `ok` is
   `verdict === 'holds'` by construction, and it carries `verdict`. `CheckResult` keeps its shape plus an optional
   `verdict`; `verdictOf` reads a hand-written one as today.
3. **Every obligation recorded** (correction 4, option b of 1A-1). `ObligationEvidence.check: Evidence` on every
   entry (requires, a function, a contract, owed); `TransformationResult.evidence` is `all` over the ensures and the
   preservation claims (declared `holds` when there is none, as the chain does; a requires check is recorded but is
   a condition on the input, not a part). Every `Outcome` also carries `obligations`, the refusing one included, so a
   rejection is recorded too.
4. **`Outcome` as a value.** `runApplication` (the runner) returns `accepted | unchanged | ineligible | rejected |
   undecided`; `runTransformation` is one line, `return orThrow(yield* runApplication(...))`, so it still throws and
   `strategy/chain.ts:195-205` still catches `PassError('illegal')`. New drivers `applyOutcome`, `applyOutcomeSync`.
   The decision point: the outcome generator would have duplicated the whole lifecycle, so it is the runner and the
   throwing entry point is the wrapper (design note 2.4).
5. **The publication handle.** The runner builds one `Application` per application and discharges each ensures
   through `contractSteps` or `functionSteps` (`check/application.ts`), the same step functions `contractCheck` and
   `functionCheck` are now made of: one copy of the port restriction instead of two, and one verification path. The
   prepared execution is held by the application's `Publication`, which `publishAccepted` commits at the one
   publication point (it now takes any `Held`, a `PreparedTransformation` still fitting, so the chain's fake works)
   and the `finally` rolls back on any other exit, with today's reason texts.

## 2. Files

| File | Change |
|---|---|
| `src/framework/check/evidence.ts` | the laws in `firstDecided`'s doc comment; `toCheckResult`, `verdictOf` |
| `src/framework/check/application.ts` | `functionSteps`, `contractSteps` (port restriction, per-manager `invocationId`, `ContractRun`); checks built on them; `Publication.prepared`; `fromDifferential` reads the tally; `fromCheckResult` uses `verdictOf`; a rejected contract's `counts` |
| `src/framework/contracts/differential.ts` | `DifferentialEvidence extends Evidence`; `tally` fills the evidence fields and the reason; `result` is `toCheckResult` |
| `src/framework/contracts/types.ts` | `CheckResult.verdict?` |
| `src/framework/passes/define-pass.ts` | `publishAccepted` takes a `Held` |
| `src/framework/passes/outcome.ts` (new) | `Outcome`, `orThrow` |
| `src/framework/passes/transformation.ts` | `runApplication`; `runTransformation` as `orThrow` over it; `applyOutcome`, `applyOutcomeSync`; `ObligationEvidence.check`; `TransformationResult.evidence`; the `Application` and the shared steps in the ensures loop; preservation evidence |
| `src/framework/passes/index.ts` | exports `outcome.js` |
| `tests/framework/c1-evidence.test.mjs` (new) | 7 tests (section 1) |

No existing test was edited. Nothing outside the brief's scope was touched (`strategy/`, `analysis-manager.ts`,
the domains and `src/stdlib/` are unchanged).

## 3. Acceptance

All on the last code commit (the suites on `20ba314` plus the test update of `9025d55`, after which
`tests/framework/` was rerun; `src/` did not change between them).

| Check | Result |
|---|---|
| `tests/framework/c1-evidence.test.mjs` | 7 pass, 0 fail |
| `tests/framework/c0-laws.test.mjs` (the law tests, unchanged) | 10 pass, 0 fail, 1 todo (the round's surface target, todo at the base too) |
| `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs` (the spike's, unchanged) | 5 and 3 pass |
| `02-baselines.mjs check` | `no differences` (`scripts/00-baseline-final.out.txt`; also before the last fix, `00-baseline-after-runner.out.txt`) |
| `tests/typed/*.test.mjs` | 248 pass, 0 fail |
| `tests/framework/*.test.mjs` | 239 pass, 0 fail (236 + 3 failures before the test update below) |
| `tests/workbench/*.test.mjs` | 31 pass, 0 fail |
| `tests/stdlib/*.test.mjs` | 70 pass, 0 fail |
| `tests/tensor/*.test.mjs` without `*-gpu` | 94 pass, 0 fail |
| `tests/labs/*.test.mjs` (guide 3.2) | 67 pass, 0 fail |
| `npm run check` | clean |
| `node tools/build-site.mjs` | built (`dist/site`, 50 projects) |
| Prettier on changed and new files | clean |

**One existing test updated**, `tests/framework/cross-transformation.test.mjs`, three assertions that pin the exact
shape of a result, which this step is meant to extend: the result's key list gains `evidence` (`:148`), and the
literal `obligations` of a cross-IR application (`:217`) and of a pending one (`:276`) gain each entry's `check`. The
updated assertions state the full new evidence literally, so they are stronger, not weaker; every old field is still
asserted.

## 4. What changed in the records, and the brief's fact-id question

- **Fact ids: none change.** A property fact's id fingerprints its checker's `CheckResult`; the only property in
  `src/` (`labs/contracts.ts`) has a checker that is not a differential. Probe 01 (four Typed projects after `O2`,
  and the labs expression contract): heads, fact ids (`fact-2e02712e…`, `fact-10a58aad…`) and analysis ids are equal
  before and after (`scripts/01-manager-records.{base,lane}.out.txt`). Typed's `O2` records no property facts at all.
- **Execution records gain two things.** (a) Inside a check's `evidence`, a differential's tally has the new
  `Evidence` fields (probe 02: the only structural difference in 16 runs, `scripts/02b-compare-error-shapes.out.txt`).
  (b) The runner's contract executions carry `invocationId` (`check:<contract id>:<n>`, numbered per manager), which
  `contractSteps` needs to find a rejected execution in the snapshot and tell `rejected` from `undecided` (design note
  2.5). Execution ids are unchanged; no test or baseline reads the field.
- **Errors: identical to the base build.** Probe 02 builds the base commit and compares, on the 8 non-accepted cases
  of the test under both drivers, the thrown error's type, code, message, `evidence` and `cause`: equal in all 16.
- **Cost: none measured.** Probe 03, Tix inline on attention through `applyNativePassSync`, alternating base and
  lane builds, 6 rounds of 2,000 applications: median 1.949 ms (base) against 1.956 ms (lane), +0.4%, inside the noise: rounds ranged from 1.6 to 5.6 ms on a machine at load average 17 (other agents). A first run against the stale base build gave 1.958 against 1.956. The runner's added work per application (one `Application`, one `Publication`, the evidence objects) is not visible at this resolution (`scripts/03-runner-cost.out.txt`).
- **Surface.** Exported names of `src/framework`: 448 at base, 459 now (+11: `toCheckResult`, `verdictOf`,
  `functionSteps`, `contractSteps`, `ContractRun`, `Held`, `Outcome`, `orThrow`, `runApplication`, `applyOutcome`,
  `applyOutcomeSync`). Lines of `src/framework` + `src/typed` + `src/tensor`: 42,244 at base, 42,611 now (+367).

## 5. Framework concepts, and machinery in the wrong place

- Nothing was built inside a domain. The shared step functions replace two copies of the contract path (the
  runner's and the spike's `contractCheck`) and one copy of the function-check path with one each; that removes one
  of the four duplicates the spike's report listed (its §7).
- `contractSteps` finds a rejected execution by `invocationId` in `manager.snapshot()`, a deep copy of every record,
  taken only on rejection. The concept missing is `verifyTransformationSteps` returning (or attaching to its error)
  the execution it rejected (1A-6); it is `analysis-manager.ts`'s, so it is left to 3B.
- Two exported `Outcome` types exist for one phase (this one in `passes/`, the chain's in `strategy/`), as 1A-2
  option (i) accepts; both are documented, and no barrel exports both.

## 6. Left out, and Later

- No consumer reads `Outcome` (1D); domains keep their evidence vocabularies (1B, 1C); the chain keeps its own
  `Outcome` and its fake publication (2A).
- No runtime check of `firstDecided`'s precondition (1A-7, document only).
- The differential's `fails` stays `sampled` (1A-4).
- `PreservationOutcome` has no evidence field (outside this lane's part of `define-pass.ts`); preservation evidence is
  in `result.evidence.parts`.
- Later: a manager record per obligation (1A-1 option a, with 3B); `verifyTransformationSteps` returning the rejected
  execution, removing the `invocationId` lookup (3B); more than one contract per application (the publication could
  hold several).

## 7. On the brief

- The guide's name `checkResult` (4.3, part 2) collides with a module-local helper of `analysis-manager.ts:214`; I
  named the public function `toCheckResult`.
- Guide 3.2's common acceptance lists `tests/labs/`; the brief's list does not. I ran it too.
- `npm run format:check` reports six files, none of them mine and all unformatted at the base already
  (`core/data.ts`, `ir/store.ts`, `typed/candela-render.ts`, `typed/evaluate.ts`, `typed/ir.ts`, `typed/model.ts`).
- The parent session's scratchpad held a directory `base/` with someone else's files (dated 2026-11-27); my first
  base build overwrote its `src/` with `8bf72fc`'s before I noticed. I rebuilt in a fresh `irwb-084-base/` and
  reran the probes there. If that `base/` directory was in use, its `src/` now holds `8bf72fc`'s tracked files plus
  its own three extra ones.
