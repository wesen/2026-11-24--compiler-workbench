---
Title: Report
Ticket: IRWB-070
Status: active
Topics:
    - framework
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "F43 report: the checked lowering's measured cost, the default paths switched to it (workbench images, reference-check --o2, candela-render, runTixCuda), the paths left pending and why, and the acceptance results."
LastUpdated: 2026-11-28T10:14:50.304227695-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

F43 runs the lowering's meaning check where the compiler produces images and CUDA units for use. This report gives the measurement the choice rests on, the paths switched and how each reports its verdict, the paths left pending and why, the evidence that each switched path catches a planted wrong image, and the acceptance results. The design is in `design-doc/01-design-note-the-checked-lowering-on-default-paths.md`; the chronological record in `reference/01-diary.md`.

## 1. The cost of the checked lowering

`scripts/01-checked-lowering-cost.mjs` (raw rows in `various/01-cost.json`): per project and pipeline, one untimed warm-up of each path, then five interleaved pairs; milliseconds, median of five, `lowerToImage → lowerImageChecked (ratio)`. The checked call uses a fresh `AnalysisManager` (it computes liveness and ranges itself) and the project's check inputs; the check is `rv32.image-agrees` at its defaults (40 cases per function, seed 7). The machine was shared and loaded (load average about 5 on 8 cores); ranges per row are in the JSON.

