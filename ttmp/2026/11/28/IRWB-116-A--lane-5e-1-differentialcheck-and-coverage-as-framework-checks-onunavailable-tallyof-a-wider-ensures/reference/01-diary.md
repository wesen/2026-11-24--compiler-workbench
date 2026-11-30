---
Title: Diary
Ticket: IRWB-116-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of lane 5E-1 (IRWB-116-A): differentialCheck, onUnavailable, coverage over correspondenceFailure, tallyOf, a wider Ensures."
LastUpdated: 2026-11-30T17:05:44.264468768-05:00
WhatFor: "Reviewing how lane 5E-1 was built, step by step."
WhenToUse: "When reviewing the 5E-1 diff or building 5E-2 on it."
---

# Diary

## Step 1: reading, the base measured, probe 02, the design note

I read the brief, the phase 5 guide (sections 1-2, 5.3, 7, 9, 10, 11), the design's sections 4.3, 4.5, 13.1 and 14,
and the code the guide cites for this lane: `contracts/differential.ts` (all of it), `check/application.ts`,
`check/evidence.ts`, `ir/correspondence.ts` (the coverage vocabulary), `analysis-manager.ts:1215-1340` and its two
callers (`:1119`, `:1601`), `passes/transformation.ts` (`Ensures`, `ApplicationCheck`, `dischargeChecks`, the
refusal statuses), `passes/define-pass.ts` (`prepareNative`, `prepareCross`, `semanticCorrespondence`), and the
two domain `tallyOf` copies. Then I measured the base, ran a probe for decision 5E-7, and wrote the design note.

### Prompt Context

The task, quoted once (brief `IRWB-039/various/prompts/p5-e1/claude/IRWB-116-A.md`): "Phase 5 deletes the five
paired v6 contracts that only wrap a differential (5E-2, wave 2). This lane adds what replaces them, beside the old
forms, changing no domain file: 1. `differentialCheck(invariant, bind, { claim })` in
`src/framework/contracts/differential.ts`: a `Check<Application>` that runs the invariant's differential steps on
the bound ports (the same cases, reuse keys, verdict memo and `decide` hook), answers the differential's
`Evidence`, and keeps the invariant reachable (`.invariant`, for `machAgrees` and the worker pool). Its claim
defaults to the invariant's id; 5E-2 will pass the paired contract's id (decision 5E-4). 2. `onUnavailable:
'unknown'` in `differentialSteps`: when `decide`'s promise rejects (an executor that could not run), the cases it
held are undecided, nothing is memoized, and the verdict is `unknown` with the error as reason (decision 5E-5 (a);
design section 4.3). A fault in `cases`, `run` or `compare` still throws. The invariant path keeps today's
behaviour unless the option is set. 3. `coverage(req)` in `src/framework/check/application.ts`: a check on the
application's correspondence that refuses as the manager's correspondence requirement does today. Move the
manager's validation (`analysis-manager.ts:1244-1329`) into `src/framework/ir/correspondence.ts` as
`correspondenceFailure(...)`, returning a reason instead of throwing, and call it from both the manager and the
check, so they cannot drift. 4. `tallyOf(evidence)` in `check/application.ts`: the one place that finds a
differential's tally in evidence (its `detail`, else its parts', depth first). Do not port the two domain copies yet
(5E-2 does). 5. `Ensures` (`passes/transformation.ts:128`) widens to admit a `Check<Application>`, which
`dischargeChecks` already accepts (finding 22). This one line is your only edit in `transformation.ts`. Do not
rename `fromCheckResult` (5D's, wave 3). Decide 5E-7 (port validation) with a test [...] Your tests first (as
`todo` in a commit before the implementation, then passing), in a new `tests/framework/c5-obligations.test.mjs`
[...]".

### What I did

- Checked the worktree: `git merge-base --is-ancestor p5-base HEAD` succeeds; HEAD is `5e4df2e`; the guide exists.
- Created the ticket (`docmgr ticket create --ticket IRWB-116-A ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`),
  the design note and this diary with `docmgr doc add`.
- Wrote `scripts/01-measures.mjs` (the old counting rule of `c0-laws.test.mjs`, guide 5.3's declaration rule, the
  barrel, the lines). Base: 378 exported names (old rule), 373 framework declarations (new rule; the guide's
  "not verified" 373 is now measured), no barrel, 42,142 lines (12,443 + 24,363 + 5,336), equal to
  `find ... | xargs cat | wc -l`.
