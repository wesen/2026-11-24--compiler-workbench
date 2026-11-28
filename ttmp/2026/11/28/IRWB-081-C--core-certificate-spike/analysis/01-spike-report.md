---
Title: Spike report
Ticket: IRWB-081-C
Status: review
Topics:
    - compiler
    - verification
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/application.ts
      Note: Manager transaction and evidence projection
    - Path: repo://src/framework/strategy/certificate.ts
      Note: Execution modes and publication
    - Path: repo://tests/framework/c0-chains.test.mjs
      Note: Manager, rollback and chain comparisons
ExternalSources: []
Summary: "Two real chains establish the transaction boundary of Check and quantify both execution modes."
LastUpdated: 2026-11-28T16:29:07.242620259-05:00
WhatFor: ""
WhenToUse: ""
---

# Core certificate spike, cell C

**Keep the evidence algebra and the anchored relation. Do not migrate the backend to this fused implementation.** Both modes produced the same detailed evidence, composed pairs and image in the comparison tests. The final median per-project slowdown was 3.77% for stepwise and 60.31% for fused. A gate applied to every project fails for both modes.

## API and the two chains

This experiment supports the MLP sequence ending in an owed lowering and the four r0 backend steps with sampled or symbolic selection. The Typed constructor takes `backendChain({ options, check, selection })`, where options configures code generation, check configures generated cases and selection chooses sampled or symbolic. The inputs are well-typed artifacts, the first input is the origin, and the Typed sequence has at most one managed contract. Cross-IR stages use distinct artifact lineages.

| Section 4.7 | Implemented choice | Reason |
|---|---|---|
| Verdict, Strength, Evidence, all | Three verdicts, three strengths, union of premises, list of parts, minimum strength over deciding parts | A Boolean cannot distinguish an owed check from a counterexample. The optional subject identifies a block independently of the check id. |
| firstDecided, byParts | Ordered, lazy fallback and traversal with verdict counts | Eager conjunction would run the expensive function sample even for proved blocks. |
| differential(spec) | A Check over the spec's typed port values, using the existing asynchronous differential driver | Running the same verifier twice or tallying cases again would lose reuse and could disagree about inconclusive cases. |
| Relation and composeRelation | As sketched, with undefined for different observations | Addition of local bounds is unnecessary where a later bound already refers to the origin. |
| Transformations as leaves | A leaf carries the existing transformation, its richer relation, and its inputs and parameters | The old tolerance tag cannot name a bound. Wrapping the domain declaration avoids a framework switch on pass ids. |
| seq, attempt, run | A nonempty typed tuple, tryStep and asynchronous run. The existing strategy plan, registry and interpreter implement sequence and fallback. The old plan builder already owns the name attempt. | Calling the two old pipeline functions would hide their different selection obligations. The types check adjacent IRs and the input, infer the final output and include the identity branch of an optional step. |
| Certificate | Revision references, composed relation, full evidence tree, ordered step statuses and lazy composed correspondence | Keeping only the last step would describe the owed CUDA lowering as an exact chain. |
| Outcome | Successful run returns status, artifact and certificate. The owed result carries the candidate under artifact and has status undecided. A required rejection still throws the existing strategy error. | This spike uses the existing plan failure discipline. A five-way value outcome would need the runner to expose the exact rejected check. |

The evidence algebra is in framework/check/index. The differential constructor, application check constructor and transaction-aware evidence projection are in framework/check/application. Program authors import seq, tryStep and run from the existing strategy index.

**Tix.** The new chain explicitly selects the running bound for split-sum. The old optimizer defaults to fixed tolerance. The certificate names the bound that actually ran, then retains it across exact lowering. The MLP test compares the CUDA candidate revision with today's result, checks both endpoints of the composed map and confirms sampled case counts for the first two steps. No GPU operation runs.

**Typed.** Both modes use the original backendSteps transformations. The plan attempts coalescing and records ineligibility when the chosen variants omit it. Stepwise delegates preparation, checks and publication to applyTransformation. Fused drives the same four leaves with private pending applications, discharges their ensures in sequence and publishes the final image with the prepared selection execution. Checks run while traversing the sequence, so choice sees rejection before running its successor. This gives one publication but still materializes intermediate artifacts. A coalescing-enabled test checks the complete evidence tree, both reference images, the pair set, and store visibility.

