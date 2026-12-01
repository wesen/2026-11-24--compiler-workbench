---
Title: 'Lane 7T design: the Tix autotuner'
Ticket: IRWB-137
Status: active
Topics:
    - compiler
    - tensor
    - gpu
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/autotune.ts
      Note: the autotuner (new)
    - Path: repo://tools/cuda-remote.mjs
      Note: --describe flag (the device string)
    - Path: repo://tests/tensor/autotune.test.mjs
      Note: CPU tests (scripted cost, reference-interpreter check)
    - Path: repo://tests/tensor/autotune-gpu.test.mjs
      Note: GPU test (coordinator)
ExternalSources: []
Summary: 'Design note for lane 7T (IRWB-137): src/tensor/autotune.ts as T7 guide 6.10 designs it — gpuTime as a sampledCost keyed by the unit and device, stage S (schedules of one program), stage W (split width per reduction statement, coordinate descent), a final choice, every alternative a complete pipeline ending at the checked lowering; device string from cuda-remote --describe.'
LastUpdated: 2026-12-01T09:10:00-05:00
WhatFor: 'Reviewing lane 7T before and after its code.'
WhenToUse: 'Before changing src/tensor/autotune.ts or its tests.'
---

# Lane 7T design: the Tix autotuner

Written before any code of this lane, at base `r7w3b-base` (`d926d62`). Guide = T7 intern guide (IRWB-122
`design-doc/01-...md`); 6.10 is its autotuner, 9 its acceptance.

## 1. What is built, and the supported input domain

`src/tensor/autotune.ts` (Node only) exports `gpuTime`, `describeDevice`, `autotuneTix` and their option types.
`tools/cuda-remote.mjs` gains `--describe`. Nothing in the default lowering, `cudaSource`, `optimizeTix` or the
baselines' paths calls any of it.

**Input domain.** A `TixProgram` (its `current` revision may differ from its `origin`), one function `fn` of it, and
a workload: a positive extent for every parameter dimension (`shapes`, one array per parameter), consistent with the
function's shape symbols. The data is `seededRandom(seed)` values in [-0.1, 0.1] for every element, or the caller's
`inputs`. Shapes and inputs outside that (missing parameter, inconsistent extent) are rejected by `encodeCudaCases`
with its existing error. A host reachable by `tools/cuda-remote.mjs`.

## 2. The cost: `gpuTime(program, fn, options)`

A `sampledCost` (framework, 7M) with

- `id 'tensor.gpu-time'`, `version '1'`, `unit 'ms'`;
- **key** `sha256Parts([source, canonical(manifest), device])` — the brief's "source hash and manifest plus device".
  Two alternatives with one unit have one key and are measured once (law L3);
- **device** the string from `describeDevice(host)`; **workload** `{fn, shapes, data}` with `data` naming the generator
  and seed (or "given") and the SHA-256 of the encoded request, so two workloads with equal shapes and other data
  are different sessions; **protocol** `tensor.gpu-time@1: time_kernels (events, 1 warm-up, median of 3), N cases per
  call, one call per alternative per round, interleaved in the session's shuffled order`;
- **sample(candidates, rounds)**: for each round, for each candidate in the order the framework gives (the session's
  seeded shuffle), one `runCudaBatch(source, f, N copies of the case, { benchmark: true, kernels, host })`, giving
  `N` samples (`casesPerCall`, default 5, T7-9). Calls are sequential: one GPU job at a time.
- **store** `fileStore(storeDir)` (`src/framework/node.ts`) when the caller names a directory; otherwise
  `sampledCost`'s memory store.

