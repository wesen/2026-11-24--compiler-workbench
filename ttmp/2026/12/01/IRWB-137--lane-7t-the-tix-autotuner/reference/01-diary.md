---
Title: Diary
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
RelatedFiles: []
ExternalSources: []
Summary: 'Chronological diary of lane 7T (IRWB-137): the Tix autotuner on the framework choose, its GPU cost, tests and acceptance runs.'
LastUpdated: 2026-12-01T09:12:00-05:00
WhatFor: 'Reviewing how lane 7T was built and what it measured.'
WhenToUse: 'Before changing src/tensor/autotune.ts; when reviewing IRWB-137.'
---

# Diary

IRWB-137, lane 7T (round 7, wave 3b): the Tix autotuner. One step per significant action.

## Step 1: reading, baselines of the census, a CPU probe of `choose` on Tix pipelines, the design note

I read the brief, the T7 guide (sections 1–3, 5, 6, 7, 8, 9 in full), the coordinator's diary steps 2–5, the
reports of IRWB-131-B (7B), IRWB-134 (7B-P) and IRWB-127 (7C-1), and the code the autotuner sits on:
`strategy/chain.ts` (`choose`, `runChoice`, `ChoiceRecord`), `strategy/choose.ts` (`decide`, `rank`),
`measure/cost.ts` (`sampledCost`), `measure/file-store.ts`, `tensor/cuda-contract.ts` (`createCudaLowering`, the
lowering's params and `eligible`), `cuda-runtime.ts`, `split-k.ts`, `strategy.ts` (`SchedulePlan`,
`scheduleWithPlan`), `fusion.ts`, `tools/cuda-remote.mjs`, and probe 03 of the guide.

