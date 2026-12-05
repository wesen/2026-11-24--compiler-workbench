---
Title: Diary
Ticket: IRWB-108
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T19:36:25.92178329-05:00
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

## Step 1: the phase 3 ticket; a guide before the briefs

Phase 2 finished at 377 exported framework names and 42,106 lines (IRWB-099, tag `p2-done`). The user asked first for one fix from phase 2's open items, `checkLowering` forwarding `split` (commit `2a3c25d`, with a GPU test that it equals `checkSplitLowering`), and then for the next phase. Phase 3 is the design's queries phase (IRWB-079 §7.2: 3B, 3C, 3D; 3A was done in phase 1) plus the file-structure lane S2 (§12.3), which the design places before 3B.

### Prompt Context
> "just fix checkLowering"

> "then do phase 3"

The standing per-milestone request (quoted in IRWB-083 diary step 1) applies.

### What I did
- Created IRWB-108 with the guide document and this diary.
- Launched the guide writer (Opus) against `2a3c25d`. Beyond the lanes, its brief carries three items from phase 2 to place: the `structuredClone` failure on a fused stage (a `Proxy` in `deferredRecord`); the elimination certificate reading `declared` (spanning evidence combined with `all` instead of as an alternative for the same claim); and the end-of-phase census and cleanup as a fixed step.

### Why
- **The guide first,** as in phases 1 and 2, where the guides found 20 and 24 findings and changed the scope of several lanes each.
- **The base is tagged only after the guide and the wave 1 briefs are committed** (IRWB-099 diary step 3).
- **The user declined, for now, the other two phase 2 items** ("just fix checkLowering"); they go to the guide to be placed, not done on their own.

## Step 2: the guide's 28 findings; the user chose a lean phase 3; wave 1 briefed

The guide (Opus, 15,637 words, five probes) found that phase 3's main premise is mostly met: J2 removed the per-hit case regeneration on Typed's path, a warm chess edit costs 60 ms of which the cases' own evaluation is most, and the queries 3B and 3D need cannot be built until a new runtime lane (3R) lets the runtime store values with typed arrays and accessors. It estimated names −9 to +4 for the full phase. I put the choice to the user.

### What I checked
- **Probe 03:** the meaning check's cases contain `Uint8Array`, a Tix gate's samples `Float64Array`, a `Scheduled` has accessors; `immutable` rejects all three. The getter record proposed for `structuredClone` makes `canonical` and `immutable` throw "IR data cannot contain accessors" (finding 19, confirmed). Elimination: `holds/declared` with parts `[rv32.select:holds/declared, …, spanning:holds/sampled]`.
- **Probe 02:** one E1 arm on chess, 60.0 and 68.5 ms per edit; 40 subject runs and 1,120 replayed cases per edit; most self time in `typed/evaluate.js`.
- **`differential.ts`:** `caseDigest` is read only on a hit without `caseInputsKey` (`:239`) but computed on every miss (`:248`).

### The user's decision
> Question: which scope should phase 3 have (lean deletions first; full as the guide proposes; skip to phase 5)?
> Answer: "Lean: deletions first (Recommended)"

### The lean plan
| Wave | Lane | Ticket | Cell |
|---|---|---|---|
| 1 | 3C-1, registry content identity; the unread digest | IRWB-109 | Codex Terra low |
| 1 | 3E, `either` for two checks of one claim | IRWB-110 | Codex Sol medium |
| 1 | 3D′, manifest table and per-host checkers deleted; host in the CUDA verdict key (finding 18) | IRWB-111 | Pi DeepSeek Flash xhigh |
| 2 | 3C-2, the eight memo maps deleted (with `meaningChecks`, since 3B is deferred) | IRWB-112-A, -B | Pi GLM 5.3 high; Pi DeepSeek Flash xhigh |
| 3 | census and cleanup | — | coordinator |

Deferred: 3R, 3B, 3D's queries (until a client needs honest caches, such as Candela specialization, B2) and S2 (it unblocks nothing now: design §12.2 "split where it unblocks lanes"; also finding 28, a full split adds about 30 names). Moved to phase 5: deleting the five paired v6 contracts (finding 13). Not built: F1, the `structuredClone` fix (finding 19). Accepted: under 3E, symbolic selection's certificate rises from `sampled` to `proved` (finding 20).

Generator `IRWB-039/scripts/34-write-briefs-p3w1.py`; launcher `35-launch-p3w1.sh` (all three cells are Codex or Pi). Base `p3-base`, tagged on the commit that holds these briefs.

## Step 3: wave 1 merged (3C-1 Terra, 3E Sol, 3D′ DeepSeek); wave 2 briefed

All three cells finished and scored clean against `p3-base`; I merged all three (no conflicts) and validated with the GPU suites (`various/01-validate-wave1.txt`): every suite, GPU 31/31 (split-k-gpu now has the `checkLowering` test), baselines no differences, 378 names, 42,175 lines.

| Cell | What | Names | Lines |
|---|---|---:|---:|
| 3C-1, IRWB-109 Terra low | registry accepts an equal-descriptor copy and returns the first; the reuse-miss digest computed only when a hit can read it | 0 | +7 |
| 3E, IRWB-110 Sol medium | `either` (join by verdict priority, then strength); a spanning check that declares the chain's relation makes the certificate `either(all(steps), all(spanning))`. Elimination now `holds/sampled`, symbolic `holds/proved` | +1 | +51 |
| 3D′, IRWB-111 DeepSeek xhigh | manifest side table and `emittedKernels` deleted, `runCudaBatch` requires `kernels`; per-host checkers deleted; host an input port of both CUDA contracts and in `subjectKey` (versions bumped) | 0 | +12 |

