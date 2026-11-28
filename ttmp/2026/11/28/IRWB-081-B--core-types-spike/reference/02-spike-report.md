---
Title: Spike report
Ticket: IRWB-081-B
Status: active
Topics: []
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/index.ts
      Note: Evidence composition and legacy projections
    - Path: repo://src/framework/relation.ts
      Note: Anchored relation composition
    - Path: repo://src/framework/strategy/chain.ts
      Note: Chain interpretation and staged acceptance
    - Path: repo://src/tensor/chain.ts
      Note: Tix chain with CUDA owed
    - Path: repo://src/typed/backend/chain.ts
      Note: Typed stages and J1 fallback
    - Path: repo://tests/framework/c0-chains.test.mjs
      Note: Parity and negative probes
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T16:28:53.656863611-05:00
WhatFor: ""
WhenToUse: ""
---

# Spike report

## What the spike established

The common evidence model works across both chains. Typed's default selection still needs the legacy contract transaction to enforce its correspondence requirement. A bare evidence-returning check can report the same differential result while silently removing that requirement. Fused mode can stage the default backend's one legacy acceptance at the existing store boundary, then publish that acceptance with the image.

The supported inputs are r0 Typed artifacts accepted by the four backend stages, and the Tix mlp origin with its existing optimization and CUDA source transforms. A chain uses ordered compatible leaves, with optional single-leaf attempts. Fused mode supports one legacy contract acceptance and a final output in the input lineage or a fresh output lineage. A result may be a private candidate when a check is owed. The prototype runs under the asynchronous driver.

## API and scope relative to §4.7

| Surface | Built in this spike | Choice and alternative |
| --- | --- | --- |
| Check and Evidence | `Check<Ctx>.run(ctx)`, `Evidence` with verdict, strength, premises, counts, witness, parts, reason and optional raw record. `all(claim, ...parts)`, `firstDecided(id, ...checks)`, `byParts(id, parts, check, unit)`. | Retain the legacy raw record where applicable to test losslessness. An evidence-only projection would be smaller and would drop execution metadata and raw differential details. |
| Check adapters | `functionCheck(id, version, fn)`, `differential(spec, soundRefutation?)`, and `executionEvidence(id, execution)`. | Use the existing differential engine with its typed ports, case cache and async case driver. Moving cases to Query would require the later runtime work. An execution is projected after the legacy transaction runs. |
| Relation | `composeRelation(soFar, step)` follows the §4.4 table and matches observations by name. | Use explicit annotations on leaves. The alternative of translating the legacy strings by themselves cannot recover the bound, anchor, or comparison. |
| Strategy | `seq(...terms)`, `attemptChain(leaf)`, `run(term, input, options)`. Leaves contain a pass and its relation, with optional params, inputs and an owed reason. A certificate has revision refs, composed relation, evidence, step statuses and lazy correspondence. | The new builder name avoids the existing plans API's `attempt`. Reuse the runner's IR transactions and correspondence composition. The term is separate from the existing serializable plan IR because that interpreter cannot stage manager acceptance across leaves. |
| Typed | `backendChain(options, {selection?, check?})`, using `backendSteps`. The four leaves compare Typed backend behavior via selection, static machine equivalence, and decoding. | Recreate neither the stages nor the validators. Legacy validated runs an image/emulator comparison by default; prototype fused instead validates the same leaves as prototype stepwise. Original parity of images and pairs is independently tested. |
| Tix | `tixChain({fn, fuse})` constructs the two attempts and an owed CUDA leaf. | Use the existing `running` gate for split-sum so the recorded bound describes the check that ran. The CUDA candidate is produced under the runner's pending option. No GPU is required. |

The pipeline reports the proposed relation even on an owed candidate. The `unknown` verdict distinguishes that claim from an established one. `all` uses the minimum strength among the parts with the resulting verdict. `firstDecided` stops at any decision and returns the deciding method and premises. J1 calls the existing symbolic block validator once, then samples each function with an inconclusive block once per chain application. The fallback's case counts describe full-function execution, while `byParts` counts blocks. The symbolic validator can prove isolated block equivalence given its recorded premises. The fallback can only provide sampled support for the function containing the block.

