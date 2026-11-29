---
Title: Diary
Ticket: IRWB-100-A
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
LastUpdated: 2026-11-29T15:26:35.292640321-05:00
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

## Step 1: read the brief and the guide, profile the fused cost, write the design note

I read the brief, the phase 2 guide (sections 1-4, 9, 10, 11) and the IRWB-079 design (4.4-4.6, 13.1), then the
code the lane owns. Before designing (f) I profiled the fused chain on chess-search, because the brief asks for
that first and the answer decides what laziness has to cover.

### Prompt Context

**User prompt (verbatim):** the brief at
`ttmp/2026/11/27/IRWB-039--.../various/prompts/p2-a/claude/IRWB-100-A.md` (lane 2A: "Make [the chain] a loop over
the real runner's phases, as guide section 4.2 (a)-(h) proposes", decisions 2A-1..2A-5, the deletions of finding
23, nine `todo` tests first, the cost gate, the name count at or below 384, the baselines, the suites).

**Assistant interpretation:** split `runApplication` into prepare / discharge / publish, rebuild `runChain` on
them, make fused mode lazy enough to pass a 1.05 geometric-mean gate, delete the chain's copies.

**Inferred user intent:** one runner, so lanes 2B, 2C-2 and 2D inherit preserves, added obligations, a tolerance
they choose and an "owe all" mode.

### What I did
- `git merge-base --is-ancestor p2-base HEAD`: OK. The guide was missing at p2-base; the coordinator's message
  pointed to 3879b3f (ttmp only), and I fast-forwarded to it (`git diff --stat 2b32508 HEAD -- src tests`: empty).
- Created the ticket with docmgr under `ttmp/2026/11/28/`, copied probe 01 to `scripts/01-mode-cost.mjs`.
- Wrote `scripts/02-profile-pair.mjs` (one pairing under `--cpu-prof`), `03-prof-summary.mjs` (self and
  inclusive time from a `.cpuprofile`), `04-stage-costs.mjs` (per-stage representation costs).
- Starting numbers: 384 exported names (`node --test tests/framework/c0-laws.test.mjs`), 42,220 lines.

### Why
The gate is the riskiest acceptance item; I wanted to know what to make lazy before writing the split.

### What worked
`04-stage-costs.mjs chess-search 5` (medians, ms): select raw 106, allocate raw 101, encode raw 70; artifacts:
selected 410, physical 388, image 630; correspondence completion: selected 543, physical 281, image 282; the
end-to-end cover correspondence 571. The profile (`03`) agrees: `createIRArtifact` 4462 vs 4022 ms inclusive,
`makeCorrespondence` 3092 vs 1381, `covered` 1541 inside `contractSteps`.

### What didn't work
Nothing failed. The first `cpu-prof` runs are noisy (2.7-3.7 s for the same configuration in three runs), so the
gate will need the interleaved rounds the brief asks for.

### What I learned
Making a stage an artifact costs four times the stage function itself. The fused excess is ~1.9 s on
chess-search: two intermediate artifacts (0.8 s) and three completed correspondences (1.1 s). The 3.75 s phase 0
attributed to the end-to-end check is mostly `covered` (the cover correspondence, 0.57 s, equal on both sides)
plus the contract itself; it is not the excess.

### What was tricky
`covered` reads `chain[0].sourceEntities` and `chain[last].targetEntities`; a plain lazy getter on the whole
correspondence would complete two of the three correspondences anyway. The lazy correspondence must give the
entity lists without completing the entries.

### What warrants a second pair of eyes
The stand-in artifact (design note 5): checks see the producer's plain value, not the canonical frozen copy,
exactly as `lowerImageValidated`'s checks do.

### Code review instructions
Read `design-doc/01-design-note-the-chain-on-the-runner-s-phases.md`; rerun
`node --expose-gc scripts/04-stage-costs.mjs chess-search 5`.
