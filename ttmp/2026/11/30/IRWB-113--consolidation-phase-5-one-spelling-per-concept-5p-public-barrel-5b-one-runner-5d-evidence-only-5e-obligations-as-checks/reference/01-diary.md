---
Title: Diary
Ticket: IRWB-113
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
LastUpdated: 2026-11-30T16:23:19.464801246-05:00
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

## Step 1: the target dropped, the design revised, the phase 5 ticket; a guide before the briefs

Phase 3 ended with both measures slightly up (IRWB-108 step 4), so the stop rule applied. The user confirmed phase 4 is done and said the 269 target was arbitrary; I recommended dropping the exported-name count as the measure (it can be lowered by unexporting public vocabulary types, and 153 of 378 names are framework-internal wiring) and replacing it with a public barrel and an inventory of duplicate paths, making phase 5 the unification of the three concepts that still have two spellings, and stopping consolidation after it for round 7's clients. The user agreed.

### Prompt Context
> "phase 4 is mostly done, right? phase 5 is about reducing the exports. What do you thinik? the 269 was whatever, just an arbitrary target from a while ago. What wouldl you do ?"

> "ok, update design doc, and implement"

### What I did
- **Design section 14** (IRWB-079, commit `c6fa016`): where the round stands (phases 2–4 as run, with numbers); the measure revised (the public barrel `src/framework/index.ts` with an import test, and duplicate paths: two runners, two result shapes, two ways to state an obligation); phase 5 revised to lanes 5P (barrel), 5B (one runner), 5D (evidence only), 5E (obligations as `Check`s, the five paired v6 contracts, moved from phase 3); after phase 5, stop consolidating and build T7, T12, B2, which pull in the deferred work.
- **IRWB-113** with the guide document and this diary.
- **The guide writer** (Opus) launched against `c6fa016`: the barrel inventory (every framework name each domain imports and from where), the duplicate-path inventory (every spelling, its callers, what each does that the other does not, baseline exposure), the four lanes with files, waves and findings.

### Why
- **The guide first,** as in phases 1–3; each guide changed the scope of several lanes.
- **DeepSeek for specified moves** in the brief's cell matrix: it finished phase 3's 3C-2 in 26 minutes, while GLM timed out on its provider.