The Typed observation is the program result under the selection, equation and decode validators. Both modes check selection on the machine interpreter by default. Old lowerImageValidated uses an image differential on the emulator. Equality of output bytes does not make these checks interchangeable. This study does not claim end-to-end emulator checks in its certificate.

**J1.** The existing validateSelection produces one outcome per block using liveness and range facts declared by the selection transformation. Its ensures looks up those facts through the provided manager. byParts runs firstDecided(symbolic, sampled). The fallback restricts the original selection differential's case generator to the affected function, and reuses its decision for other unresolved blocks of that function within the application. A block's subject, method, counts and premises survive. The div-checks test checks range premises. The sha-chacha test exercises the fallback. The fallback observes the function. Its samples can miss the block, and a failing case can originate elsewhere in the function. Lane 1A should expose that distinction when displaying block counts.

## Can they all be Check?

**Yes for invocation, no for an evidence-only publication protocol.** A function obligation produces evidence directly. A differential produces case counts, a verdict and any witness using its existing spec. A v6 definition binds named ports and asks the real manager to verify the candidate with its semantic correspondence. The resulting Check returns evidence and calls the application context's stage(prepared). The runner holds that handle until it can commit with the artifact or roll back. Returning only its evidence omits this capability.

An untimed pass forced the lazy maps for all 50 projects. Both prototype modes and both reference implementations produced the same pair sets and image revisions. The prototype modes also had identical complete evidence. [Corpus comparison](../scripts/06-corpus-certificates.mjs).

The manager test compares the sole selection execution to lowerImageStepped field by field, including transformation and version, status, inputs, outputs, every check and every correspondence. It also checks for the correspondence phase and the named covers requirement. A negative test gives the correct machine code an empty mapping. The manager rejects it with “Correspondence mapping is empty” and records the requirement. A separate planted late encoding rejection leaves the selection execution rolled back and no image published. Looking up the last execution in a snapshot would make concurrent applications ambiguous. The prototype reads the execution directly from the prepared handle and uses the checks already returned by the stepped runner.

There is a boundary to the common signature. The v6 verifier throws on an unsatisfied correspondence before returning a prepared handle. A failing function or differential can instead return evidence. A pure Check returning Evidence cannot reconstruct the rejected execution, its lifecycle, or the enforced correspondence from those fields. The manager also does not create a standalone execution for a plain function check today. Equality of manager records here preserves that behavior. The prototype does not invent synthetic executions for these functions.

## Laws and changes to the coordinator's file

Removed the todo option on exactly nine tests.

1. Kleene conjunction, absorbing failure, unit and premise union.
2. Weakest strength among deciding parts.
3. Associativity, commutativity and idempotence of conjunction on verdict and strength.
4. Ordered firstDecided with short circuit and an undecided result.
5. byParts counts and the partial verdict.
6. All five relation-composition rows, including different observations.
7. Associativity of partial relation composition.
8. The MLP certificate with the lowering owed.
9. The Typed mode comparison.

The only other changes are in the MLP test's destructuring and imports. The strategy name tryStep is bound locally as attempt. inlineStep and splitStep from dist/tensor/chain.js are bound as inlinePass and splitPass. The export cudaStep from that same module is bound as cudaLowering. Neither the invocations nor any assertion changed. The exported-name count test stays enabled. The end-of-phase-5 target remains todo (423 names measured, target ≤269). None of the nine executable laws needed a weaker assertion. The framework, Typed and Tix trees contain 45,113 lines of TypeScript in total (wc -l over their .ts files).

One sentence in section 4.3 is too strong. firstDecided is not monotone in the proposed verdict information order when a later sampled hold can miss a counterexample. With an unknown proof followed by a sampled hold it returns holds/sampled. Improve just the proof to fails/proved and the result becomes fails/proved. Holds and fails are incomparable in that order. Probe 05 reproduces this. Ordered fallback remains useful as an evidence policy.

## Cost at r0

Node 24.18.0, all 50 project directories, default backend options and default selection checks. For each project, parse once, warm each path once, then time four calls per path in rotated order using performance.now. Four rotations place each implementation in every position once. Each call gets a fresh manager. The timed term calls include backendChain construction. Timing stops when the image is available. Source parsing, forcing lazy correspondence and comparing results take place outside the timed interval. Each reported time is the median of the four observations, in milliseconds. The last column of each comparison is the percentage change relative to that project's corresponding reference median. The gate uses the unrounded ratio. These are single-process, shared-host measurements with no confidence interval.

