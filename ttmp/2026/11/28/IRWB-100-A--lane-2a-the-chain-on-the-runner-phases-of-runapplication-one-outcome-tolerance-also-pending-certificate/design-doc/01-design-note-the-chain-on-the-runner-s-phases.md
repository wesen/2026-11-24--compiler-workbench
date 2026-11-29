---
Title: 'Design note: the chain on the runner''s phases'
Ticket: IRWB-100-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 2A design note: runApplication split into prepare, discharge and publish phases; the chain (strategy/chain.ts) a loop over them in two modes; one Outcome plus certificate; attemptStep tolerance; also, pending, refused, origin, claimed; lazy stages in fused mode; deletions."
LastUpdated: 2026-11-29T15:26:34.414268618-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: the chain on the runner's phases

## Executive Summary

<!-- Provide a high-level overview of the design proposal -->

## Problem Statement

<!-- Describe the problem this design addresses -->

## Proposed Solution

<!-- Describe the proposed solution in detail -->

## Design Decisions

<!-- Document key design decisions and rationale -->

## Alternatives Considered

<!-- List alternative approaches that were considered and why they were rejected -->

## Implementation Plan

<!-- Outline the steps to implement this design -->

## Open Questions

<!-- List any unresolved questions or concerns -->

## References

<!-- Link to related documents, RFCs, or external resources -->

## 1. Goal and supported domain

The chain in `src/framework/strategy/chain.ts` becomes a loop over the real runner's phases, so a step on the
chain runs exactly what `runApplication` runs: needs, requires, eligible, prepare, writes, every `ensures` (the
transformation's own and the application's added ones), every preservation claim, and one publication. Inputs are
what the corpus and the tests use today: same-IR and cross-IR transformations, terms built from `step`, `seq`,
`attemptStep` and `spanning`, both drivers. A `seq` nested inside a `seq` is flattened as today; an attempt of a
sequence is still refused with an ordinary error.

## 2. The runner's phases (passes/transformation.ts)

```ts
interface Prepared<S, Out> {           // what phase 1 made
  readonly t; readonly before; readonly candidate;      // candidate: an artifact (fused: a stage, see 5)
  readonly app: Application<S, Out>;  readonly result;  // result: today's TransformationResult fields so far
  publish(held: readonly Held[], lineage?: { store: IRStore; from: Artifact }): void;
  release(reason: string): void;      // rollback of held records, invalidation of checked preservation claims
}
function* prepareSteps(t, before, options): Steps<Prepared | Outcome>     // Outcome: ineligible or unchanged
function* dischargeSteps(p, { owed? }): Steps<Outcome>                     // accepted (not yet published) | rejected | undecided
function* runApplication(t, before, options) {                            // their composition; unchanged behaviour
  const p = yield* prepareSteps(...); if ('status' in p) return p;
  if (options.pending) return yield* dischargeSteps(p, { owed: options.pending.reason });
  try { const o = yield* dischargeSteps(p); if (o.status === 'accepted') { p.publish([p.app.publication]); published = true } return o }
  finally { if (!published) p.release(reason) }
}
```

`publish` and `release` are methods, not exported functions, because they close over the head, the generation and
the preservation state of their own application; that keeps the exported-name count down (the stop rule) and
needs no `Held` list type of its own.

*Simplest alternative:* keep the chain calling `runTransformation` with `pending` and re-check (today). It falls
short on exactly the guide's findings 5, 6 and 11 (no preserves, no added obligations, no "owe all"). A second
alternative, the chain calling `runApplication` whole per step, serves stepwise but not fused, where discharge
must come after every step is prepared and publication once at the end; so the split is at those two points.

The rollback reasons stay byte for byte (the manager records them): `Pass X rejected: <message>` for a refusal or a
fault, `Pass X was abandoned at an asynchronous step` for a synchronous driver's `return()`.

## 3. The chain (strategy/chain.ts)

- **stepwise:** per step: prepare; owed (`ctx.pending`, or `ctx.owed` on an `external` step) or discharge; accepted:
  publish, continue on the candidate; refused: release, and skip the step if `attemptStep` tolerates that status,
  otherwise end the chain with the step's status.
- **fused:** prepare every step (no store, lazy stages), then discharge them in order, then publish the last
  candidate once with every step's held records, on the chain's input lineage. Any exit before publication
  releases every prepared step (in a `finally`).
- **one Outcome:** `ChainOutcome = Outcome<any> & { certificate }`; `result.artifact` is the chain's result,
  `result.obligations` the kept steps' obligation records in order (one step: the application's own, item 9),
  `result.correspondence` composed on first read. The chain's own `Outcome`, `Status`, `RevisionRef`, `make`,
  `checkAll`, `publish` and the cast `PreparedTransformation` are deleted.
- **tolerance (2A-3):** `attemptStep(s, { tolerate })`, default `['ineligible']`. Stepwise skips a tolerated
  refusal. Fused keeps today's boundary: a tolerated `rejected`/`undecided` still ends the fused run, because the
  later steps were prepared on its output; so the mode law's precondition is the caller's own `tolerate`.
  *Alternative considered:* fused re-prepares the later steps without the refused one, so the law holds
  unconditionally. Not chosen: the guide's pinned tensor test states the boundary, and no client tolerates a
  rejection in fused mode today; listed under Later.
