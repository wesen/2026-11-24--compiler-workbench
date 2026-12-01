---
Title: Guide writer diary
Ticket: IRWB-122
Status: active
Topics:
    - compiler
    - tensor
    - gpu
    - framework
    - autotuning
    - performance
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md
      Note: the guide this diary records
ExternalSources: []
Summary: 'The guide writer''s diary for IRWB-122 (T7): what was read, the GPU probes with their commands and numbers, the conclusions drawn for the guide, and what surprised.'
LastUpdated: 2026-12-01T05:27:50.400062751-05:00
WhatFor: Reviewing how the T7 guide's numbers and recommendations were reached.
WhenToUse: When checking a claim of design-doc/01 against its evidence, or rerunning a probe.
---

# Guide writer diary

## Goal

Record how the T7 intern guide (`design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md`) was researched and written: the reading, the four probes, the measurements and the decisions behind each recommendation.

## Step 1: reading the brief, the round's design, phase 5's guide, and the code T7 touches

I read the brief in full, then the documents it names, then the code. The aim of this step was to know where every knob of the Tix schedule is decided today and what the chain lacks, before measuring anything.

### Prompt Context
**User prompt (verbatim):** "You are the guide writer for ticket IRWB-122 of the IR Workbench. Your full brief is in the repository at: /home/manuel/code/wesen/2026-11-24--compiler-workbench/ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/various/01-guide-writer-brief.md Read it in full first and follow it exactly. Work in the main checkout /home/manuel/code/wesen/2026-11-24--compiler-workbench (branch research/r5); write only inside that ticket directory. You are the only agent allowed to use the GPU machine during this phase; run one GPU job at a time. A second guide writer is working in parallel on IRWB-123 (a query language) in another ticket directory: do not touch its files. Do not commit, do not rebuild dist/, do not edit src/, tests/ or tools/. Your final message is the one the brief specifies."
**Assistant interpretation:** Write the T7 design and implementation guide (framework `choose`, `bind`, measured-comparison evidence, cached measurements, plans as terms, D6, IRWB-123's interface), back it with GPU measurements on the GB10, and keep this diary.
**Inferred user intent:** A guide good enough that the coordinator can brief implementation lanes from it, with the framework interface settled before IRWB-123's lanes depend on it.

### What I did
- Loaded the skills `textbook-authoring`, `ticket-research-docmgr-remarkable` (with `references/writing-style.md`) and `diary`.
- Read IRWB-079's design §1–2, §3.3, §4 (all), §7.3–7.5, §8–10, §14; IRWB-113's guide §1–2, §6.5–6.7, §9–10 (first five findings), and its diary steps 7–8.
- Read the code at `p5-done` (`git log -1 -- src` is `7bb96ef`, tag `p5-done`; `dist/` was built before that commit's timestamp, by the coordinator's validation of step 7): `src/framework/strategy/chain.ts` (566 lines), `leaves.ts`, `ir.ts` (node kinds), `interpreter.ts` (`fork`, `chooseBest`, `repeatUntilStable`, `require`, `attempt` handlers, `:169-375`), `check/evidence.ts`, `passes/decision.ts`, `passes/outcome.ts`, `relation.ts`, `core/query.ts`, `core/runtime.ts` (outline), `contracts/differential.ts` (cache structures only); `src/tensor/strategy.ts`, `schedule.ts`, `fusion.ts` (`gate`, `staging`, `decideFusion`, `fusionEligible`), `split-k.ts`, `split-lowering.ts`, `index.ts`, `cuda-contract.ts`, `cuda-runtime.ts`, `cuda-source.ts` (support code, `time_kernels`, `emitProgram`); `tools/cuda-remote.mjs`; T10's bench script and report (IRWB-077-A `scripts/05-bench.mjs`, `reference/02-report-*.md` §4–7); the baselines script's Tix part; IRWB-123's brief (read only, for its needs from `choose`).
- Created this diary and the guide with `docmgr doc add`.

### Why
- The design question is mostly about where a choice is made today and what a choice record must hold; that needed the plan interpreter's `chooseBest` record and the schedule decisions side by side.

### What worked
- Every knob is reachable from `dist/` without editing `src/`: a schedule can be built from any `FusionChoice` with `fusePass`, `loopsPass` and `warpPass`, printed with `emitScheduleProgram`, wrapped with `cudaArtifact` and checked with `checkCudaLowering(program, fn, unit)` (the supplied-unit path).

### What didn't work
- No failures in this step.

### What I learned
- `benchmark: true` does not time a kernel: `time_kernels` (`cuda-source.ts:89-106`) wraps every launch of one case, runs one warm-up and three timed repetitions, and returns their median. A sample is one program's time, not one kernel's.
- `fuse: false` is not "fusion off": `scheduleWith` returns the initial schedule (`strategy.ts:285`), so it also turns tiling off. Fusion and tiling are separate decisions only through the passes.
- `scheduleWith` still has its memo map (`strategy.ts:268`), the one the design §4.2 names as a query.
- A split width changes the program, not only the schedule: `split-k` is a `tolerance` step, so candidates with different widths give different f32 words, each within the bound of the origin.
- The meaning check does not depend on the input shape: its cases are its own small shapes (`cudaCases`), so one check covers every shape a unit is timed at.

### What was tricky to build
- Nothing built yet.

### What warrants a second pair of eyes
- My reading that `chooseBest` sorts by a single scalar metric and breaks ties by candidate name (`interpreter.ts:289-304`) and has no notion of noise; the guide builds on it.

### What should be done in the future
- N/A.

### Code review instructions
- Start at `src/tensor/strategy.ts:218-296` and `src/framework/strategy/interpreter.ts:215-317`.

### Technical details
- Fused schedules of the corpus at `p5-done` (printed with `chooseFusion` and `scheduleFunction`): softmax `k0:rows[m,e,s,y]` (gated); layernorm `k0:rows[mean,centered,variance,y]` (gated); attention `k0:contraction[score]`, `k1:rows[shift,e,z,weight]` (gated), `k2:contraction[out]`; mlp `k0:contraction[h,g]`, `k1:contraction[y]`; matmul `k0:contraction[y]`; conv2d `k0:contraction[out]`. (This was printed by a throwaway script in the session scratchpad; probe 03 records the same kernels for the programs it measures.)

## Step 2: probe 01, the spread of one kernel's time and the cost of one measurement

The question was how noisy a GPU time is on the GB10, and what a sample costs in wall-clock time, because both fix the statistics T7 can afford. I measured three programs, interleaved, between processes and within one process.

### What I did
- `scripts/01-noise-and-cost.mjs`: for matmul 512³ (one tiled contraction), softmax 4096×1024 (one gated rows kernel), matmul 2048³: one meaning check (timed), one call with a source made unique by a trailing comment (a remote compile), 20 benchmark calls of one case each with the programs interleaved, and one call whose batch holds 20 copies of the case.
- Command: `node 01-noise-and-cost.mjs --calls 20 matmul softmax matmul-2048 > 01-noise-and-cost.out.txt` (4 min 39 s wall). GPU idle before (`nvidia-smi`: 0 %, 36 °C).

### What worked
| Program | median (ms) | robust CV between | robust CV within | max / median within | wall per call | 20 cases in one call | check | uncached call |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| matmul 512³ | 0.0457 | 1.13 % | 0.78 % | 1.092 | 2.1 s | 4.4 s | 2.7 s | 2.8 s |
| softmax 4096×1024 | 0.3859 | 0.62 % | 0.34 % | 1.008 | 3.1 s | 25.6 s | 2.2 s | 4.2 s |
| matmul 2048³ | 2.0648 | 0.17 % | 0.52 % | 1.184 | 4.0 s | 40.9 s | 0.02 s (cached verdict) | 6.2 s |

### What I learned
- The spread is small (robust CV 0.2–1.1 %), but the tail is not: about one sample in ten is 5–18 % slow. Rank statistics and medians are the right tools; a mean and a t-test are not.
- Softmax's between-process samples fall in two clusters (0.379–0.381 and 0.385–0.389 ms), a slow drift of about 2 %. Interleaving the candidates is what keeps a drift from becoming a difference.
- A measurement's price is the transfer, not the GPU: 2–4 s per call, dominated by ssh and the inputs' bytes. Twenty cases in one call cost 4.4 s instead of 42 s for a small input, 25.6 s instead of 62 s for a 16 MiB input.
- The second matmul's check took 17 ms: the verdict was reused, because the unit is the same and the check's cases do not depend on the timed shape.

## Step 3: probe 02, how many samples separate two variants

CPU only. From probe 01's between-process samples, I resampled pairs of sample sets, B scaled by 1 + d, and counted how often two rules decide "B is slower".

### What I did
- `scripts/02-separation.mjs` (exact Mann–Whitney null distribution by recursion; Moses' distribution-free interval for the Hodges–Lehmann shift of log-times; 2,000 trials per cell, seeded): `node 02-separation.mjs > 02-separation.out.txt` (6 s).

### What worked
Power of the Hodges–Lehmann rule (interval on the log-ratio above a 1 % margin; confidence ≥ 0.95), then Mann–Whitney at α = 0.05 in parentheses:

| n per side | matmul 512³, d = 5 % | d = 10 % | d = 20 % | softmax, d = 2 % | d = 5 % | matmul 2048³, d = 2 % |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| 4 | 0.71 (0.79) | 0.83 (0.97) | 1 (1) | 0.19 (0.58) | 1 (1) | 0.84 (1) |
| 5 | 0.75 (0.78) | 0.88 (1) | 1 (1) | 0.21 (0.83) | 1 (1) | 0.88 (1) |
| 7 | 0.92 (0.96) | 0.99 (1) | 1 (1) | 0.40 (0.96) | 1 (1) | 0.99 (1) |
| 10 | 0.98 (0.99) | 1 (1) | 1 (1) | 0.54 (1) | 1 (1) | 1 (1) |
| 20 | 1 (1) | 1 (1) | 1 (1) | 0.85 (1) | 1 (1) | 1 (1) |

False positives at d = 0: the interval rule 0–0.2 %, Mann–Whitney 2–6 % (its α).

### What I learned
- n = 3 per side can never decide at 95 %: the smallest two-sided Mann–Whitney p-value with 3 and 3 is 0.1. Today's `benchmark` with three calls, or T10's five, sits at the edge.
- With n = 5 and 5, Moses' interval is [D₍₃₎, D₍₂₃₎] of the 25 pairwise log-ratios, at confidence 0.968.
- For a 0.05 ms kernel the slow tail sets the sample count: 7 per side for 5 %, 4–5 for 10–20 %. For kernels at 0.4 ms and above, 4–5 per side separate 2–5 %.
- The minimum effect does its job: at d = 1 % the interval rule says "faster" in 2–4 % of trials, at d = 0 almost never.

### What should be done in the future
- The guide's default: 5 samples per candidate in the first look, up to 15, with a 2 % minimum effect for choosing and 1 % for reporting.

## Step 4: probe 03, what the knobs change on four corpus programs

The question was whether the knobs are worth an autotuner, and which ones. I built 39 candidates the way an autotuner would, checked each on the GPU and timed them interleaved.

### What I did
- `scripts/03-knob-sweep.mjs`: candidates are units built from the program (or a `split-k`/`split-max` revision checked against the origin under the running rule) through `fusePass`, `loopsPass` and `warpPass` with chosen plans and `emitScheduleProgram`; each is checked with `checkCudaLowering(program.current, fn, unit)`; then five rounds, one call per candidate per round in a seeded shuffled order, three cases per call.
- Command: `node 03-knob-sweep.mjs --rounds 5 --batch 3 layernorm softmax attention mlp > 03-knob-sweep.out.txt` (05:34 to 05:53; 39 checks, 113 s; 195 calls, 1,056 s).
- While it ran (CPU only, no GPU): the baselines oracle, `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` → `no differences` (timing line 0.562 → 0.641 ms, informational).

### What worked
- `builderEqualsToday: true` for all four programs: building the default plan through the decisions prints today's source byte for byte.
- All 39 candidates `exact` on the GPU. Same-program candidates share the default's output digest; each split candidate has its own.
- Medians (ratio to default): layernorm default 0.1710; stage 2 2.771; other partitions 1.372–2.262; split both sums 0.821–0.827 at widths 16/64/128; `mean` only 0.928; `variance` only 0.869. Softmax default 0.3855; stage 2 2.061; partitions 1.260–1.825; splits 0.990–0.992. Attention default 0.1837; stage 2 5.716; unfused+tiled 2.271; `out=128` 0.937; `out=256` 0.912; `out,z,shift` 0.888; `score=32` 1.212; all four 1.111. mlp default 0.2176; stage 2 4.344; unfused+tiled 1.149 (and the identical unit `p:h|g|y` 1.147); `y=256` 1.008; `y=128` 1.023; `h=64` 1.319; both 1.160.

### What didn't work
- My first attempt to wait for the sweep used `pgrep -f '03-knob-sweep.mjs'` inside a Monitor loop and a background `until` loop. Both command lines contain that string, so `pgrep` matched the loops themselves and they never ended. I stopped both with `TaskStop` (task ids `br0kdriuw`, `b98p1fnac`); nothing else was killed. The sweep itself had finished normally (exit 0, empty stderr).

### What I learned
- Today's greedy fusion is never beaten on this corpus at these shapes. The autotuner's value is in split decisions, per statement.
- Per-statement effects nearly add: layernorm 0.928 and 0.869 predict 0.797, measured 0.821; attention +21 % and −11 % predict +10 %, measured +11 %. Coordinate descent per statement is sound; per-kernel timing can wait.
- Layernorm's fused rows kernel is two-level (about 0.13–0.15 and 0.17–0.18 ms, mixed within calls; robust CV 4.5 %). Noise is a property of the alternative, which rules out a fixed sample count.
- T10's report gives layernorm "today" 0.140–0.158 ms; this session 0.171 ms with the same data generator. The emitter changed in between, so this is not proof of day-to-day drift, but it is a reason never to compare across sessions.

## Step 5: probe 04, the proposed rule simulated and replayed

CPU only. The rule: looks of 5, 10, 15; margin 2 %; α 0.05 split over the looks (per-look confidence 0.983, Moses k = 2 at n = 5); the challenger is the least median; the incumbent stays unless the comparison holds.

### What I did
- `node 04-choose-rule.mjs > 04-choose-rule.out.txt` (3.5 s).

### What worked
- Simulation (2,000 trials per cell): no false switch at d = 0 for k = 1, 4, 8 on all three of probe 01's programs; at d = 2 % (equal to the margin) 1.5–2.9 %; at d = 5 % 98.7–100 %; samples spent at d = 0 with k = 8: 45–90 in all.
- Replay on probe 03: layernorm → `split:mean=128,variance=128` at look 5 (speedup [1.040, 1.520]); softmax → default after look 15 (unknown, [1.004, 1.021]); attention → `split:out=256,z=32,shift^32` at look 5 ([1.123, 1.152]); mlp → default at look 5 (fails, [0.991, 1.011]).

### What I learned
- Picking the best-looking challenger before testing did not cause false switches; the margin absorbs the selection effect at these noise levels.
- Softmax is the margin's intended case: a real 1 % gain that the rule declines.

## Step 6: writing the guide, and the second pass

I wrote sections 1–4 while the sweep ran, then sections 5–11 from the probes, and assembled the guide (about 17,900 words). Then I reread it against the code and the probes and recorded what a newcomer would trip on before revising.

### Review notes (before revising)
- The waves diagram in section 1 contradicted section 7's table (7C-1 is wave 1, 7B wave 2, 7C-2 and 7T wave 3). Redrawn from the table.
- `Generator` as a type name collides with JavaScript generators, which the framework uses for `Steps`; renamed `Proposer` throughout.
- 7A and 7M are both wave 1 but 7A's `compareSampled` took 7M's `Observation`: an import between parallel lanes. Now 7A declares a minimal `Samples { key, values }` and 7M's `Observation` has those fields and more, so neither imports the other.
- The statistics paragraph gave k = 3 for 95 %, but the decision uses 0.983 per look (k = 2, confidence 0.984), which is what the attention record shows. Both are now stated.
- "Look" was used before it was defined; defined at the decision procedure.
- A claim that testing every challenger "gave no different answer in any replay" was not something probe 04 ran; replaced by what probe 04 did show.
- The cost estimate in 6.10 cited "five cases of 16 MiB in 5–8 s"; probe 03 used three cases. Corrected.
- "No plan reads a binding twice" was false for `src/labs/conformance/03-strategy-contracts.ts:148-162` (a `checkpoint` reads two bindings). Narrowed to domain plans, with the labs example named.
- Section 4.2 said "three decision algorithms"; the registry has five (three for the split strategy). The 7C-2 ownership row now names the test lines that read `execution` (`plans.test.mjs:158-166`, `:198-214`, `schedule.test.mjs:60-61`).
- The inline pass's description was a guess; replaced by what `inline` (`passes.ts:162-191`) does.

### What warrants a second pair of eyes
- Option (c) for the store (a Node-only framework entry) changes the public-API test's rule; the coordinator may prefer to keep the file store out of round 7 entirely, since the ChoiceRecord carries its samples.
- Law L7 (fused and stepwise agree) assumes a `choose` is a discharge point in fused mode; the 7B cell should test it before relying on it.

### Code review instructions
- Read the guide's sections 6.2–6.5 against `src/framework/strategy/chain.ts:227-468` and `src/framework/check/evidence.ts`; rerun probes 02 and 04 (CPU) to check the tables; probes 01 and 03 need the GPU and take 5 and 20 minutes.
