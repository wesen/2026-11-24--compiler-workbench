---
Title: Diary
Ticket: IRWB-099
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
LastUpdated: 2026-11-29T14:53:32.413433789-05:00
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

## Step 1: the phase 2 ticket; a guide before the briefs

The cleanup finished at 384 exported framework names (IRWB-093), and the user asked for the next phase in two words. Phase 2 is the design's relations-and-composition phase (IRWB-079 §7.2, lanes 2A–2E). As for phase 1, an Opus agent writes the intern guide against the code at `p2-base` before any brief, because phase 0, phase 1 and the cleanup have already built part of 2A and changed the files the other lanes would own.

### Prompt Context
> "phase 2"

The standing per-milestone request (quoted in IRWB-083 diary step 1) applies: ticket, intern guide uploaded to reMarkable, implementation by subagents with their own diaries, commits at intervals, a vault report at the end.

### What I did
- Created IRWB-099 with the guide document and this diary; tagged `p2-base` = `2b32508` and pushed it.
- Launched the guide writer (Opus). Its brief asks for, per lane: what already exists (file:line), what is missing, whether the premise holds; a disjoint file set and the collisions; waves; numbered findings with the blocking ones marked; the two measures and the design's stop-and-review rule.

### Why
- **The guide first:** in phase 1 the guide's 20 findings changed four lanes' scope and deferred one (4D); in the cleanup, three briefs had wrong premises that the cells found (the transaction path, the 19 kinds, 27 test files). Phase 2 starts from three merged layers of change, so the risk of a stale premise is higher.
- **Phase 2 only:** phase 3's remaining lanes (3B, 3C, 3D) and the split S2 can run beside phase 2 by the design's diagram. I will decide that after the guide maps the file sets.
- **D1–D9:** the working defaults (the user's "go ahead as you suggest"); D6 (leave `LaunchSelect` in Tix) bears on 2E.

## Step 2: the guide and its 24 findings; the coordinator's decisions; wave 1 launched

The guide (Opus, about 11,240 words, five probes in `scripts/`) found that most of 2A exists from the spike, but as a second runner: the chain calls the runner in owed mode and re-implements ensures and publication, so it never runs `preserves` claims or added obligations. I checked the two probes that carry the blocking findings, took the guide's recommendations as decisions, wrote the wave 1 briefs and launched four cells.

### What I checked
- **Probe 02** (`02-chain-drops-obligations.out.txt`): on five Typed passes the runner records `typed.optimization:holds/sampled` plus every `preserves` claim (`proved`, one `sampled`); the chain records only `typed.<pass>:holds/declared`. Same artifact both ways.
- **Probe 05** (`05-coalesce-plant.out.txt`): on three projects the planted coalescing bug makes `lowerImageStepped` throw `StepRejected` at `rv32.coalesce`; the chain stepwise accepts an image (coalescing skipped, because `attemptStep` tolerates `rejected` stepwise); fused rejects. The mode law fails on a rejection, as §13.1's corrected law predicts.
- **Probe 01** (3 rounds, 50 projects): fused/validated 1.201× geometric mean, 41 projects over 5%; stepwise/stepped 0.994×.

### Decisions (the guide's decision points)
| # | Decision |
|---|---|
| 2A-1 | the chain stays in `strategy/chain.ts`, on phases split out of `runApplication`; the plan interpreter is not touched |
| 2A-2 | one `Outcome` plus `certificate`; callers read `result.artifact`, no getter |
| 2A-3 | `attemptStep` keeps its name, takes `tolerate`, default `['ineligible']` |
| 2A-4 | fused intermediate artifacts and correspondences made lazily |
| 2A-5 | cost gate: ≤ 1.05× geometric mean per mode, ≥ 5 interleaved rounds; every project reported, any over 1.5× flagged |
| 2C-1a | the lowering contract gets a `split` port and a new version |
| 2C-1b | `split-k` leaves fused sums alone; the pinned test `split-k.test.mjs:200-226` changes, and the brief names it |
| 2E | Typed's `variants.ts` dropped from the lane (finding 20) |
| finding 23 | 2A's deletions of the chain's duplicate types and three unused check constructors are an acceptance item, because the stop rule depends on them |

### Wave 1 (base `p2-base`)
| Lane | Ticket | Cell |
|---|---|---|
| 2A, the chain on the runner | IRWB-100-A, -B | Opus (Agent, worktree `.claude/worktrees/p2-a-op-irwb-100-a`); Codex Sol medium |
| 2E, `decision` | IRWB-101 | Codex Terra low |
| 2C-1, split parameter, staging refusal, `split-k` on fused sums | IRWB-102 | Codex Astra medium |

Briefs: `IRWB-039/scripts/29-write-briefs-p2w1.py` (2A five hours, 2E two, 2C-1 three); launcher `30-launch-p2w1.sh` (timeout 18,000 s), run with `run_in_background`. 2A's brief makes the cell write the guide's nine law statements (4.5) as `todo` tests in a first commit, then flip them.

### Why
- **Two cells for 2A:** every wave 2 lane (2B, 2C-2, 2D) calls the API 2A defines, so its design is the one choice copied by all others.
- **Wave 2 waits for 2A's merge,** as the guide's section 9 requires: a brief written earlier would name an API that may still change.

### What should be done next
- When wave 1 returns: score with `BASEREF=p2-base`, compare the two 2A cells, merge, run `IRWB-093/scripts/02-validate-merged.sh --gpu`; then write wave 2 (2B Opus, 2C-2 Sol medium, 2D Astra medium + GLM high).

## Step 3: wave 1 restarted, because the base lacked the guide

All three Codex cells stopped within minutes with the same report: the phase 2 guide and its probes were missing from their worktrees. They were right. I tagged `p2-base` (`2b32508`) before the guide writer finished, and committed the guide, probes and briefs afterwards in `3879b3f`; the launcher built every worktree from `p2-base`. The Opus cell's worktree was made the same way.

### What went wrong
- **The cells' final messages** (`IRWB-039/various/kit/p2-*-run1/logs/*.last-message.md`): "IRWB-102 is blocked before implementation. The required IRWB-099 intern guide and its probes are absent from this worktree." IRWB-100-B and IRWB-101 said the same. Each made only a ticket, a diary and (IRWB-100-B, IRWB-102) starting measurements: 384 names, 42,220 lines, baselines no differences, suites green.
- **Cause:** a base tag taken before the documents the briefs reference were committed. Rule from now on: tag a wave's base only after its guide and briefs are committed, and check one worktree for the guide before launching.

### What I did
- Sent the Opus cell (IRWB-100-A) a message: fast-forward to `3879b3f` (only `ttmp/` differs from `p2-base`), and continue from the brief's start if it had stopped.
- Rebased the three Codex branches onto `3879b3f` (their commits only touch their own tickets) and checked the guide is present in each.
- Wrote a continuation note into each item file (`various/prompts/p2-*/IRWB-*.md`, appended to the prompt by the launcher): why the first session stopped, the new base, read your ticket and continue.
- Kept the first run's logs as `various/kit/p2-*-run1/`; relaunched with `scripts/31-relaunch-p2w1.sh` (a copy of 30- with `BASE=3879b3f`), timeout 18,000 s, `run_in_background`.

### What I learned
- The cells' refusal to proceed without the guide is the behaviour the brief asked for ("Read the intern guide first"); a cell that had improvised from the brief alone would have built 2A without probe 05's plant or the nine test statements.

## Step 4: wave 1 scored; 2E and 2C-1 merged; 2A Sol chosen by blind review, with a port from Opus

All four cells finished on the second run and scored clean (`BASEREF=3879b3f`): build, tsc, every suite, baselines no differences, no assertion removed, no oracle file touched. I merged 2E (Terra) and 2C-1 (Astra) and validated with the GPU suites; then, after a blind review of the two 2A cells, merged Sol's and launched a port of three things from Opus's.

### The single-cell lanes
| Cell | Result |
|---|---|
| 2E, IRWB-101 Terra low | `decision` in `framework/passes/decision.ts`, `planPass` deleted, the three schedule passes keep ids and the ensures id; names 384 → 385, lines +23 |
| 2C-1, IRWB-102 Astra medium | `split` lowering parameter, contract `tensor.lower-cuda` v4 with a `split` port; staging refusal recorded in `fusion.ts`; `split-k` v2 leaves fused sums alone (the pinned test changed as the brief named); 28 split-source hashes identical before and after |

Validation after merging both (`various/01-validate-2e-2c1.txt`): every suite passes, 8 GPU files 30/30, baselines no differences, 385 names.

### The two 2A cells
| | IRWB-100-B Sol medium | IRWB-100-A Opus |
|---|---|---|
| nine tests, suites, baselines | pass | pass |
| cost gate (geomean, fused/validated, stepwise/stepped) | 0.996, 1.029 (5 rounds) | 0.984, 1.015 (7 rounds); 1.031, 0.998 (5) |
| names | 383 | 383 |
| lines | +87 | +342 |

Both met every gate, so I asked an independent Opus reviewer to compare them blind (X = Sol, Y = Opus), with probes against both builds (kept in `scripts/review-2a/`). Its findings:
- **Y:** a stepwise publication that throws leaves the candidate's preserved analyses cached (`chain.ts:400`, `open.pop()` before `publish()`); chain steps reject a v6 contract without an `origin` port; the fused cross-IR stage proxy breaks `Object.freeze`; no `refusedBy`, so 2D's loops would silently skip a false preservation claim.
- **X:** `composeCertificate` requires `a.result === b.origin`, which fails whenever an explicit origin is given (2C-2's case); composed evidence nests; its nine tests are weaker (Y's tests run against X's build catch the certificate gap).
- **Size:** X about 155 lines of code, Y about 252; the rest of the difference is comments.

### Decision
Merge X (Sol), tag `p2-2a-sol`, and port from Y: the certificate rule with `Certificate.input` and flat evidence; Y's nine tests adapted, plus a `refusedBy` test; the chain throwing on `pending` with a store, like the runner; optionally the `'eligible'` refusal phase and the module header. One Opus agent (IRWB-104, worktree `p2-a-port-irwb-103` at `p2-2a-sol`, made by me so it starts from the right base).

### Why X
Correctness first: Y's cleanup bug and the missing `refusedBy` both sit on 2D's path, and the `origin`-port rejection would hit any v6 contract on a chain; X's one gap is a small rule that Y already wrote and tested.

## Step 5: the 2A port merged; wave 1 complete; wave 2 briefed

The port (IRWB-104, Opus) moved the certificate rule (`Certificate.input`; `b.input` is `a.result ?? a.input`; a `within` b anchored at `a.origin`; flat evidence) and the Opus cell's nine tests onto the Sol cell's chain, added a `refusedBy` test and an `eligible` refusal test, and made a `pending` chain with a store throw as the runner does. The Opus cell's tests run against the Sol build went from 7 pass, 2 fail to 9 pass; a mutation probe (`IRWB-104/scripts/02-mutations.sh`) breaks the chain five ways and each break fails its test.

### Validation with wave 1 merged (`various/02-validate-wave1.txt`)
| Check | Result |
|---|---|
| build, tsc, site | ok |
| typed / framework / workbench | 263 / 246 (1 todo) / 34, 0 failures |
| tensor CPU / stdlib / labs | 103 / 93 / 73, 0 failures |
| GPU suites | 30 pass, 0 fail |
| baselines | no differences |
| exported names | 384 (p2-base 384) |
| lines framework + Typed + Tix | 42,358 (p2-base 42,220; +138) |

### Wave 2
The stop rule (design §8) needs both numbers lower than at `p2-base` after phase 2. Wave 1 added the phases and the certificate; wave 2 is where the hand compositions and loops go, so every wave 2 brief says it is "a deletion lane as much as an adoption" and lists what to delete.

| Lane | Ticket | Cell | Time |
|---|---|---|---|
| 2B, Typed's backend on the chain | IRWB-105 | Opus (Agent; worktree made by me at the tag) | five hours |
| 2C-2, `optimizeTix` on the chain, `CudaRun.certificate` | IRWB-106 | Codex Sol medium | four hours |
| 2D, Typed's pipelines on the chain, `RunContext.onStep` | IRWB-107-A, -B | Codex Astra medium; Pi GLM 5.3 high | five hours |

- **The briefs name the merged API, not the guide's proposal** (they differ: no `onStep`; `refusedBy`; `Certificate.input`; fused tolerates only `ineligible`).
- **`onStep`** is 2D's one framework addition (decision 2D-2), because no other wave 2 lane edits `chain.ts`.
- **2D's order:** `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's, with the baselines check after each.
- **The base** `p2w2-base` is tagged on the commit that holds these briefs (step 3's lesson), and I check one worktree for the guide and the briefs before launching.

Generator `IRWB-039/scripts/32-write-briefs-p2w2.py`; launcher `33-launch-p2w2.sh`.

## Step 6: wave 2 merged (2B Opus, 2C-2 Sol, 2D Astra); the wave 3 cleanup; phase 2 complete at 377 names and 42,107 lines

All four wave 2 cells finished and scored clean against `p2w2-base`. I merged 2B, 2C-2 and the Astra 2D cell, validated with the GPU suites, then did the guide's wave 3 cleanup myself from a fresh census. Both of the design's measures ended below `p2-base`, so the stop rule passes and phase 3 can start.

### Wave 2
| Lane | Cell | Lines (lane) | Names (lane) | Notes |
|---|---|---:|---:|---|
| 2B | IRWB-105 Opus | −177 (Typed −205) | +2 | `backendTerm`; both lowerings are its two modes; the coalescing plant rejected in both; `StepRejected` from the certificate; `steps.ts` 1,414 → 1,022 lines; `traceBack`, `correspondencePairs` moved into `ir/correspondence.ts` (the +2); cost 1.007× / 1.021× geomean |
| 2C-2 | IRWB-106 Sol medium | −3 | 0 | `optimizeTix` on `runSync`; `TixProgram.certificate`, composed; `CudaRun.certificate`; relations with the rule's bound |
| 2D | IRWB-107-A Astra medium | −53 (src −82) | 0 | the four loops on `pipelineTerm`; `RunContext.onStep`; `typed/strategy.ts` deleted; manager calls on first-steps O2 identical (51, in order); baselines after each loop |
| 2D | IRWB-107-B GLM high (not merged) | −6 (src −33) | 0 | the same design; fewer deletions |

**2D, Astra over GLM:** the same three small behaviour changes in both (an unknown pass name fails before any pass runs; per-step `ms` covers prepare and discharge; `runPasses`'s rejection text is the first line). Astra deletes more, tests the four refusals per entry point in both modes and both drivers, and recorded the manager-call parity.

**A gap 2B reported, for later:** with selection by elimination, `lowerImageValidated`'s certificate reads `holds/declared`, although the spanning check established the end-to-end claim at `sampled`. The chain cannot say that a spanning check discharges a step's claim. This is a framework concept to design (phase 3 or 5), not a 2B bug.

Validation with wave 2 merged (`various/03-validate-wave2.txt`): every suite, GPU 30/30, baselines no differences; 386 names, 42,125 lines.

### Wave 3: the cleanup (coordinator)
The census (`scripts/06-census.mjs`, `various/03-census-report.md`) lists 25 framework symbols with no importer. The types among them are named by exported signatures, which `declaration: true` needs. Of the values: `passSequence` (its callers went with 2C-2 and 2D) and `atLeast` deleted; `strongest`, `weakest`, `metricsAlgorithm`, `undeclaredWrites`, `runApplication`, `executeSteps`, `StrategyCancelled` unexported. One failure on the way: unexporting two of `runApplication`'s overloads gave `TS2383: Overload signatures must all be exported or non-exported`; the implementation signature had to lose its `export` too. Commit `85b4c35`.

### Phase 2 in numbers (`various/04-validate-phase2-final.txt`)
| | p2-base | after wave 1 | after wave 2 | final |
|---|---:|---:|---:|---:|
| exported names | 384 | 384 | 386 | **377** |
| lines framework + Typed + Tix | 42,220 | 42,358 | 42,125 | **42,107** |

Every suite passes (typed 271, framework 246 + 1 todo, workbench 35, tensor 106, stdlib 93, labs 73), the GPU suites 30/30, baselines no differences, the site builds.

### The timing line
The baselines script's informational timing (inline on `attention`) read 0.59 ms at `k-merged` and up to 0.728 ms during phase 2's merges. Interleaved against a `p2-base` build (`scripts/07-inline-timing.mjs`, worktree `.claude/worktrees/p2-base-ref`): 1.084, 1.026, 0.978 over three runs. No runner overhead beyond noise; the rise was machine load.

### What should be done next
- The vault report on phase 2 (report 20).
- Phase 3 (design §7.2: 3B the differential's cases as queries, 3C definitions by content and the memo maps, 3D Tix memos; S2, `analysis-manager.ts` split), with a guide first.

## Step 7: vault report 20; corrections to step 6

An Opus agent wrote the phase 2 vault report (report 20, 19,646 words) from the cells' reports, the probes and the git history; I checked two of its corrections, scanned it, and committed and pushed it to the go-go-parc vault. Its two read-only probes are now `scripts/08-after-probe.mjs` (probes 02 and 05 and the elimination certificate at `p2-done`) and `scripts/09-names-in-trees.mjs` (exported names in the git trees: 384 / 385 / 384 / 384 / 386 / 377).

### Corrections (earlier steps left as written)
- **The final line count is 42,106, not 42,107** (step 6, commit `85b4c35`). I counted before Prettier removed the blank line my deletion left in `builders.ts`; the tree at `p2-done` counts 42,106 (framework 12,389, Typed 24,396, Tix 5,321). Checked with `git show` over the tree.
- **2D's behaviour changes:** only one is shared by both cells (an unknown pass name fails before any pass runs). The merged Astra cell keeps `runPasses`'s 300-character slice (`sccp.ts:243`, checked) and times stepwise steps through publication; the first-line text and prepare-plus-discharge timing are the GLM cell's.
- **Astra's tests:** the four refusals are tested once per entry point; the test in both modes under both drivers is the `onStep` ordering test.

### Still open at `p2-done` (from the report writer)
- `structuredClone` of a fused cross-IR candidate throws `DOMException` (the reviewer's probe P7); no cell reported it.
- `checkLowering` forwards only `fuse`, so the split-forwarding gap IRWB-102 reported remains.
- The stop rule passed only because of the wave 3 cleanup: after wave 2 the names stood at 386.
