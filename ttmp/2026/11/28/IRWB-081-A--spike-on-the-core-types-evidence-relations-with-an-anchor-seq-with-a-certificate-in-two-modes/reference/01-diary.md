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

## Step 2: the evidence, relation and chain modules; the two chains; the law tests flipped

I wrote the three framework modules and the two domain chain modules in one pass, then flipped the nine `todo`
law tests. All nine passed on the first run.

### What I did

- `src/framework/check/evidence.ts`: `Verdict`, `Strength`, `Evidence`, `Check`, `all`, `firstDecided`, `byParts`,
  `declared`, `strengthOfMethod`. The combinators are generators driven by `drive`, so they answer with a value when
  every part did (the Tix chain runs under the synchronous driver).
- `src/framework/check/application.ts`: `Application`, `Publication`, and the three obligation forms as one
  `Check<Application>`: `functionCheck`, `differentialCheck`, `contractCheck`; `fromEnsures` picks one for an
  existing `ensures`.
- `src/framework/relation.ts`: `Relation`, `exact`, `within`, `composeRelation`, `relationOf`.
- `src/framework/strategy/chain.ts`: `step`, `seq`, `attemptStep`, `spanning`, `run`, `runSync`, `Outcome`,
  `Certificate`; one export line in `strategy/index.ts`.
- `src/typed/backend/chain.ts`: `backendChain(options)` and `symbolicSelection(check)`; export lines in
  `typed/backend/index.ts`.
- `src/tensor/chain.ts`: `inlineStep`, `splitStep`, `lowerStep`, `TIX_OBSERVATION`.
- `tests/framework/c0-laws.test.mjs`: removed `{ todo: TODO }` from the nine tests; renamed `attempt` to
  `attemptStep`; the Tix test imports `inlineStep, splitStep, lowerStep` from `dist/tensor/chain.js` in place of
  `inlinePass, splitPass` from `passes.js` and `cudaLowering` from `cuda-contract.js`.

### Why

The Tix test's raw `cudaLowering` cannot be a step of a chain whose relation composes: its relation must be
declared on the f32 words and its check marked as needing the GPU, which is the domain's statement, so the test
imports the domain's step declarations (an import-path and name change).

### What worked

`node --test tests/framework/c0-laws.test.mjs`: 10 pass, 1 todo (the surface target, left as it is). The surface
test reports 448 exported names; the prototype adds 43 (evidence 13, application 8, relation 5, chain 17).

### What didn't work

`tsc` refused `contract.ensures[0].invariant` (a `Condition` is a union with a property form) and then the direct
cast (`Conversion of type 'Condition' to type '{ invariant: DifferentialInvariant<any>; }' may be a mistake`); the
cast goes through `unknown`. `Object.entries(t.needs ?? {})` typed its values as `unknown`; cast to a record of
analysis definitions.

### What I learned

The pending application of today's runner is enough to make both modes share one prepare path; no runner code had
to be copied for needs, requires, eligible, prepare or the writes check.

### What was tricky

The first version of the failure path computed the outcome's evidence from the steps kept, which excluded the
failing step, so a rejected chain reported `holds`. The failure now conjoins the failing step's evidence.

### What warrants a second pair of eyes

`contractCheck` repeats the runner's port restriction of the correspondence requirement (`semanticCorrespondence`
with the ports' declared entities across IRs). That is runner logic in a second place until the runner itself uses
`contractCheck`.

### Code review instructions

Start at `src/framework/strategy/chain.ts` `runChain`, then `src/framework/check/application.ts`
`contractCheck`. Run `npm run build && node --test tests/framework/c0-laws.test.mjs`.

## Step 3: tests of my own for the two chains, and two fixes they found

### What I did

`tests/typed/backend-chain.test.mjs` (five tests) and `tests/tensor/chain.test.mjs` (three tests); probe
`scripts/02-open-blocks.mjs` (which projects have a block the symbolic selection check leaves open).

### What worked

After the fixes below, all eight pass. The question-3 test compares what the manager records (contract id and
version, status, every check's phase, definition, verdict and assurance, every correspondence requirement's id,
relation and entity count) for today's `lowerImageStepped` and for both modes of the chain, with and without the end
to end check: identical. Every planted bug is rejected by the step that made it in both modes; in fused mode
selection is now named by its own check, not by elimination.

### What didn't work

- `TypeError: Cannot read properties of undefined (reading 'unit')`: a contract's evidence is `all` over its
  recorded checks (the differential and the correspondence requirement), so its counts were one level down.
  `contractCheck` now lifts the counts of its one counted condition.
- `AssertionError: the sample has at least one block the symbolic check leaves open`: no project of my first sample
  has one. Probe 02 found three at r0 (lz-roundtrip, regex-nfa, sha-chacha: one loop block each); the J1 test uses
  regex-nfa.
- `1 !== 0` in the store test: fused mode retained every intermediate stage in the store, because `make` retained
  each step's input. Publication now retains only the lineage it continues, and the head and generation are
  computed at the publication point the way the runner computes them.

### What I learned

