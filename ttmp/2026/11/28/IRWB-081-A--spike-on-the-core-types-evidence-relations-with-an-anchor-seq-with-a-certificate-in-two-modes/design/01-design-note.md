---
Title: 'Design note: the spike on the core types (lane 0C, Opus cell)'
Ticket: IRWB-081-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "What the spike builds before any code: Check and Evidence with three combinators, Relation with an anchor, a chain term run in two modes over the existing runner, and the two chains ported onto them."
LastUpdated: 2026-11-28T00:00:00-05:00
WhatFor: "Reviewing the spike's interface choices before its code."
WhenToUse: "Before reading the spike's code or its report."
---

# Design note: the spike on the core types

Written before any code. The design it prototypes is IRWB-079's design doc, sections 4.3, 4.4, 4.6 and 4.7.
Everything is additive: no existing file changes except two re-export lines (`strategy/index.ts`,
`typed/backend/index.ts`).

## Input domain

- Chains of existing transformations (same-IR or cross-IR) whose `prepare` returns a value or edits, run with an
  `AnalysisManager` when a step needs one.
- Terms built from steps, `seq` and `attempt` only. `orElse`, `repeat`, `choose`, `bind` are not built (Later).
- The two chains of the brief: Tix `inline ; split-sum ; lower-cuda` with the lowering owed, and Typed's four
  backend steps.

## Files

| File | What |
|---|---|
| `src/framework/check/evidence.ts` | `Verdict`, `Strength`, `Evidence`, `Check<Ctx>`, `all`, `firstDecided`, `byParts`, `strengthOfMethod` |
| `src/framework/check/application.ts` | `Application` (the context an obligation is checked in), `Publication` (records held until publication), and the three obligation forms as one `Check`: `functionCheck`, `differentialCheck`, `contractCheck`; `fromEnsures` picks one for an existing `ensures` |
| `src/framework/check/index.ts` | re-exports |
| `src/framework/relation.ts` | `Relation`, `exact`, `within`, `composeRelation`, `relationOf` (normalizes today's string) |
| `src/framework/strategy/chain.ts` | `step`, `seq`, `attemptStep`, `run`, `runSync`, `Outcome`, `Certificate` |
| `src/typed/backend/chain.ts` | `backendChain(options)`; J1's check as `byParts(firstDecided(symbolic, sampled))` |
| `src/tensor/chain.ts` | the three Tix steps with their relations; the lowering's check marked as needing the GPU |

## Decisions

**1. One `Check` for three obligation forms; records go through a publication handle in the context.**
`Check<Ctx> = { id, version, run(ctx): Evidence | Promise<Evidence> }`. An obligation is a `Check<Application>`.
`Application` carries `before`, `candidate`, `origin`, the step's own `correspondence`, `params`, `facts`, the
`manager`, and `publication`. A v6 contract check verifies through `manager.verifyTransformationSteps(...,
{ deferCommit: true })` and hands the prepared execution to `publication.hold(prepared)`; the runner commits every
held record at the one publication point (through the store's `acceptance`, as `publishAccepted` does today) and
rolls them back otherwise. *Simplest alternative:* put a `commit` handle inside `Evidence`. Rejected because
evidence is data that combinators copy and tests compare; a handle in it would be duplicated by `all`.
*Second alternative:* keep v6 contracts outside `Check`, run only by today's runner. Rejected: that is what makes
the fused mode impossible today (one contract per application, bound to the application's ports and
correspondence; section 3 below).

**2. Both modes run the same prepare, the same checks, and differ only in when they publish.**
Each step's candidate is made by today's runner with `pending` (needs, requires, eligible, prepare, writes; no
ensures, nothing published). Its obligations then run as `Check`s on that step's own `Application`.
*Stepwise* checks and publishes after each step; *fused* prepares every step, then checks all of them, then
publishes the last artifact once. So the two modes give the same evidence by construction, and the law "same
artifact, same pairs, same evidence" is a test of the runner, not of luck. *Simplest alternative:* stepwise as
today's `applyTransformation` per step, fused as a hand-built transformation like `lowerImageValidated`. That is
the two hand compositions the design wants to delete, and it cannot run a step's v6 contract in fused mode (one
contract per application; its ports and correspondence would be the fused application's, not the step's).

**3. The certificate's correspondence is composed on first read.** Probe `scripts/01-baseline-timings.mjs`:
composing the four backend correspondences costs 7.3 s of chess-search's 11.8 s stepped lowering; `coverEntries`
costs 46 ms. So `Certificate.correspondence` is a getter (as `lowerImageStepped`'s is), and no check is given a
composed correspondence it did not ask for.

**4. `Relation` with `observe` and `anchor`; the domain declares it.** Today's string is normalized by
`relationOf(t, observe)`: `'exact'` to `exact(observe, 'input')`, `'tolerance'` to `within(observe, bound)`. The
observation name is the domain's: Tix declares `'tix.f32-words'` for all three steps (the lowering's check compares
f32 words bit for bit); Typed declares `'typed.run'` (result, trap class and memory per function and input) for all
four backend steps, since the machine interpreter, the equation validator and the decoder each establish equality
of that observation. *Alternative:* name the observation after the IR (`'tensor.tix'`, `'tensor.cuda-source'`).
Rejected: the composition law would then be undefined at every lowering, which is not what the checks establish.

**5. Owed checks: a step may say its checks run elsewhere.** `step(t, { external: 'gpu' })`. Under
`run(..., { owed: reason })` an external step's obligations are not run: its evidence is `unknown`, strength
`declared`, reason `owed: <reason>`, and its outcome is `undecided` with the candidate. Checks of other steps run.
*Simplest alternative:* `owed` owes every step, as `pending` does for one application. Rejected: the chain's first
two steps can and should be checked without a GPU.

**6. `attempt` is named `attemptStep`.** `strategy/builders.ts` already exports `attempt` (the plan node builder)
and `export *` of two modules with one name is an ambiguity TypeScript rejects. The law test's import is adapted.

**7. `all` for a failure takes the strongest refutation.** Section 4.3 says "min of the strengths of the parts that
decided the verdict". For `holds` and `unknown` the prototype takes the minimum; for `fails` it takes the maximum
of the failing parts, because one proved counterexample refutes a conjunction whatever the other parts say. Both
readings satisfy the 0A laws (unit, associativity, commutativity, idempotence); the report argues it.

**8. J1's check as `byParts` with `firstDecided`.** Parts are the block outcomes of one `validateSelection` run
(the decision procedure works on the whole function's terms at once). The symbolic part check reads a block's
outcome; the sampled part check is `rv32.mach-agrees`' own differential restricted to that block's function, run
once per function per application. This replaces J1's hand loop over cases with the differential (finding of
section 7.5), and the facts come from `Application.facts`, not a `WeakMap`.

## Measurement

Medians of interleaved runs per corpus project at r0 (default backend options): stepwise against
`lowerImageStepped`, fused against `lowerImageValidated` with the same checks on both sides where they can be the
same (symbolic selection plus end to end), and fused with the chain's default checks for reference. Gate: within 5%.

## Not built

`orElse`, `repeat`, `choose`, `bind`, `decision`; preservation claims in either mode (no step of the two chains
declares one); a minimum strength; recording a direct differential's evidence in the manager (the report says
what that loses).
