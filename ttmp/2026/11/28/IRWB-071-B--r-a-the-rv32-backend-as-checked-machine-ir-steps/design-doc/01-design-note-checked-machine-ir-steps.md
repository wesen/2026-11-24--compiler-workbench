---
Title: 'Design note: checked machine-IR steps'
Ticket: IRWB-071-B
Status: active
Topics:
    - framework
    - research
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Design of rv32.mach, the four checked backend steps, and their validators: a sampled machine interpreter for selection, one Rideau-Leroy equation validator for coalescing and allocation, and decode-equals for encoding."
LastUpdated: 2026-11-28T09:50:48.477368132-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: checked machine-IR steps

Written before the code (2026-11-28). Sections marked *as built* were corrected afterwards; the report lists the differences.

## Question and supported input

Can each backend step be a checked transformation on a machine IR, so that a planted bug is rejected by the step that made it and traced to its source statement?

Supported input: every `typed.blocks` revision the present backend compiles (the corpus under r0, O2 and `speed`, with the default backend options and with the IRWB-003 options `chains`, `coalesce`, `homes`). The stepped pipeline produces the image `compileImage` produces, byte for byte. Nothing is specified for inputs the present backend refuses.

## What is built

A new pipeline next to the existing one. `compileImage`, `lowerToImage`, `lowerImageChecked` and `imageCorrespondence` keep their signatures and behaviour.

```
typed.blocks --rv32.select--> rv32.mach (selected) --rv32.coalesce*--> rv32.mach (coalesced)
             --rv32.allocate--> rv32.mach (physical) --rv32.encode--> rv32.image
* only when a function's variant chose coalescing (IRWB-003 options)
```

1. **`rv32.mach`** (`mach.ts`): one IR for all stages. Its value is finite JSON: per function the `MInsn[]` and what later steps read (`fregs`, `hints`, `localReg`, `outgoing`, `arrays`, the signature; after allocation `frame`, `saved`, `spills`, `regs`, `leaf`, and `origin`). Entities are `fn:NAME` and one per code item, `STAGE:NAME#INDEX` with stage `sel`, `coa` or `phy`, so the stages' ids are disjoint and `makeCorrespondence` never retains an instruction by accident.
2. **Four cross-IR transformations** (`steps.ts`) on the framework's runner (`transformation({ from, to })`, `applyTransformation`), each with its correspondence entries and its `ensures`. Liveness and ranges reach selection only as declared `needs`.
3. **`lowerImageStepped`**: applies the steps in order and composes their correspondences.

The step functions are today's (`select`, `coalesceCopies`, `allocate`, `finish`, `encodeOne`); the steps only call them one at a time. Two small changes to shared code, neither visible in an image:
- `finish` is split into the allocation part and `relaxBranches`; the first also returns `origin`, the index of the virtual item each physical item came from (-1 for the exit sequence). `finish` itself returns what it returned.
- `select` records on a call the registers it defines (`defs`), next to the `uses` it already records.
- `compileImage`'s layout-and-encode half becomes a function both pipelines call, so byte identity is by construction and by test.

## The validators

| Step | Validator | Theory | Assurance |
|---|---|---|---|
| select | `rv32.mach-agrees`: the selected code, run by an interpreter of the machine IR, agrees with the evaluator on the cases of `rv32.image-agrees` | differential testing against an executable semantics | sampled |
| coalesce | the equation validator, locations = virtual registers | Rideau and Leroy (CC 2010) | proof for this function |
| allocate | the equation validator, locations = physical registers and frame slots, with the calling convention as boundary | Rideau and Leroy | proof for this function |
| encode | every word, disassembled by the reused disassembler, reads as its instruction; a far branch is the inverted branch over a jump | decode(encode(x)) = x | exhaustive over the image |

### The machine interpreter (`mach-interp.ts`)

A machine IR needs a meaning before "selection is correct" can be stated. The interpreter gives one to `MInsn` code at any stage: a register file indexed by register number (virtual ones included), little-endian memory, RV32IM and the RV32F operations selection emits (through `stdlib/num/binary32`), calls between the functions of the value. A virtual function has an implicit frame of `4·outgoing + arrays` bytes rounded to 16 and returns at `jexit`; a physical one runs its own prologue and `ret`. After a call the caller-saved registers other than the call's `defs` are poisoned, and reading poison is a fault, so selected code that reads a clobbered register does not agree.

