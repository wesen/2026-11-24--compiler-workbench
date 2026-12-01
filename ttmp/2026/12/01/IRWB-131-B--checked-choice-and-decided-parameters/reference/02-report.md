---
Title: Report
Ticket: IRWB-131-B
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: Term runner and publication
    - Path: repo://src/framework/strategy/choose.ts
      Note: Exact and sampled decisions
    - Path: repo://tests/framework/c7-choose.test.mjs
      Note: Twenty CPU tests
ExternalSources: []
Summary: "Design decisions, publication experiment, test inventory and final CPU acceptance."
LastUpdated: 2026-12-01T07:36:32.999841995-05:00
WhatFor: ""
WhenToUse: ""
---

# Checked choice and decided parameters

The chain can run complete checked alternatives on one input, select by an exact or sampled cost, and continue on the selected artifact. The meaning certificate describes that path. Its optional `choices` list explains why it won, with each refused alternative's evidence available for inspection. Both the query planner's synchronous model and the tensor tuner's asynchronous sampler use the same generator runner.

The design-only checkpoint is `fa92384`. The implementation and first fourteen tests are in `f622aa5`. Commit `be4d03a` includes publication across output lineages, nested evidence, and the final twenty tests.

## Decisions for review

| Decision | Implementation and alternative considered |
| --- | --- |
| What counts as a candidate | Accept a nonempty ordered proposal, static or computed from the current artifact. Evaluate terms in order and retain names by position. Running candidates concurrently would change callback and acquisition order. A thrown application fault propagates through the runner. |
| Which incumbent | The record names the first proposal. If it refuses, the first accepted or unchanged alternative becomes the comparison baseline. With one survivor, choose it without observing. With none, return the first proposal's outcome and record every refusal. Comparison keys and the ordered statuses identify the actual baseline. |
| Which evidence to retain | A refusing obligation contributes its own check object, including a witness if supplied. Eligibility and preservation failures without a matching obligation use the runner's outcome evidence. Each record carries the established relation, or the attempted initial relation where there is no changed link. The winning certificate retains exactly the relation its alternative established. Treating an unestablished claim as the winner's certificate would break L1. |
| Exact ranking | Compare each candidate with the current minimum in proposal order. This gives every challenger a proved comparison under the named model, with margin zero, even if sampling options were supplied. Sorting all values would do more work and would still need a separate pass for evidence. Evaluate repeated artifact ID/revision pairs once. |
| Sampled ranking | At each look compare only the lowest-median challenger to the first survivor. Equal medians keep proposal order. Give each of the three default looks an equal share of 0.05. A holds switches, a fails stops, and an unknown advances to the next look or retains the incumbent at the budget. The guide's GB10 measurements motivate the 2% margin and 5/10/15 sizes. The guide's null simulation is empirical evidence about selection across challengers. |
| Replay | `decide` is a pure function for one look. `rank` owns the loop, and the cost owns acquisition, interleaving and its store. Slice oversupplied observations before both ranking and comparison. Save explicit sampling overrides. Normally the final observations suffice to replay every comparison. If earlier samples were replaced, save the earlier look inputs as well. Recording every prefix unconditionally would duplicate the normal store-backed data. |
| Sync and async | Exact synchronous producers run plainly under runSync. A sampled term requires the async driver, including a singleton, a cache hit and a generator driven directly through runSteps. The public runSync error names the cost. An individual exact model or decider that returns a promise still needs the async driver. |
| Publication | Hold the successful branch's prepared executions and transfer them to the existing publication mechanism. Use IRStore's generation check when a publication continues a lineage. A cross-IR destination may have its own existing head. Capture it before timing and preserve that guard through same-lineage fused suffixes. Re-running the winner would repeat untrusted producers. The probe below demonstrates a different revision. |
| Discharge and reporting | In fused mode each alternative discharges at selection. The enclosing prefix can still have deferred checks. Reserve winner report slots and fold them in term order, carry nested spanning obligations, and publish only after the enclosing spanning checks. Only selected steps go through the caller's onStep, with their measured durations. Reporting losers as chain steps would conflate alternatives with the selected path. |
| Pending | Prepare only the incumbent under pending. An incumbent whose external obligation was left owed also returns pending. Record the attempted incumbent and skip acquisition. Preparing siblings would add unchecked work without producing a selectable result. |
| Nested certificates | Preserve a standalone winner's original outcome and its certificate fields, including the difference between a single step's own evidence and the chain conjunction. Nested choice records precede the enclosing record. Sequential composition concatenates lists. A term without a reached choice omits the field entirely. |
| Binding | Run the decider on the immediate input, snapshot its canonical parameter, pass that value to the existing transformation, and record `by`, `params` (fingerprint) and `value` on StepReport. The ordinary eligibility and conformance path applies. A continuation would hide the transformation, and a binding environment would outlive the single consumer. |

### Publication experiment

Two toy alternatives compete under an exact cost. The second uses a stateful, untrusted decider. The production run prepared two candidates, called that decider once, and advanced the head once to the measured artifact, value 1. Re-running the selected term in a separate store made a third preparation and a second call to the decider. It produced value 2 and a different revision. This is an identity difference even before considering the cost of a repeated check. [Reproducible probe](../scripts/02-publication-probe.mjs)

