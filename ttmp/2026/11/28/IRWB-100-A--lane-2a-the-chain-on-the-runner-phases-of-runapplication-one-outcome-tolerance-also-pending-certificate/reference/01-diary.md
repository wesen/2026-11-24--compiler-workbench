---
Title: Diary
Ticket: IRWB-100-A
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
Summary: ""
LastUpdated: 2026-11-29T15:26:35.292640321-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: read the brief and the guide, profile the fused cost, write the design note

I read the brief, the phase 2 guide (sections 1-4, 9, 10, 11) and the IRWB-079 design (4.4-4.6, 13.1), then the
code the lane owns. Before designing (f) I profiled the fused chain on chess-search, because the brief asks for
that first and the answer decides what laziness has to cover.

### Prompt Context

**User prompt (verbatim):** the brief at
`ttmp/2026/11/27/IRWB-039--.../various/prompts/p2-a/claude/IRWB-100-A.md` (lane 2A: "Make [the chain] a loop over
the real runner's phases, as guide section 4.2 (a)-(h) proposes", decisions 2A-1..2A-5, the deletions of finding
23, nine `todo` tests first, the cost gate, the name count at or below 384, the baselines, the suites).

**Assistant interpretation:** split `runApplication` into prepare / discharge / publish, rebuild `runChain` on
them, make fused mode lazy enough to pass a 1.05 geometric-mean gate, delete the chain's copies.

**Inferred user intent:** one runner, so lanes 2B, 2C-2 and 2D inherit preserves, added obligations, a tolerance
they choose and an "owe all" mode.

### What I did
- `git merge-base --is-ancestor p2-base HEAD`: OK. The guide was missing at p2-base; the coordinator's message
  pointed to 3879b3f (ttmp only), and I fast-forwarded to it (`git diff --stat 2b32508 HEAD -- src tests`: empty).
- Created the ticket with docmgr under `ttmp/2026/11/28/`, copied probe 01 to `scripts/01-mode-cost.mjs`.
- Wrote `scripts/02-profile-pair.mjs` (one pairing under `--cpu-prof`), `03-prof-summary.mjs` (self and
  inclusive time from a `.cpuprofile`), `04-stage-costs.mjs` (per-stage representation costs).
- Starting numbers: 384 exported names (`node --test tests/framework/c0-laws.test.mjs`), 42,220 lines.

### Why
The gate is the riskiest acceptance item; I wanted to know what to make lazy before writing the split.

### What worked
`04-stage-costs.mjs chess-search 5` (medians, ms): select raw 106, allocate raw 101, encode raw 70; artifacts:
selected 410, physical 388, image 630; correspondence completion: selected 543, physical 281, image 282; the
end-to-end cover correspondence 571. The profile (`03`) agrees: `createIRArtifact` 4462 vs 4022 ms inclusive,
`makeCorrespondence` 3092 vs 1381, `covered` 1541 inside `contractSteps`.

### What didn't work
Nothing failed. The first `cpu-prof` runs are noisy (2.7-3.7 s for the same configuration in three runs), so the
gate will need the interleaved rounds the brief asks for.

### What I learned
Making a stage an artifact costs four times the stage function itself. The fused excess is ~1.9 s on
chess-search: two intermediate artifacts (0.8 s) and three completed correspondences (1.1 s). The 3.75 s phase 0
attributed to the end-to-end check is mostly `covered` (the cover correspondence, 0.57 s, equal on both sides)
plus the contract itself; it is not the excess.

### What was tricky
`covered` reads `chain[0].sourceEntities` and `chain[last].targetEntities`; a plain lazy getter on the whole
correspondence would complete two of the three correspondences anyway. The lazy correspondence must give the
entity lists without completing the entries.

### What warrants a second pair of eyes
The stand-in artifact (design note 5): checks see the producer's plain value, not the canonical frozen copy,
exactly as `lowerImageValidated`'s checks do.

### Code review instructions
Read `design-doc/01-design-note-the-chain-on-the-runner-s-phases.md`; rerun
`node --expose-gc scripts/04-stage-costs.mjs chess-search 5`.

## Step 2: the nine statements as todo tests

`tests/framework/c2-chain.test.mjs` states the guide's items 1-9 (section 4.5) against the API of the design
note, each marked `todo: 'IRWB-100-A: the chain is not on the runner yet'`. Committed before any source change.

### What I did
Wrote the nine tests; fixtures reused from `c1-evidence` (the toy `cse` on the expression lab),
`outcome-consumers` (lvn lying about `loops` on value-numbering) and probe 05 (the planted coalescing bug on
bytecode-vm and sha-chacha).

### Why
The brief asks for the tests first, failing for the stated reason.

### What worked
`node --test --test-reporter=tap tests/framework/c2-chain.test.mjs`: 9 todo, 0 pass, 0 fail. The reasons, item by
item: 1 `stepwise: preserves:typed.cfg` (no preservation part); 2 no evidence parts (the meaning contract did not
run: `also` is unknown); 3 `bytecode-vm stepwise` accepted where rejected is expected (probe 05); 4 not
undecided (no `pending`); 5 `Pass c2.cse must declare its relation: 'exact' or 'tolerance'`; 6 the contract could
not bind `origin` without `inputs`; 7 the Evidence answer is read as a `CheckResult` without `ok` (rejected); 8
and 9 the chain's outcome has no `result`.

