---
Title: 'Diary: IRWB-077-A, T10 split-K and parallel reductions'
Ticket: IRWB-077-A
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
Summary: "Chronological record of the T10 Opus cell: reading, design, probes, changes, measurements, commits."
LastUpdated: 2026-11-28T14:20:00-05:00
WhatFor: "Reviewing IRWB-077-A step by step."
WhenToUse: "Reading how the cell reached its results."
---

# Diary: IRWB-077-A

## Step 1: reading, ticket, probe 01, design note

I read the IRWB-074 intern guide in full and the tensor sources the lane touches (`model.ts`, `evaluate.ts`,
`ir.ts`, `passes.ts`, `contract.ts`, `fusion.ts`, `schedule.ts`, `strategy.ts`, `cuda-source.ts`,
`cuda-contraction.ts`, `cuda-contract.ts`, `cuda-runtime.ts`, `index.ts`), T6's bench harness and the baselines
script. Then I created the ticket, ran one probe, and wrote the design note before changing any code.

### Prompt Context

The task (the brief, `various/prompts/r6-t10/claude/IRWB-077-A.md` under IRWB-039), quoted in its central part:

> Your task: T10, split-K and parallel reductions (BACKLOG T10). `split-sum` reassociates a sum explicitly, checked
> under tolerance; since round 5 the tolerance can be the derived bound … A split-K GEMM is a split-sum program
> lowered with one block per partial sum; a warp-parallel tree reduction is a nested split. … Write your `split-k`
> pass (any width, nested splits for tree reductions) in its own module under `src/tensor/` … The question: can the
> lowering choose block- and warp-level parallel reductions from the split structure alone, stay exact against the
> split program, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain? … Behind an
> option or a new strategy entry: today's lowering and its CUDA source stay as they are. Measure: GPU time
> (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions … against today's
> kernels and cuBLAS; whether both relations hold on every corpus program.

### What I did

- `docmgr ticket create-ticket --ticket IRWB-077-A …` created
  `ttmp/2026/11/28/IRWB-077-A--t10-split-k-and-parallel-reductions-on-the-gpu-exact-against-the-split-program/`.
- Probe 01 (`scripts/01-probe-split-rows.mjs 32`) builds softmax with `s`'s sum split by width 32 by hand and prints
  the fused kernel that today's lowering emits.
- Wrote `design-doc/01-design-note-split-k-and-parallel-reductions.md`.

### Why

The brief assumes nested splits for trees. Before designing, I checked whether today's extents can state one, and
what the existing emitter already does with a split row.

### What worked

Probe 01 shows that today's block mode stages the split sum's terms (the chunk partials) with all threads and
folds them in order on thread 0. It is already a two-phase parallel reduction, exact by construction. The row
reductions therefore need only the split itself.

### What didn't work

A nested split cannot be written. Splitting the lane axis needs `min(C, K − C·s)` as a `dim`, and splitting the
chunk axis needs `ceil(K/C)`. Neither is an affine form over shapes, which `ir.ts` (`checkForm(e.dim, shapes)`)
requires. The brief's "nested splits for tree reductions" therefore needs a model change this lane does not own.

### What I learned

- `max` is exact under any association (IEEE `maximum` is a semilattice join with NaN absorbing and −0 < +0), so a
  split max can be an `exact` pass.
- The corpus check cases have extents ≤ 11, so wide splits have one chunk per case. Exactness evidence needs small
  widths too.

### What was tricky

Deciding how the chunk axis appears in the schedule IR. Treating it as a batch dim of phase 1 keeps
`accumulationViolation` unchanged. A fifth dim would need a new legality rule.

### What warrants a second pair of eyes

The claim that treating the chunk as a batch dim is sound. The program's inner sums are independent fresh
accumulators, and the fold is a separate, serial phase that the emitter builds.

### Code review instructions

Read the design note §2 and §3. Run probe 01 after `npm run build`.