- Started the baselines check at the base (`scripts/00-baselines-at-base.out.txt`).
- Wrote and ran probe `scripts/02-malformed-candidate.mjs` (5E-7). A cross-IR toy whose output fails its IR's
  validator: `applyOutcome`, `applyOutcomeSync` and a stepwise one-step chain throw `Invalid stack code` before any
  obligation runs; a fused chain runs the obligation on the unvalidated (lazy) value and then throws at publication.
  A well-formed output with an empty correspondence list is accepted (useful for the coverage test).
- Wrote the design note (`design-doc/01-design-note-two-checks-in-the-framework.md`).

### Why

The brief asks for the design note before code. The probe turns 5E-7 into a measurement.

### What worked

The guide's line references match the code at `p5-base`. The domain adapters' `validate` is in every case the IR
type's own validator, so `createIRArtifact` performs the same check port validation did.

### What didn't work

- My first `wc`/`grep` on the guide used a glob inside a quoted path: `wc: 'ttmp/2026/11/30/IRWB-113*/design-doc/...':
  No such file or directory`. Fixed by expanding the glob with `ls` first.
- `docmgr ticket create` made a `design/` directory; the repository's tickets use `design-doc/` (created by
  `docmgr doc add --doc-type design-doc`). I removed the empty `design/`.

### What I learned

- `ir/` imports nothing from `contracts/`; `contracts/` imports nothing from `passes/` or `check/application.ts`.
  Both constrain where the new functions' types come from (design note 2.1, 2.3).
- In fused mode a check can see a candidate that was never validated (probe 02, last malformed row).

### What was tricky

`onUnavailable` with a verdict memo: cases replayed from the memo are decided, so a rejected `decide` can leave a
tally with decided and undecided cases. The design note answers `fails` if a replayed case disagrees, else `unknown`.

### What warrants a second pair of eyes

The three items of the design note's section 6.

### Code review instructions

Read the design note; run `node <ticket>/scripts/01-measures.mjs` and `node <ticket>/scripts/02-malformed-candidate.mjs`
from the worktree root after `npm run build`.

## Step 2: the tests, as `todo`

I wrote `tests/framework/c5-obligations.test.mjs` before the implementation, every test with a `todo` option, and
committed it (`4d7b481`). It reaches the new names through namespace imports (`C.differentialCheck`, `K.coverage`,
`K.tallyOf`, `IR.correspondenceFailure`), so the file loads while they are missing and each test fails as a `todo`.

### What I did

Nine tests: the differential check against its invariant on a toy (agreeing, disagreeing, a chosen claim); Typed's
`meaningKept` as a check against `optimizationContract` on the same pass application (`blend`/`cfg` accepted,
`wrong-shift`/`div-to-shift` rejected), comparing statuses and tallies; coverage against a contract with only a
correspondence requirement, under all five coverage values; `correspondenceFailure`'s messages; an executor that
rejects (the check `unknown`, nothing delegated or memoized, the invariant still rejecting, an application
`undecided`); a replayed disagreement under a rejecting executor; faults; `tallyOf` at depth; and 5E-7.

### Why

The brief asks for the tests first, as `todo`.

### What worked

`node --test tests/framework/c5-obligations.test.mjs` at this commit: `todo 9`, `pass 0`, `fail 0`. Eight fail inside
(`TypeError: C.differentialCheck is not a function`, `K.coverage is not a function`, `K.tallyOf is not a function`);
the 5E-7 test passes already, as it should, since it pins existing behaviour (probe 02).

### What didn't work

Nothing at this step.

### What I learned

Named imports of a missing export fail the whole module at link time; namespace imports let `todo` tests fail one by
one.

### What was tricky

Nothing.

### What warrants a second pair of eyes

Whether comparing with `optimizationContract` on one application is the right "same ports" test: the contract binds
`origin` from `inputs.origin` and the check from `app.origin`, which the runner sets from the same `inputs.origin`.

### Code review instructions

`git show 4d7b481`.

## Step 3: the implementation; three test fixes; probe 03 (an empty producer list is not an empty mapping)

### What I did

- `ir/correspondence.ts`: `correspondenceFailure`, the manager's `validateCorrespondence` body moved verbatim, each
  `throw new ContractError('correspondence', m)` now `return m`, in the same order; `canonical`, an IR type's
  `entities` and `diffGraphs` still throw. Parameter types structural (`CorrespondenceRecord`, `EntityType`).
- `contracts/analysis-manager.ts`: the private method keeps its signature and calls it, throwing the reason as the
  same `ContractError`; its two callers are untouched; the now unused `diffGraphs` and `checkCoverage` imports go.
- `contracts/differential.ts`: `differentialSteps` takes `{ onUnavailable }`; the tally counts undefined verdicts as
  `undecided` (a field present only when non-zero); `differentialCheck` and `DifferentialCheck`.
