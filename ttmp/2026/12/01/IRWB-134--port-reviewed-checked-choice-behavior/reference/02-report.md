---
Title: Report
Ticket: IRWB-134
Status: active
Topics:
    - framework
    - strategy
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: Fused discharge and speculative record transfer
    - Path: repo://src/framework/strategy/choose.ts
      Note: Exact decision margin
    - Path: repo://src/framework/strategy/index.ts
      Note: Decision exports
    - Path: repo://tests/framework/c7-choose.test.mjs
      Note: Ported regressions
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T08:15:56.584319271-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

The checked-choice runner discharges a fused prefix before proposing alternatives. It retains all checked records through the final publication point. Pending runs inspect all alternatives, select the first usable result and skip costing, including when a synchronous printer encounters a sampled term.

The design-only commit is `f24a775`. [Design note](../design-doc/01-reviewed-choose-ports.md) · [Detailed diary](01-diary.md)

## Implementation

| File | Change |
| --- | --- |
| `src/framework/strategy/chain.ts` | Discharge before a fused choice, transfer the selected path's records, and roll back through their originating publications. Validate proposal names, prepare every pending alternative, record the actual incumbent and refusal source, and remove `params` from `bind` options. |
| `src/framework/strategy/choose.ts` | Apply the exact margin to each challenger against the incumbent and choose the least qualifying value with stable ties. |
| `src/framework/strategy/index.ts` | Export the existing `decide` and `rank` functions. |
| `tests/framework/c7-choose.test.mjs` | Port the reviewed regressions and cover synchronous sampled pending and exactly-once rollback. |

The runner uses the framework's existing generator, application discharge, correspondence, comparison and publication concepts. `Branch` keeps originating publications alongside the records needed for commit. Nothing was implemented inside a domain.

## Census

| Measure | Before | After |
| --- | ---: | ---: |
| Framework declarations | 393 | 393 |
| Public framework barrel names | 193 | 193 |
| `src/framework/index.ts` | 305 lines | 305 lines |
| `src/framework/strategy/chain.ts` | 944 lines | 965 lines |
| `src/framework/strategy/choose.ts` | 98 lines | 100 lines |
| `src/framework/strategy/index.ts` | 9 lines | 10 lines |
| `src/query` TypeScript | 4,862 lines | 4,862 lines |
| `src/query` including checked-in rules evidence JSON | 5,140 lines | 5,140 lines |

The declaration and name counts come from `tests/framework/c0-laws.test.mjs`. The line counts use `wc -l`.

## Test inventory

Eight new cases and five existing cases extended or adjusted. All tests outside `c7-choose.test.mjs` are unchanged.

| Test | Change and coverage |
| --- | --- |
| L5 deterministic prefix factors | Extended to both exact and sampled cost in both modes. Checks the winner, reports, relation and correspondence when the prefix is factored. |
| L6 nested exact minima flatten | Changed the previous outer margin of 100 to explicit zero on both forms. Exact margin is now effective and the flattening law assumes zero. The existing stable-tie and record-order assertions remain. |
| Exact margin and replay | New. A 1% improvement stays below a 2% threshold. Several qualifying challengers compare against the same incumbent, the least wins, and the recorded observations and options reproduce the decision through the strategy exports. |
| L7 checks before costing and publishes only selected path | Extended with final head identity, explicit loser revision absence in both modes, and intermediate winner revision presence only in stepwise mode. |
| L7 sampled records | New. Stepwise and fused runs have equivalent results and byte-identical JSON choice records. |
| L7 refused fused prefix | New. Stops before the proposer and sampler and leaves the store's head, revisions and generation unchanged. |
| All refusal kinds | Extended with first accepted incumbent, each refusal's phase and id, and three all-refused orders in both modes. |
| Pending with refused incumbent | New. Both drivers prepare every alternative, skip the sampler, and continue through the suffix with the first usable result. Also covers exact pending under `runSync`. |
| Owed challenger | New. A later owed result suppresses costing. The first usable result wins and its checked revision can be published. |
| Input-dependent proposer | New. The current artifact changes the proposal set, the proposer version is recorded, and the certificate matches the selected term written directly. |
| Bind inside an alternative | New. The bound decision uses the alternative's input and preserves its value and fingerprint on the selected step. |
| Proposal names | New. Empty lists, duplicate names and empty individual names fail before preparing an alternative, for static arrays and proposers. |
| Speculation and spanning checks | Extended to hold a prefix record and count rollback callbacks. Only the accepted path commits, and each discarded record rolls back exactly once. |

