---
Title: Lane 2A implementation and acceptance
Ticket: IRWB-100-B
Status: active
Topics:
    - framework
DocType: report
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/define-pass.ts
      Note: Deferred artifact and graph representation
    - Path: repo://src/framework/passes/transformation.ts
      Note: Shared application phases and outcome records
    - Path: repo://src/framework/strategy/chain.ts
      Note: Fused and stepwise orchestration with certificates
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Lane 2A acceptance cases
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:39:11.897722808-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 2A implementation and acceptance

Base `3879b3f` restores the guide and probes on the same source and tests as `p2-base`. The [design note](../design-doc/01-runner-phases.md) was committed in `c5b0fa4`. The [nine failing TODO tests](../../../../../../tests/framework/c2-chain.test.mjs) were committed in `08283f3` before the implementation.

## Implementation

- `src/framework/passes/transformation.ts` owns preparation, discharge, publication and cleanup. The normal runner composes them. The prepared application owns the exact context, analysis state and contract records used by both drivers. A refusal names the obligation that refused.
- `src/framework/passes/define-pass.ts` defers fused cross-IR representation and native correspondence completion. The existing artifact, projection and correspondence constructors still define their results. A cross-IR stage eagerly takes an immutable value snapshot. Cheap reads of the snapshot and the correspondence endpoints leave the full representation deferred.
- `src/framework/passes/outcome.ts` carries refusal metadata on the shared outcome. The chain returns that outcome with a certificate. Aggregate results carry the composed correspondence and all obligation records. Per-application reports remain available on each step when multiple transforms contributed.
- `src/framework/check/application.ts` passes origin, facts, claimed relation and correspondence to ensures functions. It preserves returned Evidence and rolls back a late contract record if the check's publication was already abandoned. Deleted `functionCheck`, `differentialCheck` and `fromEnsures`.
- `src/framework/strategy/chain.ts` drives the phases, leaves checks pending on request, and composes certificates. It uses the IR layer's revision reference. Deleted the pending-run adapter, duplicate checks, separate publication, fabricated execution and the chain-local outcome, status and revision reference.
- Domain prototypes and the serialized plan interpreter required no source edits. The explicit Typed symbolic-check override continues to use the same runner discharge path as the step's declared checks.

The default attempt tolerance is ineligibility. When callers tolerate check refusals explicitly, stepwise can skip them and fused still refuses the chain since the prepared suffix depends on that step. For individually owed external checks, the result carries the owed candidate. Global pending prepares the full term with no publication. The usual requires and eligibility conditions still govern preparation.

## Test changes

| File | Change |
|---|---|
| `tests/framework/c2-chain.test.mjs` | Added guide items 1–9. Covers preservation refusal in both modes, a Typed per-application contract, the bytecode-vm coalescing plant, pending, relation objects, default origin binding, direct Evidence, certificate composition and the runner record. |
| `tests/framework/c0-laws.test.mjs` | Read the artifact at `result.artifact` in the existing Typed mode law. The phase-5 surface-target TODO is still present. |
| `tests/typed/backend-chain.test.mjs` | Read accepted artifacts at `result.artifact` in the image, symbolic and store assertions. |
| `tests/tensor/chain.test.mjs` | Read accepted artifacts at `result.artifact`. The existing planted refusal supplies explicit ineligible and rejected tolerance so it still exercises the same stepwise/fused boundary. |

## Cost investigation

The first chess-search profile used the original implementation, with one measured round and a warmup per configuration. It measured 3,570 CPU ms fused and 2,594 CPU ms validated. Across all four configurations in the capture, the spanning check's `covered` subtree accounted for 627 sampled ms. The manager verification subtree accounted for 1,929 sampled ms through the chain and 2,229 through the single application. The latter aggregates also include selection verification. The capture implicated representation work in the spanning route. See the [profile summary](../scripts/02-profile-check.out.txt) and [profile reader](../scripts/02-profile-check.mjs).

