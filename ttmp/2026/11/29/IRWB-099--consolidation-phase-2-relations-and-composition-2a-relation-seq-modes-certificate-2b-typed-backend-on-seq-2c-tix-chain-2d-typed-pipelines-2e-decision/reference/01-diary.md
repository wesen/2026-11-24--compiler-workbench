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