| Project | Functions | r0 | O2 | speed |
|---|---:|---|---|---|
| across-calls | 2 | 8.5 → 15.5 (1.83×) | 9.7 → 14 (1.44×) | 5.6 → 9.4 (1.67×) |
| algebra | 1 | 3.1 → 5.6 (1.83×) | 1.7 → 3.1 (1.86×) | 1.7 → 4.4 (2.53×) |
| blend | 1 | 9.3 → 16.3 (1.75×) | 4.5 → 7.2 (1.61×) | 3.5 → 6.6 (1.88×) |
| bounds-lab | 4 | 21.6 → 26.6 (1.23×) | 15.8 → 30.9 (1.96×) | 18.4 → 31.5 (1.71×) |
| bounds-offset | 1 | 10.1 → 15.2 (1.51×) | 6.5 → 11.6 (1.79×) | 7.4 → 9.2 (1.24×) |
| bounds-param | 1 | 5.7 → 7.3 (1.28×) | 4.4 → 8.9 (2.01×) | 4.8 → 8.7 (1.83×) |
| bounds-two | 1 | 17.1 → 27.7 (1.62×) | 4.3 → 6.5 (1.51×) | 3.8 → 6.8 (1.77×) |
| branches | 2 | 6.1 → 8.9 (1.47×) | 4.4 → 7 (1.61×) | 4.5 → 6.9 (1.55×) |
| bytecode-vm | 1 | 78 → 102.4 (1.31×) | 55.7 → 72.6 (1.3×) | 36.9 → 67.8 (1.84×) |
| call-chain | 3 | 5.5 → 10.4 (1.91×) | 3.9 → 13.5 (3.43×) | 4.1 → 6.9 (1.69×) |
| calls | 3 | 6.5 → 11 (1.68×) | 6.4 → 11.2 (1.75×) | 5.8 → 10.2 (1.75×) |
| checksum | 1 | 5.4 → 8.7 (1.61×) | 2.9 → 5.2 (1.81×) | 4 → 8.5 (2.1×) |
| chess-search | 50 | 930.1 → 1946.9 (2.09×) | 714.6 → 1441 (2.02×) | 2292.2 → 6165.2 (2.69×) |
| collatz | 1 | 4.6 → 9.4 (2.04×) | 4 → 8.7 (2.18×) | 2.9 → 6.8 (2.34×) |
| constants | 1 | 1.4 → 2.8 (1.93×) | 1.3 → 2.5 (1.92×) | 1.1 → 2.3 (2.09×) |
| dead-code | 1 | 2 → 3.3 (1.65×) | 0.9 → 2.1 (2.23×) | 1 → 2.1 (2.22×) |
| diagnostics | 1 | 0.7 → 1.7 (2.55×) | 0.6 → 1.7 (2.68×) | 0.6 → 1.6 (2.76×) |
| distinct | 2 | 1.7 → 3.3 (1.96×) | 1.9 → 3.9 (2.07×) | 1.1 → 2.7 (2.48×) |
| div-checks | 2 | 2.5 → 4.4 (1.72×) | 2.5 → 4.3 (1.7×) | 2.3 → 4.1 (1.76×) |
| div-magic | 2 | 3.3 → 5.4 (1.62×) | 3.4 → 5.2 (1.51×) | 3.8 → 6.2 (1.63×) |
| early-exit | 1 | 3.3 → 5.9 (1.81×) | 2.8 → 4.6 (1.64×) | 3.5 → 5.2 (1.49×) |
| f32-dsp | 3 | 95.5 → 139.3 (1.46×) | 83.1 → 128.6 (1.55×) | 63.2 → 106.8 (1.69×) |
| first-steps | 2 | 1.5 → 3.2 (2.11×) | 1.4 → 3 (2.1×) | 1.3 → 2.9 (2.24×) |
| fixed-point | 2 | 3.4 → 5.8 (1.68×) | 3.2 → 5.4 (1.71×) | 4.5 → 7 (1.54×) |
| fragments | 1 | 3.9 → 6.8 (1.73×) | 4.4 → 7.3 (1.67×) | 3.3 → 6.2 (1.9×) |
| gcd | 1 | 1.8 → 3.4 (1.85×) | 1.7 → 3.3 (1.95×) | 1.8 → 3.3 (1.8×) |
| heat-lab | 1 | 12.7 → 23.1 (1.82×) | 11.8 → 18.7 (1.58×) | 10.2 → 16.6 (1.63×) |
| histogram | 1 | 8.8 → 12.4 (1.42×) | 14.1 → 11.4 (0.81×) | 5.3 → 8.8 (1.66×) |
| licm-nested | 1 | 3.8 → 6.6 (1.76×) | 4.4 → 6.8 (1.54×) | 3.2 → 6 (1.85×) |
| licm-traps | 1 | 4.2 → 7.3 (1.73×) | 2.9 → 4.4 (1.53×) | 2.2 → 4 (1.8×) |
| lz-roundtrip | 4 | 58.9 → 80.9 (1.37×) | 52.2 → 76.3 (1.46×) | 60.6 → 82.4 (1.36×) |
| match-enum | 2 | 5.8 → 8.6 (1.48×) | 8.5 → 9.3 (1.09×) | 8.5 → 13 (1.53×) |
| my-analysis | 1 | 2.5 → 29.1 (11.74×) | 2.3 → 27.1 (11.7×) | 2.3 → 28.5 (12.48×) |
| my-first-pass | 1 | 1 → 2.2 (2.17×) | 0.9 → 2.1 (2.32×) | 0.9 → 2.1 (2.23×) |
| nested-loops | 1 | 3.4 → 6.3 (1.87×) | 3.6 → 6.5 (1.81×) | 2.6 → 5.2 (2.03×) |
| orders | 2 | 7.4 → 10.2 (1.38×) | 5.2 → 8.1 (1.54×) | 4.3 → 7.1 (1.64×) |
| params-demo | 1 | 4.1 → 7.4 (1.79×) | 3.7 → 6.4 (1.73×) | 2.9 → 5.6 (1.93×) |
| pressure | 1 | 4.1 → 6.2 (1.49×) | 3.5 → 5.5 (1.57×) | 3.5 → 5.9 (1.7×) |
| ramp | 1 | 7.3 → 11.9 (1.64×) | 4.3 → 6.6 (1.53×) | 3.1 → 5.5 (1.75×) |
| records | 2 | 4.7 → 7.2 (1.55×) | 4.1 → 7.3 (1.76×) | 6 → 10.5 (1.74×) |
| regalloc-lab | 3 | 9.4 → 14.8 (1.57×) | 9 → 13.9 (1.53×) | 8.2 → 14.3 (1.73×) |
| regex-nfa | 2 | 124.4 → 164 (1.32×) | 143.8 → 176.8 (1.23×) | 128.9 → 174.3 (1.35×) |
| sha-chacha | 5 | 193.3 → 336.5 (1.74×) | 228 → 413.1 (1.81×) | 167.2 → 258.8 (1.55×) |
| sort | 1 | 19.4 → 27.4 (1.41×) | 16.5 → 21.9 (1.33×) | 13.8 → 21 (1.51×) |
| start-here | 4 | 16 → 26.7 (1.66×) | 21.9 → 30.1 (1.37×) | 12.1 → 20.8 (1.72×) |
| strength | 2 | 5.9 → 10.3 (1.76×) | 5.1 → 8.7 (1.72×) | 6.8 → 10.3 (1.52×) |
| strings | 2 | 15.6 → 23.3 (1.49×) | 11.7 → 19.7 (1.68×) | 12.6 → 16.2 (1.28×) |
| ui-gallery | 2 | 5.8 → 11.1 (1.91×) | 7.3 → 8.2 (1.12×) | 4.5 → 7.4 (1.63×) |
| value-numbering | 1 | 3.1 → 6.3 (2.03×) | 3.3 → 6.6 (1.98×) | 2.8 → 5.7 (2.08×) |
| wrong-shift | 2 | 3.8 → 7.1 (1.9×) | 3.3 → 6.3 (1.9×) | 3.4 → 6.6 (1.9×) |

