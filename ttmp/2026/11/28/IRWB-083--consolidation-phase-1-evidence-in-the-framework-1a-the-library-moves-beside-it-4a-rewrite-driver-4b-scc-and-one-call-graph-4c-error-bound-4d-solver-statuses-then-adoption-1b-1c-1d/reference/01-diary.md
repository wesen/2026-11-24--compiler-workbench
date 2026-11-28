---
Title: Diary
Ticket: IRWB-083
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T17:53:48.505199192-05:00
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

## Step 1: the phase 1 ticket; an intern guide before the briefs

After phase 0 the user approved going on: "go ahead  as you suggest". What I had suggested: take the design's D1–D9 recommendations as the working defaults and start phase 1, where the merged prototype becomes the framework's evidence types and then Typed, Tix and the consumers adopt them. The standing per-milestone instruction applies too: a docmgr ticket, an intern guide uploaded to reMarkable, implementation by subagents that each keep a diary, commits at intervals, and a vault report at the end.

### Prompt Context
> "go ahead  as you suggest"

The earlier standing request this round follows:

> "docmgr ticket + Create a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable. Then implement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill) (each subagent needs to keep their own diary)"

### What I did
- **The ticket:** created IRWB-083 with an intern guide document and this diary.
- **The guide:** an Opus agent is writing it before any brief, as in round 6, where the guide's seven findings changed three lanes' scope. Its brief asks it to:
  - verify every claim against the code;
  - give each lane its own file set, and say where file sets would collide;
  - report every finding that should change a lane.
- **The plan, in three waves** (design §7.2):
  - **Wave 1:** 1A, evidence in the framework (Opus, the spike's winner). Beside it, the library lanes that the design marks as runnable alongside any phase:
    - 4A′, a rewrite driver in `stdlib/term` (J1 already did the normal forms);
    - 4B, SCC and one call graph;
    - 4C, the error bound with a format parameter (D4);
    - 4D, solver statuses.
  - **Wave 2:** 1B, Typed adopts; 1C, Tix adopts (with D5); 3A, the runtime additions and renames (D8).
  - **Wave 3:** 1D, the consumers.

### Why
- **No 3A in wave 1:** the design's phase diagram puts phase 3 after phase 1, although 3A's own row says it depends only on phase 0. I'm following the diagram, because 3A renames types that 1A's runner code touches.
- **One cell for 1A:** the design gives 1A to the spike's winner; the prototype it builds on is merged, so a second architecture would have nothing to build from. The library lanes get two cheap cells each (GLM 5.3 high and DeepSeek Flash xhigh, chosen by review, as in v7 phase 2), except 4D, which is small enough for one Terra low cell.

## Step 2: the guide and its 17 findings; wave 1 briefs; 4D deferred

The Opus guide agent wrote the intern guide: 9,057 words with code, tables and mermaid, about 7,900 of prose. It verified its claims against the code with two probes, `scripts/01-call-graphs.mjs` (5,940 function graphs, 0 differences between the four set-valued walks) and `02-split-k-after-contract.mjs`. It reported 17 findings, two of them blocking. I applied them as follows.

### Decisions, by finding
- **Barrel collision (1, blocking):** all four library lanes would edit `src/stdlib/index.ts`. I adopted the guide's merge rule: each lane edits its own directory's block, new tests import module paths directly, and I resolve the barrel at merge. The rule is in every brief's diary paragraph.
- **1A's scope (2–6):**
  - It gains `contracts/types.ts` (`CheckResult`) and `define-pass.ts` (`publishAccepted`).
  - `runTransformation` keeps throwing, because `strategy/chain.ts` catches `PassError('illegal')`. The `Outcome` comes from a new generator, with the drivers going through `orThrow`.
  - Nothing in `check/` is renamed, and `check/` stays out of the `contracts/` and `strategy/` barrels.
  - 1A must test correction 2's `fails` row and report any change to property-fact ids.
- **4A′ and `split-k` after `contract` (7, blocking):** `split-k`'s private signature lacks `:fused`, so it splits fused sums and drops their mark (matmul 1→0, mlp 2→0, attention 2→0). The shared signature would stop matching them. 4A′ keeps today's behaviour with a pinned test and a separate matching signature. The semantic choice goes to 2C (BACKLOG F49).
- **4A′'s remaining scope (8):** the driver, exporting `exprSig`, and exporting `poly.ts` from the barrel. J1 already did the normal forms.
- **4B (9, 10):** five walks, not four, including inline's call-site counter. The call graph needs a store variant with function ids mapped to names, for the two tools. The proof compares callee sets **and** call-site counts.
- **4C (11):** the format gains `round`; the 2^-26 widening of `U` stays in the binary32 format value. D4 counts as accepted ("go ahead as you suggest").
- **4D (12): deferred.** The guide showed its premise is weak: SCCP's budget is `Infinity` (`sccp.ts:152`), so `exhausted` never occurs there, and no test exercises `noFixpoint`. The lane would change one throw that nothing measures, across six files. Recorded in BACKLOG F51.
- **Later waves (13–16):** 1D's string-match sites are spread across 1B's, 1C's and 2A's files and two tools; 1C's pinned test is `tolerance.test.mjs:132-142`, not `passes.test.mjs`; 1B starts after 4B, and 1C after 4A′. 3A's one-evaluation-in-flight already exists (`runtime.ts:595-615`), and renaming `Compiler` touches `analysis-manager.ts:3`. These go into the wave 2 briefs.

### What I did
- **Briefs:** `IRWB-039/scripts/21-write-briefs-c1.py`, with the cells:

  | Lane | Ticket | Cells |
  |---|---|---|
  | 1A | IRWB-084 | Opus |
  | 4A′ | IRWB-085-A/B | GLM 5.3 high, DeepSeek Flash xhigh |
  | 4B | IRWB-086-A/B | GLM 5.3 high, DeepSeek Flash xhigh |
  | 4C | IRWB-087-A/B | GLM 5.3 high, DeepSeek Flash xhigh |

- **Launcher:** `22-launch-c1.sh`, `BASE=c1-base`, Pi and Codex.
