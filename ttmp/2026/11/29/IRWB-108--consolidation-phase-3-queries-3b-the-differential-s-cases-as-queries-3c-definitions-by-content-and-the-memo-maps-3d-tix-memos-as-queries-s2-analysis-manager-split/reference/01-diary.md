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
