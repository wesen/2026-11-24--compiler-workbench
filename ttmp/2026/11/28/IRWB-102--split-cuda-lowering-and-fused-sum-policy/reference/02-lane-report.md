---
Title: Lane report
Ticket: IRWB-102
Status: active
Topics:
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:19:47.251584556-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane report

## Result on base 3879b3f

The split-aware schedule is now a parameter of the checked Tix-to-CUDA transformation. Both split source entry points matched all 28 SHA-256 digests captured from the old implementation. A fused sum accumulates its products with one rounding per term. The fusion planner now explains why those products cannot be staged, and split-k preserves the fused reduction.

### Implementation

| File | Change |
| --- | --- |
| src/tensor/cuda-contract.ts | Added the boolean split input, default false, and advanced both tensor.lower-cuda declarations from 3 to 4. The prepare function selects the existing split or ordinary strategy and composes its schedule correspondences. The generated-unit checker accepts the same option. |
| src/tensor/index.ts | Added split to LoweringOptions and forwarded it through lowerTixCuda. cudaSource and the unit-generation part of runTixCuda already forward the options object. |
| src/tensor/split-lowering.ts | Delegated lowerSplitCuda and runSplitCuda to the public lowering and run paths. checkSplitLowering now checks a generated split candidate with the schedule correspondence. |
| src/tensor/fusion.ts | Excludes fused sums from scalar term staging and records the exact-product reason. Existing row occupancy and heavy-work classification still run. |
| src/tensor/cuda-source.ts | Emits the staging decisions supplied by the plan. The per-member selection still associates each staged term with its own reduction. |
| src/tensor/split-k.ts | Deleted splitSig. The shared exprSig distinguishes ordinary sums from fused sums. Advanced tensor.split-k to version 2 because its observable rewrite changed. split-max keeps version 1. |

All scheduling, correspondence composition and term rewriting use existing mechanisms. This change introduces no framework concept or domain-local replacement for one.

### Every changed test

| Test file and case | What changed and why |
| --- | --- |
| tests/tensor/lowering.test.mjs, transformation declaration | Adds assertions for version 4 on the contract and transformation and for the split port. The lowering now has an additional recorded input. |
| tests/tensor/lowering.test.mjs, split lowering | New test. On every function of the six corpus programs, as written and after inline plus split-sum, with fusion on and off, compares both public split routes to emission from the earlier split schedule construction. Checks the statement/kernel pairs against the manifest and requires a scheduled-to-emitted relation on every mapped entry. |
| tests/tensor/fusion.test.mjs, fused product beside a max | New test. A costly product sum would otherwise be staged. After contract, its plan records the kernel, statement, reduction ordinal and arithmetic refusal, keeps the neighboring max staged and emits a fused multiply-add. Before the policy move, the refusal list was empty. |
| tests/tensor/split-k.test.mjs, split-k after contract | Replaced the phase 1 decision 4A-1 expectation on its original matmul, mlp and attention inputs. Previously every sum split into two reductions, every fused mark disappeared and every program changed. The test now requires structural equality of each fused expression and identical matmul and mlp revisions. In attention only z gains blocks and tail axes. Preserving the fused expression keeps the product exact until accumulation rounds. |
| tests/tensor/split-width.test.mjs | Ran as a targeted acceptance file. Its assertions are unchanged. |

### Historical source comparison

From the worktree root, run the ticket’s scripts/01-split-source.mjs once with Node and once with the argument --parameter. Each stdout matches scripts/01-split-source.before.txt, captured before the production changes. The rows cover six corpus programs and one warp row sum, original and split-k inputs, each fused and unfused. The saved digests make this comparison independent of both entry points now sharing the same producer.

### Scope and handoff

The coordinator owns device validation at merge. No GPU test or remote CUDA tool ran. Generated split lowerings use schedule correspondence. The generic runCudaUnit path checks the unit supplied to it using its manifest. The index.ts ownership boundary leaves two forwarding sites for integration: checkLowering currently reconstructs its checker options with fuse alone, and runCudaUnit does the same while checking its supplied unit. Consequently checkLowering with split set checks an ordinary generated unit, and runTixCuda runs the selected split unit but its supplied-unit checker binds split to the default. checkSplitLowering directly selects and checks the split schedule.

### Acceptance measurements

| Measure | Before | After |
| --- | ---: | ---: |
| Exported framework names, C0 rule | 384 | 384 |
| TypeScript lines in src/framework | 12,199 | 12,199 |
| TypeScript lines in src/typed | 24,666 | 24,666 |
| TypeScript lines in src/tensor | 5,355 | 5,340 |
| Three source trees combined | 42,220 | 42,205 |

The read-only IRWB-039 baseline checker ran after a build at each boundary. It printed `no differences from …/various/baselines/main.json` and exited 0 after the split parameter, after the staging change and after the split-k policy change. See [item 1](../archive/baseline1.log), [item 2](../archive/baseline2.log) and [item 3](../archive/baseline3.log).

The final build, `npm run check` and Prettier’s check on the six changed TypeScript files passed. The four requested targeted files passed 33 tests with no failures. Both unchanged-source comparisons passed again on the final build. The workbench suite exercised the site build in its temporary output directory.

| CPU suite | Files | Passed | Failed | Skipped | TODO |
| --- | ---: | ---: | ---: | ---: | ---: |
| Typed | 48 | 263 | 0 | 2 | 0 |
| Framework | 30 | 234 | 0 | 0 | 1 |
| Workbench | 7 | 34 | 0 | 1 | 0 |
| Standard library | 13 | 93 | 0 | 0 | 0 |
| Tensor | 18 | 103 | 0 | 0 | 0 |
| Total | 116 | 727 | 0 | 3 | 1 |

The receipts cover every requested file exactly once and include no GPU files. The existing skips are in Typed Candela, Typed f32 backend and workbench Candela. The existing TODO is C0’s round-wide export target. No cases were cancelled. See [Typed receipt](../archive/typed.log) and [other CPU receipts](../archive/cpu.log).

The design and historical digests are in ac242ca and ce9ed4c on the rebased branch. Implementation commits are f946ad3 (parameter), 446ca0d (staging) and dc84f2b (split-k).