J1 does duplicate a cross-phase context workaround in the domain. A weak side table supplies the facts from prepare to ensures, because today's check context has no facts. It keys the input artifact to avoid losing the association when the selected value is frozen. Both J1 and a correspondence-aware allocation validator are clients for a framework application context carrying the actual premises and correspondence. Fused staging similarly implements a strategy-wide publication boundary alongside the framework's per-pass runner. This uses the runner's existing contract lifecycle but should move into that lifecycle before general use.

## What one Check can express

The function-backed checks run against concrete candidate values. The differential runs against selected machine code using the existing comparison, and the raw sampled tally is retained. The v6 selection execution also records the `covers` correspondence with exact endpoints and retains both the correspondence check and the differential check. Both runner modes expose that accepted execution in the certificate and manager history on the tested pair.

The negative probe leaves the selected code unchanged and runs the differential, which returns `holds`. Binding the contract's program port to a byte-identical artifact with a different ID causes the v6 execution to reject with “Correspondence must identify exact input/output artifact revisions.” The separate rollback probe shows that a later function check rejection changes the preceding staged selection execution to `rolled-back`. Replacing a contract with its invariant alone loses both mechanisms. The smallest viable unification is a common evidence result plus a runner-owned application envelope for correspondence, execution identity, and acceptance. The alternative of letting arbitrary Check implementations commit their own records prevents strategy-level atomicity.

## Law changes

| Test | Change |
| --- | --- |
| Kleene verdict, premise union and unit | Removed todo. |
| Weakest deciding strength | Removed todo. |
| Associativity, commutativity and idempotence on verdict and strength | Removed todo. |
| First deciding check and short circuit | Removed todo. |
| Per-part verdict and counts | Removed todo. |
| Relation composition table and observation mismatch | Removed todo. |
| Relation associativity wherever defined | Removed todo. |
| Tix owed certificate | Removed todo, aliased `attemptChain: attempt`, and changed the two imports for the three transformations to the annotated leaves from `dist/tensor/chain.js`. |
| Typed mode parity | Removed todo. |

No assertions changed. The phase 5 surface target remains todo. This build has 424 declared framework exports under the law fixture's census.

The checked conjunction laws concern verdict and strength. Evidence trees and ordered diagnostics preserve their grouping. The guide's monotonicity claim for `firstDecided` has a counterexample under the ordinary information order. An unknown symbolic check followed by sampled holds yields holds. Refining the symbolic check to a proved refutation yields fails, and those decisions are incomparable. This is a preference operator for one claim with imperfect methods. Also, the two exact anchor spellings are semantically equivalent for an equality chain starting at the origin, but distinct as metadata. Composition keeps the first exact anchor when all leaves are exact, so a literal two-sided unit for both anchor spellings would require normalization.

## Handoff

**Lane 1A.** Keep the three-valued evidence and ordered fallback, and preserve transaction ownership in the runner. Move versioned execution identity and lifecycle out of the evidence tree before depending on semantic evidence equality across different manager histories. Treat structural correspondence checks separately from semantic strength. A differential refutation needs strength based on the soundness of its comparator.

**Lane 2A.** Keep explicit observations and anchors on leaves, one source of correspondence construction, and the lazy pair computation. Replace the private staging store with a framework staging hook that carries a prepared application to final publication. The hook should support atomic acceptance where multiple receipts or resource effects are in scope. Batch execution of intermediate value validators is the natural place to try removing artifact materialization cost. The private store proves where the seam can be, but each leaf still opens its IR views and constructs a full revision.

### Later

- Add a shared publication transaction for multiple legacy executions and explicit check context for declared facts.
- Integrate the chain term into the existing plan interpreter and serialization once the runner accepts staged applications.
- Add other strategy operators, minimum-strength policies, and the synchronous entry point when their clients migrate.
- Move case caching to declared queries in phase 3.

## Cost at r0