**Device string (one query per `autotuneTix` call).** `describeDevice(host)` runs `node tools/cuda-remote.mjs
--describe [--host h]`, which makes one ssh call: `nvidia-smi --query-gpu=name,driver_version --format=csv,noheader`
and `<nvcc> --version`, and prints JSON. The string is `host; gpu, driver; nvcc path (release) -O3 -arch`. I chose
the flag over an ssh call inside `autotune.ts` because the host default, the nvcc path and the `-arch` value live in
`cuda-remote.mjs`; a second copy of them in `autotune.ts` could drift. Simplest alternative: the caller passes the
string; kept as `options.device` (tests and a replay pass it; nothing queries then).

## 3. The search (guide 6.10; T7-4 (a): program time only, coordinate descent)

Every stage is one framework `choose` run by `run(...)` on a Tix artifact with `origin: program.origin`,
`inputs: { toleranceRule: 'running' }`; every alternative is a **complete pipeline ending at `tensor.lower-cuda`**
(law L5: a time exists only for a unit). The lowering step is `step(lowering, { observe: TIX_OBSERVATION, external:
'gpu', params: { fn, fuse: true, schedule, host } })`, so each alternative's unit passes `tensor.cuda-meaning` inside
`choose` before the cost sees it; a refused alternative is dropped and recorded by `choose` itself (T7-1), never
measured. Explicit `{ margin, looks, alpha }` (defaults 0.02, [5, 10, 15], 0.05, T7-9) are passed to every
`choose`, so each `ChoiceRecord` carries its policy and replays without knowing the defaults.

1. **Stage S** (`tix.autotune.<fn>.schedule`), on `program.current`:
   - `default` (incumbent): the lowering with no plan — today's unit byte for byte, by construction;
   - `unfused+tiled`: `{ fusion: 'unfused', loops: 'rule' }`;
   - `p:<groups>`: up to `space.partitions` (default 8) other contiguous partitions, each group at its deepest
     eligible depth (`fusionEligible`), `{ fusion: choice, loops: 'rule' }`. The rule's own grouping and the
     all-singletons grouping are excluded (they are `default` and `unfused+tiled`). Order: fewest kernels first,
     then position; a partition with fewer kernels launches less and keeps more data on chip, so it is the likelier
     competitor (probe 03: the best other partitions were the two-kernel ones). The cap bounds the checks
     (2–3 s each, guide 5.1); 8 is the guide's default, kept.
