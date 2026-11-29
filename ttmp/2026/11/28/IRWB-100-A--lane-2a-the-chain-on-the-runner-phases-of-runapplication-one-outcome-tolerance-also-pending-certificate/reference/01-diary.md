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

## Step 2: the nine statements as todo tests

`tests/framework/c2-chain.test.mjs` states the guide's items 1-9 (section 4.5) against the API of the design
note, each marked `todo: 'IRWB-100-A: the chain is not on the runner yet'`. Committed before any source change.

### What I did
Wrote the nine tests; fixtures reused from `c1-evidence` (the toy `cse` on the expression lab),
`outcome-consumers` (lvn lying about `loops` on value-numbering) and probe 05 (the planted coalescing bug on
bytecode-vm and sha-chacha).

### Why
The brief asks for the tests first, failing for the stated reason.

### What worked
`node --test --test-reporter=tap tests/framework/c2-chain.test.mjs`: 9 todo, 0 pass, 0 fail. The reasons, item by
item: 1 `stepwise: preserves:typed.cfg` (no preservation part); 2 no evidence parts (the meaning contract did not
run: `also` is unknown); 3 `bytecode-vm stepwise` accepted where rejected is expected (probe 05); 4 not
undecided (no `pending`); 5 `Pass c2.cse must declare its relation: 'exact' or 'tolerance'`; 6 the contract could
not bind `origin` without `inputs`; 7 the Evidence answer is read as a `CheckResult` without `ok` (rejected); 8
and 9 the chain's outcome has no `result`.

### What didn't work
My first fixture read `p.source.meta.inputs`; `Program.source` is the text. `Program.inputs` is what
`applyWithOutcome` passes to `optimizationContract`; fixed before committing.

### What I learned
Item 6 is a real observable: the meaning contract's port `origin` is bound only through the `inputs` bag today.

### What was tricky
Item 3 needs both projects' plants to strike; the test asserts at least one does, as probe 05 found three.

### What warrants a second pair of eyes
Item 9 compares `result.obligations` with `deepEqual`, including the contract's recorded checks; fresh managers
number invocations alike, so the records should be equal.

### Code review instructions
`node --test tests/framework/c2-chain.test.mjs` (9 todo at this commit).
