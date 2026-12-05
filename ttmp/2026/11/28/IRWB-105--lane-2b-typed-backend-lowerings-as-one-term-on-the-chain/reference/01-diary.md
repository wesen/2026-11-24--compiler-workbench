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

## Step 4: the implementation

### What I did
- `src/framework/ir/correspondence.ts`: added `traceBack` and `correspondencePairs` (moved verbatim from
  `steps.ts`, docs reworded).
- `src/typed/backend/steps.ts`: cut everything from "the pipeline" to the end (the two hand compositions, `rejected`,
  `Refused`, `endToEnd`/`endToEnds`, `locateRejectedSelection`, the moved functions); deleted `selectedWith` and
  `factsFor`; `rv32.select-symbolic` now reads `ctx.facts`; the three validator obligations return
  `equationsEvidence`, `encodingEvidence` and `symbolicSelection(check).run(ctx)`; `firstDisagreement` exported
  (the location of a refused selection); imports pruned; header updated. 1,414 -> 1,022 lines; `chain.ts` 105 -> 287.
- `src/typed/backend/chain.ts`: rewritten as the term's module: `backendTerm(options)` with `selection: 'sampled' |
  'symbolic' | 'elimination'` and `id`; `StepTrace`, `StepRejected`, `SteppedLowering` (now with `certificate`);
  `rejection(outcome, blocks, check, spanned)`; `lowerImageStepped` (stepwise; `validate: false` as `pending`, no
  store) and `lowerImageValidated` (fused; elimination unless symbolic; returns `certificate`). The prototype's
  `onApplication` and `covered` are gone (the covers construction is inline in the spanning check).
- `src/typed/backend/index.ts`: the lowerings, `StepRejected` and the types now from `chain.js`; `backendTerm`
  replaces `backendChain`, `BackendTermOptions` replaces `BackendChainOptions`; `symbolicSelection` from
  `steps.js`; `traceBack` and `correspondencePairs` re-exported from the framework.

### Why
The design note, decisions 1-5.

### What worked
`npm run check` clean on the first try; after the test call shapes (step 5), all six files pass: backend-chain 8/8
(the three former todos included), backend-steps 11/11, select-symbolic 8/8, c1-typed-evidence 10/10, c0-laws 10
pass + 1 todo (the round's surface target), c2-chain 11/11.

### What didn't work
`npx prettier --write` on `tests/framework/c0-laws.test.mjs` reformatted 250 lines: that file was not
Prettier-formatted at the base. Restored it from `p2w2-base` and re-applied the three edits by hand.

### What I learned
`rejection`'s three rules (refused step or the wrapper's blame; `refused.id` or a contract's failing check; the
obligation's problems or the located case) give exactly today's step and check names on every plant the tests
pin, in both modes.

### What was tricky
- In fused mode the refused outcome's certificate chain holds exactly the steps discharged before the refusal, so
  "trace through the steps before the refused one" is `certificate.chain` in both modes; a spanning refusal blamed
  on selection traces through nothing (selection is first).
- The located selection uses the stage the outcome holds: the refused report's `candidate` (stepwise, sampled) or
  the accepted select report's `result.artifact` (fused, elimination).

### What warrants a second pair of eyes
- `lowerImageValidated`'s certificate under elimination has strength `declared` (selection's step has no
  obligation), although the spanning check established the end-to-end claim (design note, Later).
- The brief asked that a sampled selection rejection "still re-runs `locateRejectedSelection`"; it is located on the
  outcome's candidate instead (design note, decision 3).

### Code review instructions
Start with `src/typed/backend/chain.ts` (`backendTerm`, `rejection`, the two wrappers), then the `ensures` of
`backendSteps` in `steps.ts`. `npm run build && node --test tests/typed/backend-chain.test.mjs`.

## Step 5: the test call shapes

### What I did
- `tests/typed/backend-chain.test.mjs`: the three IRWB-105 tests lose `todo`; `B.backendChain` -> `B.backendTerm`;
  the first test compares stepwise and fused with `lowerToImage`'s image and pairs (it compared them with the two
  lowerings, which are now the term itself); question 3 compares the two modes' records with each other as before
  and now also pins the contracts recorded (`rv32.select`, plus `typed.lower-rv32` with `endToEnd`), since
  `lowerImageStepped` is no longer an independent implementation; the coalescing skip's comment points at the new
  test.
- `tests/typed/backend-steps.test.mjs`: the `endToEnd` test pinned "a fifth application" (`rv32.end-to-end` in
  `steps`); the end-to-end check is now the chain's spanning check, so the test pins three steps and reads the
  spanning evidence (`typed.lower-rv32` holds) and the result revision from the certificate.
- `tests/framework/c0-laws.test.mjs` (Typed law): `backendChain` -> `backendTerm`, and the image compared with
  `lowerToImage` instead of `lowerImageStepped` (the same self-comparison).
- `tests/framework/c2-chain.test.mjs`: `B.backendChain` -> `B.backendTerm` (three calls). Not in the brief's list;
  the rename needs it.

### Why
The brief: compare against `lowerToImage` where a comparison became one of a thing with itself, and update a test
that asserts behaviour the step changes.

### What worked
All pass (step 4).

### What didn't work
Nothing.

### What I learned
`lowerToImage`'s pairs equal the chain's composed pairs on the sample, as `backend-steps` already showed for the
stepped lowering.

### What was tricky
Nothing.

### What warrants a second pair of eyes
The `backend-steps` end-to-end test is the one test whose assertions changed in substance (a fifth application no
longer exists).

### Code review instructions
`git diff p2w2-base -- tests/`.

## Step 6: the cost against the base build

### What I did
Copied probe 01 into `scripts/03-mode-cost.mjs`, changed it to load two trees in one process: the base build
(`BASE`, my fresh `git archive p2w2-base` build in the scratchpad) and this tree. Today's `lowerImageStepped` against
this tree's (the term stepwise), today's `lowerImageValidated(..., { selection: 'symbolic' })` against this tree's
(the term fused), each side lowering blocks its own tree built (the revisions are checked equal, and the four
images too). One warm-up, 5 interleaved rounds rotated per round, a fresh manager per run, CPU user + system.
`node --expose-gc`, whole corpus (50 projects).

### Why
The brief's gate: each at or under 1.05x by geometric mean over at least 5 interleaved rounds.

### What worked
Before relying on it, a minimal probe: loading both trees' vendor scripts into one realm (`installVendor` twice,
`vm.runInThisContext` of the same classic scripts) works; a 1-round run on first-steps and regalloc-lab completed
with equal images. The full run (`scripts/03-mode-cost.out.txt`):

| Pair | Sum of medians | Geometric mean | Projects over 1.05x |
|---|---:|---:|---:|
| stepwise / stepped | 0.996 | **1.007** | 15 |
| fused / validated | 0.984 | **1.021** | 21 |

Both under the gate.

### What didn't work
Nothing.

### What I learned
The wrappers cost what the chain costs: 2A measured the chain itself at 1.029 / 0.996 against the same lowerings.

### What was tricky
The machine was shared: load average 8.2 at the start and 5.1 at the end (`uptime` in the task output). Per
project ratios over 1.05 are mostly small projects (under 100 ms), where five rounds are noise; the aggregate is the
gate.

### What warrants a second pair of eyes
The run under load. A rerun on a quiet machine would tighten the per-project numbers.

### Code review instructions
`BASE=<a build of p2w2-base> node --expose-gc ttmp/2026/11/28/IRWB-105-*/scripts/03-mode-cost.mjs 5`.

## Step 7: the gates and the report

### What I did
Ran the baselines check, the five CPU suites, `node tools/build-site.mjs` (outputs in `scripts/04-*` to `06-*`),
checked the validated certificate's strength under both selections, and wrote `reference/02-report.md`.

### Why
The brief's acceptance, on the last commit.

### What worked
`no differences`; typed 266 pass / 2 skipped, framework 246 pass / 1 todo, workbench 34 / 1 skipped, stdlib 93,
tensor 103; site built. Names 386, lines 42,181.

### What didn't work
Nothing.

### What I learned
Under elimination the certificate is `holds/declared` (report, finding 1).

### What was tricky
Nothing.

### What warrants a second pair of eyes
Findings 1 and 2 of the report.

### Code review instructions
Read the report; rerun the gates from its table.
