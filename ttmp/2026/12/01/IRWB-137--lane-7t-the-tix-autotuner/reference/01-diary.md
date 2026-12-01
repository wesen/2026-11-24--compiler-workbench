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