### Prompt Context
**User prompt (verbatim):** the brief `ttmp/2026/11/27/IRWB-039--*/various/prompts/r7-7t/claude/IRWB-137.md` (lane 7T:
create `src/tensor/autotune.ts` as T7 guide 6.10 designs it — `gpuTime` as a `sampledCost` keyed by the unit's
source hash and manifest plus the device string, interleaved `runCudaBatch` rounds of five cases per call; stage S
and stage W as `choose` terms whose alternatives are complete pipelines ending at the lowering; `autotuneTix`
returning program, plan, unit and certificate with every `ChoiceRecord`; every candidate checked by
`tensor.cuda-meaning` before it is timed; the device string from one `nvidia-smi` per session or a `--describe` flag;
`fileStore` under a caller-named directory; Node only; CPU and GPU tests; the acceptance script of guide section 9 in
the ticket's `scripts/`), plus the launcher's note: a chain `Decider` cannot read the run's analysis manager
(IRWB-135), so a Tix analysis a decider needs is computed directly or taken as an option, and reported.
**Assistant interpretation:** build the search on the merged `choose` without touching the framework beyond barrel
names; prove each framework feature on Tix pipelines with a CPU probe before relying on it.
**Inferred user intent:** a measured, replayable choice of Tix schedules and split widths that never leaves the
default without a `holds` comparison, and nothing else moving.

### What I did
- Checked `git log --oneline -1` = `d926d62`. `npm ci`, `npm run build`.
- Census before any change: `node --test tests/framework/c0-laws.test.mjs` → framework declarations **393**, public
  barrel names **195**; `src/query` TypeScript **5,927** lines (`find src/query -name '*.ts' | xargs wc -l`);
  `src/framework/index.ts` 307 lines, `src/tensor/index.ts` 211, `tools/cuda-remote.mjs` 174.
- Created the ticket with docmgr (`docmgr ticket create --ticket IRWB-137 ...`), the design doc and this diary.
- Probe `scripts/01-choose-cpu-probe.mjs` (output beside it): a `choose` over `default`, `unfused+tiled` and
  `seq(split-k s=32, lower(split plan))` on softmax, the lowering from `createCudaLowering('probe-01', engine)` whose
  engine evaluates with the reference interpreter, a scripted `sampledCost`.
- Wrote the design note `design-doc/01-lane-7t-design-the-tix-autotuner.md`.

### Why
The brief requires a probe of any feature not yet seen working here; `choose` over cross-IR pipelines with a Tix
`within` step and a planned lowering had not been run anywhere.

### What worked
- All three alternatives accepted in 44–53 ms; the split alternative's relation is `within` (`tix.running/binary32`)
  anchored at the origin, the others `exact @input`; equal scripted times kept `default` (`incumbent-not-beaten`,
  comparison `fails` with speedup [1, 1]); a scripted 2× faster split was chosen (`faster`), the certificate's
  relation became `within`, and the winner's steps were `[tensor.split-k, tensor.lower-cuda]`, the first one's result
  the split Tix revision. The sampler saw one round, three units, in the shuffled order.

### What didn't work
- First run: `SyntaxError: The requested module '../../../../../../dist/framework/index.js' does not provide an export
  named 'choose'`. The barrel does not export `choose` yet (7B left the first imports to 7T and Q-F). The probe
  imports it from `dist/framework/strategy/chain.js`; `autotune.ts` will add `choose` to the barrel.

### What I learned
- The softmax split at s=32 under the split plan stays one block kernel (`k0:block`), with no warp lanes: lanes are
  only for one-statement split kernels.
- A stage cannot be a term followed by the next stage: each stage's alternatives end at a CUDA unit (L5), the next
  stage needs the Tix program. So stages are separate runs, and the Tix revision comes from the winner's step reports.

### What was tricky
- Deciding what the final certificate is: it must start at `program.current`, but stage W's runs start at split
  revisions. The guide's final `choose` re-runs the chosen path from `program.current`, which gives it.

### What warrants a second pair of eyes
- Stage W's split plan reuses stage S's fusion field: a `FusionChoice` from stage S is by statement names, which
  split-k keeps, but its eligibility on the split program is re-decided by the lowering's `eligible`.

### Code review instructions
- Read the design note; run `node ttmp/2026/12/01/IRWB-137--*/scripts/01-choose-cpu-probe.mjs` after `npm run build`.

## Step 2: `--describe`, `src/tensor/autotune.ts`, barrel names, the CPU tests

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** build what the design note says, CPU-tested first.
**Inferred user intent:** working code at every commit.

### What I did
- `tools/cuda-remote.mjs --describe [--host h]`: one ssh call (`nvidia-smi --query-gpu=name,driver_version
  --format=csv,noheader && echo @@nvcc && <nvcc> --version`), prints `{ host, gpus, nvcc, nvccRelease, flags }`;
  the job path is untouched except that `tar` and the job loop are skipped under `--describe`. One GPU-machine call:
  `node tools/cuda-remote.mjs --describe` → `{"host":"manuel@bling","gpus":[{"name":"NVIDIA GB10","driver":"580.178.04"}],"nvcc":"/usr/local/cuda-13.0/bin/nvcc","nvccRelease":"13.0 V13.0.88","flags":["-O3","-arch=sm_121"]}`.
- `src/tensor/autotune.ts` (about 420 lines with comments): `describeDevice`, `gpuTime`, `autotuneTix` and the
  option types, as in the design note.
- `src/framework/index.ts`: `wait`, `sampledCost`, `Cost`, `choose`, `Alternative`, `ChoiceRecord`, `Term`, `decide`
  (the last imported by the tests' replay). `src/tensor/index.ts`: `autotuneTix`, `describeDevice`, `gpuTime` and the
  four option/result types.
- `tests/tensor/autotune.test.mjs`, four tests (listed in the report).

### Why
The test injection is through options (`lowering`, `cost`), not module state, so the CPU tests exercise exactly the
code the GPU runs, with only the engine and the sampler replaced.

### What worked
- `npm run check` clean; the CPU tests passed on the second run (1.8 s for the four). The partition list for softmax
  came out exactly as the guide's probe 03 counted it (six other partitions), and the alternatives' order matched.

### What didn't work
- `public-api.test.mjs` failed (`the barrel exports exactly what domains import`) until the test that imports
  `decide` existed: the barrel test counts test imports as domain imports (rule R2). Expected; passes now.
- The refusal test's first regex (`/tensor\.lower-cuda|At \[/`) was wrong: a rejected alternative's `refusal` is the
  runner's message, `'[contractRejected] 40/64 sampled cases disagree'`; the counterexample is in its `evidence`.

### What I learned
- `sampledCost` always asks for one round at a time, so a look of 5 with five cases per call is one call per unit,
  and the next look one more call each.
- A refused alternative needs nothing from the autotuner: `choose` keeps its evidence and never passes it to the cost.

### What was tricky
- Reading the chosen Tix revision back: it is the result of the second-to-last step of the winner's certificate (the
  last step is the lowering). Both stage W and the final read it the same way (`programOf`).

### What warrants a second pair of eyes
- `autotuneTix` replaces the final certificate's `choices` by copying its property descriptors, so the lazily
  composed correspondence stays lazy. A framework helper (`withChoices(cert, records)`) would be cleaner.

### Code review instructions
- `src/tensor/autotune.ts` from `autotuneTix` upwards; `node --test tests/tensor/autotune.test.mjs`.

## Step 3: first GPU run, small (probe 02)

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** prove the whole path on the GB10 at a small shape before the reduced-shape tests.
**Inferred user intent:** small GPU jobs while developing, one at a time, every command and number recorded.

### What I did
`node ttmp/2026/12/01/IRWB-137--*/scripts/02-gpu-smoke.mjs softmax '{"x":[256,256]}' '{"partitions":2,"widths":[32]}'`
(output `scripts/02-gpu-smoke.out.txt`; file store in `various/02-store-softmax/`): `describeDevice`, then
`autotuneTix` twice on the same file store.

### What worked
- Device string: `manuel@bling; NVIDIA GB10, driver 580.178.04; /usr/local/cuda-13.0/bin/nvcc 13.0 V13.0.88 -O3
  -arch=sm_121` (983 ms).
- Run 1, 65.7 s: stage S kept `default` at the first look (0.0113 ms; `p:m,e|s,y` 0.0153, comparison `fails`, speedup
  [0.717, 0.814]; `unfused+tiled` 0.0732; `p:m|e,s,y` 0.0403). Stage W: `m^32` (0.0111 against 0.0120) and `s=32`
  (0.0114 against 0.0123) both `unknown` through three looks (last intervals [1.020, 1.125] and [1.003, 1.107] against
  the 1.02 margin), so `none` kept both. Final: one alternative, `only-one-accepted`. Certificate exact, evidence
  `holds/sampled`. Three session files.
- Run 2 on the same store: 0.1 s, identical records, the three files byte-for-byte the same sizes: no new sample (L8).
  The checks were the in-process cached verdicts.

### What I learned
- At 11 µs a kernel's 8 % gain is not decidable in 15 samples at this margin; the guide's probe 02 said small kernels
  need more samples. The reduced shapes of the tests are larger.

### What warrants a second pair of eyes
- Run 2's 0.1 s includes no GPU check because the differential's verdict cache is per process; a rerun in a new
  process re-checks every alternative (2–3 s each) but still takes no sample.

## Step 4: the acceptance script, run on layernorm and mlp at reduced shapes; the CPU suites; baselines

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** write guide section 9's script (items 1–5), run it on two programs at reduced shapes,
then the brief's CPU acceptance.
**Inferred user intent:** numbers the coordinator can compare with the full-shape run at the end of the round.

### What I did
- `scripts/03-acceptance.mjs` (full shapes by default, `--reduced`, `--programs`, `--store`).
- GPU: `node ttmp/2026/12/01/IRWB-137--*/scripts/03-acceptance.mjs --reduced --programs layernorm,mlp`
  (output `scripts/03-acceptance.reduced.out.txt`, `various/03-acceptance-reduced/acceptance.json` and the session
  files). Layernorm `x [1024, 256]`, `eps = 1e-5`; mlp `x [256, 64]`, `w [64, 256]`, `v [256, 64]`.
- CPU (concurrently; nothing local affects a GPU event time): `bash scripts/04-cpu-suites.sh various/cpu-suites`.
- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`, `node tools/build-site.mjs`, `npm run check`,
  Prettier on the three changed `src` files.

### What worked
- **layernorm** (175.5 s): stage S kept `default` (0.01066 ms; best other partition 0.01549, `fails` [0.665, 0.732]);
  `width.mean` kept `none` (`unknown` three looks, last [0.997, 1.056]); `width.variance` chose `variance=32` at the
  first look (0.00858 against 0.01072, `holds` [1.041, 1.317]); final kept `default+variance=32` (0.00912 against
  0.01056, `fails` [0.780, 0.920]). Item 2's fresh session (15 + 15, 24.1 s): chosen 0.00896, default 0.01085, ratio
  0.826; "default faster by 2 %" `fails` (speedup of the default [0.796, 0.846]). Item 4: 262,144 words equal to the
  checked scalar lowering. Item 5: comparisons and winners replay; the second run (20.9 s, all re-checks, the
  process's verdict cache holds four baselines) took no new sample and made the same choices.
- **mlp** (63.7 s): **stage S left the default** for `p:h|g,y` at the first look (0.02381 against 0.02794, `holds`
  [1.159, 1.184]); no split helped (`h` `fails` [0.895, 0.924], `y` `fails` [0.845, 0.858]; `y=8` doubled the time).
  Fresh session (21.4 s): chosen 0.02362, default 0.02781, ratio 0.849, "default faster" `fails`. Item 4 not
  applicable (no split). Item 5 as for layernorm (second run 30.1 s).
- Every alternative was accepted (no refusal) and every measured one checked first (item 1); every switch has a
  `holds` comparison.
- CPU suites: typed 274 pass (2 skipped), framework 339, workbench 35 (1 skipped), stdlib 98, labs 73, query 98,
  tensor 121 (117 + 4 new); no failures. Baselines: `no differences`. Site built (50 projects). `tsc` clean.

### What didn't work
- The script printed `undefined` as the median of the final choice's only alternative (no observation under L1);
  fixed to print `-`.

### What I learned
- **Guide finding 16 is shape-dependent.** At `[256, 64]` mlp's rule grouping (`h,g | y`, both tiled) is 15 % slower
  than `h | g,y` (g and y in one block-mode kernel), confirmed in a fresh session. The guide's probe 03 tried only
  `h | g | y` for mlp, at 1024 × 256.
- Layernorm's variance split gains at reduced shape too (0.83, the guide's full-shape figure was 0.82 for both sums);
  the mean split did not decide in 15 samples.

### What warrants a second pair of eyes
- A rerun in the same process still spends 20–30 s on checks: the differential's reuse keeps four baselines, and a
  stage W baseline is a different (split) program each time. Correct, not cheap.

### Code review instructions
- `scripts/03-acceptance.mjs`; the table in `03-acceptance.reduced.out.txt`.

## Step 5: the GPU test, once; the report

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** run `tests/tensor/autotune-gpu.test.mjs` once at the end, then report.
**Inferred user intent:** the coordinator's merge run should hold no surprise.

### What I did
`node --test tests/tensor/autotune-gpu.test.mjs` (log `various/autotune-gpu.log`), alone on the GPU. Wrote
`reference/02-report-lane-7t.md`.

### What worked
2 of 2 pass, 4 min 44 s. Softmax `[1024, 256]` (130 s): default everywhere. Attention `[256, 64]` (154 s): stage S
`p:score|shift,e,z,weight,out` (faster, one look), `shift^32` (faster, one look), final kept the tuned unit; all
switches `holds`; checked; replayed.

### What I learned
A second program where a partition beats the rule's grouping at a small shape: `out` (a contraction) in the block
kernel with the row reductions, instead of a tiled kernel of its own.

### What warrants a second pair of eyes
The guide's acceptance item 3 expects the default to be left on layernorm and attention at full shapes; at reduced
shapes attention left it through stage S, not only stage W. The full-shape run is the coordinator's.

### Code review instructions
`various/autotune-gpu.log`; the report.
