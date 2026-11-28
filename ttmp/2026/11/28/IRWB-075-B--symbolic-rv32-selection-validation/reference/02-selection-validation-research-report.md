---
Title: Selection validation research report
Ticket: IRWB-075-B
Status: active
Topics:
    - verification
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/backend/selection-symbolic.ts
      Note: Source and machine block evaluation and range premises
    - Path: repo://src/typed/backend/selection-terms.ts
      Note: Word terms and normalization
    - Path: repo://src/typed/backend/steps.ts
      Note: Opt-in obligation and rooted differential fallback
    - Path: repo://tests/typed/selection-symbolic.test.mjs
      Note: Fault locations, proof cases and fallback coverage
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:15:17.302494639-05:00
WhatFor: ""
WhenToUse: ""
---

# Selection validation research report

Can block-local symbolic evaluation establish Typed-to-RV32 instruction selection exactly, and how does the cost compare with generating and interpreting the current cases? The experiment is available through `symbolicSelection: true` on `lowerImageStepped` and `lowerImageValidated`. It runs under the existing pass publication gate.

## What the check establishes

The input is a valid `typed.blocks` revision, its selected `rv32.mach` candidate, and the declared liveness and range analysis results for that revision. The block proof covers 32-bit words, register-only ilp32f arguments and results, and guest memory up to 2³¹ − 2048 bytes with source memory offsets in [−2048, 2³¹ − 1]. The address bound follows from the signed 12-bit minimum displacement. A negative underflow can only wrap into addresses at or above 2³¹ − 2048, outside that memory. Positive overflow remains negative after wrapping for a signed base plus at most 2³¹ − 1. The block proof abstracts machine execution limits and call depth. A call uses the same callee, argument words and incoming memory as an opaque semantic operation. Whole-program exactness depends on establishing the callee obligations as well.

Both sides start with shared terms for live-in locals and incoming memory. Setup is checked separately against ABI parameters and zero initialization. A setup register usable as a constant home must hold a word constant and have no block writes. The block compares successor or return, the live-out locals on edges, and the ordered load, store, trap and call effects. Keeping loads in the trace covers potentially faulting dead loads. Loads depend on the current memory term, so stores constrain subsequent loads without an alias analysis. Plain structural matching would miss equivalent arithmetic tiles. The generic term polynomial normalizer compares coefficients modulo 2³², and variable shifts compare amount coefficients modulo 32. Structural terms handle matched nonlinear and floating operations.

Division guards on the source are retained while matching the effects. An identical emitted guard consumes no premise. To skip a source guard, the checker records the range analysis ID, statement, value, interval and excluded value. A guard recognizer covers forward branches around an `ebreak`, including the two tests for signed overflow. Full path exploration would cover more internal control flow at greater implementation cost.

For signed division by 2ᵏ, floor after adding 2ᵏ − 1 to a negative dividend equals truncation toward zero. The sign mask supplies zero bias to nonnegative dividends, where a bare arithmetic shift suffices. The check records an additional analysis interval for a bare shift based on nonnegativity. It handles a negative divisor by negating the quotient. The initial corpus run wrongly flagged five uses of the bare shift because it tested inputs outside the selector's nonnegative premise. These five were in chess-search and strength.

Equality establishes a block exactly. An unequal boundary or trace can still describe equivalent behavior. For mismatches in the executable pure-word subset, the checker tries concrete block inputs including zero, unit values and overflow endpoints. A mismatch with a concrete witness is a rejection. The witness tests disprove equality only. Cases it cannot decide fall back to the existing differential invariant rooted at the affected functions. These cases run whole functions and can reach symbolic blocks as well. The combined evidence is sampled when any function needs the fallback. The symbolic checker uses the framework's existing publication gate and cached analyses. The direct ensures callback has no facts parameter, so the opt-in obligation looks up the already-declared facts again. Passing those facts into ensures would remove that cache lookup and would also serve other analysis-dependent validators.

Instruction attribution uses the candidate's actual writes and branch positions. A matching `covers` value locates the completed source subterm, and transparent result copies retain the earlier producer. This is instruction-level attribution for the plants below. In a compound tile with multiple intermediate results under one cover, the first distinguishable completed value can still follow the originating faulty instruction.