**3E's law finding:** `either` is commutative, associative and idempotent, but not monotone in `firstDecided`'s graded order: with `holds/proved` fixed, improving a part from `unknown/sampled` to `fails/sampled` takes the join from `holds/proved` to `fails/sampled`. A conflict between two checks of one claim resolves to `fails`, the conservative choice for a checker; the counterexample is a test in `c0-laws.test.mjs`.

**Measures:** names 377 → 378, lines 42,109 → 42,175. Wave 1 was the framework's two concepts and a bug fix; the deletions are wave 2 (3C-2) and the census (wave 3).

**The timing line** read 0.894 ms; interleaved against `p2-base` (`IRWB-099/scripts/07-inline-timing.mjs`) it is 0.933 and 1.003: load, not overhead.

### Wave 2
3C-2 (IRWB-112-A Pi GLM 5.3 high, -B Pi DeepSeek Flash xhigh): the seven definition memo maps the guide lists, plus `meaningChecks` in `typed/evaluate.ts` (the guide gave that file to the deferred 3B); keep `caseCache`; justify or change `meaning-memo.test.mjs:190`'s identity pin; check that each factory's version names what its closures capture. Generator `IRWB-039/scripts/36-write-briefs-p3w2.py`, launcher `37-launch-p3w2.sh`, base `p3w2-base` on this commit.

## Step 4: 3C-2 merged (DeepSeek; GLM timed out); the census found nothing to delete; phase 3 ends with both measures slightly up

The DeepSeek cell (IRWB-112-B) finished in 26 minutes; the GLM cell (IRWB-112-A) ran its full three hours and timed out (exit 124, last message "OpenAI Responses stream ended before a terminal response event") with only its ticket and design note committed. The user asked why things were taking long while it ran; I proposed merging DeepSeek's version and stopping GLM, and GLM's timeout settled it.

### 3C-2, IRWB-112-B DeepSeek Flash xhigh
- Score: clean (build, tsc, all suites, baselines no differences, no assertion line removed, no oracle file).
- The eight definition memo maps deleted (`src/typed`, net −33 lines); each factory builds its definition per call and the registry (3C-1) accepts the equal copy.
- Five tests pinned object identity, which only the memos gave (`backend.test.mjs` P2.4, `meaning-memo.test.mjs`, `evaluate-analyses.test.mjs`, `lowering.test.mjs`); they now pin version equality, which is what the registry compares, and keep the distinctions that matter (different parameters give different versions; `-0`, `0`, `NaN` and the infinities stay distinct). The guide's "no test should change" was wrong for the reason the lane exists.
- Validation (`various/02-validate-wave2.txt`): every suite, GPU 31/31, baselines no differences, 378 names.

### Wave 3: the census (`scripts/06-census.mjs`, `various/03-census-report.md`)
Sixteen framework symbols have no importer, all types. With `declaration: true`, `tsc` accepts unexporting 14 of them (a declaration file may declare a type locally), but most are the public vocabulary of exported functions (`TransformationOptions` of `applyTransformation`; the chain's `Term`, `StepOptions`, `StepReport`, `AttemptTerm`; the spec types `Obligations`, `Requires`, `CrossSpec`). Unexporting them would lower the count without narrowing the API, so I reverted all of them. There was nothing to delete.

### A mistake of mine
I appended a run of IRWB-099's census script to the validation command; that script writes into IRWB-099's `various/`, so it overwrote phase 2's committed census. Restored with `git checkout` before anything was committed; phase 3's census ran from its own copy.

### Phase 3 in numbers
| | p3-base | after wave 1 | after wave 2 (final) |
|---|---:|---:|---:|
| exported names | 377 | 378 | **378** |
| lines framework + Typed + Tix | 42,109 | 42,175 | **42,142** |

Both measures are slightly up: wave 1 added `either` (+1 name), the host port and its tests' support (+12 lines in Tix) and the registry rule; wave 2 deleted the memo maps (−33). The lean phase removed real duplication (eight memo maps, a side table, a per-host memo) and fixed a real bug (CUDA verdicts replayed across hosts), but its new concepts cost about what its deletions saved.

**Stop rule (design §8, applied again as the guide recommended): both numbers did not go down, so stop and review before phase 5.** The review question is the round's target: 378 names against ≤ 269, after phases that each moved the count by a few names. Phase 5 needs a census-based estimate before cells are committed.

## Step 5: vault report 21; corrections

An Opus agent wrote the phase 3 vault report (report 21, 12,898 words) from the cells' reports and the git trees; I scanned it and committed and pushed it to the go-go-parc vault. Its recount of names and lines at the three tags matches step 4.

### Corrections (earlier steps left as written)
- **3C-1's lines are +3, not +7** (step 3's table): +7 is the scorer's insertions-only field; the cell's report gives 42,109 → 42,112, and the wave totals confirm it (3 + 51 + 12 = 66).
- **3C-2's identity tests** (step 4, "five tests"): four test cases changed, holding six object-equality assertions between them (three in `lowering.test.mjs`); the cell's report says "five identity assertions in four files".
- **The two types `tsc` would not let me unexport** (step 4): `Separation` and `StepTerm`.

### What the report adds
- The two 3C-2 cells' pacing from their session files: GLM 90 turns in 180 minutes, 170 of them in gaps over a minute (waiting on its provider); DeepSeek 132 turns in 26 minutes.
- The census's framework rows by importer, the starting point for a phase 5 estimate: 153 used only inside the framework, 37 by labs only, 35 by tests only, 24 by labs and tests, 124 by a domain, the workbench or tools.
