---
Title: Acceptance report
Ticket: IRWB-125
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/compare.ts
      Note: Comparison implementation
    - Path: repo://tests/framework/c7-compare.test.mjs
      Note: Rank and evidence fixtures
    - Path: repo://ttmp/2026/12/01/IRWB-125--measured-comparison-evidence/scripts/01-separation.mjs
      Note: Seeded CPU replay
    - Path: repo://ttmp/2026/12/01/IRWB-125--measured-comparison-evidence/scripts/01-separation.out.jsonl
      Note: Power table comparison by cell
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:11:25.115870023-05:00
WhatFor: ""
WhenToUse: ""
---

# Acceptance report

## Implementation

- `src/framework/check/compare.ts` produces sampled and exact comparison evidence, with a Hodges–Lehmann speedup estimate and Moses interval. It uses exact integer counts for untied samples up to 30 per side and a tie-corrected, continuity-corrected normal approximation otherwise.
- `src/framework/check/index.ts` exports the four functions and the observation input type.
- `tests/framework/c7-compare.test.mjs` covers the comparison independently of a compiler or a device.
- `scripts/01-separation.mjs` replays Probe 02 from its recorded timings. `scripts/01-separation.out.jsonl` records the full comparison by cell.

Both comparisons use the framework's existing `Evidence`. The sampled count labels are strict pair wins, losses and ties. The Mann–Whitney statistic under mid-ranks is wins plus half the ties. The exact verdict is conditional on the caller's cost model and ties preserve the incumbent. The sampled interval assumes independent observations with a common distribution shape up to a shift in log cost for exact coverage. Normal coverage is approximate.

## Tests added

| Test | What it checks |
| --- | --- |
| Published null tails | Recovers 4/252 from the five-by-five tail through U=2 and 1/70 from the four-by-four tail at U=0. |
| Moses ranks | Checks k=3 and 0.968 achieved coverage at 95%, and k=2 with 0.984 coverage on T7's first look. |
| Shared observation | The same key gives [1, 1] and a failing improvement claim, including at zero margin. |
| 20% shift | Holds and records the claim, method, premises, sizes, medians, keys, margin, effect and pair counts. |
| 1% shift | Fails at the 2% margin and holds when the lower endpoint equals the margin. |
| Interleaving | Reports unknown with an interval and preserves pair counts. |
| Three untied samples | Even full separation yields an unbounded interval at 95%. |
| Mid-rank ties | Tied pairs contribute half to U and are recorded as their own count. |
| Normal approximation | A tied 31-by-31 fixture checks the rank and achieved confidence with the continuity correction. |
| Exact evidence | Checks the named model, proved strength, strict margin, ties, orientation, zero cost and a subnormal positive cost. |

The first test uses [Mann and Whitney (1947), Table I](https://doi.org/10.1214/aoms/1177730491).

## Probe 02 replay

```sh
npm run build
node ttmp/2026/12/01/IRWB-125--measured-comparison-evidence/scripts/01-separation.mjs
```

The replay uses the original 2,000 seeded trials per cell across three timing pools, seven sample counts and six shifts. It reports the old MW column for context and recomputes the HL decision through `compareSampled`. All 105 cells away from the 1% margin agree with the old table within 0.05 percentage points, one trial at the table's precision. All three-sample cells had zero holds. Null holds were at most 0.15%.

| Program | Samples per side | Shift | Probe 02 HL | Library HL |
| --- | ---: | ---: | ---: | ---: |
| matmul | 5 | 5% | 75.4% | 75.4% |
| matmul | 7 | 5% | 92.1% | 92.1% |
| matmul | 15 | 5% | 100% | 99.95% |
| softmax | 5 | 5% | 100% | 100% |
| matmul-2048 | 5 | 5% | 100% | 100% |
| matmul | 20 | 1% | 3.5% | 6.0% |
| softmax | 20 | 1% | 3.5% | 4.85% |
| matmul-2048 | 20 | 1% | 3.6% | 5.0% |

The boundary difference exceeds simulation error on identical draws. The reference uses an untied interval on its resampled HL column and requires the log lower bound to exceed the margin. The library uses the pooled tie correction where applicable and accepts a lower bound equal to the positive margin. All 2,000 draws in the largest-delta cell contained ties, and 100 of its lower bounds equaled the margin exactly. The replay records those counts separately and does not attribute the full difference to either convention in isolation.

## Census and CPU acceptance

| Measure | Before | After |
| --- | ---: | ---: |
| Framework declarations | 369 | 374 |
| Public framework barrel names | 192 | 192 |
| `src/framework/index.ts` lines | 304 | 304 |
| `src/framework/check/index.ts` lines | 3 | 4 |
| `src/framework/check/compare.ts` lines | 0 | 206 |
| `src/query` lines | 322 | 322 |

`node --test tests/framework/c0-laws.test.mjs` is the census source. The query total is 224 lines in `ir.ts` and 98 in `model.ts` on both revisions.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 301 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 93 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 3 | 0 | 0 |
| Tensor CPU | 110 | 0 | 0 |
| **Total** | **889** | **0** | **3** |

The focused comparison suite passed all 10 tests. The named suites included 48 Typed, 35 framework, seven Workbench, 13 standard library, five labs, one query and 19 Tensor CPU files. The Tensor glob was checked separately to exclude every `*-gpu.test.mjs` file. The three skips are pre-existing. No existing test assertions changed. `npm run build`, `npm run check`, and Prettier for the changed source and test files passed. `node tools/build-site.mjs` built the site with 50 projects, 17 chapters and 151 source files.

The final check ran once after rebuilding.

```sh
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
```

It exited 0 and printed `no differences from …/various/baselines/main.json`. Its informational attention inline timing was 0.562 → 1.085 ms per application. The oracle compares compiler outputs and excludes timing.

## Remaining scope

Main-barrel publication remains pending. `tests/framework/public-api.test.mjs` builds its importer census from domain code, domain tests, tools and the site. It excludes `tests/framework/c7-compare.test.mjs`. This lane's file scope contains only framework production code and that framework test. Adding the four names to `src/framework/index.ts` under those constraints would fail the existing census. The check sub-barrel exports the functions now. The four public names require a recognized first importer or authorization to add a domain test. The pending task in the ticket tracks that decision.

Later lanes own the chain integration, storage and GPU validation. The replay already measures the requested CPU-only comparison.
