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
