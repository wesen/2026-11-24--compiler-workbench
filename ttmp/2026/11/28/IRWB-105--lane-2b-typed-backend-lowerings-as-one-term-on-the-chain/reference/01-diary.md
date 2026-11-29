---
Title: Diary
Ticket: IRWB-105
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
Summary: "Work history of lane 2B: Typed's backend lowerings as one term on the strategy chain."
LastUpdated: 2026-11-29T17:10:00-05:00
WhatFor: "Following and reviewing IRWB-105 step by step."
WhenToUse: "When reviewing the lane's commits."
---

# Diary

## Step 1: reading the brief, the guide and the merged chain

Read the brief in full, then the phase 2 guide (sections 1-3, 5, 9, 10, 11), the round design (4.4-4.6, 13.1), the
merged chain (`src/framework/strategy/chain.ts`), the runner's phases (`prepareApplication`, `dischargeChecks` in
`passes/transformation.ts`), the reports of IRWB-100-B and IRWB-104, `src/typed/backend/steps.ts` and `chain.ts`,
and the five pinning tests plus `tests/framework/c2-chain.test.mjs`, which also calls `backendChain`.

### Prompt Context

The task, quoted from the brief: "Make `lowerImageStepped` and `lowerImageValidated` (`src/typed/backend/steps.ts`)
two modes of one term, `backendTerm(options)`, as guide 5.1 sketches, keeping both functions' signatures and their
errors: stepwise for `lowerImageStepped`, with `validate: false` as `pending`; fused for `lowerImageValidated`
(selection by elimination, the end-to-end check as a `spanning` check); coalescing as
`attemptStep(step(coalesce))` with the default tolerance, so the planted coalescing bug is rejected in both modes;
`StepRejected` built from the outcome and certificate [...]; `rv32.select-symbolic` reads `facts` from its context:
delete `selectedWith` and `factsFor`; the validators return their `Evidence` so their premises reach the
certificate; `traceBack` and `correspondencePairs` move to `src/framework/ir/correspondence.ts`, re-exported from
the backend barrel; `typed/backend/chain.ts` merges into the term's module [...]; delete the two hand compositions
and their helpers." Plus todo tests first, the cost gate (1.05x geometric mean, 5 interleaved rounds against a base
build), the two numbers, the baselines and the suites.

### What I did
- Checked `git merge-base --is-ancestor p2w2-base HEAD` (ok) and that the guide exists in the worktree.
- Measured the base: 384 exported framework names (`c0-laws`), 42,358 lines (framework 12,368, Typed 24,666, Tix
  5,324).
- Built the base for the cost comparison in a fresh scratch directory: `git archive p2w2-base | tar -x -C
  <scratchpad>/irwb105-base`, `node_modules` symlinked, `npx tsc -p tsconfig.json`.

### Why
The chain API differs from the guide's sketch in places; the code is authoritative, so every decision below is
read off `chain.ts` and `transformation.ts`.

### What worked
- `step(t, { obligations: [] })` replaces the declared ensures (`phase.checks ?? t.obligations.ensures`): selection
  by elimination is expressible without a new concept.
- A function `ensures` answering `Evidence` keeps it as the obligation's `check`, and its record (`detail`) as the
  obligation's `evidence` and the error's evidence: today's records stay.

### What didn't work
Nothing yet.

### What I learned
- `c2-chain.test.mjs` (a framework test outside my named list) calls `B.backendChain` three times; renaming the
  term to `backendTerm` needs those call shapes changed too.
- `backend-steps.test.mjs` pins `canonical(validated.correspondence) === canonical(imageCorrespondence)` and "a
  fifth application" for `endToEnd`: two places where the term's record differs from today's.

### What was tricky
Deciding the blame of a spanning refusal: today the stepped lowering names `rv32.end-to-end` and the validated one
names `rv32.select`, also under `selection: 'symbolic'`. The blame therefore belongs to the wrapper, not to the
selection mode.

### What warrants a second pair of eyes
The base has 384 names and 42,358 lines; p2-base had 42,220. This lane adds two framework names by the brief.

### Code review instructions
Nothing to review yet.

## Step 2: probe 01 and the design note

### What I did
Wrote `scripts/01-probe-assumptions.mjs` against the base build and the design note
(`design-doc/01-backend-term-design-note.md`); committed both (ab4410d).

### Why
The design relies on three facts of the merged chain: J1's premises in the certificate, how a refused contract
names its check, and that a refused outcome carries the candidate.

### What worked
`scripts/01-probe-assumptions.out.txt`: (a) the chain's certificate for div-checks under symbolic selection has 3
premises, 2 of them range facts, in both modes (the validators' four premises are missing: they return
`CheckResult`); (b) a sampled selection plant: `refused = { phase: 'ensures', id: 'rv32.select' }`, the obligation's
method `contract`, its failing part `rv32.mach-agrees` (today's check name), the outcome's `candidate` is the
selected stage; (c) the spanning check's obligation is `typed.lower-rv32`.

### What didn't work
The probe's first run resolved the repository root one level short (`'../../../../..'`):
`Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../ttmp/tools/node-vendor.mjs'`. Fixed to six levels.

### What I learned
A contract's check name is recoverable from its evidence (the failing part's claim), so `refused.id` plus that rule
gives every check name the tests pin.

### What was tricky
Nothing.

### What warrants a second pair of eyes
Decision 3 of the note: the selection rejection is located on the outcome's candidate rather than by re-selecting
(`locateRejectedSelection`), which the brief names.

### Code review instructions
Read the design note; run `node ttmp/2026/11/28/IRWB-105-*/scripts/01-probe-assumptions.mjs` after a base build.

## Step 3: the todo tests

### What I did
Added three `todo` tests at the end of `tests/typed/backend-chain.test.mjs`: the coalescing plant rejected in both
modes (the term on bytecode-vm, and both lowerings with `StepRejected` at `rv32.coalesce` by `rv32.equations`);
`StepRejected` from both lowerings names the same step and traces to the same statements and entities, every plant
on a project it strikes; `lowerImageValidated`'s certificate under symbolic selection lists a range-fact premise and
the equation and decoding premises, and equals the stepped lowering's premises.

### What worked
On the base (`scripts/02-todo-tests-before.out.txt`): 5 pass, 3 todo, all three failing: `B.backendTerm is not a
function`; `coalesce-interfering: the same entities` (today the validated lowering traces through no
correspondence); `Cannot read properties of undefined (reading 'evidence')` (no certificate on the result).

### What didn't work
Nothing.

### What I learned
The second test fails today on substance, not only on a name: the two lowerings trace a coalescing problem to
different entities.

### What was tricky
Choosing a project per plant: regalloc-lab does not coalesce, so the coalescing plant runs on bytecode-vm.

### What warrants a second pair of eyes
Whether comparing `entities` as well as `statements` is stronger than the brief asks (it is; it passes after).

### Code review instructions
`node --test tests/typed/backend-chain.test.mjs` on the base build: three todos fail.
