---
Title: Diary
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
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:24:57.967181894-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: round 7 begins; two clients, T7 first; a guide for each before any lane

Phase 5 closed at `p5-done` (IRWB-113, steps 7–8). Design §14.4 stops consolidating: round 7's clients pull in the deferred work. The user asked what comes next, considered a third language (I suggested a small relational query language as the test of domain independence) against T7, T12 and B2. I recommended T7 first and the query language second, because the query language's cost-based plan choice is a second user of the `choose` that T7 has to build. The user chose both.

### Prompt Context
> "what do you think is most interesting? adding new languages maybe? i remember you said something about a query language and oother things"

> "or the things you suggested above? T7 T12 etc..."

> "what's T7?"

> "ok, buid both. Create docmgr ticket and design documents if necessary, then impement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)"

### What I did
- **Two tickets.** IRWB-122 (this one): T7, autotuning Tix schedules by measured GPU cost, with `choose` and `bind` on the chain and evidence for a measured comparison. IRWB-123: Q1, a relational query language on the framework, with bag equality as a relation and cost-based plan choice through `choose`. Two new topics in the vocabulary: `autotuning`, `query`.
- **A guide for each before any lane,** written by an Opus guide writer, as in phases 1–5. Every earlier guide changed the scope of several lanes.

### Why this order and split
- **T7's guide owns the framework additions** (`choose`, `bind`, evidence for "A is faster than B", cached measurements). Q1's guide states what it needs from them as requirements and designs only its own domain and the bag relation. The two guides are written in parallel; I reconcile the framework interface between them before briefing lanes.
- **Framework first, theory-grounded** (standing rule): each addition must be domain-independent and come from standard theory: statistical comparison of noisy timings; relational algebra with bag semantics; cost-based plan selection.
- **The GPU is exclusive.** Only T7's guide writer may run GPU work, one job at a time.

## Step 2: the guide (Opus, 18,231 words, four probes, 18 findings); decisions T7-1–T7-10; the interface reconciled with Q1

The guide writer finished in 34 minutes (its diary: `reference/02-guide-writer-diary.md`; it ran one GPU job at a time). Its probes changed what T7 is: the default schedule is hard to beat, and the gain is in split widths per statement.

### What the probes found
- **01, noise and cost (GPU):**
  - Most samples lie within 0.2–1.1 % of the median, but about one sample in ten is 5–18 % slow, and softmax drifted about 2 % between two levels within minutes.
  - One call costs 2.1–4.0 s, mostly transport; a meaning check costs 2–3 s, or 17 ms when cached.
  - Twenty cases in one call take 4.4 s instead of 42 s.
- **02, separation (CPU):** three samples per side can never decide at 95 %; five to seven separate a 5 % difference.
- **03, the knobs (GPU, 39 candidates, every one passed `tensor.cuda-meaning`):**
  - Today's greedy fusion was never beaten: other partitions are 1.26–2.26× slower, and `fuse: false` 2.1–5.7×.
  - Split widths per statement: layernorm 0.82, attention 0.89, softmax 0.99, mlp 1.01 of the default. A split where the grid is already full loses 21–32 %.
  - Per-statement effects nearly add up.
- **04, the rule (CPU):** in null trials the proposed rule never left the default; it found a 5 % faster alternative in 99–100 % of trials. Replayed on probe 03, it chooses the split on layernorm and attention and keeps the default on softmax and mlp.

### Blocking findings
- **F1:** the lowering cannot be given a schedule (`lowerTix` always runs the rule, `cuda-contract.ts:142`; `fuse: false` also turns tiling off, `strategy.ts:285`). Lane 7C-1 comes first.
- **F15:** every CUDA hash depends on the schedules, so 7C-2 must leave the baselines at `no differences`.

### Decisions (the guide's recommendations)
| # | Decision |
|---|---|
| T7-1 | a refused alternative is dropped and recorded; with none accepted, the incumbent's outcome |
| T7-2 | the speed claim in `Certificate.choices`, beside the meaning evidence |
| T7-3 | a Node-only framework entry `src/framework/node.ts` for the file store (the public-API test learns the rule) |
| T7-4 | no per-kernel timing this round (lane 7K not built): per-statement effects are close to additive, so coordinate descent on program time is sound |
| T7-5 | `bind` as a decided parameter |
| T7-6 | only Tix's schedule moves to a chain term; the plan interpreter stays for Typed's presets |
| T7-7 | staged choice stays in `src/tensor/` (D6 closed) |
| T7-8 | Hodges–Lehmann estimate with Moses' interval, a minimum effect, Mann–Whitney U as counts |
| T7-9 | margin 2 %, looks 5/10/15, alpha 0.05, five cases per call; revisited after the acceptance run |
| T7-10 | the schedule memo deleted if 7C-1 measures scheduling under 1 ms per corpus function, otherwise keyed by the plan |

