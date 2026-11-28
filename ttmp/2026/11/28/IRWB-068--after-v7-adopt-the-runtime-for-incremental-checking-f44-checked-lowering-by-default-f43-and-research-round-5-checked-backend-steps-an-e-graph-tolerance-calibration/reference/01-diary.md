---
Title: Diary
Ticket: IRWB-068
Status: active
Topics:
    - framework
    - research
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:35:28.879806643-05:00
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

## Step 1: two decisions, a new integration branch, and the round's plan

The user approved both decisions left open by v7 and asked for a research round with Opus and Fable cells. PR #1 should stay exactly v7, so I cut a new integration branch for everything after it. I made the ticket with its guide, diary and nine tasks, and delegated the guide to a fork.

### Prompt Context
**User prompt (verbatim):** "1. yes 2. yes  then research, as usual, this time you can use opus and fable to your hearts content, we have credits"
**Assistant interpretation:**
1. Yes to F44: bring the core runtime back from `src/labs/` and adopt it for incremental checking.
2. Yes to F43: run the checked lowering on default paths.
3. Then a research round in the usual way (ticket, intern guide on reMarkable, cells with their own diaries, scoring and review, a vault report), with Opus and Fable as the cells.

**Inferred user intent:** Act on the E1 result, close the unchecked-lowering gap, and push the research forward with the strongest models.

### What I did
- `git switch -c research/r5` at `700e686`, the head of PR #1. Post-v7 work goes there; it is recorded in the memory note.
- Created ticket IRWB-068 with the guide, diary and 9 tasks. A fork writes the guide, with the lanes' file ownership made disjoint.
- Lanes:

  | Lane | Work | Cells | Measure |
  |---|---|---|---|
  | F44 | runtime back in `core`; analyses keyed by function part with early cutoff on the real checking path | Fable | E1 on the real path; baselines unchanged |
  | F43 | the checked lowering on default paths | Opus | cost per compile; a planted wrong image caught on the default path |
  | R-A | the backend as checked machine-IR steps: selection, register allocation, coalescing, each with a validator | Opus, Fable | images byte-identical; planted bugs caught at their step and traced to source; cost |
  | R-B | A1: an e-graph over value trees with verified rules, as a new pipeline; no downloaded solver | Opus, Fable | instructions against O2 and `speed`; share of value edits with proofs |
  | R-C | T4 with F15: tolerance calibration with mutants; a derived bound or "inconclusive" | Opus, Fable | miss rate per mutant class against tolerance and case count; today's passes still accepted |

### Why
- **Two cells per research lane:** research has no single right answer, so comparing two strong designs is part of the result, as in T6, D2 and the phase 3 spike. The two follow-ups have specified outcomes, so one cell each is enough.
- **R-C is CPU-only:** the tolerance checks run against the interpreter. That leaves the GPU free for the merge checks. T10 split-K, which needs T4, is next.
- **A1 without z3:** a solver compiled to Wasm is downloaded code, which BACKLOG A1 makes the user's call. The brief limits the evidence to a small decision procedure or the existing exhaustive-at-8-bits-plus-argument evidence.
- **New behaviour in new pipelines:** O2, `speed` and the default backend options stay frozen (IRWB-001's standing rule), so the baselines remain the oracle.

## Step 2: guide reviewed; six scope fixes; eight cells launched

The fork delivered the guide (7,737 words) and six findings that changed the briefs. I applied all six, tagged the base, created eight worktrees, and launched the eight Claude cells through the Agent tool. A Haiku agent uploaded the guide to reMarkable.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Commit (code):** `49603e2`, the guide, its cost probe, the brief fixes and the BACKLOG A1 correction; tag `r5-base`.

### What I did
- **The six scope fixes:**
  - **F43:** the real `lowerToImage` callers are `src/workbench/programs.ts`, `candela.ts`, `tools/reference-check.mjs` and `tools/candela-render.mjs`; `program.ts` and `project.ts` do not lower to images. The research tools `attribute.ts`, `missed.ts` and `strategies.ts` stay pending, with a stated reason.
  - **The GPU:** F43 is the only lane allowed to use it. I also removed the generic "no GPU" line from F43's generated text, which had contradicted its scope.
  - **R-C:** gains `src/tensor/evaluate.ts`, for a running error bound next to the f64 reference.
  - **R-B:** goes into the library only with a second client (Tix's `exprSig`), otherwise into `src/typed/egraph.ts`. Effectful values are opaque leaves.
  - **The rules' evidence:** 16 proof, 6 exhaustive, 8 reduced-width plus argument, 40 by construction. I corrected BACKLOG A1, which said "sampled".
  - **R-A:** reaches liveness and ranges only through `needs`, because F44 changes the manager.
- **Worktrees:** created all eight from `r5-base` (`r5-<lane>-<op|fa>-irwb-0NN[-x]`), each with `npm ci`. The table is in `various/results/r5-cells.tsv`.
- **Launched** each cell with its wrapper prompt `various/prompts/<lane>/claude/<ITEM>.md`, which holds the policy and the brief. Models:
  - Fable: IRWB-069, 071-B, 072-B, 073-B;
  - Opus: IRWB-070, 071-A, 072-A, 073-A.
- **Upload:** `OK: uploaded IRWB-068 Intern Guide - incremental checking, checked backend, e-graph, tolerance.pdf -> /ai/2026/11/28/IRWB-068`.

### What didn't work
- No failures observed. The F43 contradiction was found and fixed before launch.

### What warrants a second pair of eyes
- **R-A and F44 meet at the analysis manager.** R-A goes through `needs`, and F44 changes the manager's internals. Expect a merge conflict only if R-A adds an analysis definition.
- **Only F43 holds the GPU.** If the coordinator runs a GPU suite while F43 runs, results conflict.