The first sweep used the prepared execution getter to recover checks in stepwise mode. Reusing the checks already present on the application avoided those extra snapshots. Median per-project changes went from +6.39% / +64.42% in the first sweep to +4.52% / +59.64% after reusing the projection, then +3.77% / +60.31% on the final code. Host load varied between sweeps, so the difference does not isolate the effect of that implementation change. The fused gap persists. The raw samples and report generator are included. [Initial timings](../reference/cost.jsonl), [projection experiment](../reference/cost-projection.jsonl), [final timings](../reference/cost-final.jsonl), [benchmark](../scripts/01-r0-cost.mjs), [table generator](../scripts/04-cost-table.mjs).

| Project | Old stepped (ms) | Stepwise (ms) | Δ | Old validated (ms) | Fused (ms) | Δ |
|---|---:|---:|---:|---:|---:|---:|
| across-calls | 13.14 | 12.01 | -8.6% | 8.71 | 13.13 | 50.7% |
| algebra | 3.65 | 6.55 | 79.5% | 3.23 | 6.72 | 108.1% |
| blend | 11.79 | 10.96 | -7.1% | 7.61 | 12.01 | 57.8% |
| bounds-lab | 35.41 | 31.10 | -12.2% | 26.79 | 29.53 | 10.2% |
| bounds-offset | 10.27 | 10.03 | -2.4% | 6.27 | 10.02 | 59.9% |
| bounds-param | 6.73 | 9.53 | 41.5% | 4.87 | 7.35 | 50.9% |
| bounds-two | 7.93 | 8.57 | 8.1% | 5.98 | 8.70 | 45.4% |
| branches | 7.45 | 11.76 | 57.9% | 4.59 | 7.64 | 66.3% |
| bytecode-vm | 54.43 | 55.43 | 1.8% | 41.92 | 57.33 | 36.8% |
| call-chain | 9.74 | 10.11 | 3.9% | 5.18 | 8.62 | 66.6% |
| calls | 11.37 | 10.85 | -4.6% | 6.96 | 13.88 | 99.6% |
| checksum | 5.79 | 6.25 | 8.0% | 4.15 | 6.71 | 61.8% |
| chess-search | 1183.69 | 1439.99 | 21.7% | 1110.44 | 1677.56 | 51.1% |
| collatz | 10.29 | 10.67 | 3.7% | 6.55 | 10.59 | 61.8% |
| constants | 3.82 | 4.25 | 11.3% | 2.72 | 4.44 | 63.0% |
| dead-code | 5.61 | 6.07 | 8.1% | 3.51 | 6.09 | 73.6% |
| diagnostics | 2.90 | 3.31 | 14.1% | 1.82 | 3.03 | 66.2% |
| distinct | 6.35 | 7.59 | 19.5% | 4.13 | 7.80 | 88.8% |
| div-checks | 8.00 | 8.46 | 5.7% | 5.04 | 8.40 | 66.4% |
| div-magic | 8.66 | 9.29 | 7.3% | 5.79 | 9.31 | 60.8% |
| early-exit | 7.58 | 9.22 | 21.6% | 5.13 | 8.06 | 57.2% |
| f32-dsp | 134.67 | 131.48 | -2.4% | 102.42 | 172.23 | 68.2% |
| first-steps | 5.51 | 6.30 | 14.3% | 3.28 | 5.51 | 68.3% |
| fixed-point | 8.56 | 18.49 | 116.1% | 6.24 | 9.27 | 48.7% |
| fragments | 8.21 | 8.63 | 5.1% | 5.57 | 8.69 | 56.0% |
| gcd | 3.93 | 4.24 | 8.0% | 2.52 | 4.31 | 70.9% |
| heat-lab | 47.11 | 50.14 | 6.4% | 31.57 | 48.60 | 53.9% |
| histogram | 18.24 | 16.00 | -12.3% | 10.78 | 16.34 | 51.6% |
| licm-nested | 88.24 | 83.63 | -5.2% | 46.42 | 93.24 | 100.8% |
| licm-traps | 7.69 | 8.17 | 6.3% | 4.78 | 8.33 | 74.5% |
| lz-roundtrip | 112.99 | 117.12 | 3.7% | 83.41 | 128.61 | 54.2% |
| match-enum | 15.55 | 11.89 | -23.5% | 7.20 | 11.89 | 65.1% |
| my-analysis | 55.03 | 56.13 | 2.0% | 21.46 | 56.76 | 164.5% |
| my-first-pass | 2.67 | 3.16 | 18.2% | 1.92 | 3.14 | 63.5% |
| nested-loops | 58.42 | 58.80 | 0.7% | 34.71 | 57.54 | 65.8% |
| orders | 12.43 | 12.99 | 4.5% | 8.06 | 12.64 | 56.7% |
| params-demo | 8.36 | 8.80 | 5.2% | 5.62 | 8.92 | 58.8% |
| pressure | 6.37 | 6.86 | 7.6% | 4.44 | 6.73 | 51.5% |
| ramp | 9.59 | 12.91 | 34.5% | 6.51 | 9.74 | 49.8% |
| records | 11.55 | 8.60 | -25.6% | 5.48 | 8.67 | 58.2% |
| regalloc-lab | 21.44 | 18.72 | -12.7% | 12.13 | 19.29 | 59.0% |
| regex-nfa | 174.94 | 179.20 | 2.4% | 139.33 | 170.54 | 22.4% |
| sha-chacha | 331.88 | 318.27 | -4.1% | 188.10 | 380.21 | 102.1% |
| sort | 62.67 | 52.36 | -16.5% | 32.01 | 50.62 | 58.1% |
| start-here | 28.30 | 27.25 | -3.7% | 14.28 | 23.37 | 63.6% |
| strength | 10.77 | 11.11 | 3.1% | 7.12 | 11.36 | 59.6% |
| strings | 26.28 | 24.91 | -5.2% | 14.71 | 22.09 | 50.1% |
| ui-gallery | 15.67 | 12.58 | -19.7% | 7.73 | 12.70 | 64.3% |
| value-numbering | 15.00 | 12.77 | -14.9% | 7.35 | 12.41 | 68.8% |
| wrong-shift | 8.96 | 8.96 | 0.0% | 5.76 | 9.00 | 56.3% |

