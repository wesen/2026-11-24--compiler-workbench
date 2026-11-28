---
Title: Diary
Ticket: IRWB-077-B
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:02:28.172126344-05:00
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

## Step 1 — Read the task and commit the design

The guide describes the two-phase contraction and the warp mapping. The checked-in model already supports per-extent widths. I narrowed tree recognition to a balanced expression built from existing sums and additions.

### Prompt Context

> **The question:** can the lowering choose block- and warp-level parallel reductions from the split structure alone, stay **exact against the split program**, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain?
> - Lower split programs (through the schedule IR, `src/tensor/schedule.ts`, `strategy.ts`, `cuda-source.ts`, `cuda-contraction.ts`) to split-K and warp-shuffle or shared-memory tree reductions.
> - The lowering is checked **exact** against the split program (the existing `tensor.cuda-meaning`); the split is checked against the origin under the derived bound.
> - Behind an option or a new strategy entry: today's lowering and its CUDA source stay as they are.
>
> **Measure:** GPU time (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions (softmax, layernorm where present) against today's kernels and cuBLAS; whether both relations hold on every corpus program.

### What I did
Read IRWB-074, parsed the current model/evaluator and schedule entry points, created this ticket with docmgr and ran `npm ci` and `ssh -o BatchMode=yes -o ConnectTimeout=5 manuel@bling true`.

### Why
The design needed to respect the scope boundary while accommodating dynamic and ragged reduction lengths.

### What worked
Node v24.18.0, dependency installation, docmgr ticket creation with the fixed date path, and SSH succeeded.

### What didn't work
`ls -d node_modules` initially printed `ls: cannot access 'node_modules': No such file or directory`. Running `npm ci` installed the locked dependencies.

### What I learned
A tail extent binds one enclosing block index. The strided leaf bound avoids a multi-binder tail.

### What was tricky
The contraction's epilogue must run after the fold, never on each partial.

### What warrants a second pair of eyes
Compare the tree order in the note against the emitter and include cases with fewer than 32 terms.

### Code review instructions
Start with the design note and guide section 7, accounting for the already-landed width change.
