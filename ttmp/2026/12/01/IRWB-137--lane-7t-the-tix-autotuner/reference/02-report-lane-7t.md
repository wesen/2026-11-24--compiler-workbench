---
Title: 'Report: lane 7T'
Ticket: IRWB-137
Status: active
Topics:
    - compiler
    - tensor
    - gpu
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/autotune.ts
      Note: gpuTime, describeDevice, autotuneTix
    - Path: repo://tools/cuda-remote.mjs
      Note: --describe
    - Path: repo://tests/tensor/autotune.test.mjs
      Note: four CPU tests
    - Path: repo://tests/tensor/autotune-gpu.test.mjs
      Note: two GPU tests
    - Path: repo://ttmp/2026/12/01/IRWB-137--lane-7t-the-tix-autotuner/scripts/03-acceptance.mjs
      Note: guide section 9 acceptance script
ExternalSources: []
Summary: 'Lane 7T done: src/tensor/autotune.ts chooses among checked Tix lowerings by measured GB10 time with the framework choose (stage S schedules, stage W split widths per statement, a final choice), gpuTime a sampledCost keyed by unit and device, device string from cuda-remote --describe; 4 CPU and 2 GPU tests; acceptance script; on reduced shapes layernorm 0.83 (variance split) and mlp 0.85 (a fusion partition beat the rule).'
LastUpdated: 2026-12-01T10:40:00-05:00
WhatFor: 'Reviewing and merging lane 7T.'
WhenToUse: 'Before using or changing the Tix autotuner; before the round''s full-shape acceptance run.'
---

# Report: lane 7T — the Tix autotuner

Ticket IRWB-137, round 7 wave 3b (T7 guide 6.10, 7.8, 9; T7-4 (a), T7-8, T7-9). Base `r7w3b-base` (`d926d62`).
Design note `design-doc/01-lane-7t-design-the-tix-autotuner.md`; diary `reference/01-diary.md`.

## What it does

`autotuneTix(program, fn, { shapes })` returns the chosen Tix revision, the chosen `SchedulePlan` (absent: today's
rule), the CUDA unit and a certificate whose `choices` hold every `ChoiceRecord`. Each stage is one framework
`choose`, whose alternatives are complete pipelines ending at `tensor.lower-cuda` (law L5), so every unit passes
`tensor.cuda-meaning` before it is timed and a refused one is dropped and recorded by `choose` itself:

- **stage S** on `program.current`: `default` (the lowering with no plan, today's unit by construction; the
  incumbent), `unfused+tiled`, and up to 8 other contiguous fusion partitions, fewest kernels first;
- **stage W**, per reduction statement in order: `none` (incumbent) or the statement split (`split-k` and/or
  `split-max`, running rule) at each width of [8, 32, 64, 256] below its extent, lowered with the split plan;
- **final** on `program.current`: the stage W result (incumbent) against stage S's winner. It also gives the
  certificate from `program.current`; with no split chosen it has one alternative and measures nothing (L1).

`gpuTime` is a framework `sampledCost`: key `sha256(source, canonical manifest, device)`, workload
`{fn, shapes, generator, sha256 of the encoded case}`, protocol string naming `time_kernels` and five cases per
call; `sample` makes one `runCudaBatch(..., { benchmark: true })` call per alternative per round, sequentially, in
the session's seeded shuffled order. `storeDir` selects `fileStore` (`src/framework/node.ts`); otherwise memory.
The device string comes from `node tools/cuda-remote.mjs --describe` (one ssh call per `autotuneTix` call):
`manuel@bling; NVIDIA GB10, driver 580.178.04; /usr/local/cuda-13.0/bin/nvcc 13.0 V13.0.88 -O3 -arch=sm_121`.

## File by file