## Implementation footprint

| File or measure | Before | After | Role |
| --- | ---: | ---: | --- |
| Framework declarations, c0 census | 383 | 393 | Includes the term API and the two exported decision-module functions |
| Public framework barrel names, c0 census | 192 | 192 | First domain imports belong to a later wave |
| src/framework/strategy/chain.ts lines | 566 | 944 | Terms, binder, validation, nested runner, held publications and certificates |
| src/framework/strategy/choose.ts lines | 0 | 98 | Observation acquisition and pure one-look decision |
| src/framework/strategy/index.ts lines | 9 | 9 | Existing chain re-export already exposes the term API internally |
| src/framework/index.ts lines | 304 | 304 | Public barrel |
| src/query TypeScript lines | 2,424 | 2,424 | All eleven query source files |

There is one new test file, `tests/framework/c7-choose.test.mjs`. Existing chain and driver assertions ran as written. All production machinery is in the framework. It reuses the runner, application phases, publication, relation and correspondence composition, checked comparison functions and observation store.

## Tests added

| Test | What it checks |
| --- | --- |
| L1, singleton | Same status, revision, outcome evidence and certificate for accepted, unchanged, ineligible and rejected singleton terms. The cost is never called. |
| L2, incumbent | A scripted 1% gain keeps the incumbent and 20% wins. Speed evidence is sampled and meaning still holds. |
| L3, idempotence | Two names for one revision use one sampled key. The self-comparison fails, and the first name and meaning survive. |
| L4, order | Swapping equal-cost proposals swaps the selected artifact. |
| L5, prefix | Factoring a deterministic prefix preserves evidence, mixed exact/within relation, step order and correspondence in both modes. |
| L6, flattening | Nested and flat exact minima agree, including ties and the zero margin. Nested records are in postorder. |
| L7, modes | Both alternatives have finished their checks when the cost runs. Only the selected path reaches the store. Fused mode publishes the final suffix once. |
| L8, replay | One oversized batch covers two looks. Store-backed replay in the other mode takes zero samples and reproduces the record. Pure redecision reproduces each comparison. |
| Refusals and none accepted | All three refusal kinds are excluded from the cost and retain evidence. A dynamic proposer is identified. All-refused returns the incumbent. |
| Pending and owed | Both modes return the incumbent's pending result and reason without timing. |
| Certificate composition | Absence of choices on an ordinary term and concatenation of adjacent selections. |
| Bind | Current prefix artifact reaches the decider, the plan reaches the step, the record includes value and hash, and a bad plan gives ordinary ineligibility. Also exercises an async decider. |
| Step relation | Unknown relation kinds are refused by both constructors. |
| Sampled synchronous driver | Both runSync and a direct synchronous driver of runSteps refuse before sampling. |
| Held contract records | Both alternatives check. Only the selected record commits, after the outer fused spanning check. A spanning failure keeps the original head. |
| Nested spanning and refusal | The winner's spanning obligations retain their position. A refused multi-step singleton retains the same prefix links and evidence when embedded in a sequence. |
| Input generation | Advancing and restoring the input head during costing still makes the original publication stale in both modes. |
| Unknown through all looks | The lowest-median challenger is compared at 5, 10 and 15. Three unknowns retain the incumbent without weakening meaning. |
| Fresh observation replacement | Earlier values needed for replay survive a fresh acquisition that replaces its first look's samples. |
| Destination generation | A cross-lineage winner followed by a same-lineage suffix can advance an existing target. An intervening target write survives and the stale publication refuses. |

## Boundaries and later work

- The 7M Cost interface exposes model identity and unit. It encapsulates workload, device and protocol. Comparison premises therefore name the model, and observation keys identify the samples. Exposing session provenance on Cost or Observation would let a future report print the guide's human-readable device and workload premises.
- A fresh sampledCost starts a new session on every observe call. Earlier-look records preserve reproducibility. A per-choice fresh-session handle in 7M would also reuse acquisition across looks. Both tensor timing and query timing could use it.
- The runner represents a failed eligible predicate as declared ineligibility. A requires/ensures check retains its full obligation evidence. Retaining the original eligible predicate witness in addition would require the application runner to expose it.
- 7T and Q-F own domain integrations and their first public-barrel imports. GPU validation belongs to the merge coordinator.

## CPU acceptance on be4d03a

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework, including the 20 new tests | 331 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Standard library | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 52 | 0 | 0 |
| Tensor CPU | 117 | 0 | 0 |
| **Total** | **980** | **0** | **3** |

The three skips are existing opt-in Candela cases. The suite runner passes explicit files and excludes every GPU suite. Per-suite Node summaries and the c0 census are in `various/`. [CPU acceptance command](../scripts/01-cpu-acceptance.sh)

`npm run build`, `npm run check` and Prettier for the changed files passed. `node tools/build-site.mjs` built 50 projects, 17 chapters and 157 source files. The IRWB-039 check after the initial implementation reported `no differences` for the combined RV32 and CUDA corpus oracle.

The second check on be4d03a also printed `no differences from …/various/baselines/main.json` and exited 0. The oracle's informational attention timing was 0.562 → 1.024 ms per application. Both runs used check mode.
