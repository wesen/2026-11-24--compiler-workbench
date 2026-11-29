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