The symbolic fallback by the differential decides the same cases as J1's hand loop (`inconclusive` is "either side
hit its limit", `compare` is `agrees`) but reports a function whose every case hit the limit as `unknown`, where
the hand loop counted it as passing.

### What warrants a second pair of eyes

The law's boundary in `tests/tensor/chain.test.mjs`: an attempted step whose check fails is skipped stepwise and
rejects the fused run. That is a real difference between the modes, outside the law's domain.

### Code review instructions

`node --test tests/typed/backend-chain.test.mjs tests/tensor/chain.test.mjs` after `npm run build`.

## Step 4: the cost measurement, a profile, and one fix

### What I did

- Probe `scripts/03-cost.mjs`: seven configurations per corpus project at r0 (today's stepped, validated, validated
  with symbolic selection; the chain stepwise, fused, fused with end to end, fused with symbolic selection and end
  to end), warm-up plus five rotated rounds, forced GC, medians. `scripts/05-cost-table.mjs` makes the table
  (`various/03-cost-table.md`).
- Probe `scripts/04-profile-fused.mjs` under `--cpu-prof` on sha-chacha, for fused against validated (same checks)
  and stepwise against stepped.
- Built the spanning check's correspondence from the first and last steps' entity lists (`Application.chain`) in
  place of projecting the program and the image again with `openIR`.

### What worked

Stepwise is no slower than `lowerImageStepped` (table 0.76; under the profiler 12.81 s against 12.97 s for 8 runs,
i.e. equal). The profile attributes fused's extra cost to the stage artifacts and their completed correspondences
(`prepareCross` 2286 against 1303 ms, `createIRArtifact` 1461 against 813 ms), not to the checks
(`verifyTransformationSteps` 879 against 875 ms).

### What didn't work

- Fused fails the 5% gate against `lowerImageValidated` with the same checks: sum of medians 1.63, geometric mean
  1.42.
- I started the five-round run as `( ... ) &` inside a backgrounded shell, which detached the node process from the
  task; I noted its PIDs (3478432 shell, 3478434 node) and checked they had exited after it finished.
- A re-measurement of the fused rows alone (three rounds, `various/03b-cost-fused*.md`) gave chess-search's
  `lowerImageValidated({ selection: 'symbolic' })` 4931 ms against 1583 ms in the first run: the machine's load
  changed under the run. Wall-clock medians are not stable enough here; the script now also records the process's
  CPU time.

### What I learned

The stepwise row's 24% "gain" is noise on this machine, not code; the report claims only "no slower".

### What warrants a second pair of eyes

Whether the gate should be read on wall or CPU time on a shared machine; the report gives both.

### Code review instructions

`node --expose-gc ttmp/2026/11/28/IRWB-081-A--*/scripts/03-cost.mjs 3 > out.json`, then
`node .../scripts/05-cost-table.mjs out.json cpu`.

## Step 5: acceptance

### What I did

`npm run build`; `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`; the five suites file by file
(`node --test --test-concurrency=3 <files>`, the `*-gpu.test.mjs` files left out); `npm run check`;
`npm run format:check`; `node tools/build-site.mjs`.

### What worked

Baselines: `no differences`. Suites: framework 232 pass, 1 todo (the surface target); stdlib 70 pass; workbench 31
pass, 1 skipped; tensor 94 pass; typed 248 pass, 2 skipped; no failures. `npm run check` clean; the site builds.
`format:check` warns on six files I did not touch (`core/data.ts`, `ir/store.ts`, `typed/candela-render.ts`,
`typed/evaluate.ts`, `typed/ir.ts`, `typed/model.ts`); they warn at the base commit too.

### What didn't work

The first suite run passed `$files` unsplit under zsh (`Could not find 'tests/framework/attribution.test.mjs
tests/framework/c0-laws.test.mjs ...'`); rerun under `bash -c`.

Prettier on `tests/framework/c0-laws.test.mjs` reformatted 258 lines; reverted with `git checkout`, since that file
may change only in names and import paths. Removing `{ todo: TODO },` had left lines holding one space; deleted.

## Step 6: the CPU-time run, and the report

### What I did

Ran `scripts/03-cost.mjs 3` again over all seven configurations, recording wall and CPU time (run B,
`various/03c-*`), and wrote `reference/02-report.md`.

### What worked

Run B agrees with run A in direction: stepwise at or below `lowerImageStepped` (CPU sum 0.90, geomean 0.89); fused
with the same checks as `lowerImageValidated` 1.42 / 1.25 (CPU). The gate is met by stepwise and missed by fused.

### What didn't work

The spanning correspondence fix did not remove the end-to-end excess: on chess-search the chain's
`rv32.image-agrees` costs 3.75 s CPU, more than all of `lowerImageValidated` (2.50 s). Not attributed in the time
left; the report gives it as the first thing for lane 2A to profile.

### What warrants a second pair of eyes

Section 4 of the report (question 3) and the "take / do not take" list of section 6: they are what the coordinator
copies into 1A and 2A.

### Code review instructions

Read `reference/02-report.md`; the tests named there are `tests/framework/c0-laws.test.mjs`,
`tests/typed/backend-chain.test.mjs` and `tests/tensor/chain.test.mjs`.
