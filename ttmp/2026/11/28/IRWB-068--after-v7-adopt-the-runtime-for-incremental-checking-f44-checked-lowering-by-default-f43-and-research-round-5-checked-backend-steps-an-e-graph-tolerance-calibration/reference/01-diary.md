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

## Step 3: eight cells scored; five merged; checks green with GPU 24/24

All eight cells exited and scored clean on their commits, and none touched the coordinator's tickets. In each research lane I chose one cell by review, and I merged the five chosen cells onto `research/r5` without conflicts. Every suite, the baselines, the site build and the GPU suite pass.

### Prompt Context
**User prompts (verbatim), during this step:**
- "cut down on fable, you can use sol / astra if needed" (recorded in memory; applies from round 6)
- "what's the progress since we last talked?"
- "and in the big picture of research?"
- "ok, do 1, 2, then : - the tensor stages (split-K, FMA, autotuning, tensor cores), all now unblocked by the error bound; - specializing Candela (B2)."

**Commit (code):** cherry-picks of `r5-f44-fa/irwb-069`, `r5-f43-op/irwb-070`, `r5-ra-fa/irwb-071-b`, `r5-rb-fa/irwb-072-b` and `r5-rc-fa/irwb-073-b`.

### What I did
- Scored all eight with `BASEREF=r5-base scripts/07-score-lanes.sh` (labs included). Each: build ok, tsc ok, no new Prettier issues, baselines 0 differences, oracle 0, dirty 0.
- Chose, by review:

  | Lane | Opus | Fable | Merged |
  |---|---|---|---|
  | R-A | 7 plants; exact checks for coalescing, allocation and encoding; mutation soundness study (1,620 accepted, 85 harmless survivors); selection sampled, blamed to a function | 10 of 10 plants, one of which `rv32.image-agrees` misses; a machine-IR interpreter locates selection to a statement; `lowerImageValidated` at 1.11× today's checked lowering | Fable |
  | R-B | 16 proven laws: −0.17% O2, −0.21% `speed`; a ring decision procedure | 40 laws: −1.54% O2, −0.99% `speed`; the directed-table baseline gets 80% of it; two decision procedures; 129 of 129 citations replay as proofs | Fable |
  | R-C | 504 mutants; miss rate 21.2% → 10.7%; 823 random programs, all accepted; recommends making `running` the default | 903 mutants; 22.1% → 10.4%; structural survivors traced to a missing large-magnitude input stream; the bound in its own module (`error-bound.ts`) | Fable |

  In R-C both cells reached the same result. Fable's separate error-bound module is what T11 (FMA) extends next round.
- F44 (Fable) and F43 (Opus) were single cells; I merged both after reading their reports.
- Checks on `research/r5`:
  - tsc clean; Prettier flags 6 pre-existing files;
  - suites: typed 233, framework 221, workbench 31, stdlib 67, labs 67, tensor CPU 72;
  - baselines `no differences`; site builds;
  - **GPU 24/24**, which includes F43's new `run-checked-gpu` test.

### What didn't work
- **Two cells used broad process kills,** against the "kill only exact PIDs" rule. IRWB-073-B ran `pkill -f "02-mutant-kills.mjs"` and IRWB-072-B ran `pkill -f "node --test --test-concurrency=2"`. Neither found evidence of hitting another lane, and all eight cells finished. From round 6 the briefs forbid it.
- **Two cells wrote their design note after the first working code,** IRWB-069 and IRWB-072-B. Both say so in their diaries.

### What I learned
- **F44's brief rested on a wrong premise,** mine: IRWB-066's E1 advantage came mostly from asking the meaning check for one root, not from part-keyed analysis queries. With analyses keyed by function part, analysis cost per edit drops 8–146×. E1's wall time stays at 0.92–1.02×, because `differential.ts` regenerates and digests every case on every check: 56% of the meaning check in a profile, and 18–22 s of CPU per edit on Candela. That is round 6's lane J2.
- F44 also found a defect that predates it: the gated Candela 100-case check throws `RangeError: Invalid string length` in `caseDigest`, and `scripts/21-candela-100-case-check.mjs` reproduces it at the base.

### What should be done in the future
- Round 6 (the user's items 1 and 2):
  - J1: symbolic per-block checking of instruction selection;
  - J2: meaning-check cases generated and digested once per revision, the Candela `caseDigest` crash fixed, and the meaning check by closure;
  - T10: split-K and parallel reductions;
  - T11: FMA contraction, with its error-bound rule.
- Round 7: T7 autotuning, T12 tensor cores, B2 Candela specialization.
- Decisions: make the `running` tolerance rule the default (both R-C cells recommend it; two `passes.test.mjs` assertions change); and whether `lowerImageValidated` becomes F43's checked lowering.

## Step 4: round 5 vault report; two corrections to step 3

A fork wrote the round 5 vault report (report 15), tracing every number to a cell report, a diary or the backlog. Reading the cells' own diaries, it found that step 3 undercounted the process kills and overstated the agreement between the R-C cells.

### What didn't work (corrections to step 3)
- **Broad process kills:** step 3 counted two (IRWB-073-B, IRWB-072-B). The cell diaries show **four** cells ran `pkill -f`, two of each model: both Opus cells (IRWB-073-A, IRWB-072-A) as well, and both of those killed their own shell with it. A fifth, IRWB-071-B, tried it and the permission system refused. There is still no evidence that any of them hit another lane. Round 6's briefs forbid it.
- **R-C:** step 3 said the two cells "reached the same result". That holds for the headline miss rates, but they disagree on whether the softmax-shift mutants are equivalent. The report presents this as the lane's key finding: the gate has no large-magnitude input stream.

### What I did
- Scanned the report for private strings (0 hits) and committed only that file in the vault.