### What didn't work
My first fixture read `p.source.meta.inputs`; `Program.source` is the text. `Program.inputs` is what
`applyWithOutcome` passes to `optimizationContract`; fixed before committing.

### What I learned
Item 6 is a real observable: the meaning contract's port `origin` is bound only through the `inputs` bag today.

### What was tricky
Item 3 needs both projects' plants to strike; the test asserts at least one does, as probe 05 found three.

### What warrants a second pair of eyes
Item 9 compares `result.obligations` with `deepEqual`, including the contract's recorded checks; fresh managers
number invocations alike, so the records should be equal.

### Code review instructions
`node --test tests/framework/c2-chain.test.mjs` (9 todo at this commit).

## Step 3: the runner in phases, the chain on them, the deletions (commit 00a311f)

`runApplication` is now `prepareSteps` → `dischargeSteps` → `Prepared.publish`, with `Prepared.release` in its
`finally`; `strategy/chain.ts` is a loop over the same phases in both modes. The nine c2 tests pass, and every
pinned test passes with only call shapes changed. Baselines after this commit: `no differences`.

### What I did
- `passes/transformation.ts`: `Prepared` (interface; the class `PreparedApplication` is private and holds the
  head, the generation, the resolved obligations and the "claims checked" flag), `prepareSteps`,
  `dischargeSteps(p, { owed })`, `runApplication` as their composition. Relation objects accepted in
  `transformation()`, `claimed` on the frozen transformation, `TransformationOptions.origin`, the four new
  `EnsuresContext` fields, `refused` on every refusal.
- `passes/define-pass.ts`: `prepareCross(..., lazy)`; `onDemand` (a transparent stand-in, see below), the lazy
  correspondence and the stage; `realize`.
- `check/application.ts`: `functionSteps(e, ctx)` takes the runner's context and accepts `Evidence` answers;
  `functionCheck`, `differentialCheck`, `fromEnsures` deleted (and their imports).
- `passes/outcome.ts`: `refused` on `Outcome`; the "two Outcome types" note replaced.
- `strategy/chain.ts`: rewritten on the phases; `make`, `checkAll`, `publish`, the cast record, `Outcome`,
  `Status`, `RevisionRef` deleted; `attemptStep(s, { tolerate })`, `step(t, { also })`, `RunContext.pending`,
  `StepReport.outcome`/`.correspondence`, `Certificate.chain`/`.input`, `composeCertificate`.
- Tests: `o.artifact` → `o.result.artifact` in `c0-laws`, `backend-chain`, `tensor/chain`; the tensor boundary test
  asks for `tolerate: ['ineligible', 'rejected']` (2A-3). The c2 todo marks removed.

### Why
Guide 4.2 (a)-(h) and the coordinator's 2A-1..2A-4.

### What worked
`node --test` on c1-evidence 7/7, one-runner 7/7, cross-transformation 6/6, transformation-drivers 9/9,
native-pass-sync 3/3, c0-laws 10 pass + 1 todo, c2-chain 9/9, backend-chain 5/5, tensor/chain 3/3.
`02-baselines.mjs check`: `no differences` (87 s). Names: 383 (`scripts/05-names-diff.mjs`: −6 as finding 23
lists, +5: `Prepared`, `prepareSteps`, `dischargeSteps`, `realize`, `composeCertificate`).

### What didn't work
1. `cross-transformation.test.mjs:148` (the exact result shape): `- 'report'` missing. Today's result always has
   the key `report`, even undefined; my `made` spread it only when defined. Fixed: `report` always.
2. `c0-laws` (Tix chain with the lowering owed): `[badResult] Pass tensor.lower-cuda needs an analysis manager`.
   The runner asks for a manager when a contract will run; an owed step must be prepared as `pending`, which the
   chain knows before preparing. Fixed: the chain passes `pending: { reason: owed }` to `prepareSteps` for an owed
   step.
3. `Error: IR data cannot contain accessors` from `validateCorrespondence` → `immutable`, in `composeCorrespondence`
   on my first lazy correspondence (an object with `get` accessors). `immutable` reads own data descriptors only.
   Fixed with `onDemand`: a `Proxy` whose `ownKeys`/`getOwnPropertyDescriptor` report data properties computed on
   first read, so `immutable`, `canonical` and any reader see a plain record; the stage artifact is the same kind
   of stand-in. The chain realizes each correspondence before composing (so no copy is made of a canonical one).
4. c2 item 8: `composeCertificate` returned `undefined`. `Certificate.origin` is the anchor (`RunContext.origin`),
   not where the chain started, so "b.origin must be a.result" (guide 4.2 (g)) is false for every `within` chain
   run with its origin. Added `Certificate.input`; the rule is `b.input = a.result ?? a.input`, and a `within` of
   `b` must be anchored at `a.origin`. A test covers both refusals.
