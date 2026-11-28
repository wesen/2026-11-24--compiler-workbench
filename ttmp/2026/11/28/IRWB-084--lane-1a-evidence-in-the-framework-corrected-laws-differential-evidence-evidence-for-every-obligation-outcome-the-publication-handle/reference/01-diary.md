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
