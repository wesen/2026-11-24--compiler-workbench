---
Title: 'Design note: the RV32 backend as checked machine-IR steps'
Ticket: IRWB-071-A
Status: active
Topics:
    - framework
    - research
    - verification
DocType: design
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Before code: a machine IR rv32.mach, four cross transformations (select, coalesce, allocate, encode), one Rideau-Leroy equation validator used for both coalescing and allocation, selection checked by sampling through a trivially correct reference allocation."
LastUpdated: 2026-11-28T10:00:00-05:00
WhatFor: "The plan the lane was built against; the report says what changed."
WhenToUse: "Read before the report or the code in src/typed/backend/{mach,validate,steps}.ts."
---

# Design note: the RV32 backend as checked machine-IR steps

## Question

Can selection, coalescing and register allocation each be a checked transformation on a machine IR, with a
validator that is small and grounded in standard theory, so that a planted backend bug is rejected by the step
that made it and traced to its source statement? And what do the validators cost against the compile?

## Supported input domain

Every `typed.blocks` revision the default backend compiles today (the 50 corpus projects at r0, O2 and `speed`),
under any `BackendOptions` it accepts. The new path must produce the same image, byte for byte, as `compileImage`.
Nothing is specified for inputs the backend already refuses (`BackendError`).

## Design

```
typed.blocks --typed.select-----> rv32.mach (virtual)      ensures: rv32.mach-agrees (sampled, reference allocation)
             --typed.coalesce---> rv32.mach (virtual)      ensures: rv32.assignment-valid (equations; proof for the run)
             --typed.allocate---> rv32.mach (physical)     ensures: rv32.assignment-valid (equations; proof for the run)
             --typed.encode-----> rv32.image               ensures: (end-to-end) rv32.image-agrees, in the checked path
```

1. **`rv32.mach`** (new file `mach.ts`): per function its `MInsn[]` (labels included) plus what later steps need
   (`localReg`, `hints`, `fregs`, `outgoing`, `arrays`, `leaf`, the variant choice; after allocation the frame,
   saved registers, slots and the assignment). Entities `fn:NAME` and `mi:NAME.k` (k = index in the code array;
   labels are not entities, as in `rv32.image`). Each instruction keeps `covers`, so the machine IR is traceable to
   `typed.blocks` by itself, exactly like the image.
2. **Steps are `CrossTransformation`s** run by the one runner. Each `prepare` calls the same code `compileImage`
   calls today (`select`, `coalesceCopies`, `allocate` + `finish`, `relaxBranches` + layout + `encodeOne`), so the
   images are the same by construction and the baselines check it. `compile.ts` is refactored only to expose the
   pieces (finish before relaxation; the encoder over finished functions), with `compileImage` unchanged in output.
   Liveness and ranges reach `select` only through the step's declared `needs`.
3. **Correspondence.** Every output instruction records `origin`, the index of the input instruction it came from
   (an optional `MInsn` field the encoder ignores). Each step's correspondence is built from origins: select from
   `covers`, coalesce and allocate from origin (spill code and the caller-sp address from the instruction it
   serves, frame and exit code from `fn:NAME`, deleted copies and jumps `removed`), encode from origin (a relaxed
   branch maps to its two instructions). Composed, it should be today's `imageCorrespondence` as a relation (same
   source-to-target pairs); relation names differ (`covered-by > allocated-to > ...`), so the comparison is on pairs.

## Validators

**Allocation and coalescing: one translation validator, after Rideau and Leroy (CC 2010).** A backward dataflow
analysis over the *output* code computes, at each point, the set of equations `value = location` that must hold
for the output to compute what the input computes. A value is an input register (virtual, or a physical register
the input names: argument and result registers, `in:ra`, `in:sN` for the caller's ra and callee-saved registers);
a location is an output register or a stack slot. Transfer, per aligned step:

- an instruction `op d, a, b` of the input matched to `op d', a', b'` of the output: remove `d = d'`; fail if any
  remaining equation names `d` or location `d'` (a live value overwritten); add `a = a'`, `b = b'`;
- an input copy with no output instruction (coalesced, or both sides in one register): rename `d` to `a` in every
  equation (the copy rule);
- an output-only move between locations (spill reload, spill store, save, restore): substitute the destination
  location by the source location in every equation;
- a call: fail if an equation's location is caller-saved (or ra) unless it is that register's own result value;
  remove the result equations; add the argument registers;
- the return: require the result registers, `in:ra = ra` and `in:s = s` for every callee-saved register;
- at the entry, only identity equations (`r = r`, `in:r = r`) may remain.

The fixpoint is the standard library's `solve` (backward, `setLattice`); the checks run once over the fixpoint
facts, which is sound because every transfer is monotone. For coalescing, the "output" is the coalesced virtual
code and locations are its registers: the same validator proves the renaming correct and every deleted copy
redundant. The alignment of input and output instructions comes from `origin` tags, but nothing is trusted from
them: each output instruction is interpreted by its own semantics (a main instruction must have the input's op,
immediate, target and callee; spill code must have the shape of a slot move), and the order must be monotone.

Frame structure is checked directly: one `addi sp, sp, -frame` after the entry label, one `+frame` before each
`ret`, nothing else writes sp, spill and save slots lie in `[outgoing + arrays, frame)` and do not overlap,
caller-sp accesses are offset by exactly `frame`, a deleted jump targets the next label, and `jexit` becomes
`ret` only with no frame.

**Selection: sampled, through a trivially correct reference allocation.** Every virtual register gets its own
stack slot (spill everything), `finish` and the encoder build a reference image, and the existing differential
(`casesFrom` and the evaluator, as `rv32.image-agrees`: 40 cases per function, seed 7) compares it with the
program. The reference allocation is itself checked by the equation validator on each run, so a rejection is
selection's (or the encoder's, which the end-to-end check shares).

- *Simplest alternative:* an interpreter for `rv32.mach` on virtual registers. It removes `finish` and the encoder
  from the selection check, but it is a second RV32IMF semantics (f32 rounding, NaN boxing, saturating
  conversions) that must agree with the emulator bit for bit; the reference allocation reuses code that is already
  checked. Chosen: the reference allocation. Its limit: a function with more virtual registers than a 2032-byte
  frame holds cannot be checked this way (corpus max: 368 virtual registers, 1472 bytes, probe 01), and such a
  function is reported as not checked, not accepted.
- *Stronger alternative:* symbolic per-block equivalence (a proof). Left out: it needs a symbolic RV32 semantics
  and a term normaliser; listed under Later.

## Planted bugs (each a mutation of one step's output, through a test-only `plant` parameter)

| Bug | Step that must reject it |
|---|---|
| wrong opcode for one value (`add` → `sub`, a branch inverted) | select (sampled) |
| two interfering registers coalesced | coalesce (equations) |
| a spill reload dropped | allocate (equations) |
| two live values in one register | allocate (equations) |
| a value live across a call in a caller-saved register | allocate (equations) |

Each rejection names the output instruction and its `covers`; the test traces it to a `typed.blocks` statement
with `traceEntity` over the inverted step correspondences (for the rejected step, its pending application's
correspondence).

## Measurement

Per corpus project at O2: `compileImage`; the four steps with their checks pending; and each validator alone,
interleaved, 5 repetitions, median and spread. Decision point: a validator costing more than the step it checks
is reported with a recommendation.

## Left out

- Validating the encoder by an independent decoder (a planted encoding bug is caught only end to end).
- Making `lowerToImage` / `lowerImageChecked` the composition: their results' correspondence is compared
  canonically by tests and callers, and the composed one differs in relation names. The stepwise path is a new
  function beside them.