### The interface, reconciled with IRWB-123 (its guide §3.6, requirements I1–I10)
T7's §6.9 meets I2 (exact costs compared numerically, ties to the earlier alternative, margin 0), I4 (alternatives are fully discharged before the choice), I6 (speed beside meaning), I7 (`unknown` keeps the incumbent), I8 (`sampledCost` with a domain key), I10 (barrel). Five points are settled for lane 7B:
1. **I3:** a refused alternative's record carries its refusing **evidence** (`ChoiceRecord.alternatives[].evidence`), not only a reason string, so a `choose` with none accepted shows every refusal.
2. **I5:** the certificate's relation is the **chosen alternative's** (law L1), as T7 designs, and each alternative's relation is in the record. Q1 does not need `undefined` here: its alternatives are bag-equal plans, observed through one relation.
3. **I1:** `choose` runs under `runSync` when the cost is exact (Q1 chooses by counted work, decision D7). A sampled cost is async only.
4. **I9:** `bind` records the decided value in the step's report (as T7 designs).
5. **Q1's D9:** lane 7B also adds the relation validation to `step()` in `strategy/chain.ts` (a relation `transformation()` would refuse is refused), since it owns the file; Q-FW does `composeRelation`'s half in `relation.ts`.

### The plan, merged with Q1's
| Round wave | T7 lanes | Q1 lanes |
|---|---|---|
| 0 | — | Q0 (running, IRWB-124) |
| 1 | 7A comparison (Sol), 7M observations and stores (Terra low), 7C-1 the lowering takes a plan (DeepSeek xhigh) | Q-FW (Sol), Q-A front end (Sol), Q-B semantics and checks (Opus) |
| 2 | 7B `choose` and `bind` (Opus and Astra, blind review) | Q-D rules (Opus), Q-E1 physical IR and executor (Astra) |
| 3 | 7C-2 schedule as a term (Sol), 7T autotuner (Opus) | Q-E2 cost and planners (Opus), Q-F pipeline with `choose` (Sol), Q-W plan view (Astra) |
| 4 | GPU acceptance, census, cleanup (coordinator) | acceptance, census |

Wave 1 has six independent cells. They share only `src/framework/index.ts`, which needs one-line merges.

## Step 3: round 7 wave 1 merged (six cells); three coordinator fixes; validated; wave 2 briefed

All six wave 1 cells finished in one run each. Q-B (Opus) took 31 minutes; the five Codex and Pi cells ran in parallel. All six scored clean against `r7w1-base` (`IRWB-039/various/kit/r7w1-score.log`): build, `tsc`, no new format issues, no assertion lines removed, baselines no differences, every suite including `query`. They changed disjoint files, so I cherry-picked all six without conflict.

| Lane | Ticket, cell | Built |
|---|---|---|
| 7A | IRWB-125, Sol | `check/compare.ts`: Hodges–Lehmann with Moses' interval, exact Mann–Whitney up to 30 per side, normal approximation with ties; 10 tests; probe 02 replayed (agreement within one trial per cell away from the margin) |
| 7M | IRWB-126, Terra low | `framework/measure/` (observations, sessions, costs, memory store), `framework/node.ts` (`fileStore`, atomic), the public-API rule for Node-only imports |
| 7C-1 | IRWB-127, DeepSeek xhigh | `CudaLoweringParams.schedule`. Scheduling one function costs 0.47–12.1 ms (median 2.43), against 0.011–0.046 ms for a memo hit, so **the memo stays, keyed by the plan** (T7-10). |
| Q-FW | IRWB-128, Sol | `composeRelation` refuses unknown kinds; opt-in `exhaustive`/`soundCompare` on the differential; `rewriteInnermost` |
| Q-A | IRWB-129, Sol | parser, binder, printer; corpus `shop`, `uni`, `graph` (30 queries) |
| Q-B | IRWB-130, Opus | values, evaluator, observation, generators, result check, normal form; 37 tests |