Deferring each correspondence as a whole gave 1.034× stepwise and 1.227× fused on five interleaved rounds of the full corpus. The fused spanning check still forced both endpoint correspondences. Its two endpoint list reads now use the ordinary graph projections and leave the mappings unbuilt. The [first trial](../scripts/01-mode-cost-first.out.txt) records the negative result.

The final pairing uses the copied [guide probe](../scripts/01-mode-cost.mjs). It runs a warmup and five rounds per project, rotates the four configurations, uses a fresh manager per invocation and measures process user plus system CPU time. The validated and fused configurations use symbolic selection and the end-to-end check. Stepwise and stepped use their default sampled selection. Ratios below are calculated from the unrounded project medians. Bold flags ratios above 1.5×.

| Pair | Ratio of summed medians | Geometric mean | Projects over 1.05× | Projects over 1.5× |
|---|---:|---:|---:|---:|
| Stepwise / stepped | 0.993× | **1.029×** | 22 | 0 |
| Fused / validated | 0.998× | **0.996×** | 16 | 0 |

Both geometric means meet the 1.05× gate. Chess-search was 2,066 ms fused and 1,867 ms validated, or 1.106×. The intermediate [endpoint trial](../scripts/01-mode-cost-endpoints.out.txt) also met the gate at 0.990× stepwise and 1.016× fused. See the [final raw output](../scripts/01-mode-cost.out.txt).

| Project | Stepped ms | Stepwise ms | Ratio | Validated ms | Fused ms | Ratio |
|---|---:|---:|---:|---:|---:|---:|
| across-calls | 34 | 36 | 1.069× | 25 | 22 | 0.909× |
| algebra | 14 | 14 | 0.965× | 11 | 11 | 1.010× |
| blend | 46 | 40 | 0.865× | 28 | 28 | 0.991× |
| bounds-lab | 159 | 115 | 0.725× | 87 | 70 | 0.807× |
| bounds-offset | 59 | 68 | 1.141× | 38 | 38 | 0.990× |
| bounds-param | 42 | 36 | 0.857× | 23 | 24 | 1.041× |
| bounds-two | 51 | 47 | 0.914× | 35 | 31 | 0.895× |
| branches | 31 | 29 | 0.959× | 19 | 19 | 1.002× |
| bytecode-vm | 136 | 149 | 1.091× | 100 | 113 | 1.130× |
| call-chain | 38 | 40 | 1.062× | 27 | 27 | 1.006× |
| calls | 44 | 54 | 1.210× | 32 | 34 | 1.075× |
| checksum | 50 | 50 | 1.009× | 31 | 28 | 0.901× |
| chess-search | 2435 | 2283 | 0.937× | 1867 | 2066 | 1.106× |
| collatz | 85 | 90 | 1.062× | 70 | 81 | 1.157× |
| constants | 45 | 53 | 1.171× | 42 | 38 | 0.905× |
| dead-code | 60 | 56 | 0.944× | 49 | 51 | 1.037× |
| diagnostics | 32 | 34 | 1.056× | 27 | 30 | 1.109× |
| distinct | 71 | 63 | 0.884× | 49 | 54 | 1.103× |
| div-checks | 62 | 57 | 0.926× | 59 | 59 | 1.004× |
| div-magic | 72 | 66 | 0.928× | 54 | 57 | 1.063× |
| early-exit | 66 | 79 | 1.203× | 55 | 55 | 0.999× |
| f32-dsp | 404 | 362 | 0.898× | 246 | 247 | 1.004× |
| first-steps | 49 | 58 | 1.189× | 41 | 42 | 1.041× |
| fixed-point | 72 | 75 | 1.045× | 59 | 71 | 1.195× |
| fragments | 101 | 113 | 1.120× | 82 | 107 | 1.297× |
| gcd | 55 | 74 | 1.349× | 58 | 53 | 0.914× |
| heat-lab | 274 | 279 | 1.018× | 222 | 184 | 0.830× |
| histogram | 114 | 114 | 1.002× | 86 | 104 | 1.219× |
| licm-nested | 361 | 391 | 1.083× | 271 | 187 | 0.690× |
| licm-traps | 84 | 119 | 1.421× | 72 | 76 | 1.061× |
| lz-roundtrip | 367 | 384 | 1.046× | 404 | 357 | 0.883× |
| match-enum | 81 | 76 | 0.943× | 67 | 70 | 1.055× |
| my-analysis | 255 | 235 | 0.922× | 190 | 127 | 0.670× |
| my-first-pass | 40 | 43 | 1.073× | 34 | 33 | 0.981× |
| nested-loops | 274 | 284 | 1.038× | 214 | 217 | 1.013× |
| orders | 105 | 112 | 1.069× | 92 | 102 | 1.115× |
| params-demo | 101 | 105 | 1.042× | 88 | 91 | 1.043× |
| pressure | 65 | 69 | 1.061× | 58 | 67 | 1.154× |
| ramp | 89 | 103 | 1.162× | 91 | 86 | 0.942× |
| records | 79 | 80 | 1.015× | 72 | 74 | 1.026× |
| regalloc-lab | 119 | 125 | 1.052× | 97 | 113 | 1.162× |
| regex-nfa | 503 | 536 | 1.066× | 506 | 518 | 1.024× |
| sha-chacha | 842 | 765 | 0.909× | 749 | 698 | 0.933× |
| sort | 278 | 290 | 1.046× | 218 | 180 | 0.827× |
| start-here | 178 | 158 | 0.888× | 147 | 146 | 0.994× |
| strength | 102 | 113 | 1.111× | 118 | 101 | 0.858× |
| strings | 170 | 163 | 0.960× | 106 | 105 | 0.989× |
| ui-gallery | 99 | 96 | 0.966× | 87 | 87 | 0.997× |
| value-numbering | 105 | 145 | 1.378× | 64 | 68 | 1.056× |
| wrong-shift | 91 | 90 | 0.998× | 74 | 72 | 0.975× |