2. **Stage W**, one `choose` per statement (`tix.autotune.<fn>.width.<stmt>`), in statement order, on the current
   best program. A statement qualifies when it has a one-axis `sum` or `max` over a `dim` extent; its widths are
   `space.widths` (default [8, 32, 64, 256]) strictly below the statement's least such extent at the workload (a
   width at or above it would give one chunk). Alternatives: `none` (incumbent: the current best program and plan),
   then for each width `<stmt>=<w>` (a sum; `^` for a max only): `tixStep(split-k, 'running', { width, statements:
   [stmt] })` and/or `tixStep(split-max, ...)`, then the lowering with the split plan `{ fusion: <stage S's fusion,
   default 'rule'>, loops: 'rule', warps: 'rule', split: true }`. With stage S's default this is `cudaSource({ split:
   true })` (7C-1 test 1). A chosen width makes the winner's split step result the next stage's program.
   `space.splitStatements: 'none'` skips the stage.
3. **Final** (`tix.autotune.<fn>.final`), on `program.current`: `[tuned, <stage S winner>]`, where `tuned` is every
   chosen split step in order followed by the final plan's lowering. The incumbent is the stage W result, so the
   choice leaves it only for a measured gain (guide 6.10 item 3). When stage W chose nothing, the list is `[tuned]`
   alone (law L1: no measurement), so the final run is still what yields the certificate from `program.current`.

The result: `{ program, unit, plan, certificate, choices }`. `program` is `{ origin, current }` with `current` the
chosen revision (split or not); `plan` the chosen `SchedulePlan`, absent when the default lowering won with no split
(absent is "today's rule", as in `LoweringOptions.schedule`); `certificate` the final run's certificate (from
`program.current` to the unit: its relation is `exact @input` or `within @origin`, its evidence the chosen path's
meaning evidence) with `choices` replaced by every stage's records in order, composed after `program.certificate`
when there is one; `choices` the same list. A final outcome without a result (every alternative refused, e.g. no
GPU) is an ordinary thrown `Error` naming the stage and the refusal.

**Why not one term.** `seq(chooseS, chooseW...)` cannot be written: each stage's alternatives end at the unit (L5)
while the next stage needs the Tix program. So the stages are runs, and the final choice re-runs the chosen path
from `program.current` once; its checks are cached verdicts (GPU) or CPU meaning gates (tens of ms, probe 01 below).

## 4. Tests

- `tests/tensor/autotune.test.mjs` (CPU): the lowering is `createCudaLowering(profile, engine).lowering` with an
  engine that evaluates with the reference interpreter (optionally corrupting a chosen unit, so its check rejects);
  the cost is a `sampledCost` with scripted samples. Checks: stage S and W propose 6.10's alternatives for softmax and
  attention (names, order, widths by extent); a rejected alternative is recorded with its evidence and never reaches
  the sampler; equal scripted times return the incumbent everywhere (the unit is today's `cudaSource`); a scripted
  faster split is chosen, and the certificate's relation is `within` at the origin; replaying every record's
  comparisons and winner from its observations with `decide` gives the same choice.
- `tests/tensor/autotune-gpu.test.mjs` (GPU, run once by me at the end, then the coordinator): softmax `[1024,
  256]`, attention `[256, 64]`: the chosen unit's `tensor.cuda-meaning` holds (`checkCudaLowering` on the chosen
  program and unit); every `faster` record's last comparison `holds`; replay gives the same choice.
- Acceptance script (guide 9) in this ticket's `scripts/`: items 1–5 per program, full corpus shapes by default,
  reduced shapes on request; I run it on two programs at reduced shapes.

## 5. Decisions, each with the simplest alternative

| Decision | Chosen | Simplest alternative, and why not |
|---|---|---|
| Device string | `--describe` in `cuda-remote.mjs` | ssh from `autotune.ts`: duplicates host, nvcc and arch defaults |
| Store | `fileStore(storeDir)` if named, else memory | always a file store: tests and a one-off run would touch disk |
| Default alternative | the lowering with no plan | `{ fusion: 'rule', loops: 'rule' }`: equal on the corpus (7C-1) but only by its test, not by construction |
| Stage W extent | least splittable extent in the statement | largest: a width could leave some reduction with one chunk; no corpus statement has two |
| Final stage | always run (one alternative when W kept everything) | skip it: then no certificate from `program.current` for a split result |
| Replay | in the tests and the script, with the framework's `decide` | an `autotuneTix`-local replay function: replay is not about tensors (finding for the framework) |
| Test injection | `options.lowering` and `options.cost` | a module-level switch: hidden state |

## 6. Left out, and Later

- Per-kernel timing (7K, T7-4 (a)). Forced arms (`--gate`, `--variant`) in the key: never forced here.
- A replay helper in the framework (`replayChoice(record)`): the framework should own it (both T7 and Q-F replay
  records); reported, not built (`chain.ts`/`choose.ts` are not this lane's).
- Later: a second level of split (not expressible, split-k.ts); several workloads per choice; calibration of launch
  rules with forced arms (guide 6.8).

## 7. Probe before code

`scripts/01-choose-cpu-probe.mjs` (CPU): a framework `choose` over `default`, `unfused+tiled` and a split-k +
split-plan pipeline on softmax, with the reference-interpreter engine and a scripted `sampledCost`. All three
accepted; the split alternative's relation is `within` at the origin; a scripted faster split is chosen, the winner's
certificate steps are `[tensor.split-k, tensor.lower-cuda]` and the split step's result is the Tix revision the next
stage needs; the whole choice took 44–53 ms on the CPU. So the framework's `choose` serves the design unchanged.