### What the lanes found
- **7C-1:** `{fusion, loops, warps: 'rule'}` equals today's source on every corpus program as written, but not after `inline` + `split-sum`: there `warps: 'rule'` prints lanes that today's plain strategy never asks for, because `schedulePlan` has no warp node. 7C-1 kept the knob independent, which is the guide's wording. Also, `CudaCheckResult` has no `ineligible`: an illegal plan through `checkLowering` reports `undecided`.
- **Q-B:** the guide's normal form is unsound in three places, each guarded and shown with a counterexample database: arithmetic in a block, pruning below `distinct`, and a join reordered under a sort whose keys miss an output column. Its other findings:
  - `exactSum` is general numerics written in the domain;
  - the differential's reuse cache holds four entries, so with six queries a rerun replays nothing;
  - `ir.ts` does not export its column typing, so `evaluate.ts` repeats about 40 lines.
- **Q-A:** an integral FLOAT literal (`3.0 * a`) needs a typed IR literal. A `SELECT` without `FROM` would need a one-row operator; deferred.
- **7A, 7M:** no barrel names added, because nothing outside the framework imports them yet. 7T and Q-F add them with their first import.

### The coordinator's fixes (before the validation)
- **`exactSum` and `BINARY64` moved to the standard library:** `src/stdlib/num/exact-sum.ts`, and `BINARY64` beside `BINARY32` in `num/error-bound.ts`, both exported from `src/stdlib/index.ts`. The exact-sum tests moved to `tests/stdlib/exact-sum.test.mjs`. This follows the standing rule: domain-local general machinery is moved to the library, not kept.
- **The FLOAT literal's type:** `lit` gains an optional `type: 'float'`, set by the binder only for an integral FLOAT literal. One `literalType` in `ir.ts` is used by the validator and the evaluator; that removes one of the two duplicate typing paths, and the rest of the duplication stays a census item. A new test checks that `3.0 * a` with `a = 2^52` evaluates to `3·2^52` (as INT arithmetic it would overflow). Q-A's test that pinned the untyped literal now expects the type.
- **The query suite** is now in the scorer and the merge validation (step 4 of IRWB-123).

### Validation (`various/02-validate-r7w1.txt`)
- build, `tsc`, site ok;
- suites: typed 274, framework 311, workbench 35, tensor 117, stdlib 98, labs 73, query 52, with no failures;
- baselines no differences; GPU 31/31; timing 0.647 ms (one reading, not an interleaved probe).

Framework declarations 369 → 383 (7A +5, 7M +9); barrel 192; `src/query` 2,424 lines.

### Wave 2 (generator `IRWB-039/scripts/50-write-briefs-r7w2.py`, launcher `51-launch-r7w2.sh`, base `r7w2-base`)
| Lane | Ticket | Cells |
|---|---|---|
| 7B `choose` and `bind` | IRWB-131-A, -B | Opus; Codex Astra medium; blind review. The brief carries the five reconciled points. |
| Q-D rules and passes | IRWB-132 | Opus |
| Q-E1 physical IR, executor, lowering | IRWB-133 | Codex Astra medium; owns `observe.ts` and `contract.ts` this wave for the physical case |

## Step 4: wave 2 merged (7B by blind review, Q-D, Q-E1); a private address in a pushed log, redacted; wave 3a

### The leak first
The wave 1 commit (`c8bcaaf`) included a Codex cell's log (`IRWB-039/various/kit/r7-qfw-sm/logs/IRWB-128.log`). The log had captured `git log` output with an `Author:` line holding the user's address. The secret scan matched it (count 1), but my command printed the count and pushed in the same step. The same address is the author of every commit in the repository, so nothing new became public. I redacted it forward (`3bd7e4c`, scan 0, pushed) and did not rewrite history. **Rule from here, saved to memory:** the scan is its own step, and the push happens only when it prints 0.

### Wave 2
All four cells finished in one run. Scores against `r7w2-base` (`IRWB-039/various/kit/r7w2-score.log`): all clean, every suite, baselines no differences.

**7B, blind review** (`scripts/review-7b/`; X = IRWB-131-A Opus, Y = IRWB-131-B Astra; the reviewer did not see the key). Both passed their own tests; with no `choose` in a term both equal `r7w2-base` on 91 of 91 cases. **The reviewer recommended Y with six ports from X.** X re-runs the winner with the store to publish it, and that breaks things the clients rely on:
- a winner containing a fresh sampled `choose` faults (D1);
- a rejected fused chain leaves revisions in the store (D2);
- losers' held records are committed (D3);
- a fresh cost's record cannot be replayed (D4).