- **per-run obligations:** `step(t, { also })` are added `ensures` (the runner's `options.ensures`); a step's
  `obligations` (checks on the Application) still replace the transformation's own `ensures`, as the backend's
  symbolic selection uses them.
- **pending:** `RunContext.pending: { reason }` owes every step's obligations, continues the chain on each
  candidate, publishes nothing (a store is refused, as the runner refuses it).
- **refused:** the runner's `Outcome` gains `refused?: { phase: 'requires' | 'eligible' | 'ensures' | 'preserves';
  id }`; the chain's refused outcome carries its step's.
- **Certificate:** gains `chain` (the kept steps' correspondences in order, each lazy) and the steps' reports carry
  the step's `Outcome`. `composeCertificate(a, b)` requires `b.origin` to be `a.result` (else `undefined`);
  relation by `composeRelation`, evidence `all('chain', a, b)`, correspondence composed on read, steps and chain
  concatenated.

## 4. Relations, origin, the check's context, evidence (4.2 (e), (h))

- `transformation({ relation })` accepts `'exact' | 'tolerance'` or a `Relation` object (relation.ts). The frozen
  transformation keeps the spelling in `relation` (`exact` for an exact object, `tolerance` for `within`) and the
  normalized object in a new field `claimed` (`relationOf(spelling, outputIR)` for a string, which is what
  `Application.relation` is today). `Application.relation` is `t.claimed`.
- `TransformationOptions.origin`; `Application.origin = options.origin ?? inputs.origin ?? before`; the default
  ports add `origin` beside `input` only when `options.origin` is given (so no baselined port set changes).
- `EnsuresContext` gains `origin`, `facts`, `correspondence` (a getter) and `claimed`.
- An `ensures` function may answer `Evidence`: `functionSteps` recognizes it (a string `strength` and a `premises`
  array), uses it as the obligation's `check`, and records `toCheckResult(e)` as the `CheckResult` (so the legacy
  `evidence` is `e.detail ?? e`, as today's validators produce). Premises survive into the certificate.

## 5. Fused mode without the representation cost (4.2 (f), 2A-4)

Measured before designing (scripts 02-04, chess-search, p2-base): the fused chain's excess over
`lowerImageValidated` is representation, ~1.9 s of ~3 s: making the two intermediate machine stages artifacts
(410 + 388 ms: deep canonical copy, validation, fingerprint) and completing the three steps' correspondences
(543 + 281 + 282 ms). The checks cost the same on both sides; the end-to-end check's correspondence (`covered`,
571 ms) equals `lowerImageValidated`'s own completion. So:

- **lazy correspondence:** `prepareCross` returns the correspondence as an object whose `sourceEntities` and
  `targetEntities` are the projections' ids (sorted as completion sorts them) and whose `from`, `to` and `entries`
  complete it on first read. The backend's `covered` reads only the first source list and the last target list.
- **lazy stages:** in fused mode a cross-IR step's candidate is a stand-in `Artifact` whose `id`, `kind`,
  `schemaVersion` and `value` (the producer's plain output, as `lowerImageValidated` passes it) are fields and
  whose `contentHash` and `revision` make the artifact on first read. The runner realizes it wherever it needs the
  real artifact: opening the next step's view (now opened on first read), `needs`, a contract's ports, the
  correspondence's revisions, publication. A check that reads only `candidate.value` never makes it.

Only the chain's fused mode asks for laziness; `runApplication` stays eager, so every baselined application, and
every fault a bad correspondence raises, is unchanged. Same-IR steps stay eager: the diff needs both views.

*Alternative considered (2A-4's other option):* hand fused checks the stages as plain values in a separate
context. Rejected by the coordinator; every check would need a second signature.

## 6. Deletions (finding 23)

Chain: `make`, `checkAll`, `publish`, the faked record, `Outcome`, `Status`, `RevisionRef`. `check/application.ts`:
`functionCheck`, `differentialCheck`, `fromEnsures` (the chain was their only user). New exported names: `Prepared`,
`prepareSteps`, `dischargeSteps`, `composeCertificate`, `ChainOutcome`, `AttemptOptions` at most; the target is
384 or fewer.

## 7. Tests, gate, baselines

`tests/framework/c2-chain.test.mjs` with the guide's nine items, first as `todo` (a commit), then passing. Call
shapes `o.artifact` to `o.result.artifact` in `c0-laws`, `backend-chain` and `tensor/chain` tests; the tensor
boundary test gets `attemptStep(failing, { tolerate: ['ineligible', 'rejected'] })`, since the default changes
(2A-3). Baselines after the split and after the lazy stages. Cost gate: probe 01 copied, at least 5 interleaved
rounds, both pairings at or under 1.05 by geometric mean.

## 8. Left out, and Later

- Fused re-planning after a tolerated refusal (3); `owed` that continues past an external step (today it ends the
  chain undecided, kept).
- The plan interpreter, `builders.ts`, `passes/index.ts`, `ir/correspondence.ts`: not touched (2A-1).
- Domain adoption (`selectedWith`, `StepRejected` from the certificate, Typed's pipelines): 2B, 2C-2, 2D.
