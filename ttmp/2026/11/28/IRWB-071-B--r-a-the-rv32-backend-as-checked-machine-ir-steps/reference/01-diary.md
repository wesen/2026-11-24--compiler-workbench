---
Title: Diary
Ticket: IRWB-071-B
Status: active
Topics:
    - framework
    - research
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:50:47.505879412-05:00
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

Ticket IRWB-071-B, cell Fable, lane R-A: the RV32 backend as checked machine-IR steps. Worktree `.claude/worktrees/r5-ra-fa-irwb-071-b`, branch `r5-ra-fa/irwb-071-b`, base `49603e2`.

## Step 1: reading the brief, the guide and the backend

Read the brief, the intern guide (sections 0, 1, 4, 7 to 10) and the whole backend (`compile.ts`, `select.ts`, `regalloc.ts`, `coalesce.ts`, `variants.ts`, `encode.ts`, `image.ts`, `run.ts`), then the framework pieces the lane needs (`passes/transformation.ts`, `ir/correspondence.ts`, `stdlib/flow/solve.ts`, `stdlib/lattice`, `stdlib/num/binary32.ts`, `ilp32f.ts`).

### Prompt Context

> **Your task: R-A, the RV32 backend as checked machine-IR steps.** Today `compileImage` […] runs instruction selection, register allocation and coalescing inside one function; only the whole image is checked, by `rv32.image-agrees` (sampled, against the evaluator). A bug in allocation shows up as "the program's output differs", far from its cause. **The question:** can each backend step be a checked transformation of its own, on a machine IR, with a validator that is small and grounded in standard theory, so that a planted bug is caught at the step that caused it and traced back to its source statement? A machine IR […]; Selection […] checked; Register allocation […] checked by a translation validator in the style of Rideau and Leroy […]; Coalescing: removed moves were redundant; The composed correspondence from `typed.blocks` through the steps to the image equals today's `imageCorrespondence`. Reach liveness and ranges only through declared `needs`. **Acceptance:** images byte-identical (the baselines); planted bugs […] each rejected by the validator of the step that caused it, with the failing instruction traced to its source statement; the cost of the validators against today's compile time. **Decision point:** if the validators cost more than the step they check, report it and say which ones are worth keeping.

(The full brief is `ttmp/2026/11/27/IRWB-039--…/various/prompts/ra/claude/IRWB-071-B.md`.)

### What I did
- Read the files above. Created the ticket with `docmgr ticket create --ticket IRWB-071-B`, and the three documents (diary, design note, report).

