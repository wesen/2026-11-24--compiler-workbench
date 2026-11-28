---
Title: 'Diary: IRWB-081-A, the spike on the core types (Opus cell)'
Ticket: IRWB-081-A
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
Summary: "Chronological diary of the lane 0C spike: evidence, relations with an anchor, seq in two modes, two chains ported."
LastUpdated: 2026-11-28T00:00:00-05:00
WhatFor: "Reviewing how the spike was built, what failed and what to check."
WhenToUse: "When reviewing the spike or continuing it in lanes 1A and 2A."
---

# Diary: IRWB-081-A

## Step 1: reading, the first probe, the design note

I read the brief, the IRWB-079 design doc (sections 1-4, 7 and 13), the law tests of lane 0A
(`tests/framework/c0-laws.test.mjs`), the runner (`src/framework/passes/transformation.ts`), the backend chain
(`src/typed/backend/steps.ts`: `backendSteps`, `lowerImageStepped`, `lowerImageValidated`,
`checkSelectionSymbolic`), the Tix passes, meaning gate and CUDA lowering, and the manager's contract path
(`verifyTransformationSteps`, `PreparedTransformation`, `publishAccepted`). Then one probe of today's cost, and the
design note, committed before any code.

### Prompt Context

The task (the brief, `ttmp/2026/11/27/IRWB-039--*/various/prompts/c0-spike/claude/IRWB-081-A.md`), quoted in its
central part:

> Your task: lane 0C, the spike on the core's types (design doc sections 4 and 7.2). [...] This spike tries the
> three new parts on two real chains before anything is migrated: evidence (`Verdict`, `Strength`, `Evidence`,
> `all`, `firstDecided`, `byParts`, section 4.3), relations with an anchor (`Relation`, `composeRelation`, section
> 4.4), and `seq` with a certificate in two modes (`run`, `seq`, `attempt`, `stepwise` and `fused`, section 4.6).
> 1. Prototype the types additively [...] 2. Port two chains onto them [...] 3. The question to settle with
> evidence: can a function check, a differential and a v6 contract definition all be one `Check` without losing
> what the analysis manager records today (executions, their checks, the correspondence requirement)? [...]
> 4. The law tests [...] Remove the `todo` option from each test your prototype satisfies. You may adapt names and
> import paths in them, and nothing else [...] 5. Measure the cost: `stepwise` against `lowerImageStepped` and
> `fused` against `lowerImageValidated`, on every corpus project at r0. The gate is within 5% of today's time.

### What I did

- Created the ticket with `docmgr ticket create --ticket IRWB-081-A ...`.
- Probe `scripts/01-baseline-timings.mjs`: one warm run, then one timed run of each of today's compositions per
  corpus project at r0, the cost of composing the stepped chain's correspondence, and `coverEntries`.
- Wrote `design/01-design-note.md`.

### Why

The note fixes the decisions everything after copies (the brief says the winner's prototype starts lanes 1A and
2A), so it comes first. The probe was needed for decision 3 of the note: whether a certificate may compose the
correspondence eagerly.

### What worked

The probe ran on all 40 projects; the stepped and validated images agree on all of them. Composing the
correspondence is the expensive part of the stepped lowering: chess-search 7262 ms of 11797 ms, sha-chacha 1524 of
2896, f32-dsp 970 of 1301; `coverEntries` for the same pairs costs 46, 6 and 9 ms.

### What didn't work

The probe's first run failed on the relative path: `Cannot find module '.../ttmp/tools/node-vendor.mjs'`. The
ticket's `scripts/` is six levels below the worktree root, not five; fixed with `sed`.

### What I learned

- `strategy/builders.ts` already exports `attempt` (a plan node builder), so the sketch's `attempt` cannot be
  re-exported from `strategy/index.ts` beside it: the design note renames it `attemptStep`.
- Today's runner allows one v6 contract per application and binds it to the application's ports and
  correspondence. That is exactly what prevents a fused application from carrying its steps' contracts, and it is
  where question 3 is decided.
- `runTransformation` with `pending` already runs needs, requires, eligible, prepare and the writes check and stops
  before the ensures, publishing nothing: it is the "make the candidate in memory" half of both modes.

### What was tricky

The single-run timings are noisy (constants: stepped 477 ms, validated 61 ms; a second look shows the warm-up run
does not warm everything). The cost table must use interleaved repetitions and medians.

### What warrants a second pair of eyes

Decision 7 of the design note (the strength of a failed conjunction) departs from the design doc's wording.

### Code review instructions

Read `design/01-design-note.md`; run `node ttmp/2026/11/28/IRWB-081-A--*/scripts/01-baseline-timings.mjs` after
`npm run build`.