Stepwise met the gate on 27/50 projects. Median per-project change was 3.77%.

Fused met the gate on 0/50 projects. Median per-project change was 60.31%.

## Handoff

**Lane 1A.** Take the three evidence combinators, the explicit subject and the differential projection. Keep both function-sample and symbolic-proof scopes visible. Add first-class declared inputs to the application's check context so the checker receives the same facts as preparation. Preserve a typed, transaction-scoped execution reference and the actual coverage obligation. Do not infer assurance or commitment from a successful Boolean. The conservative projection of a differential failure in this spike is sampled. Promotion to proved needs a sound comparison or a domain-supplied counterexample argument.

**Lane 2A.** Take the anchored relation, typed endpoint probe, and lazy pair composition. Keep the existing strategy interpreter for control flow. The fused executor wraps the full pending pass runner at each stage, repeating artifact creation, graph projection and correspondence construction. Old validated lowering uses the existing step functions over in-memory values and constructs a final map from coverage. The 50-project experiment rules out adopting this fused executor under the specified gate. It does not isolate the cost of interpreter dispatch. Add a shared runner operation for preparing a checked stage with a lazily materialized intermediate and a retained transaction. A second client would be a checked cross-IR schedule-to-CUDA chain.

Both domains use the existing strategy interpreter, IR layer and analysis manager. One duplication remains inside the framework. The applicationCheck constructor binds and restricts a v6 port correspondence the same way as runTransformation. Lane 1A should extract that operation from the old runner before either version drifts. The existing v6 port types and cross-IR adapter can enumerate different entity sets, so dropping the restriction would change verification.

### Later

- A single typed rejection result from the runner would preserve evidence and the exact failing managed execution without a snapshot search.
- Fusing several managed contracts requires an atomic group commit because sequential commits cannot roll back an already committed execution.
- Fused same-IR edits require preservation, write limits and store-generation handling at their publication boundary.
- Repeat, choose, bind, an empty identity term and a synchronous certificate entry point are outside these two sequences.

## Acceptance on the final implementation