## Acceptance checks

- `node --test --test-isolation=none tests/framework/c2-chain.test.mjs` reported 9 passes and zero failures or TODOs. The same nine cases passed in the framework suite.
- Both the runner-split build and the final lazy-stage build ran the IRWB-039 oracle in `check` mode. Both printed `no differences from …/various/baselines/main.json`.
- `npm run build`, `npm run check` and `node tools/build-site.mjs` exited 0. The site build reported 50 projects, 17 chapters and 149 source files. Prettier passed for the changed source and the changed tests that were already formatted.

| CPU suite | Pass | Fail | Skip | TODO |
|---|---:|---:|---:|---:|
| Typed | 263 | 0 | 2 | 0 |
| Framework | 243 | 0 | 0 | 1 |
| Workbench | 34 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tix | 101 | 0 | 0 | 0 |
| **Total** | **734** | **0** | **3** | **1** |

The three skips are existing opt-in Candela checks. The one TODO is the existing phase-5 target of 269 framework exports. GPU files were excluded. The dedicated tmux socket had no server running after validation.

## Surface size

| Measure | Base | Final | Delta |
|---|---:|---:|---:|
| Exported framework names | 384 | 383 | −1 |
| Framework TypeScript lines | 12,199 | 12,286 | +87 |
| Typed TypeScript lines | 24,666 | 24,666 | 0 |
| Tix TypeScript lines | 5,355 | 5,355 | 0 |
| Combined TypeScript lines | 42,220 | 42,307 | +87 |

The name gate passes. Phase state, obligation context and deferred representation account for the net line increase after deleting the duplicate chain runner. The scope left the domain adoptions and their line savings for the later lanes.

## Scope boundary

A probe invalidated a late contract's analysis dependency after both fused contracts discharged. The final publication raised `A semantic dependency changed before commit` and left the IR store head unchanged. The first contract execution had already committed when the second refused. The manager's existing per-execution commit exposes no batch preflight or rollback of an accepted execution. This lane uses that existing contract and the store's single publication callback. See the [probe](../scripts/04-stale-held-record.mjs) and [output](../scripts/04-stale-held-record.out.txt).

### Later

- Add a transactional batch commit for held manager executions, with one dependency preflight and effects committed together. A second use is a store publication that holds both a step contract and a spanning contract.
- Adopt the chain result and certificate in the Typed and Tix lanes.