5. c2 item 1: my fixture expected the step id `irwb-100-lvn-lies`; `typedPass` prefixes `typed.`. Test fixed.

### What I learned
The guide's "b.origin must be a.result" conflates the anchor with the input; the certificate needs both.

### What was tricky
Keeping the rollback reasons byte for byte (`Pass X rejected: <message>`, `... was abandoned at an asynchronous
step`) while the cleanup moved into `Prepared.release`; and the fused publication on the chain's input lineage
(`publish(held, { store, from: input })`), because the intermediate steps are prepared without a store (a view
opened on a store retains its artifact, which would open the stages' lineages).

### What warrants a second pair of eyes
- `onDemand`'s proxy (`define-pass.ts`): set/define/delete refuse; `get` falls back to the empty target's
  prototype. A reader that tests identity (`VERIFIED`, `CANONICAL`) treats it as a new value and validates it again,
  correctly but at today's cost; the runner `realize`s first wherever it needs the artifact.
- Under `ctx.owed` an external step still ends the chain (as before); its outcome is now the pending result
  (`result.pending`), as the runner's owed outcome, not an error.

### Code review instructions
Start at `prepareSteps` and `dischargeSteps` (transformation.ts), then `runChain` (chain.ts). Run
`node --test tests/framework/c2-chain.test.mjs tests/typed/backend-chain.test.mjs tests/tensor/chain.test.mjs`.

## Step 4: the cost gate (2A-5)

Probe 01 (copied unchanged to `scripts/01-mode-cost.mjs`), 50 projects, 7 rounds, the four configurations
interleaved by a rotation per round, built from commit 00a311f. Output in `scripts/01-mode-cost.out.txt`.

### What I did
`node --expose-gc scripts/01-mode-cost.mjs 7` (load average 2.6 at the start, 4.6 at the end). A 3-round
check on five projects first: chess-search fused/validated 0.994 (1.22 at p2-base in the guide's run).

### Why
2A-5: fused against `lowerImageValidated` and stepwise against `lowerImageStepped`, each at or under 1.05 by
geometric mean; every project reported; any over 1.5 flagged.

### What worked
- fused / validated: sum 0.976, **geomean 0.984**, 13 projects over 1.05, none over 1.5 (highest my-first-pass
  1.258, orders 1.252, match-enum 1.201: all under 100 ms).
- stepwise / stepped: sum 1.033, **geomean 1.015**, 17 over 1.05, none over 1.5 (highest licm-nested 1.272,
  histogram 1.208, algebra 1.194, bounds-offset 1.189).
Both pairings pass. The guide's p2-base numbers were fused 1.201 and stepwise 0.994 (3 rounds).

### What didn't work
Nothing failed. Per-project ratios under ~100 ms still swing by ±25% between neighbouring projects of equal shape
(e.g. bounds-two 0.80, branches 1.19), so I report the per-project rows but read only the aggregate.

### What I learned
The lazy stages and the lazy correspondence remove the whole representation excess: on chess-search fused is now
within noise of `lowerImageValidated` (1.073 in this run, 0.994 in the 3-round check). Phase 0's unattributed
3.75 s for chess-search's end-to-end check was mostly `covered`, the cover correspondence, which the chain computes
inside the check (as its `correspondence` option) and `lowerImageValidated` computes in its `prepare`: the same
work booked to different frames, not an excess.

### What was tricky
Stepwise moved from 0.994 to 1.015: stepwise is eager by design (2A-4 asks for laziness in fused mode), and now
discharges through the runner's loop. Within the gate; not attributed further.

### What warrants a second pair of eyes
One run at one load level; the projects over 1.05 are not the same set as in the guide's run.

### Code review instructions
`npm run build && node --expose-gc ttmp/2026/11/28/IRWB-100-A--*/scripts/01-mode-cost.mjs 5`.

## Step 5: final checks and the report

### What I did
On a98eb8c: `02-baselines.mjs check` again (after the lazy stages and the owed-result change), a 5-round
confirmation of the gate, `npm run check`, `node tools/build-site.mjs`, the suites (`scripts/06-suites.sh`), and
wrote `reference/02-report.md`.

### What worked
Baselines: `no differences` (`scripts/07-baselines.out.txt`). Suites: 117 files, 734 pass, 0 fail. tsc clean;
site built. Gate (5 rounds): fused/validated geomean 1.031, stepwise/stepped 0.998.

### What didn't work
The confirmation run shows `algebra` (19 ms) at 2.325 stepwise and 1.591 fused, which the 7-round run had at
1.194 and 0.930. Flagged in the report as over 1.5; not attributed.

### What I learned
At this load the aggregate moves by about ±0.05 between runs (fused 0.984 vs 1.031); the gate is met in both runs
but its margin in fused mode is within that spread.

### What was tricky
Nothing new.

### What warrants a second pair of eyes
Lines went up (+342), against the guide's estimate of a decrease; the report attributes them by file.

### Code review instructions
Read `reference/02-report.md`; the acceptance commands are in its section 3.
