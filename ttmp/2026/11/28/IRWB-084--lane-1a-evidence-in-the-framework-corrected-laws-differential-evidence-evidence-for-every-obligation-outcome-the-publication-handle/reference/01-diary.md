---
Title: Diary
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
Summary: "Chronological diary of lane 1A (IRWB-084): evidence in the framework."
LastUpdated: 2026-11-28T18:26:51.547064704-05:00
WhatFor: "Reviewing how lane 1A was built, step by step."
WhenToUse: "When reviewing the 1A diff or continuing its work."
---

# Diary: lane 1A, evidence in the framework

## Step 1: reading, the base measured, the design note

I read the brief, the intern guide (sections 1-4 and 9), the design's sections 4.3, 4.5, 13.1 and 13.2, and the
code the guide cites (`check/evidence.ts`, `check/application.ts`, `passes/transformation.ts`, `define-pass.ts`,
`contracts/differential.ts`, the `CheckResult` type, the manager's execution record and `snapshot`). Then I measured
the base and wrote the design note before changing code.

### Prompt Context

The task, quoted once: "Phase 0's spike (IRWB-081-A) merged prototype types in `src/framework/check/` and showed
that a function check, a differential and a v6 contract can all be one `Check`, with a publication handle. This lane
makes that the framework's own evidence path, beside today's, with existing behaviour unchanged. 1. Evidence ...
with the laws as phase 0 corrected them ... 2. The differential returns `Evidence` with `counts` (unit `case`) ...
3. The runner records evidence for every obligation ... 4. `Outcome` as a value ... `runTransformation` keeps
throwing ... 5. The publication handle ... Rename nothing in `check/` ... Do not add `check/` to the `contracts/` or
`strategy/` barrels ... Decision point: if the `Outcome` generator would duplicate most of `runTransformation`,
factor the shared steps and say how in your design note." (brief `prompts/c1-1a/claude/IRWB-084.md`).

### What I did

- Created the ticket with docmgr (`docmgr ticket create --ticket IRWB-084 ...`), the design note and this diary.
- Ran the baselines at the base: `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` printed
  `no differences`, in 81 s wall (output in `scripts/00-baseline-at-base.out.txt`).
- Wrote probe `scripts/01-manager-records.mjs` (fact ids, analysis ids and execution shapes after `O2` on four Typed
  projects, and on the one property contract in `src/`, the labs expression contract) and saved its base output
  (`scripts/01-manager-records.base.out.txt`). Typed's O2 records no property facts at all; the labs contract
  records two (`fact-2e02712e…`, `fact-10a58aad…`).
- Wrote the design note (`design-doc/01-design-note-evidence-in-the-framework.md`).

### Why

The brief asks for the design note first. The probe makes the "which fact ids change" question of the brief a
measurement instead of a reading.

### What worked

The base is clean, and the code matches the guide's line references.

### What didn't work

Nothing failed in this step.

### What I learned

- `runTransformation`'s contract path calls `verifyTransformationSteps` with no `invocationId`, while the spike's
  `contractCheck` numbers it from a module-global counter. To tell `rejected` from `undecided` for a contract the
  runner has to find the rejected execution; that needs an id (or an `analysis-manager.ts` change, not mine).
  `tests/framework/one-runner.test.mjs:266` deep-compares the executions of two runs on fresh managers, so a global
  counter would break it: the id must be numbered per manager.
- `TransformationResult.contract` (the prepared execution, or the last function check's raw `CheckResult`) is read
  by `typed/program.ts:308` and two tests, so the runner must keep both raw values beside the evidence.
- The manager's own `checkResult` (`analysis-manager.ts:214`) is a module-local helper; I name the new public one
  `toCheckResult`.
- `immutable` (core/data.ts) rejects `undefined` values, so every optional evidence field is spread conditionally.

### What was tricky

Deciding where requires evidence goes: recorded per obligation, but not part of `result.evidence`.

### What warrants a second pair of eyes

The `invocationId` field the runner's contract executions now carry (design note 2.5), the one record change.

### Code review instructions

Read the design note; nothing in `src/` changed in this step.

## Step 2: the laws' doc comment, `CheckResult.verdict`, the tally as Evidence

The first code change: `check/evidence.ts` states `firstDecided`'s corrected law (the graded order, the
precondition, a proof sketch) and gains `toCheckResult` and `verdictOf`; `CheckResult` gains an optional `verdict`;
the differential's `tally` fills the `Evidence` fields and its invariant's `result` is `toCheckResult(tally)`.

### What I did

- `src/framework/check/evidence.ts`: doc comment at `firstDecided`; `toCheckResult(e)`; `verdictOf(r)`.
- `src/framework/contracts/types.ts`: `CheckResult.verdict?: Verdict` (a type-only import from `check/`).
- `src/framework/contracts/differential.ts`: `DifferentialEvidence extends Evidence`; `tally` adds `claim`,
  `verdict`, `strength: 'sampled'`, `premises`, `counts` (unit `case`), `witness`, `reason`; the reason texts are
  moved from `result` into `tally` unchanged.

### Why

Design note 2.1 and 2.2: `ok` derived from a verdict, by construction, in the framework's own producer.

### What worked

`npx tsc --noEmit -p .` clean at once. The layering test allows `contracts/` to import `check/` (its only rule on
`contracts/` is about `core/`).

### What didn't work

Nothing here.

### What I learned

`Check.validate` (`contracts/definitions.ts:300`) checks only `ok` and `reason`, so an extra `verdict` passes the
manager's validation; the manager builds its `CheckEvidence` from `ok`, `reason` and `evidence` explicitly, so the
verdict itself is not copied into execution records (the tally's new fields are, inside `evidence`).

### What was tricky

`maxCounterexamples: 0` gives a disagreeing tally with no counterexample; `witness` is then absent (spread only when
one exists), because `immutable` rejects `undefined`.

### What warrants a second pair of eyes

That every reader of `DifferentialEvidence` tolerates the added fields (the guide found no literal comparison).

### Code review instructions

`git show 20ba314 -- src/framework/check/evidence.ts src/framework/contracts/`.

## Step 3: the runner returns an Outcome; contracts and functions through shared steps

### What I did

- `src/framework/check/application.ts`: `functionSteps(e, app)` and `contractSteps(def, app, options)` are the step
  functions both the `Check` constructors and the runner use. `contractSteps` owns the one copy of the port
  restriction, numbers its `invocationId` per manager (a `WeakMap`), holds the prepared execution in
  `app.publication`, and returns `{ evidence, prepared?, error? }`. `Publication.prepared` is new.
  `fromDifferential` takes the tally's own fields; `fromCheckResult` uses `verdictOf`.
- `src/framework/passes/define-pass.ts`: `publishAccepted` takes a `Held` (`commit`, `rollback`); a
  `PreparedTransformation` still fits, keeping `discardEvidence`'s rule.
- `src/framework/passes/outcome.ts` (new): `Outcome` and `orThrow`.
- `src/framework/passes/transformation.ts`: `runApplication` is the old body returning outcomes;
  `runTransformation` is `return orThrow(yield* runApplication(...))`; `applyOutcome`, `applyOutcomeSync`;
  `ObligationEvidence.check`; `TransformationResult.evidence`; the runner builds one `Application` and runs every
  ensures through the shared steps; preservation claims become evidence parts.
- `src/framework/passes/index.ts`: exports `outcome.js`.

### Why

Design note 2.3-2.5. The decision point of the brief: the `Outcome` generator would have duplicated the whole
lifecycle, so it *is* the runner, and the throwing one is a one-line wrapper.

### What worked

After the fix below, `tests/framework/one-runner.test.mjs` (7), `transformation-drivers.test.mjs` (9),
`c0-laws.test.mjs` (10 + its 1 pre-existing todo), `tests/typed/backend-chain.test.mjs` (5) and
`tests/tensor/chain.test.mjs` (3) all passed on the first build.

### What didn't work

- My first splice of the runner body used a Python heredoc that read the body from `/dev/stdin`; since the script
  itself came from stdin, it inserted the script's own text in place of the runner. Caught by `grep -n` before any
  build; I wrote the body to a scratch file and spliced it by line numbers.
- `tsc`: `Type '{ status: "rejected" | "undecided"; ... }' is not assignable to type 'Outcome<S, any>'` — a union
  status does not distribute over the union's members. I restructured `Outcome` so that "refused with an error"
  (`rejected | undecided`, with `error`) is one member and "owed" (`undecided`, with `result`) another.

### What I learned

The strategy chain passes a fake `PreparedTransformation` to `publishAccepted` (`strategy/chain.ts:276-280`), so the
new `Held` parameter must still accept one, `execution.status` included.

### What was tricky

Keeping the cleanup identical: each non-accepted outcome is returned from inside the same `try`, after setting the
same rollback reason the `catch` sets for a throw (`Pass <id> rejected: <message>`), so `finally` rolls back with the
same text, and invalidates the preservation analyses exactly when today's throw would.

### What warrants a second pair of eyes

- A contract fault before verification began (no execution recorded) is still wrapped as `contractRejected` and
  thrown, as today; it is not an outcome.
- `functionSteps` reads a function that answers nothing as `{ ok: false }`, which gives today's error
  (`Candidate rejected`).

### Code review instructions

`git show 20ba314 -- src/framework/passes/ src/framework/check/application.ts`; start at `runApplication`'s ensures
loop and `refused`.

## Step 4: the tests, and three measurements against the base build

### What I did

- `tests/framework/c1-evidence.test.mjs`: 7 tests (the `all` rows; `firstDecided` monotone by enumeration of every
  list of up to three checks under the precondition and every improvement, 100+ cases; the 13.1 counterexamples;
  the tally; evidence per obligation form; each status under both drivers with `orThrow` equal to
  `applyTransformation`'s error and literal messages from the base code; accepted, unchanged and owed).
- Built the base commit (`git archive 8bf72fc src tsconfig.json package.json`) into a scratch directory and ran:
  - probe 02 (`scripts/02-error-shapes.mjs`): the error and the manager's snapshot of `applyTransformation` and
    `applyTransformationSync` on the 8 non-accepted cases, base build against this lane's;
    `02b-compare-error-shapes.py` prints the structural difference: 24 lines, every one a tally field added inside a
    check's `evidence` (`claim`, `counts`, `premises`, `reason`, `strength`, `verdict`), in the one case with a
    differential inside a contract. Errors (type, code, message, evidence, cause) are identical in all 16 runs.
  - probe 01 again (`01-manager-records.lane.out.txt`): heads, fact ids and analysis ids unchanged; executions gain
    `invocationId` and the tally's fields.
  - probe 03 (`scripts/03-runner-cost.mjs`): ms per application of Tix inline on attention, alternating base and
    lane builds, 6 rounds of 2,000.
- `node .../02-baselines.mjs check`: `no differences`.

### Why

The brief asks for `orThrow` equal to today's behaviour. Inside this lane `applyTransformation` itself goes through
`orThrow`, so comparing the two would be circular; probe 02 compares with the base build's own runner.

### What worked

Every new test passed except one, on the first run (below). Probe 02 shows equal errors; probe 01 shows no fact id
change (the brief's question: none change, since the only property in `src/` is the labs one, whose checker is not
a differential).

### What didn't work

- The test `applyOutcome gives each status` failed: `undecided.obligations[0].check.counts` was `undefined` for a
  rejected contract with a differential inside. `contractSteps` gave the contract its one counted condition's
  `counts` only on acceptance. I moved that rule into `countedShare` and applied it on both paths.
- My first base build went into `scratchpad/base`, which already existed with files from someone else's earlier
  work (`src/framework/ir/patterns.ts` and two others, dated 2026-11-27); its exported-name count read 509. I rebuilt
  in a fresh `scratchpad/irwb-084-base` (checked absent first) and reran probes 02 and 03 there. The tracked modules
  never import those files, so the first probe-02 run gave the same output.

### What I learned

Base: 42,244 lines in `src/framework` + `src/typed` + `src/tensor`, 448 exported names in `src/framework`. This lane:
42,611 (+367) and 459 (+11: `toCheckResult`, `verdictOf`, `functionSteps`, `contractSteps`, `ContractRun`, `Held`,
`Outcome`, `orThrow`, `runApplication`, `applyOutcome`, `applyOutcomeSync`).

### What was tricky

Making the monotonicity test exhaustive but bounded: a check is (strength, verdict when it decides, whether it
decides); the precondition fixes one verdict per strength level, and an improvement is a superset of deciding checks.

### What warrants a second pair of eyes

The order `below` in the test is the graded order exactly as the doc comment states it.

### Code review instructions

`node --test tests/framework/c1-evidence.test.mjs`; for probe 02, build the base as above and run
`node scripts/02-error-shapes.mjs <base dist>` and `python3 scripts/02b-compare-error-shapes.py`.

## Step 5: the suites; one existing test updated

### What I did

Ran every acceptance suite one file at a time under bash (`scripts/04-suites.sh`, output in `04-suites.out.txt`,
18.5 min under load): typed 248/0, framework 236/3, workbench 31/0, stdlib 70/0, tensor (no GPU files) 94/0, labs
67/0. `npm run check` clean; `node tools/build-site.mjs` built.

### What didn't work

`tests/framework/cross-transformation.test.mjs` failed three tests, each a literal of a result's exact shape:
`Object.keys(result).sort()` lacked `'evidence'` (`:148`), and two `deepEqual(result.obligations, [...])` literals
lacked the new `check` (`:217`, `:276`), e.g.

```text
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+     check: { claim: 'counted', method: 'declared', premises: [], reason: 'owed: the code only', ... }
```

### What I did about it

This step is meant to add these fields, so I updated the three assertions to state the new fields in full (the
function check's evidence, and the owed one's `unknown/declared`, `owed: the code only`), keeping every old field.
The file then passed 6/6 and the framework suite 239/0.

### What I learned

The guide's "no test compares a literal" covered `DifferentialEvidence`; the result's own shape is pinned here.

### What warrants a second pair of eyes

That updating, not weakening: each old field is still asserted, and the new ones literally.

### Code review instructions

`git show 9025d55`.

## Step 6: the final checks and the report

### What I did

- Rebuilt and reran the baselines on the last code: `no differences` (`scripts/00-baseline-final.out.txt`).
- Reran probe 03 against the clean base build: median 1.949 ms (base) and 1.956 ms (lane) per application, inside the
  noise of a machine at load average 17.
- Wrote the report (`reference/02-report.md`).

### What I learned

The baselines' own timing line (`inline on attention 0.562 -> 1.265 ms`) moved between 1.24 and 1.56 ms over my
three runs, base included; it is informational and load-dominated, which is why probe 03 alternates the two builds.

### What was tricky

Waiting on a zsh `time` line: zsh prints `... total`, not bash's `real`, so my first wait loop would never have
ended; I stopped it and waited on `total`.

### Code review instructions

Read the report; `git log --oneline 8bf72fc..` lists the lane's commits.
