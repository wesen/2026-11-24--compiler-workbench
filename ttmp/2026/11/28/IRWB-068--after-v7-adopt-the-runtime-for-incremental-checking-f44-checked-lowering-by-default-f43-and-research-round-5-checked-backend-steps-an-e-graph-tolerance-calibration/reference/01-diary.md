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
