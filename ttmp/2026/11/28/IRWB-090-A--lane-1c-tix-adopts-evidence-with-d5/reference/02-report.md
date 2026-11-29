---
Title: '02-report: Tix adopts evidence, with D5'
Ticket: IRWB-090-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Report of lane 1C (IRWB-090-A): Tix's meaning gate answers with evidence — an inconclusive element and a program with no conclusive case are unknown under the running rule (D5), the application is undecided and nothing is published — the GPU check that cannot run is undecided instead of a rejection, and optimizeTix returns each step's evidence. Published revisions are unchanged (baselines: no differences). Lists the changed tests with before and after, the decisions with their alternatives, and the acceptance results."
LastUpdated: 2026-11-28T22:30:00-05:00
WhatFor: "Reviewing what lane 1C changed and why; checking the acceptance evidence; merging the lane into the round."
WhenToUse: "Before merging IRWB-090-A; when a later lane (1D, 2C) needs to know how Tix's checks answer unknown."
---

# Report — lane 1C: Tix adopts evidence, with D5

Ticket: `ttmp/2026/11/28/IRWB-090-A--lane-1c-tix-adopts-evidence-with-d5/` (design note
`design-doc/01-design-note-tix-adopts-evidence-with-d5.md`, diary `reference/01-diary.md`, probe
`scripts/01-gate-verdicts.mjs` with its output `scripts/01-gate-verdicts.out.txt`).

## 1. What changed, file by file

- `src/tensor/contract.ts` — the gate's `CheckResult` carries the three-valued verdict; the conclusive-case
  guard answers `unknown` (D5) with evidence (`noConclusiveCase`), the comparable-case guard keeps its decided
  `fails` and gains evidence (`noComparableCase`); under the running rule the differential's `inconclusive`
  hook marks a case with an inconclusive element (and no `differ`) as inconclusive instead of agreeing.
- `src/tensor/cuda-contract.ts` — `createCudaLowering`'s `check` returns `CudaCheckResult`: a `ContractError`
  (a counterexample, a correspondence failure) is `status: 'rejected'`, a check that cannot run is
  `status: 'undecided'` with today's 'CUDA evidence unavailable' message; the accepted answer is unchanged.
- `src/tensor/index.ts` — `optimizeTix` returns each step's evidence (`TixStep`): the application's `all`
  evidence for accepted steps (via `onResult`), the failing check's record for refused ones; `tixAlgorithm`
  passes an optional `onResult` through; `runCudaUnit` says "could not decide" for an undecided check;
  `checkLowering`'s declared type is `CudaCheckResult`.
- `src/tensor/passes.ts` — `tixMeaning`'s doc comment only: its result type does not change (the gate's
  `CheckResult` carries the verdict; the runner classifies).
- `tests/tensor/evidence.test.mjs` (new) — the lane's tests (section 3).
- `tests/tensor/tolerance.test.mjs` — the pinned all-NaN assertion moves to the undecided verdict (section 4).
- `tests/tensor/passes.test.mjs` — the three steps `deepEqual`s include the evidence (section 4).
- `tests/framework/one-runner.test.mjs` — the pass-by-pass oracle attaches evidence to its steps (section 4).

No framework, stdlib, typed or workbench file changed; no stdlib barrel line (this lane adds no library
module).

## 2. What the changes mean

**Published revisions are unchanged.** Under `running`, a check whose verdict is `unknown` (the all-NaN
program, an all-inconclusive tally) makes the application `undecided`, which publishes nothing — as a
rejection publishes nothing. The baselines, which run the default `fixed` rule, are byte-identical; the
running rule's new verdicts change evidence, not revisions. `orThrow` still throws the same
`PassError('contractRejected')` with the same message, so every existing caller behaves as before; callers
that *ask* (`applyOutcomeSync`, IRWB-084) now see `status: 'undecided'`.

**The case-level rule is honest, and its reach is stated.** A case with an inconclusive element and no
`differ` is tallied `inconclusive` where today it is tallied `agree` (`tests/tensor/evidence.test.mjs` pins
`inconclusive: 3, agree: 12` on a program whose zeros the half-ulp stream fixes). For every *constructible*
program this changes the counts, not the verdict: the signed and positive streams never produce the exact
zeros or near-overflow values an inconclusive element needs, and a structurally infinite bound makes every
element inconclusive, so the conclusive-case guard fires first. The verdict-level `unknown` of D5 is reached
through that guard — which must stay: without it, the all-NaN program's identical `Inf`/`NaN` elements agree
vacuously and the candidate would be *published*. The design note (2.1) states this; a reviewer should
re-check the argument.

