---
Title: Implementation and acceptance
Ticket: IRWB-106
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: report
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contract.ts
      Note: Supplied CUDA unit certificate
    - Path: repo://src/tensor/index.ts
      Note: Optimization chain and the CUDA run result
    - Path: repo://src/tensor/passes.ts
      Note: Rule-specific terms and explicit origin
    - Path: repo://tests/tensor/chain.test.mjs
      Note: Certificate assertions on CPU
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T16:50:55.368527166-05:00
WhatFor: ""
WhenToUse: ""
---

# Implementation and acceptance

`optimizeTix` runs the existing named passes through the framework's synchronous chain and exposes the certificate on both its return value and its program. The CUDA run checks its supplied unit through the same runner, then composes its certificate with the optimization certificate. Legacy per-step records and the shape of `CudaRun.lowering` are preserved.

## Source changes

| File | Change | Line delta |
|---|---|---:|
| `src/tensor/index.ts` | Replaced the optimizer's plan, registry, evidence queue and record scan with `runSync`, report projection and certificate composition. `runCudaUnit` obtains the checked or owed certificate before dispatch. | −27 |
| `src/tensor/passes.ts` | Moved the Tix observation name and the inline/split terms here. The term builder normalizes exact and tolerance spellings with the chosen bound. `tixMeaning` reads the origin field with the previous input bag as fallback. | +9 |
| `src/tensor/cuda-contract.ts` | Shares one lowering chain between the legacy check view and the composed run certificate. Keeps the existing supplied-unit prepare and refusal projection. | +33 |
| `src/tensor/chain.ts` | Re-exports the relocated declarations for the existing framework laws and phase guide probes. | −18 |

The gate's ensure is implemented in `passes.ts`. The numerical comparison in `contract.ts` needed no edit. The optimizer keeps the existing two pass names. The term builder also supports the stand-alone split-k, split-max and contract transformations, which retain their existing declaration spellings. `tixAlgorithm` remains the bridge for serialized plans.

The lane uses the framework's step, sequence, attempt, runners, relation normalization and certificate composition directly. Domain code selects the rule, constructs the supplied artifact, and projects legacy fields.

## Every changed test

| File | Change | Reason |
|---|---|---|
| `tests/tensor/chain.test.mjs` | Added TODOs, then enabled three tests covering split-sum at the origin, equivalence of partitioned and single optimization, and a CUDA run-shaped result with checked and pending certificates from the CPU evaluator. The rule tests also pin the five pass relations and the undecided running-rule status. | Exercise the new user-visible fields, the composition law and both CUDA check modes. |
| `tests/framework/one-runner.test.mjs` | Updated the optimizer test's description to name the chain. All assertions and the pass-by-pass oracle remain. | Describe the current implementation while keeping the existing regression test. |
| `tests/tensor/run-checked-gpu.test.mjs` | Added origin, steps and verdict assertions on the new field alongside the existing deep equality of `lowering`. | Exercise the checked certificate on the coordinator's GPU runner. |

## Surface

`node --test tests/framework/c0-laws.test.mjs` reports the framework export count. Lines are the combined physical lines in all `*.ts` files in the named directories.

| Measure | Before at `717f183` | After | Lane delta | Phase baseline |
|---|---:|---:|---:|---:|
| Framework exports | 384 | 384 | 0 | 384 |
| Framework lines | 12,368 | 12,368 | 0 | |
| Typed lines | 24,666 | 24,666 | 0 | |
| Tix lines | 5,324 | 5,321 | −3 | |
| Combined lines | 42,358 | 42,355 | −3 | 42,220 |

The phase-wide deletion gate still requires review on this worktree. The export count equals the phase baseline and the combined tree exceeds it by 135 lines. The lane deletes three net lines within Tix ownership.

## Acceptance

The [acceptance runner](../scripts/02-acceptance.sh) builds with TypeScript, runs the type check and compares the read-only oracle before running each CPU suite. `npm run build`, `npm run check` and Prettier for the touched files passed. The site build trigger applies to framework, stdlib or workbench source edits, and this lane changes Tix source only.

IRWB-039 printed `no differences` both [after switching optimization](../scripts/01-mid-baselines.out.txt) and [after the CUDA adoption](../scripts/03-final-acceptance.out.txt). The run compares the Typed RV32 baselines and the Tix source and optimization revisions. Its timing line is informational.

The eight explicitly named regression files returned 40 passes, with zero failures, skips or TODOs. All three new CPU certificate cases passed.

| CPU suite | Pass | Fail | Skip | TODO |
|---|---:|---:|---:|---:|
| Typed | 263 | 0 | 2 | 0 |
| Framework | 246 | 0 | 0 | 1 |
| Workbench | 34 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tix | 106 | 0 | 0 | 0 |
| **Total** | **742** | **0** | **3** | **1** |

The skips are the existing opt-in Candela checks. The TODO is the framework's existing phase-5 export target.

## Later

- Run the GPU field check on the coordinator's host.
- Retire the `tensor/chain.ts` import path when the framework laws and read-only probes migrate.
