---
Title: Report
Ticket: IRWB-076
Status: active
Topics:
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:08:08.649517964-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

## Result

Removing repeated preparation achieved the requested Candela speedup. The checking path still evaluates every affected call closure and preserves the original order for reporting sampled evidence.

## What changed

| File | Change |
| --- | --- |
| `src/framework/core/data.ts` | Export the existing multipart SHA-256 function through the core data boundary used by contracts. |
| `src/framework/contracts/differential.ts` | Hash tagged case values individually with SHA-256, then hash the ordered fixed-width digests. Partition the existing bounded outcome/verdict cache and in-flight work by a tuple including the optional case-input fingerprint. |
| `src/typed/evaluate.ts` | Declare the origin revision and configuration digest, snapshot generator and worker parameters, and distinguish signed zero and nonfinite f32 inputs in the definition key. |
| `tests/framework/ext-e5.test.mjs` | Change the declared dependency under fixed baseline and subject keys, force a disagreement, then replay the original sample. |
| `tests/typed/meaning-memo.test.mjs` | Compare cached cases with fresh generation, count preparations and inspect the exact post-edit worklist. Check distinct f32 configurations. |

The change uses the framework’s existing differential cache. Checks without the new declaration retain the per-hit generator audit, including the existing third-invocation faulty-key test. No existing assertion was weakened. The digest is private to a process. Its temporary encoding is bounded by the largest individual case plus 64 hex characters per case, independent of total memory-image size. Actual case arrays and outcomes still occupy space in the existing four-entry cache.

The Typed generator reads the origin’s function order, signatures, locals and front-end tables. The artifact revision covers those inputs. The definition’s configuration covers roots, parameter distributions, count, seed and execution limit. Sorting object keys is valid because the v1 record generator follows the artifact layout’s field order. A configuration is copied once when its definition is interned, so callers can later change their input objects without changing what that definition means.

## E1 method

The worktree at `0a6f5d6` was built before editing. Its build was copied to ignored `out/base/dist`. Script 01 is IRWB-069’s real-path harness, running both builds in the same process on separate lineages. At seed 7 it checks two successive operand swaps per size, alternating arm order. Each edit compares all six analyses and verdict counts. E1 is the sum of wall time for CFG, dominators, loops and the meaning check. The harness times its other three dataflow analyses separately. The mean over two edits is descriptive. Concurrent jobs on the shared host affect absolute timings.

The first measurement, at the case-preparation change, is the decision point for item 3.

| Functions | Base ms/edit | Case cache ms/edit | Factor |
| --- | ---: | ---: | ---: |
| Chess 29 | 184.1 | 67.5 | 2.73× |
| Chess 40 | 275.1 | 114.3 | 2.41× |
| Chess 50 | 292.8 | 73.2 | 4.00× |
| Candela 332 | 35,559.2 | 1,036.7 | 34.30× |

The target ratio was 18,454 / 684 = 26.98×. At the decision point the optimized Candela meaning checks themselves took 598 and 681 ms. The three analyses added 422 and 373 ms. Item 1 removed the repeated whole-program preparation. Item 2 fixed the cold failure and changed the cost of cold hashing. These measurements combine the two changes. The modified warm arm skips hashing entirely. Item 3 was omitted because existing closure-keyed verdicts already give the requested locality and the observed factor exceeded target. The check still visits the cached case indices for replay and counts.

[Raw decision-point timings](e1.jsonl) · [Paired harness](../scripts/01-e1-real-path.mjs)

### Repeat after the f32 configuration change

The following paired run used the same base build and seed after the f32 configuration fix. Both arms slowed under concurrent machine load. The Candela factor reproduced.

| Functions | Base ms/edit | Final ms/edit | Factor |
| --- | ---: | ---: | ---: |
| Chess 29 | 706.9 | 253.5 | 2.79× |
| Chess 40 | 847.2 | 245.5 | 3.45× |
| Chess 50 | 1,063.3 | 303.3 | 3.51× |
| Candela 332 | 47,195.4 | 1,332.8 | 35.41× |

The final Candela meaning checks took 792 and 595 ms wall time, or 700 and 565 ms process CPU. These figures isolate the part changed in this ticket. The 684 ms prototype was a reference for absolute time as well as for the factor. Full E1 exceeded that absolute time in both local measurements.

[Repeat timings](e1-repeat.jsonl) · [Summary script](../scripts/03-summarize.mjs)

## Reproduction

1. Save the base build as `out/base/dist` and run `npm run build` on the implementation.
2. Run `node ttmp/2026/11/28/IRWB-076*/scripts/01-e1-real-path.mjs --seeds=7 chess-controlled candela`.
3. Run `bash ttmp/2026/11/28/IRWB-076*/scripts/02-acceptance.sh`, then `node ttmp/2026/11/28/IRWB-076*/scripts/03-summarize.mjs`. The summarizer reads the committed timing logs and the local TAP files.
4. Run `IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs` explicitly for the gated test.