- `check/application.ts`: `coverage` and `tallyOf`.
- `passes/transformation.ts`: `Ensures` admits `Check<Application<any, any>>` (one type, prettier split it over
  four lines).
- `npm run check` clean; `npm run build`; the tests with `todo` removed.

### Why

Design note sections 2.1-2.6.

### What worked

Six of nine passed at once, including the Typed comparison (same status and same tally as `optimizationContract`
for `blend`/`cfg` and `wrong-shift`/`div-to-shift`) and the replayed-disagreement case.

### What didn't work

Three failures, all in the tests:

1. `a coverage check refuses an empty mapping under nonempty...`: `AssertionError: ... actual: 'accepted', expected:
   'rejected'`. Probe `scripts/03-empty-mapping.mjs` shows why: when a cross-IR `prepare` returns `correspondence:
   []`, the runner completes the correspondence over both entity lists, so every source entity gets a `removed`
   entry and every target entity an `inserted` one. `checkCoverage`'s `empty` means "no entry names any entity", so
   a completed record is never empty, and both the manager and the coverage check accept it under `nonempty`. The
   equivalence loop had passed (both forms agreed); only my expectation was wrong. Fix: the "empty mapping" is now a
   supplied correspondence with no entries (`correspondence: app => ({ ...app.correspondence, entries: [] })`),
   given to both `coverage` and `contractCheck` (which takes the same option); the producer's empty list is kept as a
   third mapping case, where both accept.
2. `correspondenceFailure answers...`: `TypeError: L.ExpressionIR.entities is not a function`. The labs expression
   IR declares no entities. Fixed the test's record (a source list the check does not compare).
3. `an executor that rejects...`: `Missing expected rejection` on `inv.check(...)`. The test's second run had
   memoized every verdict under the same spec id, so the invariant replayed them and never called `decide`. Fixed
   with a fresh spec id for the invariant's case.

### What I learned

The `nonempty` coverage of a requirement is vacuous on records the runner completes: it can refuse only a supplied
correspondence. This is a finding for 5E-2 (guide 2.8 and finding 13 count `nonempty` among the substantive parts).

### What was tricky

Telling a wrong expectation from a wrong implementation in failure 1: the equivalence loop passing with both forms
accepting is what showed the implementation agreed with the manager.

### What warrants a second pair of eyes

The finding above: whether any path builds an incomplete record (a derivation is checked against its own coverage
by `correspondenceFromDerivation`, `tests/framework/derivation.test.mjs:141`).

### Code review instructions

`git show 83fda14`; `node <ticket>/scripts/03-empty-mapping.mjs`.

## Step 4: three parameter types unexported

The lane's first measurement gave 381 framework declarations (373 + 8), three more than the guide's +5: the
structural types `CorrespondenceRecord`, `EntityType` and `CoverageRequirement` were exported. Nothing outside their
module names them (callers pass object literals), and TypeScript's declaration emit keeps a module-local interface
used in an exported signature (as `differential.ts`'s `CaseComparison` already shows), so I unexported them:
378 declarations, 383 by the old rule. `npm run check` clean; c5-obligations 9/9. Commit `82fe4f5`.

## Step 5: acceptance, probe 03 widened, the report

### What I did

- Ran the baselines on `82fe4f5` (`scripts/00-baselines-lane.out.txt`): `no differences`, 2 min wall.
- Ran the suites file by file with `scripts/04-suites.sh` (`scripts/04-suites.out.txt`, 8 min 17 s): typed 273/0,
  framework 260/0 (1 todo, the dropped 269), workbench 35/0, stdlib 93/0, tensor 109/0.
- `node tools/build-site.mjs`: built. `npm run check`: clean.
- Widened probe 03 to every coverage value: with the producer's empty list all five accept; with a supplied empty
  correspondence `partial` accepts and the others refuse with the manager's messages. I corrected the design note's
  addendum: not only `nonempty` but every coverage value is vacuous on runner-built (completed) records (step 3's
  "What I learned" said `nonempty` only).
- Wrote the report (`reference/02-report.md`).

### Why

The brief's acceptance list.

### What worked

Everything passed at the first run.

### What didn't work

Nothing. A process-list check found no process of mine still running after I stopped my monitor.

### What I learned

The suites take about 8 minutes, and the baselines between 2 and 8, depending on the machine's load.

### What was tricky

Nothing.

### What warrants a second pair of eyes

The report's section 4.

### Code review instructions

`git diff p5-base -- src tests`; `node --test tests/framework/c5-obligations.test.mjs`; the three probes.