### Why
- The validators have to state what each step may do, so I needed every special case of `finish` (spill reloads through t5/t6 and ft10/ft11, f32 copies with a spilled side, removed moves, dead definitions written to `zero`, accesses at the caller's sp, removed jumps, the dropped exit) before choosing a formulation.

### What worked
- The backend already has the shape the brief asks for: `compileFunction` is `select`, optionally `coalesceCopies`, `allocate`, `finish`, and all four work on `MInsn[]`. Only the layout-and-encode half of `compileImage` and the relaxation inside `finish` are not separable as written.

### What didn't work
- Nothing yet.

### What I learned
- `makeCorrespondence` retains an unmapped id that exists on both sides. Two stages of one machine IR must therefore not share instruction ids, or index 7 of the selected code would silently correspond to index 7 of the physical code.
- `TransformationOptions.pending` gives an unchecked application of the same transformation; useful as the "validators off" arm of the cost measurement.
- An `ensures` check gets `before` and `candidate` but not the step's correspondence. A validator that needs a witness has to find it in the candidate value.
- The baselines use `lowerToImage` with default backend options only. The IRWB-003 options (`chains`, `coalesce`, `homes`) choose a variant per function by an estimate of the finished code, so "selection" depends on a trial allocation.

### What was tricky
- The variant choice: `chooseVariant` compiles a function several times and keeps the cheapest. A stepped pipeline cannot do that inside one step without hiding allocation in selection. Decision: treat the choice as an untrusted decision made by today's code (`compileFunction(...).choice`), then run `select` again with the chosen options, which `select` determines.

### What warrants a second pair of eyes
- Whether treating the variant choice as advice is acceptable. Its result is checked by every step's validator; its cost is one extra selection per function under those options.

### Code review instructions
- Nothing to review yet.

## Step 2: the design note

Wrote `design-doc/01-design-note-checked-machine-ir-steps.md` before changing code, and committed it (`IRWB-071-B: ticket, design note`).

### What I did
- Chose one machine IR for all stages, four cross-IR transformations, and three validators: a machine interpreter against the evaluator for selection (sampled), one equation validator for both coalescing and allocation (Rideau and Leroy), decode-equals for encoding.

### Why
- One validator for coalescing and allocation: both are "the target keeps every source register in some location". With virtual registers as locations it validates coalescing; with physical registers and frame slots it validates allocation and spilling. The brief lists them as two checks; one piece of theory covers both.
- Backward rather than forward: I first sketched a forward analysis (each location's set of held values), because it reports at the use. Its state is every location at every point, which is quadratic when locations are virtual registers. The backward form of the paper keeps only needed equations. To keep the localization I let each equation remember the instruction that first demanded it.
- A machine interpreter rather than running a trivially allocated image: the second checks selection through `finish` and the encoder, the code under test in the later steps.

### What was tricky
- The frame. The equations need the saved registers, `ra` and the result registers at `ret`; the prologue and exit sequence then validate as ordinary slot stores and loads. `sp` itself is checked structurally (written only by the prologue and before the final `ret`), not by equations.
- Calls need the registers they define. `MInsn` records a call's `uses` but not its results, so the plan adds `defs` in `select` (metadata only, not in the image).

### What warrants a second pair of eyes
- The assumptions the equation validator states about callees and frame arrays (header of `equations.ts`).

## Step 3: splitting `finish` and `compileImage`, the machine IR, the validators, the steps

### What I did
- `compile.ts`: `finish` is now `finishAllocated` (the physical code before relaxation, with `origin`) followed by `relaxBranches`; `compileImage`'s second half is `assembleImage(head, perFn, covered, encode)`. `compileFunction` and `sigOf` are exported.
- `select.ts`: a call records `defs`. `encode.ts`: `MInsn.defs`. `coalesce.ts`: `coalesceCopies` also returns `origin`.
- New: `mach.ts` (the IR and its adapter), `equations.ts` (the validator), `mach-interp.ts` (the interpreter), `steps.ts` (step functions, validators as `CheckResult` functions, the four transformations, `lowerImageStepped`, `StepRejected`).
- Probe `scripts/01-stepped-identity.mjs`: step functions called directly over the corpus under r0, O2 and speed; compares the stepped image with `compileImage`'s and runs the equation and decode validators.

### Why
- `origin` is one line at the top of `finish`'s loop (`starts.push(out.length)`) and a parallel array through the jump-removal loop. I considered having the validator match instructions itself; a removed move followed by another move makes greedy matching ambiguous, and backtracking would be more code than the witness.

### What didn't work
- First run of the probe: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/ttmp/tools/node-vendor.mjs'`. The ticket directory is six levels below the root, not five. Fixed the relative imports.

### What was tricky
- Where a removed instruction sits among glue. For `v1 <- v2` with both spilled, `finish` emits `flw ft10, slot(v2); fsw ft10, slot(v1)` and no move. The validator places the source-only move after the loads and before the trailing slot stores. Any placement is sound (each sub-step is a valid simulation step); this one is the placement that accepts `finish`'s patterns.
- A removed move after a branch and before a label has no block of its own in the target. The dataflow therefore runs over the merged step list (labels, mains, glue, removed instructions), with blocks from `machineBlocks` on a control skeleton, not over the target's own blocks.