Y's defects are local:
- pending with a refused incumbent (D5);
- fused mode measuring before the prefix is discharged (D6);
- an explicit margin on an exact cost ignored;
- duplicate names accepted;
- `incumbent` naming a refused alternative;
- `bind` accepting a `params` it ignores.

Cross-running the tests: X's tests on Y 12/15, Y's on X 12/20, after the adaptations and neutralizing the open choices. **Decision:** merge Y; a port lane 7B-P brings X's six parts. One more decision, mine: a sampled `choose` is allowed under `runSync` when `pending` is set, since nothing is measured and `cudaSource`-like printers need it. Neither cell allowed it.

**Q-E1** (IRWB-133, Astra):
- the physical IR, the executor with its work count, and `query.lower` with planners `naive` and `rule`;
- strict errors met by evaluating overflow-capable join residuals on every pair, and INT SUM overflow judged on the exact total;
- on a 64×64 unique-key join, work 4,224 (nested loop) against 384 (hash);
- 19 tests.

**Q-D** (IRWB-132, Opus):
- `rules.ts` R1–R9, four passes with `rewriteInnermost`, and `rules-verify.ts` campaigns as framework differentials with `soundCompare`; `exhaustive` only for R1–R3, whose premises lift the domain;
- six mutants refuted `fails/proved` with counterexamples;
- 40 corpus applications proved by the normal form, and all 89 normal-form decisions cross-checked by the differential, all agreeing.
- **It found the guide's R4 unsound** (`σ_FALSE(γ_∅(∅))`) and side conditions missing under strict errors, and added them.
- Census items: `campaign` belongs in the framework (finding 9, `fromCampaign`); the term library lacks a context for function right-hand sides; fingerprints from `toString()` miss captured values; the reuse cache (4 entries) never replays a module's ten per-query keys.

### Merge and validation
I cherry-picked Y, Q-E1 and Q-D with no conflict. The CPU validation (`various/03-validate-r7w2-cpu.txt`) passed:
- build, `tsc`, site;
- suites typed 274, framework 331, workbench 35, tensor 117, stdlib 98, labs 73, query 87, with no failures;
- baselines no differences.

The GPU run waits for 7B-P, the next change to `chain.ts`. Declarations 393, barrel 193, `src/query` 5,140 lines.

### Wave 3a, and the wave plan corrected
Q-F needs Q-E2's `cost` planner, and Q-W needs Q-F. They cannot share a wave.

| Wave | Lanes |
|---|---|
| 3a | 7B-P port (IRWB-134, Sol), Q-E2 cost and planners (IRWB-135, Opus) |
| 3b | 7C-2 schedule as a chain term, 7T autotuner |
| 4 | Q-F pipeline with `choose`, Q-W plan view |
| 5 | GPU acceptance, census, cleanup |

Generator `IRWB-039/scripts/52-write-briefs-r7w3a.py`, launcher `53-launch-r7w3a.sh`, base `r7w3a-base`.

## Step 5: 7B-P ported and merged; the GPU validation of the merged `choose`; wave 3b briefed

The port lane 7B-P (IRWB-134, Sol medium) carried the six parts of X (IRWB-131-A) that the blind review asked for into the merged Y. Its brief excluded X's re-run publication, which the review had found broken in four places (D1–D4). I cherry-picked its two commits (c32e691, 10be2eb) with no conflict and ran the full validation with the GPU, since this is the last wave-3a change to `chain.ts`. Everything passed.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** finish wave 3a (7B-P and Q-E2), validate on the GPU, then launch wave 3b: 7C-2 (the schedule as a chain term) and 7T (the autotuner, with the GPU to itself).
**Inferred user intent:** T7's autotuner runs on a `choose` that has been reviewed and validated on the GPU.