**Summary.** All 150 checked lowerings were accepted and produced the same image as `lowerToImage`. The added cost has a median of 3.3 ms (r0), 2.9 ms (O2) and 3.0 ms (`speed`); the median ratio is 1.7×. Two projects add more than 100 ms: sha-chacha (5 functions, 143 to 185 ms) and chess-search (50 functions, 1.0 s at r0, 0.73 s at O2, 3.9 s at `speed`). my-analysis is the ratio outlier (11.7×, +25 ms) because 4 of its 40 cases run to the step limit.

**Candela** (`scripts/02-candela-cost.mjs`, one run per count, `various/02-candela-cost.log`), r0, 332 functions, `candelaInputs`: `lowerToImage` 8.1 s; `lowerImageChecked` 17.1 s at 3 cases per function (996 cases, all agree) and **69.4 s at 40** (13,280 cases: 13,258 agree, 22 inconclusive, 0 disagree).

**Tix** (`scripts/03-tix-run-cost.mjs`, three interleaved pairs, `various/04-tix-run-cost.log`): `runTixCuda` wall time, pending → checked, median [min, max], one input per program from the check's own generator:

| Program | Input elements | pending | checked |
|---|---:|---|---|
| matmul | 98 | 2892 [2812, 2981] | 3088 [2789, 6912] |
| softmax | 49 | 2788 [2712, 3222] | 3304 [3017, 5894] |
| layernorm | 64 | 2916 [2916, 3282] | 3151 [2482, 6797] |
| attention | 147 | 2862 [2625, 3005] | 3039 [2909, 6706] |
| mlp | 161 | 2833 [2610, 2838] | 2975 [2930, 6255] |
| conv2d | 2842 | 2680 [2536, 3087] | 5832 [5223, 7914] |

The first checked run of a unit costs one more GPU round trip (about 6 to 7 s against 3 s); later runs of the same unit in the same process cost 0.1 to 0.5 s more, because the differential keeps decided verdicts under (case, subject revision, profile) (`subjectKey` in `cuda-contract.ts`, IRWB-004 D1) and does not send them to the GPU again. conv2d's check stays expensive on repeats (its maximum and median are both above 5 s); I did not find out why within this step.

**The reference check** at O2 (`various/03-reference-check-o2-{before,after}.log`): before, `Program.check` against the image: `{"functions":83,"decided":8286,"agree":8286,"inconclusive":14}` in 22.8 s. After, the checked lowering at 100 cases: `{"functions":135,"decided":13486,"agree":13486,"inconclusive":14}` in 19.2 s. `Program.check` checked only a project's entry functions (83); the checked lowering checks every function of the image (135). The extra 52 functions contribute 5,200 cases, all decided and agreeing (13,486 − 8,286 = 5,200; the inconclusive count is unchanged), which is consistent with identical outcomes on the 83 common functions. The case generator, seed, inputs and limits are the same in both routes (`casesFrom`, seed 7, `Program.inputs`, 2e4 statements, 2e5 instructions).