The benchmark ran all 50 projects in Node v24.18.0. It loaded each original artifact once, warmed all four arms once for that project, then used five timed rounds. A five-sample median tolerates two disturbed observations per arm. Each round rotated the starting arm and used a fresh manager per call. Timing started after manager creation and included the backend term construction. It ended when the image and certificate returned, before lazy pair enumeration. Timing used wall-clock `performance.now()` on the shared host, with the other validation commands from this cell launched afterward. Every invocation asserted the expected kind and the same image revision across all four arms.

The cost gate failed. Stepwise exceeded the 5% slowdown budget on 13 of 50 projects and fused on 47 of 50. The comparison is against today's default validation of each baseline. Across projects, the median relative delta was +1.79% for stepwise and +55.32% for fused. Each project delta below compares the medians of its two arms. Exact timings and sample variation are in `scripts/02-backend-cost.json`; regenerate the table with `node scripts/03-cost-table.mjs` from the ticket directory.

The experiment removed public intermediate publication and delayed acceptance in fused mode. It still checks selected machine code, constructs intermediate revisions, and projects and validates their correspondences. Today's fused baseline runs on raw stage values and uses a different differential at the finished image. This benchmark measures the whole cost of honoring the same per-stage contract in both modes. It cannot attribute the entire gap to certificate construction. Treat small stepwise deltas cautiously on this shared host.

| Project | Stepped ms | Stepwise ms | Δ % | Validated ms | Fused ms | Δ % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| across-calls | 27.05 | 31.52 | 16.52 | 18.99 | 26.77 | 41.00 |
| algebra | 9.12 | 11.37 | 24.69 | 6.84 | 12.31 | 80.11 |
| blend | 16.77 | 18.91 | 12.71 | 12.62 | 20.53 | 62.68 |
| bounds-lab | 64.85 | 58.78 | -9.37 | 48.90 | 53.97 | 10.37 |
| bounds-offset | 25.15 | 28.39 | 12.86 | 19.72 | 26.41 | 33.95 |
| bounds-param | 12.71 | 14.63 | 15.09 | 10.06 | 10.30 | 2.46 |
| bounds-two | 16.39 | 16.00 | -2.38 | 13.29 | 15.51 | 16.70 |
| branches | 19.28 | 20.05 | 4.00 | 11.98 | 19.64 | 64.01 |
| bytecode-vm | 150.19 | 153.45 | 2.17 | 105.29 | 141.08 | 33.99 |
| call-chain | 27.00 | 21.86 | -19.05 | 13.21 | 23.06 | 74.55 |
| calls | 33.78 | 30.58 | -9.46 | 20.03 | 32.05 | 59.98 |
| checksum | 17.95 | 18.99 | 5.76 | 12.51 | 18.72 | 49.67 |
| chess-search | 1722.04 | 2212.15 | 28.46 | 1251.21 | 1799.50 | 43.82 |
| collatz | 10.45 | 10.83 | 3.64 | 6.81 | 10.52 | 54.53 |
| constants | 4.19 | 4.47 | 6.87 | 2.93 | 4.36 | 48.85 |
| dead-code | 6.42 | 6.91 | 7.68 | 4.33 | 7.04 | 62.49 |
| diagnostics | 3.27 | 3.29 | 0.75 | 2.13 | 3.50 | 64.13 |
| distinct | 8.24 | 7.94 | -3.67 | 4.66 | 9.16 | 96.47 |
| div-checks | 10.72 | 10.58 | -1.30 | 6.21 | 9.89 | 59.32 |
| div-magic | 10.61 | 10.59 | -0.16 | 7.03 | 11.10 | 57.92 |
| early-exit | 16.56 | 16.28 | -1.68 | 10.61 | 10.21 | -3.75 |
| f32-dsp | 162.32 | 152.23 | -6.22 | 115.47 | 160.63 | 39.11 |
| first-steps | 7.62 | 7.70 | 1.03 | 4.37 | 6.83 | 56.52 |
| fixed-point | 10.31 | 11.05 | 7.26 | 6.97 | 11.02 | 58.15 |
| fragments | 10.77 | 10.82 | 0.46 | 7.22 | 10.91 | 51.11 |
| gcd | 4.82 | 4.97 | 3.05 | 3.19 | 5.09 | 59.63 |
| heat-lab | 77.90 | 65.72 | -15.64 | 43.98 | 68.47 | 55.67 |
| histogram | 16.92 | 16.56 | -2.12 | 10.95 | 17.23 | 57.29 |
| licm-nested | 61.58 | 67.01 | 8.81 | 31.87 | 63.97 | 100.69 |
| licm-traps | 6.74 | 6.86 | 1.73 | 4.32 | 6.84 | 58.36 |
| lz-roundtrip | 110.33 | 109.20 | -1.03 | 74.35 | 134.06 | 80.32 |
| match-enum | 9.82 | 9.87 | 0.58 | 11.57 | 10.05 | -13.15 |
| my-analysis | 47.88 | 46.74 | -2.39 | 19.39 | 47.91 | 147.03 |
| my-first-pass | 2.54 | 2.57 | 1.17 | 1.75 | 2.65 | 51.49 |
| nested-loops | 51.74 | 53.09 | 2.61 | 32.11 | 53.70 | 67.21 |
| orders | 11.68 | 14.18 | 21.37 | 8.56 | 12.77 | 49.22 |
| params-demo | 8.07 | 8.22 | 1.86 | 5.34 | 8.13 | 52.23 |
| pressure | 5.98 | 6.11 | 2.28 | 4.17 | 6.34 | 51.90 |
| ramp | 8.53 | 8.78 | 2.94 | 5.81 | 8.53 | 46.79 |
| records | 7.93 | 8.26 | 4.23 | 5.11 | 7.81 | 52.68 |
| regalloc-lab | 20.49 | 22.73 | 10.93 | 13.27 | 20.54 | 54.84 |
| regex-nfa | 241.70 | 246.98 | 2.18 | 184.64 | 264.19 | 43.09 |
| sha-chacha | 321.31 | 317.57 | -1.17 | 190.00 | 315.64 | 66.12 |
| sort | 49.70 | 48.24 | -2.94 | 34.24 | 47.62 | 39.10 |
| start-here | 29.51 | 24.40 | -17.31 | 15.29 | 24.31 | 58.95 |
| strength | 16.93 | 10.78 | -36.36 | 7.25 | 11.03 | 52.19 |
| strings | 28.30 | 21.56 | -23.82 | 14.66 | 25.41 | 73.33 |
| ui-gallery | 11.37 | 11.51 | 1.25 | 7.22 | 11.57 | 60.24 |
| value-numbering | 11.50 | 11.75 | 2.19 | 7.20 | 11.57 | 60.76 |
| wrong-shift | 8.57 | 8.73 | 1.89 | 5.62 | 8.72 | 54.97 |