### What 7B-P changed
| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` (944 → 965 lines) | A fused choice discharges its prefix before measuring, without publishing; only the selected path's held records commit, and each discarded record rolls back once. Every pending alternative is prepared. The incumbent recorded is the first accepted alternative, and each refused entry keeps its refusal. Proposal names must be distinct and non-empty. `bind` takes `Omit<StepOptions, 'params'>`. |
| `src/framework/strategy/choose.ts` (98 → 100) | An explicit exact margin applies: each challenger is compared with the incumbent, and the least qualifying value wins, with stable ties. |
| `src/framework/strategy/index.ts` | `decide` and `rank` exported. |
| `tests/framework/c7-choose.test.mjs` | 28 passing tests (ported regressions; the refused fused prefix takes zero samples and leaves the store unchanged; pending with a refused incumbent; exactly-once rollback). |

It also implemented my decision from step 4: a sampled `choose` under `runSync` with `pending` set returns `undecided`, chooses the incumbent with reason `pending`, and takes zero samples. Its re-run of the review's probes (`IRWB-134/reference/02-report.md`, "Blind review probe rerun") now passes `fusedAtomicity`, `heldRecords`, `nested` and `L8`, which were X's D2, D3, D1 and D4. Declarations 393 and barrel 193, both unchanged.

### GPU validation (`various/04-validate-r7w3a.txt`)
Command: `bash ttmp/2026/11/29/IRWB-093--*/scripts/02-validate-merged.sh --gpu` at 10be2eb.
- build and `tsc` ok; suites typed 274, framework 339, workbench 35, tensor 117, stdlib 98, labs 73, query 87, with no failures;
- baselines: no differences; site ok;
- GPU: cuda 11, fma 3, fusion 5, gate-choice 1, run-checked 1, schedule 3, split-k 4, terms 3, all passing (31/31);
- timing: `inline` on attention 0.562 → 0.693 ms per application. This is the microbenchmark the oracle prints beside the corpus comparison. It is not a regression gate; phase 5 measured it as noise-sized (IRWB-113 step 8).

### Wave 3b
Generator `IRWB-039/scripts/54-write-briefs-r7w3b.py`, launcher `55-launch-r7w3b.sh`, base `r7w3b-base`:

| Lane | Ticket | Cell | Scope |
|---|---|---|---|
| 7C-2 | IRWB-136 | Sol medium, no GPU | Tix's schedule as a chain term (T7-6 (b)), the memo kept (T7-10) |
| 7T | IRWB-137 | Opus, the GPU to itself | `src/tensor/autotune.ts`: the search over guide 6.10's alternatives, measured by `choose` with sampled cost, refused alternatives never measured |

While 7T runs, I run no GPU validation; 7C-2's brief forbids the GPU tests.

### What should be done next
- Score 7C-2 and 7T, merge them, and validate on the GPU after 7T has finished.
- Wave 4 (Q-F, Q-W) is on IRWB-123's side.

## Step 6: wave 3b merged (7C-2 the schedule as a chain term, 7T the autotuner); GPU validation with Q-F

Both T7 lanes of wave 3b finished and scored clean against `r7w3b-base`, and I merged them by cherry-pick. Q-F (IRWB-138, wave 4a, on IRWB-123's side) had merged between them. The only conflict was one line in `src/framework/index.ts`: Q-F and 7T both exported `choose`. The full validation with the GPU (`various/05-validate-r7w3b-w4a.txt`) passed on the combined head.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** merge, validate on the GPU, and record what the autotuner measured.
**Inferred user intent:** the autotuner chooses Tix schedules by measured time, with every choice checked and replayable.

### 7C-2 (IRWB-136, Sol medium): Tix's schedule as a chain term
- `src/tensor/strategy.ts` (368 → 277 lines): `scheduleTerm` = `seq(bind(fuse), bind(loops), bind(warps))` run with `runSync`.
  - `Scheduled.results` now come from the certificate.
  - The plan interpreter path, the two plans, the registry, its five algorithms and `Scheduled.execution` are gone.
  - The plan-keyed memo stays (T7-10).
- `lowerTix` calls the memoized term.
- `executeSync` and `StrategyExecutionError` left the barrel, because no domain imports them any more and the barrel-exactness test requires this.
- Byte identity:
  - the baselines show no differences before and after;
  - the lane's probe hashes 2,640 schedule and CUDA cases (as written and after `inline` + `split-sum`), with the same SHA-256 on both builds.
- One assertion changed: `schedule.test.mjs` asserted `execution === undefined`, a field that no longer exists. It now asserts the unfused schedule is the initial artifact with zero results.
- Score at 1f074d9: all suites pass, baselines no differences. Merged as 9465016..a88fac0.

### 7T (IRWB-137, Opus): the autotuner
**New code.** `src/tensor/autotune.ts` (432 lines) and `tools/cuda-remote.mjs --describe`, which reports the device string from one ssh call.
- `gpuTime` is a framework `sampledCost`. Its key is the SHA-256 of the source, the manifest and the device. It takes five cases per call and makes one `runCudaBatch` per alternative per round, using `fileStore` when the caller names a directory.
- The search has three runs, each a `choose` whose alternatives end at the lowering (law L5):
  - stage S: the default first, then `unfused+tiled`, then up to eight partitions, fewest kernels first;
  - stage W: split widths, one reduction statement at a time;
  - a final run comparing stage W's result with stage S's winner, which also produces the certificate.
- The barrel gained `wait`, `sampledCost`, `Cost`, `Alternative`, `ChoiceRecord`, `Term` and `decide`. `decide` is there only because the tests replay records and the public-API test counts test imports.

**Tests.** CPU 4/4 (a scripted cost; refused alternatives never sampled; every record replayed). GPU 2/2 in 4 min 44 s:
- softmax `[1024,256]` kept the default everywhere;
- attention `[256,64]` chose the partition `p:score|shift,e,z,weight,out` plus `shift^32`.

**Acceptance script (guide section 9) at reduced shapes** (`IRWB-137/scripts/03-acceptance.reduced.out.txt`):

| Program | Autotune time | Chosen | Fresh 15+15 session, chosen/default | Rerun on the same store |
|---|---:|---|---:|---|
| layernorm `x [1024,256]` | 175.5 s | `default+variance=32` | 0.826 | no new sample, 20.9 s of checks |
| mlp `x [256,64]` | 63.7 s | partition `p:h\|g,y` | 0.849 | no new sample, 30.1 s of checks |

**The finding that matters: the greedy fusion rule is beaten at smaller shapes.** On mlp a partition was 15% faster, confirmed in a fresh session. On attention, stage S left the default through a partition, not only through splits. The guide's finding 16 ("default greedy fusion was never beaten") was measured at full shapes, so it depends on the shape. Wave 5's full-shape run of the acceptance script will show whether it holds there.

**Census items:**
1. Replaying a `ChoiceRecord` is reimplemented in the tests and the script with `decide`; a `replayChoice` belongs in `strategy/choose.ts`.
2. The stages cannot be one term, because each alternative must end at a unit while the next stage needs the Tix program. The final run re-runs the chosen path, and the earlier records are attached by copying the certificate's property descriptors; a framework helper would be cleaner.
3. `ChoiceRecord` does not show the device, workload or protocol; they are only in the session key. A `provenance` field on `Cost` would fix that.
4. Reruns repeat the GPU checks: the differential's reuse cache holds four entries, the same item Q-B found.

Score at 966835f: all suites pass (tensor 121), baselines no differences. Merged as 43f0831..8cd8d70.

### GPU validation of the combined head (`various/05-validate-r7w3b-w4a.txt`)
- build and `tsc` ok;
- suites typed 274, framework 339, workbench 35, tensor 121, stdlib 98, labs 73, query 113, with no failures;
- baselines no differences; site ok; declarations 393, barrel 202;
- GPU: autotune 2, cuda 11, fma 3, fusion 5, gate-choice 1, run-checked 1, schedule 3, split-k 4, terms 3, all passing (33/33);
- timing: the informational line reads 0.752 ms.

### What should be done next
- Q-W (wave 4b, IRWB-139).
- Wave 5:
  - the acceptance script at full corpus shapes, run by me with the GPU to itself;
  - the census of all findings collected this round, then cleanup;
  - the vault report.

## Step 7: the autotuner's acceptance at full corpus shapes (guide section 9): two splits chosen, fusion never beaten

I ran 7T's acceptance script (`IRWB-137/scripts/03-acceptance.mjs`) at the corpus's full shapes on all five programs, with the GPU to myself. Q-W was running at the same time, but its work is CPU only and the timings are taken on bling.

Command:
```
node ttmp/2026/12/01/IRWB-137--*/scripts/03-acceptance.mjs --store <this ticket>/various/06-acceptance-full/store
```

It took 29 min 0 s in all. Output is in `various/06-acceptance-full/acceptance.out.txt`; the store, with `acceptance.json`, is 124 KB.

Device: NVIDIA GB10, driver 580.178.04, nvcc 13.0, `-O3 -arch=sm_121`.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** the round's measured claim: does the autotuner find faster checked schedules at the shapes the guide's probes used, and is it never slower?
**Inferred user intent:** a measured comparison with evidence, not an anecdote.

### Results
| Program | Run | Chosen | Fresh 15+15 session, chosen/default (95% interval of default's speedup) | Item 4: words at full size |
|---|---:|---|---|---|
| softmax `x [4096,1024]` | 367 s | default | — | not a split program |
| layernorm `x [4096,1024]` | 671 s | `default+mean=8` | 0.915 (0.855–0.980) | 4,194,304 elements equal to the scalar lowering |
| attention `q,k,v [1024,64]` | 190 s | `default+out=256` | 0.909 (0.901–0.910) | 65,536 elements equal |
| mlp `x [1024,256]` | 98 s | default | — | not a split program |
| matmul `a,b [512,512]` | 36 s | default | — | not a split program |

All five pass items 1, 2 and 5:
- every alternative was checked before it was measured, and none was refused;
- "default faster than chosen" `fails` in a fresh session wherever the autotuner switched, and every switch rests on a `holds` comparison;
- replaying the records gives the same choices and comparisons, and a second run on the same store took no new sample (12.9–68.5 s, spent on re-checking; census item F6).

Item 3 holds: the autotuner left the default on layernorm and attention, the two programs where probe 03 had found faster splits.

### What the stages found
**Stage S (fusion) never left the default at full shapes.** The nearest alternatives were:
- softmax: `p:m,e|s,y` at 0.482 against 0.386 ms;
- layernorm: `p:mean|centered,variance,y` at 0.243 against 0.175;
- attention: `p:score|shift,e,z,weight,out` at 0.194 against 0.184;
- mlp: `unfused+tiled` at 0.250 against 0.218. The partition `p:h|g,y`, 15% faster at 7T's reduced shape (`x [256,64]`), takes 0.431 ms here: twice as slow.
- matmul: `unfused+tiled` was identical to the default, 0.0459 ms.

So the guide's finding 16 ("the default greedy fusion was never beaten") holds at full shapes, and 7T's counterexample is a property of small shapes. The fusion rule is a good default at the corpus's sizes and not at all sizes, so a shape-aware rule or a tuned choice per shape is worth something.

**Stage W (split widths)** found the gains:
- layernorm `mean=8`: 0.1416 against 0.1725 ms, `holds` at the first look;
- attention `out=256`: 0.1652 against 0.1837, `holds` at the first look.

Probe 03 had found layernorm's *variance* split 18% faster. After the mean split was taken, the variance split's medians were still about 10% lower (0.1396 against 0.1559), but its comparison stayed `unknown` through all three looks; at 2% margin and alpha 0.05 the run-to-run spread is too wide to decide with fifteen samples. The guide's ratios were 0.82 (layernorm) and 0.89 (attention); the fresh sessions measured 0.915 and 0.909. Attention reproduces the probe; layernorm's gain is half the probe's, because the second split was not decided.

### What I learned
- An autotuner's verdict depends on the shape it is run at: reduced shapes are fine for testing the machinery and wrong for drawing conclusions about the fusion rule.
- The sequential test is conservative by design: it left a probably real 10% on the table rather than switch on `unknown`. This is the behaviour guide 6.4 asked for (never slower beyond noise), and it is the cost of that guarantee.

### What should be done next
Wave 5: the census and cleanup, then the vault report.

## Step 8: the round's census, decided; wave 5 cleanup launched

I collected every finding from the round's lane reports, plus four from the plan view's browser check, into `various/07-census.md`. I checked each against the code at 0fadbf8 and recorded a decision per item. Two corrections came out of the check:
- F7 is already resolved: an exhaustive case list that agrees is `proved`, through Q-FW's `exhaustive` option.
- D4 is larger than Q-B reported: expression typing exists three times (`ir.ts`, `evaluate.ts`, `physical.ts`), not twice.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** close the round by moving general machinery found in the domains into the framework or the stdlib, and by removing the duplicates the lanes reported.
**Inferred user intent:** the framework-first rule: domain-local general machinery is a smell, fixed from standard theory.

### Wave 5 (generator `IRWB-039/scripts/60-write-briefs-r7w5.py`, launcher `61-`, base `r7w5-base` = 5e71896)
| Lane | Ticket | Cell | Items |
|---|---|---|---|
| C1, framework follow-ups to `choose` | IRWB-140 | Opus Agent, worktree `.claude/worktrees/r7-c1-op-irwb-140` | F1 `Decider.needs`, F3 `replayChoice`, F4 `composeCertificate` keeps `choices`, F5 `Cost.provenance`, F6 the reuse bound as an option, F11/S2 one `median`; adoption D3 and W3; then F2, which is reverted if the baselines move |
| C2, Q1 and stdlib cleanup | IRWB-141 | Codex Sol medium | D4 one `exprType`, D1 `orderReaches` once, D2 no import cycles, S1 `csgCmpPairs` to `stdlib/graph`, F8 `campaign` to `stdlib/term/verify.ts`, W1/W2/W4 in the plan view |

Left, with reasons in the census: F9, F10, F12, D5, D6.

### What should be done next
Merge C1 and C2, run the GPU validation, write the vault report, and remove the review worktrees.

## Step 9: wave 5 merged (C1, C2); the final GPU validation; round 7's numbers

Both cleanup lanes scored clean against `r7w5-base`.
- **C2** (IRWB-141, Sol medium) at 35a4423: workbench 43, stdlib 100, query 114, all passing. Merged with no conflict (ce74366..0689cd1).
- **C1** (IRWB-140, Opus) at d9b70ce: framework 350, tensor 123, query 117, all passing. It conflicted with C2 in one place: `planner.ts`'s imports, where C1 dropped `AnalysisManager` and C2 added the `stdlib/graph/dpccp.js` import; I kept both changes. `tsc` then found one cross-lane break: C2 had moved the `PhysicalChoice` type into `planning.ts`, while C1's `src/query/index.ts` imported it from `lower.js`. I changed that import inside the cherry-picked commit d34c294. Merged as b4ef395..2b93f08.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** close the round: the census's decisions merged and validated on the GPU.
**Inferred user intent:** the round ends with the framework holding what the domains needed, checked.

### What C1 did beyond its brief (`IRWB-140/reference/02-report.md`)
- **W3 needed a new term, not `bind`.** The query lowering's relation (`exact` or `within`) depends on the planner's choice, and `lower(mode)` fixes the relation when the step is built. A decider that only sets the parameters cannot change it. C1 added a dependent form, `bind(decider, (value, input) => step)` (a `BindTerm`), in which the decided value chooses the whole step: the chain's form of monadic bind.
  - Across the four query projects, under both costs, the physical plans, relations and evidence trees are identical to the base.
  - The only differences are the lowering's `decided` value and the removed singleton choice.
  - It becomes a plain `bind` when `lower.ts` takes the decided choice as its parameter and claims its relation from it (C1's "Later").
- **F2 stayed in.** The baselines record no evidence, so they could not differ. Its effect is that Tix's `schedule.fuse` and `schedule.loops` decisions are now `proved` (method `conforms`) instead of `sampled` (IRWB-140 `scripts/07`).
- **F4 was half done:** `composeCertificate` already concatenated `choices`. What was missing was a unit for runs that do not compose, now `identityCertificate`.
- **F6's bound is process-wide** (`reserveDifferentialReuse(n)`, which can only raise it), because the reuse cache is process-wide. With it, a second `autotuneTix` on the same store makes 0 engine calls; held at 4, it makes 54.
- `decide` left the public barrel: the tests now call `replayChoice`.

### Final validation (`various/08-validate-r7w5.txt`, at 2b93f08)
- build and `tsc` ok;
- suites typed 274, framework 350, workbench 43, tensor 123, stdlib 100, labs 73, query 118, with no failures;
- baselines no differences; site ok;
- GPU 33/33: autotune 2, cuda 11, fma 3, fusion 5, gate-choice 1, run-checked 1, schedule 3, split-k 4, terms 3;
- declarations 397, barrel 204.

### Round 7 in numbers (`p5-done` 328d70e → 2b93f08; 93 commits, 89 of them lane commits)
| Tree | Lines at `p5-done` | Lines now | Change |
|---|---:|---:|---:|
| `src/framework` | 12,723 | 13,797 | +1,074 (`choose`, `bind`, measurement, observation stores, replay) |
| `src/stdlib` | 2,279 | 2,486 | +207 (`exactSum`, `BINARY64`, `median`, DPccp, `campaign`) |
| `src/tensor` | 5,265 | 5,721 | +456 (the autotuner, net of the schedule's simplification) |
| `src/query` | 0 | 6,169 | new language |
| `src/workbench` + `site-src` | 10,627 | 10,954 | +327 (the plan view, the query project kind) |
| `tests` | 24,798 | 30,403 | +5,605 |

Framework declarations went 369 → 397 and the barrel 192 → 204. The additions are the vocabulary two new clients needed: `choose`, `bind`, `Cost`, observations, sessions and replay.

### What should be done next
- The vault report.
- Remove the review worktrees `review-7b-x` and `review-7b-y`.
- Suggest merging PR #1 to the user.
