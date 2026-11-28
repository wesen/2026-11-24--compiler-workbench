---
Title: 'Diary: IRWB-071-A, the RV32 backend as checked machine-IR steps (Opus cell)'
Ticket: IRWB-071-A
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
Summary: "Chronological diary of the R-A research lane, Opus cell."
LastUpdated: 2026-11-28T10:00:00-05:00
WhatFor: "What was done, why, what failed, and how to review it."
WhenToUse: "Reviewing the lane's commits or re-running its measurements."
---

# Diary: IRWB-071-A

## Step 1: read the brief and the guide, probe the corpus, write the design note

I read the brief (`IRWB-039…/various/prompts/ra/claude/IRWB-071-A.md`), the intern guide's sections 0, 1, 4, 7–9,
and the backend (`compile.ts`, `select.ts`, `regalloc.ts`, `coalesce.ts`, `encode.ts`, `image.ts`, `run.ts`,
`variants.ts`), the runner (`framework/passes/transformation.ts`), the correspondence functions and the standard
library's solver and liveness. Then I created the ticket with docmgr, wrote probe 01 and the design note.

### Prompt Context

The task, quoted once: "R-A, the RV32 backend as checked machine-IR steps. Today `compileImage` … runs instruction
selection, register allocation and coalescing inside one function; only the whole image is checked, by
`rv32.image-agrees` … **The question:** can each backend step be a checked transformation of its own, on a machine
IR, with a validator that is small and grounded in standard theory, so that a planted bug is caught at the step
that caused it and traced back to its source statement? – A machine IR (virtual registers before allocation,
physical after), with its adapter and correspondence. – Selection: `typed.blocks` to machine code on virtual
registers, checked … – Register allocation: virtual to physical registers, checked by a translation validator in
the style of Rideau and Leroy (CompCert) … – Coalescing: removed moves were redundant. – The composed
correspondence from `typed.blocks` through the steps to the image equals today's `imageCorrespondence`. Reach
liveness and ranges only through declared `needs` … **Acceptance:** images byte-identical (the baselines); planted
bugs … each rejected by the validator of the step that caused it, with the failing instruction traced to its
source statement; the cost of the validators against today's compile time. **Decision point:** if the validators
cost more than the step they check, report it and say which ones are worth keeping." Plus the standing acceptance:
baselines `no differences`, the typed/framework/workbench/stdlib/tensor (non-GPU) suites, `npm run check`.

### What I did

- `npm run build`; `node ttmp/2026/11/28/IRWB-071-A--…/scripts/01-corpus-shape.mjs` (probe 01): 270 functions over
  the corpus at r0 and O2; the most virtual registers in one function is 368 (`sha-chacha/O2/chacha20Block`), so a
  spill-everything frame (4 bytes per register) fits the 2032-byte limit everywhere in the corpus; `lowerToImage`
  takes 1–553 ms per project at O2 (chess-search 552 ms, one run, unwarmed).
- Wrote `design/01-design-note.md`.

### Why

The design note fixes the four decisions before code: the IR's entities, how the steps reuse today's code so the
images cannot change, one equation validator for both coalescing and allocation, and selection checked through a
reference allocation instead of a second RV32 semantics.

### What worked

The backend already separates the steps internally (`compileFunction`'s `once`), and `MInsn.covers` already ties
every machine instruction to `typed.blocks`, so the machine IR needs no new provenance for the select step.

### What didn't work

Nothing yet.

### What I learned

- Virtual code names physical registers itself: argument and result registers around calls, and a record
  result's leaves, which later instructions read directly (`leaf` in `select.ts`). The equation validator must
  treat a physical register in the input as a value that lives in that location.
- `composeCorrespondence` names composed relations `a > b`, so the composed correspondence cannot be canonically
  equal to `imageCorrespondence`; the brief's "equals" has to be read as the same relation (pairs).
- `prepareCross` completes the producer's entries with `makeCorrespondence`, which marks any unmentioned id
  present on both sides `retained`. Positional instruction ids (`mi:f.3`) coincide between stages, so every step
  must give an explicit entry for every input instruction.

### What was tricky

`finish` interleaves three things the validator must tell apart: the rewritten instruction, spill code around it,
and frame/exit code; and it deletes copies and jumps. An `origin` tag on each output instruction gives the
alignment, and the validator checks the shape of each instruction instead of trusting the tag.

### What warrants a second pair of eyes

The decision to check selection through a spill-everything reference allocation: it shares `finish` and the
encoder with the real path (both are checked separately), and it is sampled, not a proof.

### Code review instructions

Read `design/01-design-note.md`. Re-run probe 01 from the worktree root after `npm run build`.
