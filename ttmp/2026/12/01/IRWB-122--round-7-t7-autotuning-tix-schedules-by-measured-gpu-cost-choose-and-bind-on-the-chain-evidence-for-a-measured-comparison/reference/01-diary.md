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