| File | Change |
|---|---|
| `src/tensor/autotune.ts` | new, 432 lines: `describeDevice`, `gpuTime`, `autotuneTix`, `SearchSpace`, `GpuTimeOptions`, `AutotuneOptions`, `Autotuned` |
| `src/tensor/index.ts` | +3: exports of the above |
| `src/framework/index.ts` | +16: `wait`, `sampledCost`, `Cost`, `choose`, `Alternative`, `ChoiceRecord`, `Term`, `decide` (the last for the tests' replay) |
| `tools/cuda-remote.mjs` | `--describe`: one ssh call (`nvidia-smi` name/driver, `nvcc --version`), prints JSON; the job path unchanged |
| `tests/tensor/autotune.test.mjs` | new, 4 CPU tests |
| `tests/tensor/autotune-gpu.test.mjs` | new, 2 GPU tests |
| ticket `scripts/` | 01 CPU probe of `choose` on Tix pipelines; 02 small GPU smoke; 03 acceptance (guide 9); 04 CPU suites |

## Tests

| Test | What it checks |
|---|---|
| `autotune.test.mjs` equal times (softmax) | stage S proposes `default`, `unfused+tiled`, then the six other partitions in order; stage W `m^8/32/64` and `s=8/32/64` (widths below C = 256); every incumbent stays (`fails` comparisons); the final has one alternative (`only-one-accepted`); the unit is today's `cudaSource`; one sampler call per distinct unit (L3); every record replays |
| `autotune.test.mjs` attention | `space.partitions` caps stage S (3 two-kernel partitions); stage W's records in statement order, `score` with widths below D = 64, the others below K = 256; replay |
| `autotune.test.mjs` refusal | units with two kernels give a wrong word: the three two-kernel partitions are `rejected` with `fails` evidence and no observation; the sampler never sees a two-kernel unit |
| `autotune.test.mjs` faster split | a scripted 0.8 time for width-32 splits: `score=32` chosen by a `holds`/`sampled` comparison, later statements keep `none`, the final keeps `default+score=32`; plan `{rule, rule, rule, split}`; the unit equals `cudaSource(result.program, { schedule: plan })`; certificate `within` at the origin with steps `[split-k, lower-cuda]`; replay |
| `autotune-gpu.test.mjs` softmax [1024, 256], attention [256, 64] | the chosen unit's `tensor.cuda-meaning` holds; meaning evidence holds; every measured alternative was accepted; every switch is `faster` with a last `holds`; every record replays (comparisons and winner) |

## Measurements (GB10, one GPU job at a time)

**Probe 02** (softmax `[256, 256]`, small space): 65.7 s; nothing decided at 11 µs kernels; a second run on the same
file store took 0.1 s and no sample.

**Acceptance script at reduced shapes** (`scripts/03-acceptance.reduced.out.txt`):

| Program | Autotune | Chosen | Decisive comparison | Fresh 15 + 15: chosen / default | Item 4 | Item 5 |
|---|---:|---|---|---:|---|---|
| layernorm `x [1024, 256]` | 175.5 s | `default+variance=32` | `width.variance` holds [1.041, 1.317] | 0.00896 / 0.01085 = **0.826** | 262,144 words equal to the checked scalar lowering | replays; rerun 20.9 s, no new sample |
| mlp `x [256, 64]` … | 63.7 s | `p:h|g,y` (stage S) | `schedule` holds [1.159, 1.184] | 0.02362 / 0.02781 = **0.849** | no split | replays; rerun 30.1 s, no new sample |

In both, "default faster than chosen by 2 %" `fails` in the fresh session (item 2), every alternative was accepted
and measured only after its check (item 1).

**GPU test** (`node --test tests/tensor/autotune-gpu.test.mjs`, run once, `various/autotune-gpu.log`): **2 of 2
pass** in 4 min 44 s. Softmax `[1024, 256]` (130 s): default kept everywhere (`width.s` undecided through three
looks). Attention `[256, 64]` (154 s): stage S chose `p:score|shift,e,z,weight,out` (`out` joins the block kernel)
at the first look, stage W added `shift^32`, and the final kept `p:score|shift,e,z,weight,out+shift^32`; every switch
`faster` with a `holds` comparison, the chosen unit checked, every record replayed.

## Findings

1. **The fusion rule is beaten at smaller shapes** (guide finding 16 is shape-dependent): on mlp at `[256, 64]`,
   `h | g,y` is 15 % faster than the rule's grouping, in the autotuner's session and in a fresh one; on attention at
   `[256, 64]` stage S chose `score | shift,e,z,weight,out` (the second contraction in the block kernel) with a
   `holds` comparison. The guide's probe 03 tried few partitions for these two, at larger shapes. Stage S found them
   because it enumerates partitions.
2. **Replay is not in the framework.** The tests and the script each recompute a record's looks with `decide`
   (about 15 lines). Both T7 and Q-F replay records; a `replayChoice(record)` beside `decide`/`rank` in
   `strategy/choose.ts` is the missing concept (L8). I did not add it: `choose.ts` is not in this lane's scope.
3. **A stage cannot be one chain term.** Each stage's alternatives end at a unit (L5) while the next stage needs the
   Tix program, so the stages are separate runs and the program is read back from the winner's step reports;
   the final choice re-runs the chosen path from `program.current` to obtain one certificate. Attaching the earlier
   records to that certificate copies its property descriptors (to keep its correspondence lazy). A framework
   form for "measure through a checked suffix but continue from the prefix's result" would make the search one
   term; I list it under Later rather than design it here.
4. **The record does not show what the time is about.** `ChoiceRecord.cost` has id, version, unit and kind; the
   device, workload and protocol are only in the session key (7B's report says so too). Guide 6.1's record prints
   them. The acceptance script prints the device itself. A `provenance` on `Cost` would fix it in the framework.
5. **Reruns re-check.** The differential's verdict reuse keeps four baselines per process, so a second
   `autotuneTix` in the same process re-runs most GPU checks (20–30 s at reduced shapes) though it takes no sample.
6. **The launcher's note on `Decider`** (no analysis manager in `decide`) did not bite: the autotuner uses no
   decider; partitions are computed directly with `fusionEligible`, which is Tix's trusted check, not an analysis.

No machinery in `autotune.ts` duplicates a framework concept except the replay in the tests (finding 2). The
partition enumeration and statement selection are Tix's.

## Census

| Measure | Before | After |
|---|---:|---:|
| Framework declarations (`c0-laws`) | 393 | 393 |
| Public barrel names (`c0-laws`) | 195 | 203 |
| `src/framework/index.ts` | 307 lines | 323 lines |
| `src/query` TypeScript | 5,927 lines | 5,927 lines |
| `src/tensor/index.ts` | 211 lines | 214 lines |
| `tools/cuda-remote.mjs` | 174 lines | 210 lines |

## Acceptance (CPU)

| Suite | Pass | Fail | Skipped |
|---|---:|---:|---:|
| typed | 274 | 0 | 2 |
| framework | 339 | 0 | 0 |
| workbench | 35 | 0 | 1 |
| stdlib | 98 | 0 | 0 |
| labs | 73 | 0 | 0 |
| query | 98 | 0 | 0 |
| tensor (no GPU files) | 121 | 0 | 0 |

`npm run check` clean; Prettier clean on the changed `src` files; `node tools/build-site.mjs` built (50 projects,
17 chapters); baselines `no differences from .../various/baselines/main.json`.

## Left out, and Later

- Per-kernel timing (T7-4 (a)); forced arms in the key (never forced here).
- `replayChoice` and a `Cost` provenance in the framework (findings 2, 4).
- Later: one term for the staged search (finding 3); several workloads per choice; a second split level (not
  expressible in Tix); calibration of launch rules with forced arms (guide 6.8).