## Plant table

Command after `npm run build` is `node --test tests/typed/selection-symbolic.test.mjs`. Each fault was rejected by `rv32.symbolic-selection` before the image was published in both lowering paths. Item numbers are zero-based selected machine indices, including labels and setup.

| Fault | Located instruction in block `bb:f.0` |
| --- | --- |
| Round 5 subtraction selected as addition | 4, `add` |
| Round 5 fused branch inverted | 4, `blt` |
| Addition immediate changed from 9 to 10 | 4, `addi` |
| Multiply-by-8 shift changed from 3 to 4 | 4, `slli` |
| Division-by-zero branch changed to unconditionally skip the trap | 4, `beq` |

All nine tests passed. The other cases check images, rooted fallback, exact variable-shift congruence, and both guard and nonnegative-dividend range premises.

## Corpus coverage

Command after building is `node ttmp/2026/11/28/IRWB-075-B--symbolic-rv32-selection-validation/scripts/01-measure.mjs r0`. All 50 projects emitted byte-identical images. Full sampling and rooted fallback accepted, with zero exact rejections on clean selected code.

| Block outcome | Blocks | Share |
| --- | ---: | ---: |
| Exact equality | 1,535 | 83.2% |
| Inconclusive, function has frame arrays | 307 | 16.6% |
| Inconclusive, multiply-high division by 7 or 10 | 3 | 0.2% |
| Total | 1,845 | 100% |

Nine blocks used range premises. Seven function roots needed sampled fallback. The power-of-two normalization increased exact coverage by 30 blocks compared with the initial validator. A repeat with opcode diagnostics traced the three remaining arithmetic blocks to `div-magic` (`bb:digitsum.6`, divisor 10, and `bb:sevenths.0`, divisor 7) and `histogram` (`bb:histogram.7`, divisor 10). Each contained `mulh`.

## Check cost

The same corpus command measured wall time inside one sequential r0 sweep using Node 24. It precomputed liveness and ranges, used the contract's default 40 cases per function and seed 7, and supplied project input settings. Times exclude IR ingestion, shared analyses, publication and the optional end-to-end emulator check. The sweep ran on the shared qualification machine, so timings are descriptive.

| Stage | Total ms | × `compileImage` |
| --- | ---: | ---: |
| Direct `compileImage` | 575.5 | 1.00 |
| `selectMach` | 328.1 | 0.57 |
| Symbolic check | 570.3 | 0.99 |
| Full sampled check | 6,505.3 | 11.30 |
| Rooted sampled fallback | 769.1 | 1.34 |
| Symbolic check plus fallback | 1,339.5 | 2.33 |

The symbolic check cost 1.74× selection and 8.8% of full sampling. The combined check took 20.6% of full sampling time, a 4.86× speedup in this sweep. On a later sweep under different concurrent load, it took 3,721.3 ms against 21,599.6 ms for full sampling, a 5.80× speedup, with identical coverage. The previous round reported 13.50× `compileImage` for full sampling.

## Decision and later work

The exact share clears the 50% research threshold. Keep the current sampled default and use the opt-in check for wider qualification.

- Relate frame array addresses on both sides, including stack slots and zeroing loops. Frame arrays cause almost all unresolved blocks.
- Prove the multiply-high division sequence for remaining literal divisors.
- Add stack argument and result terms and general control-flow joins for floating rounding tiles.
- Extend concrete disagreement witnesses to memory and calls and refine attribution inside compound tiles.

## Qualification

After `npm run build`, the coordinator's command reported `no differences` with exit 0.

```sh
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
```

Each suite ran as `node --test --test-concurrency=1` with the matching test file paths for that area. Tensor GPU files were excluded.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 242 | 0 | 2 |
| Framework | 221 | 0 | 0 |
| Workbench | 31 | 0 | 1 |
| Stdlib | 67 | 0 | 0 |
| Tensor, non-GPU | 75 | 0 | 0 |

The skips are existing opt-in Candela tests under the default configuration. The nine new tests are included in Typed. No existing test assertions changed. `npm run check` passed, `node tools/build-site.mjs` built the site, and Prettier passed on all changed source and script files.