## Acceptance results

Verified with `npm run build` and the runtime files at `d98ebf5`. The subsequent commit records evidence and leaves those runtime files and tests at the verified revision.

| Check | Pass | Fail | Skipped | Todo |
| --- | ---: | ---: | ---: | ---: |
| Laws and spike tests, run together | 15 | 0 | 0 | 1 |
| Typed | 243 | 0 | 2 | 0 |
| Framework | 237 | 0 | 0 | 1 |
| Workbench | 31 | 0 | 1 | 0 |
| Standard library | 70 | 0 | 0 | 0 |
| Tix CPU | 91 | 0 | 0 | 0 |

The skipped tests are the two opt-in Typed Candela tests and one opt-in Workbench Candela test. The Tensor invocation excluded the GPU test files. All five suite commands exited zero. The framework todo is the phase 5 export target.

- The read-only IRWB-039 baseline oracle printed `no differences` against `various/baselines/main.json`. Its separate timing line was `timing: inline on attention 0.562 -> 1.56 ms per application`. The oracle excludes timings from the equivalence comparison.
- `npm run check` exited zero. `node tools/build-site.mjs` built the site, including 50 projects and 17 chapters.
- Changed and new sources passed the scoped Prettier check. The repository-wide check flagged six existing files whose Git contents match the design-only commit. They are listed in diary step 7.
- The 5% timing gate failed as shown above. The export census reports 424 names and the source diff adds 537 lines across framework, Typed, and Tix with no removals.
