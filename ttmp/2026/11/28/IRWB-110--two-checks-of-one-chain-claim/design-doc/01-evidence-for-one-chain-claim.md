---
Title: Evidence for one chain claim
Ticket: IRWB-110
Status: active
Topics:
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/evidence.ts
      Note: Same-claim evidence join and laws
    - Path: repo://src/framework/strategy/chain.ts
      Note: Relation matching and certificate construction
    - Path: repo://src/typed/backend/chain.ts
      Note: Input-anchored Typed run declaration
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T20:43:30.782251872-05:00
WhatFor: ""
WhenToUse: ""
---

# Evidence for one chain claim

Elimination currently certifies `first-steps` at holds/declared. The image check establishes exact equality on `typed.run` from the lowerer's input at sampled strength. Weakest-link conjunction discards that strength even though the check covers the entire chain.

## Evidence

`either(claim, ...parts)` accepts finite lists of `Evidence` for the same claim. The caller establishes that common meaning. Part labels may identify different checks. Order the verdicts for selection as unknown, holds, fails, and use the existing strength rank within each verdict. Take the maximum in this order. The empty value is unknown/declared. Keeping the strongest unknown strength when all parts are unknown preserves idempotence of the verdict and strength pair. Each unknown is neutral against any decision and equivalent to any other unknown in the graded order. Unknown/declared is the literal unit for verdict and strength.

Maximum makes verdict and strength commutative, associative, and idempotent. The premise set has the same laws under union. The ordered parts and the selected reason are diagnostic history and can differ under regrouping or reordering. The graded order documented by `firstDecided` differs from the order used to select the maximum. With a fixed holds/proved part and an unknown part, the result holds/proved. Improving the unknown part to fails/sampled changes the result to fails/sampled, which is strictly lower in the graded order. Thus `either` is not monotone there, even with each argument deciding at a fixed strength. Selecting strength before verdict would avoid this particular drop but would let stronger holding evidence override a reported failure.

## Spanning checks

Only a spanning check may carry the optional `establishes: Relation` field on its check object. An intersection in the strategy module keeps this contextual assertion local and leaves the shared `Check` interface alone. A wrapper around each check would also work, but would add a representation that the runner would immediately unwrap. Typed adds this field to its existing contract check and reuses the exact input-anchored `typed.run` relation already shared by its steps.

When spanning reaches discharge, compare every declared relation with the composed relation by kind, observation, anchor, and the bound name for `within`. The anchor must resolve to the chain input. The `Relation` API represents `within` only with the origin anchor, so it can qualify when origin and input identify the same artifact revision. A distinct origin, a missing declaration, or an undefined composition leaves whole-chain conjunction in place. Comparing only check strength or description would allow unrelated evidence to strengthen the certificate.

For matching declarations use `either('chain', all('steps', ...stepParts), all('spanning', ...spanParts))`; those groups preserve the checks and premises. Keep the runner's existing discharge and publication rules. A spanning refusal still stops discharge and determines the outcome. Its certificate can summarize the attempted candidate's claim separately, with no result revision. This matters if an unknown spanning run leaves a decision from the steps. Performing the alternative merge as the publication gate would weaken required validation.

The existing guide probe reproduced holds/declared in elimination and holds/sampled in symbolic mode. Run it again after the change, and pin both expected strengths on `first-steps`. No query changes, new runner, or certificate-composition changes are needed. The framework operation can also combine repeated checks of a Tix bound when they establish the same claim.

## Later

- Query migrations, the analysis-manager split, and the fused-stage representation belong to their phase lanes.