Simplest alternative: check selection only through the final image (today's `rv32.image-agrees`). It cannot tell a selection bug from an allocation bug, which is the question. Second alternative: allocate trivially (every virtual register spilled), encode and run the vendored emulator. It needs no interpreter but checks selection through the code under test (`finish`, the encoder). Third: symbolic evaluation of each statement's tile against its value tree, which would be a proof; it needs a term language for RV32 with the division-by-magic and float-rounding identities and is listed under Later.

### The equation validator (`equations.ts`)

One validator for "the target code computes what the source code computes, with every source register kept in some target location". Source code S and target code T are `MInsn[]`; a witness `origin` names, for each target item, the source item it realizes. The validator trusts neither the witness nor any flag (`mv`, `spill`) on the target: it reads opcodes and operands.

*Skeleton.* Groups follow the source order. A source label has the same label in the target. A source branch has the same branch to the same label; a source jump has the same jump, or its target label follows with only labels between; a source return (`jexit`) has `j exit`, `ret`, or the exit label following. Every other target item in a group is either the one main instruction (same opcode, immediate, rounding mode, callee) or glue: a load from or store to a private frame slot (an `sp`-relative word in `[4·outgoing + arrays, frame)`), or `addi r, sp, frame` (the caller's sp). `sp` is written only by the prologue (`addi sp, sp, -frame` after `entry`) and before the final `ret`. With the skeleton the two control-flow graphs agree, so one dataflow over the target's blocks covers both.

*Equations.* An equation `(v, l)` says source register `v` and target location `l` (a register or a private slot) hold the same value. Backwards over the target's blocks, to the least fixpoint, on the set lattice with union as join (`stdlib/flow/solve`, `stdlib/lattice`):

- main instruction, source `rd ← op(rs1, rs2)`, target `rd' ← op(rs1', rs2')`: drop `(rd, rd')`; a remaining equation on `rd` or on `rd'` is an error (**a live value is overwritten**, or the new value is needed elsewhere); add `(rs1, rs1')`, `(rs2, rs2')`;
- moves (source `v1 ← v2`, target `l1 ← l2`, either possibly absent: a removed copy, a reload, a spill store): substitute `v2` for `v1` in the names and `l2` for `l1` in the locations. This is exact: `(n, l)` holds after iff the substituted equation holds before;
- call: an equation on a caller-saved physical location is an error unless it is `(r, r)` for a register the call defines; add `(u, u)` for the argument registers;
- `ret`: the boundary `{(r, r)}` for the callee-saved registers, `ra` and the function's result registers;
- at the entry only `(p, p)` for physical `p` may remain (both machines start in one state); anything else is an error (**a value is read that was never put there**, for example a dropped reload).

Each equation remembers the target instruction that first demanded it, so an error names two instructions: the one that overwrites and the one whose operand is lost. Their entities trace to source statements through the step's correspondence.

Simplest alternative: re-run liveness on the allocated code and check interference (what the allocator itself does). It repeats the allocator's reasoning, so it shares its mistakes (`fixed`, `pins`, `clashes` are three special cases of one fact the equations state once), and it says nothing about spill code. A forward formulation (each location's set of held values) localizes at the use but its state is all locations at every point; with virtual registers as locations (coalescing) that is quadratic. The backward form holds only equations that are needed.

Assumptions, stated in the validator's header: a callee reads only its argument registers and memory, preserves the callee-saved registers and its caller's frame above the outgoing words; the program addresses a frame array only inside the array area (the same assumption the image check makes).

### Encoding (`steps.ts`)

For each physical item, in layout order: the word at its address disassembles (`decode`, the reused ds-js-os disassembler) to the text of the instruction printed from its fields; a conditional branch may instead be its inverse to `pc + 8` followed by `jal zero, target`. Simplest alternative: none smaller that is independent of the encoder.

## Correspondence

select: a covered `typed.blocks` entity to the selected items whose `covers` list it; `fn` to `fn`. coalesce: item to renamed item, or removed. allocate: item `i` to the items with `origin = i`; `fn` to itself and to the frame items that cover it. encode: item to its word or words. The composition has the same pairs, the same removed source entities and the same inserted target entities as `imageCorrespondence`; the test compares them as sets (the composed relation names are concatenations, the pairs are what a trace reads).

## Planted bugs

Each planted through a hook that replaces one step function, run through the runner: a wrong selection (`sub` selected as `add`); an interfering copy coalesced; two live values in one register; a dropped spill reload; a caller-saved register across a call; a callee-saved register not restored; a wrong encoding. The table records the step that rejects, the instructions named, the traced statement, and whether `rv32.image-agrees` alone catches it.

## Cost

Per step and per validator, on the corpus after O2, interleaved with `compileImage`, medians with spread; the cost of making the artifacts (canonical hashing, entity lists, correspondences) is reported apart from the validators, because it is a property of the framework's publication, not of the checks.

## Left out

See Later in the report: symbolic selection validation; the end-to-end `rv32.image-agrees` inside the stepped pipeline (the existing `lowerImageChecked` still runs it); making the stepped pipeline the default.

## As built: what differs from the note above

1. **The dataflow runs over merged steps, not the target's blocks.** A copy removed after a branch and before a label has no block in the target. The validator builds one list of steps (label, main, glue, removed instruction) and takes its blocks from `machineBlocks` on that list's control skeleton.
2. **`ra`.** As a location of physical code a call destroys it; as a name of the source it survives calls (virtual code has no return address of its own), and in a virtual target it survives as a location too. The note's call rule did not make the distinction; the corpus's first run did (diary step 4).
3. **Register classes.** The allocation check also verifies that every register field holds a register of the class its instruction reads. Without it a class error made by allocation would surface in the encoder (`[internal] … is not an f register`), one step late.
4. **Selection is located by a second run, to a statement.** `rv32.mach-agrees` knows a function and a case. On a rejection, `locateSelection` runs the first disagreeing case again on both sides, statement by statement, and blames the first statement after which the locals or the control flow differ. Allocation and encoding problems name single instructions; selection problems name a statement and list its instructions.
5. **Each equation remembers its first demand** (the instruction and the equation as first stated), because an equation that reaches the entry has been rewritten by every move on the way and is unreadable alone.
6. **The composed correspondence is computed on first use.** Composition cost more than the three steps' own work (probe 8), and a caller that wants the image does not need it.
7. **The end-to-end check is a fifth application, not an `ensures` of the encoding step.** A contract among a step's `ensures` is verified with that step's correspondence, which for encoding runs from machine code to the image; `rv32.image-agrees` needs the one from the program. `rv32.end-to-end` is a transformation from the revision to the finished image whose `prepare` makes nothing (`lowerImageStepped(…, { endToEnd: true })`).
8. **The same checks without the stages: `lowerImageValidated`.** The first cost numbers showed that publishing each stage, not validating it, is what the stepped pipeline costs. `rv32.lower-validated` is one transformation whose `prepare` runs the step functions in memory and whose `ensures` are the equation and decode validators on the stages it kept, then `rv32.image-agrees`. Selection is found by elimination: an image whose allocation is proved and whose encoding is checked, and which still disagrees with the evaluator, was selected wrongly; the machine interpreter then locates the statement. Simplest alternative: add the validators to today's `typed.lower-rv32` as application obligations. It falls short twice: they would run after `rv32.image-agrees`, which would reject first and name no step, and `compileImage` keeps no stages to validate.
9. **Carried facts.** The equation check also rejects a step that changes a function's id, areas, register count, f-register set or signature, or the value's program, source or options; the decode check does the same for the image's header and signatures.
10. **The `ret` boundary names only registers some instruction writes.** `(r, r)` for a register neither code writes holds everywhere; leaving it out shortens every equation set.
11. **Evidence.** The equation check records `method: 'exact'`, the framework's word for a checker that decides (`assuranceOf` gives `checked-exact`), with a field saying that what it decides is a proof obligation per function.
12. **Not built: a strategy plan for the four steps.** `lowerImageStepped` applies them in a fixed order with one conditional (coalescing when a function's variant chose it). A plan would add a declaration of that order and nothing the tests or the measurements use.
