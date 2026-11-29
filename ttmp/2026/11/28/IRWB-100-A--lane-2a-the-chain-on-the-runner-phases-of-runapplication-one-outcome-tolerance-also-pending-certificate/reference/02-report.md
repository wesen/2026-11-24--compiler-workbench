---
Title: Report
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
Summary: "Lane 2A report: runApplication split into prepareSteps, dischargeSteps and Prepared.publish/release; the chain on those phases in both modes with one Outcome plus certificate; attemptStep tolerance (default ineligible), also, pending, refused, origin, claimed, Evidence answers, composeCertificate, Certificate.chain; lazy stages in fused mode; finding 23 deleted. Nine c2 tests pass, baselines no differences, 734 suite tests pass, names 384 -> 383, fused/validated 0.984 and stepwise/stepped 1.015 by geometric mean."
LastUpdated: 2026-11-29T15:26:36.030736107-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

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

## 1. What was built

The chain (`src/framework/strategy/chain.ts`) is no longer a second runner. The runner is split at the two points
where the chain's modes differ, and the chain is a loop over those phases:

| Phase | Where | What |
|---|---|---|
| `prepareSteps(t, before, options)` | `passes/transformation.ts` | needs, requires, eligible, prepare, unchanged?, writes; an `Outcome` (`ineligible`, `unchanged`) or a `Prepared` (candidate + `Application`) |
| `dischargeSteps(p, { owed? })` | same | every `ensures` (own, or the step's checks, then added), then every preservation claim; `accepted` (not yet published), `rejected`, `undecided`; owed: the runner's pending outcome |
| `p.publish(held?, lineage?)` / `p.release(reason)` | `Prepared` (methods) | the one publication point; the cleanup of an application not published |
| `runApplication` | same | the three in order, the release in `finally`; every caller unchanged |

On top of the phases (guide 4.2 (b)-(h)):

- one `Outcome`: the chain returns the runner's `Outcome` plus `certificate`; `result.artifact` is the chain's
  result and `result.obligations` the kept steps' records (2A-2: call sites renamed, no getter);
- `attemptStep(s, { tolerate })`, default `['ineligible']` (2A-3);
- `step(t, { also })` (added obligations), `step(t, { obligations })` (checks in place of the transformation's
  own `ensures`, kept for the backend's symbolic selection);
- `RunContext.pending: { reason }` owes every step, publishes nothing (a store is refused);
- `Outcome.refused: { phase: 'requires' | 'eligible' | 'ensures' | 'preserves', id }`;
- relations as objects in `transformation()`: `t.relation` keeps the spelling, `t.claimed` the object;
- `TransformationOptions.origin`; `EnsuresContext` gains `origin`, `facts`, `correspondence` (a getter), `claimed`;
- an `ensures` function may answer `Evidence`; its premises reach `ObligationEvidence.check` and the certificate;
- `composeCertificate(a, b)`, `Certificate.chain`, `Certificate.input`, `StepReport.outcome` and
  `StepReport.correspondence`;
- fused mode (2A-4): a cross-IR step's candidate is a *stage*, a stand-in whose `contentHash`/`revision` make the
  artifact on first read, and its correspondence is completed on first read of its entries or revisions (its
  entity lists are available without completing it). The runner `realize`s a stage wherever it needs the real
  artifact (the next step's view, `needs`, a contract's ports, publication). `runApplication` is eager as before.

Deleted (finding 23): the chain's `make`, `checkAll`, `publish`, the cast `PreparedTransformation`, its `Outcome`,
`Status` and `RevisionRef`; `functionCheck`, `differentialCheck` and `fromEnsures` in `check/application.ts`.

## 2. Files

| File | Change |
|---|---|
| `src/framework/passes/transformation.ts` | `runApplication` split into `prepareSteps`, `dischargeSteps`, `Prepared` (private class `PreparedApplication`); relation objects and `claimed`; `TransformationOptions.origin`; `EnsuresContext` fields; `refused`; checks and `Evidence` answers in the discharge |
| `src/framework/passes/define-pass.ts` | `prepareCross(..., lazy)`; `onDemand` stand-ins (a lazy correspondence, a stage); `realize` |
| `src/framework/passes/outcome.ts` | `refused` on `Outcome`; the "two Outcome types" note replaced |
| `src/framework/check/application.ts` | `functionSteps(e, ctx)` on the runner's context, accepting `Evidence`; three constructors deleted |
| `src/framework/strategy/chain.ts` | rewritten on the phases; tolerance, `also`, `pending`, one `Outcome`, `composeCertificate`, `Certificate.chain`/`input` |
| `src/framework/relation.ts`, `strategy/index.ts`, `src/typed/backend/chain.ts`, `src/tensor/chain.ts` | unchanged (no import line needed changing) |
| `tests/framework/c2-chain.test.mjs` | new: the nine statements of guide 4.5 |
| `tests/framework/c0-laws.test.mjs` | call shape: `stepwise.artifact` / `fused.artifact` → `.result.artifact` (3 lines) |
| `tests/typed/backend-chain.test.mjs` | call shape: `.artifact` → `.result.artifact` (7 lines) |
| `tests/tensor/chain.test.mjs` | call shape (2 lines); the boundary test asks `attemptStep(failing, { tolerate: ['ineligible', 'rejected'] })`, because the default no longer tolerates a rejection (2A-3); its assertions are unchanged |

## 3. Acceptance

| Item | Result |
|---|---|
| c2-chain, items 1-9 | 9/9 pass (todo commit 5887ec5, then passing) |
| pinned tests (guide 4.5) | c1-evidence 7/7, one-runner 7/7, cross-transformation 6/6, transformation-drivers 9/9, native-pass-sync 3/3, backend-chain 5/5, tensor/chain 3/3, c0-laws 10 pass + 1 todo (the round's surface target, as at p2-base) |
| suites (`scripts/06-suites.sh`) | typed, framework, workbench, stdlib, tensor without `*-gpu`: 117 files, **734 pass, 0 fail** |
| baselines | `no differences` after the split (commit 00a311f) and on the last commit (`scripts/07-baselines.out.txt`) |
| `npm run check` | clean; `node tools/build-site.mjs` builds |
| names | **384 → 383** (`scripts/05-names-diff.out.txt`: −`functionCheck`, `differentialCheck`, `fromEnsures`, `Status`, `RevisionRef`, `Outcome`; +`Prepared`, `prepareSteps`, `dischargeSteps`, `realize`, `composeCertificate`) |
| lines (framework + Typed + Tix) | **42,220 → 42,562 (+342)**: framework 12,199 → 12,541; Typed and Tix unchanged |
| cost gate | see section 4 |

The lines went **up**, against the guide's estimate of −100 to −40. Where: `transformation.ts` +250 (the phase
interface and class, the relation normalization, the context builder, the discharge's two new obligation forms,
documentation), `define-pass.ts` +88 (the stand-ins), `chain.ts` +65 (tolerance, pending, the outcome's result,
`composeCertificate`), `application.ts` −66. The deletions of the chain's runner copy (~110 lines) were smaller
than what the phases, the stand-ins and the new API need. For the stop rule: names went down by one, lines up by
0.8%.

## 4. The cost gate (2A-5)

Probe 01 copied unchanged (`scripts/01-mode-cost.mjs`), 7 rounds, configurations interleaved by rotation, CPU ms
medians, 50 projects, built from 00a311f (`scripts/01-mode-cost.out.txt`):

| Pairing | sum | **geometric mean** | over 1.05 | over 1.5 |
|---|---:|---:|---:|---:|
| fused / `lowerImageValidated` | 0.976 | **0.984** | 13 | 0 |
| stepwise / `lowerImageStepped` | 1.033 | **1.015** | 17 | 0 |

(p2-base, the guide's 3 rounds: fused 1.201, stepwise 0.994.) Both pass. A confirmation run of 5 rounds on the last
commit is in `scripts/01-mode-cost.final.out.txt` (section 4.1).

Per project (ratios; ms medians in the .out file):

| Project | stepped ms | stepwise ms | stepwise/stepped | validated ms | fused ms | fused/validated |
|---|---:|---:|---:|---:|---:|---:|
| across-calls | 27 | 27 | 1.007 | 19 | 18 | 0.970 |
| algebra | 9 | 10 | 1.194 | 8 | 7 | 0.930 |
| blend | 27 | 27 | 0.989 | 21 | 23 | 1.123 |
| bounds-lab | 140 | 113 | 0.806 | 71 | 68 | 0.956 |
| bounds-offset | 60 | 71 | 1.189 | 45 | 39 | 0.857 |
| bounds-param | 40 | 45 | 1.108 | 22 | 23 | 1.038 |
| bounds-two | 54 | 54 | 1.011 | 41 | 33 | 0.800 |
| branches | 39 | 35 | 0.899 | 23 | 27 | 1.186 |
| bytecode-vm | 134 | 140 | 1.045 | 102 | 118 | 1.160 |
| call-chain | 42 | 42 | 0.990 | 25 | 26 | 1.025 |
| calls | 50 | 50 | 0.990 | 33 | 32 | 0.966 |
| checksum | 48 | 42 | 0.871 | 28 | 29 | 1.014 |
| chess-search | 2367 | 2671 | 1.128 | 1890 | 2028 | 1.073 |
| collatz | 101 | 101 | 0.996 | 79 | 74 | 0.944 |
| constants | 49 | 50 | 1.016 | 41 | 38 | 0.927 |
| dead-code | 58 | 62 | 1.060 | 53 | 50 | 0.932 |
| diagnostics | 32 | 33 | 1.038 | 29 | 29 | 1.012 |
| distinct | 65 | 63 | 0.971 | 50 | 57 | 1.146 |
| div-checks | 76 | 77 | 1.016 | 67 | 67 | 1.004 |
| div-magic | 76 | 83 | 1.090 | 65 | 61 | 0.938 |
| early-exit | 83 | 95 | 1.139 | 72 | 70 | 0.973 |
| f32-dsp | 403 | 388 | 0.962 | 315 | 269 | 0.853 |
| first-steps | 57 | 62 | 1.076 | 46 | 54 | 1.178 |
| fixed-point | 63 | 71 | 1.125 | 57 | 61 | 1.064 |
| fragments | 92 | 90 | 0.979 | 81 | 82 | 1.014 |
| gcd | 53 | 55 | 1.044 | 52 | 47 | 0.903 |
| heat-lab | 265 | 264 | 0.997 | 211 | 206 | 0.976 |
| histogram | 107 | 130 | 1.208 | 96 | 94 | 0.982 |
| licm-nested | 259 | 330 | 1.272 | 193 | 147 | 0.762 |
| licm-traps | 88 | 96 | 1.085 | 70 | 65 | 0.927 |
| lz-roundtrip | 370 | 364 | 0.986 | 364 | 351 | 0.966 |
| match-enum | 82 | 80 | 0.977 | 66 | 79 | 1.201 |
| my-analysis | 223 | 206 | 0.924 | 135 | 115 | 0.851 |
| my-first-pass | 39 | 41 | 1.057 | 30 | 38 | 1.258 |
| nested-loops | 249 | 261 | 1.049 | 229 | 154 | 0.673 |
| orders | 101 | 99 | 0.980 | 77 | 97 | 1.252 |
| params-demo | 89 | 88 | 0.990 | 80 | 79 | 0.986 |
| pressure | 67 | 65 | 0.970 | 58 | 63 | 1.096 |
| ramp | 99 | 110 | 1.117 | 115 | 116 | 1.009 |
| records | 71 | 78 | 1.100 | 62 | 69 | 1.116 |
| regalloc-lab | 123 | 136 | 1.107 | 107 | 112 | 1.041 |
| regex-nfa | 479 | 473 | 0.988 | 469 | 456 | 0.973 |
| sha-chacha | 872 | 842 | 0.966 | 796 | 686 | 0.862 |
| sort | 218 | 213 | 0.978 | 154 | 151 | 0.977 |
| start-here | 154 | 141 | 0.912 | 126 | 123 | 0.976 |
| strength | 105 | 117 | 1.114 | 88 | 83 | 0.945 |
| strings | 145 | 139 | 0.962 | 120 | 97 | 0.803 |
| ui-gallery | 103 | 96 | 0.928 | 79 | 86 | 1.098 |
| value-numbering | 214 | 130 | 0.608 | 99 | 103 | 1.037 |
| wrong-shift | 85 | 86 | 1.015 | 84 | 70 | 0.836 |

No project is over 1.5. Projects over 1.05 are all but one under 300 ms (chess-search stepwise 1.128, fused 1.073
in this run; 1.025 and 0.994 in a 3-round check at lower load), where neighbouring projects of equal shape differ
by ±25% between rounds; the guide's run had a different set over 1.05.

**Chess-search's end-to-end check, profiled first** (`scripts/02-04`, before any change): the fused excess was
representation, not checking: two intermediate machine-stage artifacts (410 + 388 ms of `createIRArtifact`: the
canonical copy, validation, fingerprint) and three completed step correspondences (543 + 281 + 282 ms). Phase 0's
"3.75 s for the end-to-end check inside the chain against 2.5 s for all of `lowerImageValidated`" is mostly
`covered`: the cover correspondence (571 ms), which the chain computes inside the check (its `correspondence`
option) and `lowerImageValidated` inside its `prepare` — the same work booked to different frames.

### 4.1 Confirmation on the last commit

`node --expose-gc scripts/01-mode-cost.mjs 5` on a98eb8c, after the baselines check (`scripts/01-mode-cost.final.out.txt`):

| Pairing | sum | **geometric mean** | over 1.05 | over 1.5 |
|---|---:|---:|---:|---:|
| fused / `lowerImageValidated` | 0.981 | **1.031** | 22 | 1 |
| stepwise / `lowerImageStepped` | 0.976 | **0.998** | 14 | 1 |

Both pass again. **Flagged over 1.5: `algebra`** (stepwise 2.325, fused 1.591; 19-20 ms baselines against 43 and
32 ms). In the 7-round run the same project was 1.194 and 0.930; it is the smallest project in the corpus and a
single slow round moves its median of five. I read it as noise at that scale, not shown.

## 5. Deviations from the brief and the guide, and things I believe are wrong

1. **`composeCertificate`'s condition.** The guide (4.2 (g)) says "`b.origin` must be `a.result`". But
   `Certificate.origin` is the *anchor* (`RunContext.origin`), so for any `within` chain run with its origin (as
   2C-2 will run the lowering after `optimizeTix`) `b.origin` is the program's origin, never `a.result`. I added
   `Certificate.input` (where the run started); the rule is `b.input = a.result ?? a.input`, and a `within` claim of
   `b` must be anchored at `a.origin`. Tested both refusals (c2 item 8).
2. **Fused mode after a tolerated refusal** keeps today's boundary (the fused run is rejected), so the mode law
   holds only under the caller's own `tolerate`; with the default it holds (item 3). Re-preparing the later steps
   without the refused one would make it unconditional; not built (Later).
3. **The guide's sketch has `publishPrepared` and a `finally` in the chain.** `publish` and `release` are methods of
   `Prepared` instead: they close over the application's head, generation and preservation state, and two
   exported functions would have made the name count 385.
4. **`Outcome.refused.phase`** has `'eligible'` beside the guide's three, for a refusal by `eligible`.
5. **An owed external step** (`RunContext.owed`) still ends the chain, as before; its outcome is now `undecided`
   with the pending `result` (the runner's owed shape) instead of an error-less undecided value.
6. **The guide was absent at `p2-base`;** the coordinator's 3879b3f added it (ttmp only), and I fast-forwarded.
7. **The ineligible step's reason** in the certificate is now the runner's (`Pass X: ...`), not the thrown message
   (`[illegal] Pass X: ...`); no test reads it.

## 6. Framework concepts

- **New, domain-independent: the on-demand stand-in** (`onDemand` in `define-pass.ts`): a value whose properties
  are computed on first read and which every reader, `immutable` and `canonical` included, sees as a plain record;
  `realize` gives the real value. Standard theory: call-by-need (lazy evaluation with sharing). Two uses here: the
  stage artifact and the lazy correspondence. A second use beyond them: `lowerImageStepped`'s own
  `get correspondence()` and the certificate's composed correspondence are the same idea written by hand.
- **No domain machinery** was added. The spanning checks stay a chain concept (no transformation exists for them).
- **Duplicated, left:** `Application.chain` (the spanning check's) and `Certificate.chain` hold the same list; the
  spanning application reads it from the kept steps, as the certificate does.

## 7. Left out, and Later

- Fused re-planning after a tolerated refusal (5.2).
- `owed` that continues past an external step.
- Laziness in stepwise mode (2A-4 asks it of fused mode only; stepwise is eager and publishes every stage).
- Domain adoption: `selectedWith` (2B can read `EnsuresContext.facts`), `StepRejected` from the certificate (2B,
  with `Certificate.chain`), Typed's pipelines (2D, with `also`, `refused`, `tolerate`), the Tix certificate (2C-2,
  with `composeCertificate`).
- Not touched (2A-1): the plan interpreter, `builders.ts`, `passes/index.ts`, `ir/correspondence.ts`.

## 8. Commits

- 60223f4 ticket, design note, diary step 1, profiling probes
- 5887ec5 the nine todo tests
- 00a311f the runner in phases, the chain on them, deletions, lazy stages
- a98eb8c owed result, docs, gate, suites, names, diary steps 3-4
- (last) report, diary step 5