## Blind review probe rerun

Ran `node ttmp/2026/12/01/IRWB-122*/scripts/review-7b/02-probes.mjs .` against this checkout's build. The probe script and coordinator files were used as read-only inputs.

| Probe | Result |
| --- | --- |
| `L1` | All ten singleton cases preserve status, error, refusal, evidence, obligations and certificate apart from choices. |
| `L3` | Two names for the incumbent take five samples total and record a failing self-comparison. A truly faster `c` wins in either position, a 1% gain keeps `a`, and a singleton takes zero samples. |
| `point1` | Accepted incumbent is `a`, winner is `c`, and all three refusal kinds retain diagnostic evidence. With no acceptance the first refusal returns. |
| `point2` | Either an exact or within alternative can win. The resulting certificate uses its relation and each alternative keeps its own. |
| `point3` | Exact sync selects `c` with two costs. Sampled async selects `c`. Both synchronous drivers refuse measured sampled terms. |
| `point4` | In each mode the decider runs once, both directly and inside the stored winner. Its id, value and fingerprint are present. |
| `point5` | Step and transformation reject bag, empty and null relation objects and accept within. Transformation alone accepts its existing relation string shorthands. |
| `publish` | Stepwise makes three publications in the fixture. Fused makes one and stores only the final revision. The two heads match. |
| `heldRecords` | In both modes with and without a store the events are check `a`, check `c`, rollback `a` once, commit `c` once. |
| `pendingInelIncumbent` | Both modes return an owed result from `a` and record all three alternatives. The measured run selects `c`. |
| `syncPendingSampled` | Returns `undecided`, chooses `a` with reason `pending`, and takes zero samples. |
| `L8` | Initial stored run takes 30 samples and replay takes zero with the same record. All comparisons reproduce from the record, including all three fresh looks with two earlier inputs. |
| `nested` | The exact choice evaluates four costs and the fresh sampled choice uses one session in either mode. The stored proposer runs once. |
| `spanningInAlternative` | The nested spanning obligation and its evidence remain on the selected outcome in both modes. |
| `headMovesDuringCost` | Both modes reject the stale edit and retain the competing revision as head. |
| `exactMargin` | Margin 0.5 retains `a` with a failing comparison reporting 0.5. Default zero selects `c`. |
| `names` | Duplicate names and an empty proposal list are refused. |
| `L7` | Exact and sampled modes match revision, record and certificate. Fused refusal takes zero samples and creates zero choices. |
| `fusedAtomicity` | A suffix refusal in fused mode leaves the original head and its only revision, like the fixture without a choice. The stepwise run retains its already published prefix and winner. |
| `proposer` | Records `p.prop@2` and chooses `c`. |

## Scope and follow-up

The donor's rerun and per-segment publication were excluded as directed by the review. Public framework barrel exports remain with the query and Tix integration lanes. GPU suites and per-kernel timing remain assigned to the coordinator's workflow. The donor's names helper treated an empty list as invalid but allowed an empty individual name. This port follows the brief's nonempty-name requirement for both.

## Acceptance

| CPU suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 339 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 87 | 0 | 0 |
| Tensor | 117 | 0 | 0 |
| **Total** | **1,023** | **0** | **3** |

The skips are existing optional cases. The framework count includes 28 passes in `c7-choose.test.mjs` and 12 passes in `c0-laws.test.mjs`.

- `npm run build` and `npm run check` passed.
- `node tools/build-site.mjs` built all 50 projects and 17 chapters.
- The IRWB-039 oracle printed `no differences from …/various/baselines/main.json` after the build. Its separate timing line reports an inline microbenchmark and does not participate in the corpus comparison.
- Prettier passed on all four changed files. The repository-wide command reports three existing warnings in `src/framework/core/data.ts`, `src/framework/ir/store.ts` and `src/typed/candela-render.ts`.