## 2. The default paths, and what each does now

| Path | Now | How it reports | Why |
|---|---|---|---|
| Workbench images, `WbProgram.compile` (`src/workbench/programs.ts`) | **checked**, once per cached image, one host turn after the image is made (`verdictFor`) | the image handle's `verdict` and `checked()`, `images()[i].check`, `_describe().check`, the `imageCheck` event | the background work is a whole checked lowering (the image is lowered again): median 7 to 9 ms, above 100 ms for 4 or 5 projects, 1.4 to 6.2 s for chess-search; `compile` stays synchronous (the site and scripts use its result at once), so the check runs off the caller's turn |
| `tools/reference-check.mjs --o2` | **checked**: `checkedImage` with `count: 100`, one route | its totals are the check's evidence; a rejected image lists each counterexample as `project.fn: …` | the tool already checked by another route; now it is the lowering's own `ensures` |
| `tools/candela-render.mjs --engine image` | **checked** before rendering; a rejected image is not rendered; `--unchecked` renders the pending image | `check` in the JSON output | a command-line render pays the minute once |
| `runTixCuda` (`src/tensor/index.ts`) | **checked**: the pending unit is checked on the GPU (`runCudaUnit`, the supplied-unit route of `checkCudaLowering`) before it runs; a rejection throws; `pending: { reason }` skips by name | `lowering` on the result: status, check, and the relation or the reason | it runs on the GPU anyway; one lowering, one check, one run |
| Candela's project in the workbench | **pending**: project.json `"imageCheck": { "pending": … }` | the images' verdict is `{ status: 'pending', reason }` | 69 s on the thread that renders |
| Candela's image engine, `imageEngine` (`src/workbench/candela.ts`) | **pending** | `check: { status: 'pending', reason: CANDELA_CHECK_PENDING }` in the engine info | as above: it runs in the page's engine worker, which renders |
| `cudaSource`, `lowerTixCuda` | **pending** (unchanged) | the transformation result's `pending` reason | the baselines and the CPU tests read the text; no GPU there |
| `src/typed/attribute.ts`, `missed.ts`, `strategies.ts` | **pending** (unchanged) | this report (the files are not this lane's) | research tools that lower many revisions to count instructions; other lanes own nearby files, and the brief keeps them pending |

## 3. A planted wrong image is caught on every switched path

`tests/workbench/checked-lowering.test.mjs` plants a backend bug through a lowering with `lowerImageChecked`'s signature: `imageLowering(check, 'needs')` with one instruction of `prepare`'s output turned into a nop (IRWB-061's `nopAt`), by default the first spill reload.

- **The workbench:** a `WbProgram` with the planted lowering compiles `pressure` with one register; its image's verdict is `rejected`, `disagree > 0`, with a counterexample in the function whose reload was dropped; the unplanted program's image is accepted, with the same revision as the one it shows, and checked once.
- **The wb layer:** the image handle reports `checking`, then `accepted`; `images()` and the `imageCheck` event say so; in a script's context `checked()` is a value.
- **`reference-check --o2`:** `referenceCheck({ ids: ['lz-roundtrip'], o2: true, lower: planted })` returns disagreeing functions as `lz-roundtrip.fn: … expected …, got …`; unplanted, 400 cases, every decided case agrees.
- **`candela-render --engine image`:** `engineFor('image', { head, lower })` with pressure's first `mul` dropped throws `rv32.image-agrees rejected the image: {"args":…,"fn":"mixer",…}: … expected …, got …`; unplanted, the engine's `check` is accepted (`checked-sampled`); `unchecked: true` gives `pending`.
- **`runTixCuda`** (`tests/tensor/run-checked-gpu.test.mjs`, on the GB10): the index mutant of cuda-gpu.test.mjs, in the unit's own manifest, is rejected by `runCudaUnit` before it runs (`tensor.lower-cuda rejected the CUDA unit of f: … At [...], expected …`); with `pending: { reason }` it runs, its result says the check is owed, and its output differs.
- **The pending paths** say why: a project with `imageCheck.pending` gives `{ status: 'pending', reason }` for its images, and `imageEngine`'s info carries Candela's reason.

One observation from building these tests: through candela-render, a dropped spill reload in lz-roundtrip, regex-nfa or sha-chacha is **not** caught, while the same plant in lz-roundtrip is caught by reference-check. The tool checks with `candelaInputs`, which give every buffer parameter 512 floats in [0, 4]: right for Candela (IRWB-005), meaningless for those programs, whose cases then do not reach the reload or trap alike. A sampled check is as good as its input specification; the tool's test therefore uses a program with scalar parameters.

## 4. Acceptance (on the last code commit)

- **This step's tests:** `tests/workbench/checked-lowering.test.mjs` 7 of 7 pass; `tests/tensor/run-checked-gpu.test.mjs` 1 of 1 pass on the GB10.
- **Baselines:** `02-baselines.mjs check` prints `no differences from …/various/baselines/main.json` (`various/05-baselines.log`).
- **Suites** (`various/06-suites-*.log`): typed 202 tests, 200 pass, 0 fail (2 skipped by their own environment flags); framework 168/168; workbench 32 tests, 31 pass, 0 fail, 1 skipped (`IRWB_FULL`); stdlib 67/67; tensor without the GPU files 64/64.
- **GPU suites** (`various/07-gpu-suites.log`, one file at a time, `runTixCuda` now checks): cuda-gpu 11/11 (181 s), fusion-gpu 5/5 (88 s), gate-choice-gpu 1/1, run-checked-gpu 1/1, schedule-gpu 3/3 (107 s), terms-gpu 3/3 (59 s).
- `npm run check` clean; `node tools/build-site.mjs` builds (`dist/site built …, 50 projects`).
- No existing test's assertion was changed. `src/workbench/DIVERGENCES.md` gained a paragraph, reformatted by `tools/format-docs.mjs` (site.test.mjs checks it).

## 5. Framework concepts used, and machinery built in the domain

- The check is the lowering's own `ensures` (`loweringContract`, `rv32.image-agrees`; `tensor.lower-cuda`'s `tensor.cuda-meaning`), run by the one runner through `lowerImageChecked` and `checkCudaLowering`. Nothing in this step checks images by another route; `reference-check` lost its own.
- `pending` is the runner's notion (F33); `runCudaUnit`'s `pending: { reason }` and project.json's `imageCheck.pending` carry the same shape into the two places that skip a check.
- **Built in the domain:** `verdictFor`'s revision comparison (accept only if the checked lowering produced the image the caller holds). It exists because `lowerImageChecked` cannot check a supplied image, while `checkCudaLowering` can. The framework has the concept (a transformation applied to a supplied candidate); the Typed backend does not expose it. Proposed below.
- **Built in the domain:** `checkedImage`'s reading of the manager's record into a verdict. A runner-level "verdict of an application" (status, evidence, counterexamples) would serve both lowerings and every pass; `checkCudaLowering` has its own smaller version (`{accepted, relation, reason}`). This is the second use; I did not move it into the framework (out of scope).

## 6. Proposed infrastructure (not built: `src/typed/backend/` is R-A's)

1. `lowerImageChecked(blocks, options, { manager, check, store, id, image? })`: check a supplied image, as `checkCudaLowering` takes a supplied unit. The workbench's second lowering and `verdictFor`'s revision comparison go away.
2. `lowerToImage(blocks, options, { id, pending? })`: the caller's pending reason, so a path left pending says why in the transformation record itself.

## 7. Left out, and Later

- The site's views (`site-src/`) do not show the verdict: outside this step's scope; the handle, `images()` and the `imageCheck` event carry it.
- No corpus-wide checked-lowering test at O2 and `speed`: `scripts/01-checked-lowering-cost.mjs` is that check, once, and found all 150 images accepted; as a test it would cost about 20 s of CPU per suite run.
- The workbench check is not split into slices: once it starts, it holds the page's thread for its duration (up to about 4 s for chess-search at `speed`).
- conv2d's repeated checked runs stay slow (above): not investigated.
- Later: the check in the site's engine worker for Candela, so the page can check a minute-long image without blocking rendering.