**The GPU check's classification follows the cause.** The brief calls "a check that cannot run" undecided; the
manager's own decided failures — a GPU counterexample (`ContractError('postcondition')`), a correspondence the
unit's manifest does not satisfy (`ContractError('correspondence')`) — remain `rejected`. The undecided label
marks exactly the cannot-run cases (no GPU, a transport failure, a fault). A transaction-fault `ContractError`
(`stale-evidence`, `baseline-key`) would be labelled `rejected` too; I judged those unreachable on this path
(fresh manager per check, `cache: 'never'`, the caller supplies the unit) — a judgement, not a proof.

## 3. New tests (`tests/tensor/evidence.test.mjs`)

1. **agree and differ, both rules** — a legal split is `holds` with the tally's counts; the adds-four mutant
   is `fails` with a counterexample, under `fixed` and `running`; the `applyOutcomeSync` statuses are
   `accepted` / `rejected`.
2. **inconclusive element (D5)** — origin `x*(x/x)` (NaN exactly at the zeros) against candidate `x`: running
   tallies `inconclusive: 3` (today: `agree: 15`), verdict still `holds` (the zero-free cases agree); `fixed`
   has no inconclusive case; a `x + 1` candidate is a decided `fails` with a counterexample — the
   fails-absorbs rule inside the hook.
3. **no conclusive case (D5)** — the all-NaN program: `verdict: 'unknown'`, counts all-unknown, the application
   `undecided`, the program not published, today's driver still throwing the same error; under `fixed` the
   same program is the decided 'No comparable case' rejection.
4. **`optimizeTix`'s evidence** — accepted step `holds/sampled` (claim the pass's id), unchanged step
   `holds/declared` with reason 'unchanged', rejected step `fails` with the counterexamples and the step reason
   equal to the first one, the program not published; the coverage refusal (a function of extent 5000) is
   decided `fails/declared` with reason 'No comparable case for g'.
5. **the GPU check without the machine** — an engine that throws gives `status: 'undecided'` with the
   'CUDA evidence unavailable: …' reason; a one-ulp engine gives `status: 'rejected'` with 'At [0], expected';
   an exact engine gives exactly `{ accepted: true, relation: 'exact' }` (the shape the gpu suites pin).

## 4. Changed tests, before and after

| Test | Before | After | Why |
| |---|---|---|
| `tests/tensor/tolerance.test.mjs`, 'non-finite references…' (the all-NaN program, was `:138-142`) | `assert.throws(() => checked(never, splitPass, 'tolerance', 'running'), e => /No conclusive case for f/.test(e.message + JSON.stringify(e.evidence ?? '')))` | the same `assert.throws` extended with `&& e.evidence?.verdict === 'unknown'`, preceded by `applyOutcomeSync` assertions: `status === 'undecided'`, `evidence.verdict === 'unknown'`, `reason` matching `/No conclusive case for f/` | D5: the check is unknown, not a rejection; the pinned error text is kept and now carries the verdict |
| `tests/tensor/passes.test.mjs`, 'one genuine split candidate…' | `assert.deepEqual(result.steps, [{ pass, accepted, changed }, { pass, accepted, changed: false }])` | `assert.deepEqual(result.steps.map(s => [s.pass, s.accepted, s.changed, s.evidence.verdict, s.evidence.strength]), [['split-sum', true, true, 'holds', 'sampled'], ['split-sum', true, false, 'holds', 'declared']])` | item 3 adds `evidence` to every step; the projection keeps the assertion readable |
| `tests/tensor/passes.test.mjs`, 'passes compose across calls…' | `assert.deepEqual(later.steps, [{ pass: 'inline', accepted: true, changed: true }])` | `assert.deepEqual(later.steps.map(s => [s.pass, s.accepted, s.changed, s.evidence.verdict]), [['inline', true, true, 'holds']])` | the same |
| `tests/tensor/passes.test.mjs`, 'a rejected optimization step…' | `assert.deepEqual(result.steps, [{ pass, accepted: false, changed: false, reason }])` | the same projected to `[s.pass, s.accepted, s.changed, s.reason, s.evidence?.verdict]`, expecting `'fails'` | the same |
| `tests/framework/one-runner.test.mjs`, the pass-by-pass oracle | accepted steps `{ pass, accepted: true, changed }`; refused steps `{ pass, accepted: false, changed: false, reason }` | the same plus `evidence: r.evidence` (accepted) and `...(e.evidence ? { evidence: e.evidence } : {})` (refused) | the oracle still asserts that the plan and the pass-by-pass loop give equal steps, now including evidence |