| CPU suite | Passed | Failed | Skipped | TODO |
|---|---:|---:|---:|---:|
| Typed | 243 | 0 | 2 | 0 |
| Framework | 237 | 0 | 0 | 1 |
| Workbench | 31 | 0 | 1 | 0 |
| Standard library | 70 | 0 | 0 | 0 |
| Tensor, GPU files excluded | 91 | 0 | 0 | 0 |
| **Total** | **672** | **0** | **3** | **1** |

The three skips are existing opt-in Candela tests. The remaining TODO is the phase-5 surface goal. The framework count includes the five dedicated chain tests and the ten passing tests in the law file, nine of which this spike activated. TypeScript checking, compilation, the endpoint probe and the standalone site build passed. The site included 50 projects and 17 chapters. The independent 50-project certificate comparison passed. The IRWB-039 oracle printed `no differences` against its main.json. Its separate informational attention timing was 0.562 → 1.002 ms per application. [Final baseline output](../reference/baseline-final.log), [qualification receipt](../reference/qualification.log).

## File inventory

| Source or test | Change |
|---|---|
| src/framework/check/index.ts | Defines Check, Evidence, Verdict, Strength and the three combinators. |
| src/framework/check/application.ts | Projects function, differential and managed contract checks into evidence and stages the manager transaction. |
| src/framework/relation.ts | Defines anchored relations and their partial composition. |
| src/framework/strategy/certificate.ts | Checks tuple endpoints, builds strategy plans and assembles both modes' certificates. |
| src/framework/strategy/index.ts | Re-exports the certificate API. |
| src/tensor/chain.ts | Declares MLP's inline, running-bound split and CUDA lowering leaves. |
| src/typed/backend/chain.ts | Builds the four-step backend term and J1 block fallback. |
| src/typed/backend/index.ts | Exports backendChain. |
| tests/framework/c0-laws.test.mjs | Enables nine laws and adjusts only the three Tix imports and tryStep name. |
| tests/framework/c0-chains.test.mjs | Checks real artifacts, evidence, manager records, coverage rejection, rollback and publication. |

All other changed files are inside this ticket.

| Ticket file | Purpose |
|---|---|
| README.md | Entry link for the ticket. |
| index.md | Links the design, diary, report and reproduction material. |
| tasks.md | Tracks completion of the experiment. |
| changelog.md | Records the experiment milestone. |
| design-doc/01-certificate-experiment.md | Design committed before implementation. |
| analysis/01-spike-report.md | Findings, alternatives, law audit, timings, acceptance and lane handoff. |
| reference/01-diary.md | Chronological decisions, commands, failures, fixes and review notes. |
| scripts/01-r0-cost.mjs | Runs the four-way rotating benchmark. |
| scripts/02-chain-types.ts | Compiles positive and negative endpoint examples. |
| scripts/03-acceptance.sh | Runs type checks, build, site, CPU suites and baseline oracle. |
| scripts/04-cost-table.mjs | Reconstructs medians and gate counts from the final raw samples. |
| scripts/05-information-order.mjs | Reproduces the monotonicity counterexample. |
| scripts/06-corpus-certificates.mjs | Forces and compares all 50 projects' certificates. |
| scripts/07-qualify.sh | Runs final timing, corpus and acceptance jobs in sequence. |
| reference/cost.jsonl | First timing sweep. |
| reference/cost-projection.jsonl | Timing sweep after reusing the recorded check list. |
| reference/cost-final.jsonl | Final timing sweep underlying the table. |
| reference/baseline.log | First baseline check. |
| reference/baseline-final.log | Final oracle comparison. |
| reference/check.log | TypeScript no-emit check. |
| reference/build.log | TypeScript emit build. |
| reference/types.log | Endpoint probe output, empty on successful compilation. |
| reference/site.log | Standalone site build. |
| reference/chains.log | Five dedicated integration test results. |
| reference/laws.log | Coordinator law and surface test results. |
| reference/corpus.log | Untimed corpus comparison result. |
| reference/framework.log | Framework suite results. |
| reference/typed.log | Typed suite results. |
| reference/workbench.log | Workbench suite results. |
| reference/stdlib.log | Standard library suite results. |
| reference/tensor.log | Tensor CPU suite results. |
| reference/qualification.log | Completion receipt for the final qualification script. |