No assertion was weakened: every projection keeps the fields the old assertion checked, and the new evidence
fields are pinned in the new test file (counts, claims, counterexamples, statuses).

**Confirmed unchanged, as the brief asked:** the F15 test (`tests/tensor/tolerance.test.mjs:103-120`) — its
elements are conclusive (finite reference, finite bound), so its acceptance and its decided rejection under
`running` are the same under D5; it passes unedited. Also unedited and passing: the `runningVerdict` element
tests, the soundness-on-corpus test, the corpus acceptance test (fixed and running), F22, the mutants test,
`cuda.test.mjs` (all 7), and the gpu suites' assertions (read; the coordinator runs them at merge — the
accepted answer's shape and the 'rejected the CUDA unit' message are kept, and the steps' new field is
additive to the assertions they make).

## 5. Acceptance (measured on the last code commit)

- **Suites** (`node --test`, one file at a time, no gpu):
  - `tests/tensor/*.test.mjs`: 17 files, **100 pass, 0 fail** (includes the new `evidence.test.mjs`, 5);
  - `tests/typed/*.test.mjs`: 46 files, **250 pass, 0 fail**;
  - `tests/framework/*.test.mjs`: 29 files, **239 pass, 0 fail**, plus the pre-existing phase-5 surface
    `todo` in `c0-laws.test.mjs` (`exportedNames() <= 269`), which fails at the wave-1 base too
    (IRWB-084's report records it) and counts `src/framework`, untouched here;
  - `tests/stdlib/*.test.mjs`: 13 files, **93 pass, 0 fail**;
  - `tests/workbench/*.test.mjs`: 6 files, **31 pass, 0 fail**.
- **Baselines**: `npm run build` then
  `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` prints **`no differences`** (run three
  times; the timing line varies 0.895-1.687 ms per application across runs on this shared machine, overlapping
  the pre-change 0.93, so it is noise, not a cost of the lane).
- **`npm run check`** (tsc): clean. **Prettier**: clean on the four changed `src` files (six pre-existing
  warnings in files this lane did not touch).
- **`node tools/build-site.mjs`**: not needed — no `src/framework/`, `src/stdlib/` or `src/workbench/` file
  changed.
- **Round numbers** (guide 3.2): exported names of `src/framework`: 459 (unchanged; the lane adds none);
  lines of `src/framework` + `src/typed` + `src/tensor` (the guide's `find … | xargs cat | wc -l`): 42,670 (was
  42,244 at `e85d23b`; the increase is the merged wave-1 lanes plus this lane's ~100).

## 6. What I left out, and what I believe is wrong or missing in the brief

- **The brief's heading says the gate "returns `Evidence`"**; it cannot — `applyNativePassSync`'s gate
  argument (used by `tests/tensor/passes.test.mjs` and two framework test files outside this lane's scope)
  must be a `CheckResult` function. The gate returns the evidence's today-compatible view, a `CheckResult`
  carrying `verdict`, which the framework's own `verdictOf`/`fromCheckResult` read exactly as an `Evidence`.
  This is design-note decision 1, not a omission.
- **'No comparable case' stays a rejection.** The brief reclassifies only the running rule's conclusive-case
  guard; the rule-independent comparable-case guard keeps today's decided rejection (it gained evidence, so
  `optimizeTix`'s steps are uniform). If the round wants that refusal `unknown` too, it is a one-line change
  plus one test — say the word.
- **The pinned test's location**: the brief's line numbers for the all-NaN test (`:132-142`) matched; the
  design's guess that D5's pinned tests live in `passes.test.mjs` was already corrected by the guide
  (finding 17) and this lane confirms it.
- **1D's remainder**: `runCudaUnit` still *throws* for an undecided check (it must not run an unpublished
  unit) — its message now says "could not decide"; `workbench/checked.ts` and the `PassError` string matches
  are lane 1D's, untouched.
- **The GPU check's `ContractError` classification** (section 2) is my judgement call on a boundary the brief
  draws by message text; a reviewer should confirm the unreachable-fault argument.
