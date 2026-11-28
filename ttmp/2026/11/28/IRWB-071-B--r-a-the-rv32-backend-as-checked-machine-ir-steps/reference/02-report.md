---
Title: Report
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
Summary: "R-A, cell Fable: the RV32 backend as four checked steps on rv32.mach. Images byte-identical; ten planted bugs each rejected by the step that made them and traced; the equation validator proves allocation and coalescing per function at about the cost of allocation; publication of the intermediate artifacts, not validation, is what the stepped pipeline costs."
LastUpdated: 2026-11-28T09:50:49.649679185-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: R-A, the RV32 backend as checked machine-IR steps (cell Fable)

## The question

Can each backend step be a checked transformation of its own, on a machine IR, with a validator that is small and grounded in standard theory, so that a planted bug is caught at the step that caused it and traced back to its source statement?

**Answer: yes for all four steps, at two different strengths.** Allocation (with spilling and the frame) and coalescing are validated by one static validator in the style of Rideau and Leroy, which is a proof per function and runs no case. Encoding is validated exhaustively by disassembly. Selection is validated by sampling, against an interpreter of the machine IR, and located to a statement by a second run. Every planted bug was rejected by the check of the step that made it. One of them is not caught by today's `rv32.image-agrees` at all.

The cost has two parts that must not be mixed. The validators for allocation and encoding together cost about as much as compiling (COST_EQ_DEC). Making each stage a published artifact costs far more than that, with or without checks (COST_STEPPED_MINUS). The recommendation follows from that split (last section).

## The design

The design note (`design-doc/01-design-note-checked-machine-ir-steps.md`) states it with the alternatives considered; its last section lists what changed while building.

```
typed.blocks --rv32.select--> rv32.mach (selected) --rv32.coalesce*--> rv32.mach (coalesced)
             --rv32.allocate--> rv32.mach (physical) --rv32.encode--> rv32.image
* only when a function's variant chose coalescing (IRWB-003 options)
```

| Step | Function it calls | Check (`ensures`) | Theory | Assurance |
|---|---|---|---|---|
| `rv32.select` | `select` | `rv32.mach-agrees`: the machine interpreter on the selected code against the evaluator, on the cases of `rv32.image-agrees` (a `differential` contract) | differential testing against an executable semantics | sampled (40 cases per function) |
| `rv32.coalesce` | `coalesceCopies` | `rv32.equations`, locations = virtual registers | Rideau and Leroy, CC 2010 | proof per function |
| `rv32.allocate` | `allocate`, `finishAllocated` | `rv32.equations`, locations = physical registers and frame slots, the calling convention as boundary; register classes | Rideau and Leroy | proof per function, under stated assumptions |
| `rv32.encode` | `relaxBranches`, `assembleImage` | `rv32.decodes`: each word, read by the reused disassembler, is its instruction; a far branch is the inverse over a jump | decode(encode(x)) = x | exhaustive over the image |

- **`rv32.mach`** (`src/typed/backend/mach.ts`, 190 lines): one IR for the three stages, finite JSON, with an adapter. Entities are `fn:NAME` and `sel:|coa:|phy:NAME#INDEX`.
- **The equation validator** (`equations.ts`, about 330 lines with its header): a skeleton check that makes the two control-flow graphs agree, then a backward dataflow of equations `(source register, target location)` on `stdlib/flow/solve` with `stdlib/lattice`'s set lattice. Five rules: main instruction, move (exact substitution), call, `ret` boundary, trap. Its only input from the producer is `origin`, an untrusted witness; it reads no flag of the target code.
- **The machine interpreter** (`mach-interp.ts`, about 330 lines): the meaning of `MInsn` code at every stage; floats through `stdlib/num/binary32`. Undefined values (a virtual register never written, a caller-saved register after a call that does not define it) are faults.
- **The pipeline** (`steps.ts`): `lowerImageStepped(blocks, options, { manager, check, store, fns, validate })`. Liveness and ranges reach selection only as declared `needs`. A rejection is a `StepRejected` with the step, the check, the blamed instructions and the statements they trace to through the correspondences of the steps before (`invertCorrespondence`, `traceEntity`).
- **Existing code:** `compileImage`, `lowerToImage`, `lowerImageChecked`, `imageCorrespondence` and `finish` keep their signatures and results. `finish` is now `finishAllocated` plus `relaxBranches`; `compileImage`'s layout half is `assembleImage`; a call records `defs`; `coalesceCopies` also returns `origin`. None of this is visible in an image.

**Framework concepts used:** cross-IR transformations and the runner, `needs`, the `differential` contract, `EnsuresCheck`, the IR store, correspondences with `composeCorrespondence`, `invertCorrespondence` and `traceEntity`, the standard library's fixpoint solver, set lattice, liveness (through `machineBlocks`' existing clients) and binary32.

**Machinery built inside the domain that the framework could own** (as the standing instructions ask me to report):
1. *The equation validator* is domain-independent in its theory (a simulation between two instruction lists with a location renaming) but written against `MInsn`. A second client would be any other backend. It is not in `src/stdlib/` because it has one client today (the library's admission rule asks for two).
2. *`correspondencePairs`* (steps.ts): equality of two correspondences as relations, ignoring relation names. The framework has no such comparison; `tests/typed/lowering.test.mjs` compares canonical text, which cannot work for a composed correspondence, whose relation names are concatenations. A second use: any test that a refactored lowering relates the same entities.
3. *`traceBack`* (steps.ts): `traceEntity` over the inverted chain. Three lines; a `traceEntityBack` in `framework/ir` would serve attribution too.
4. *An `ensures` check cannot see the step's own correspondence* (`EnsuresContext` has `before` and `candidate` only). The validator's witness therefore travels inside the candidate value (`MachFn.origin`) and is published a second time as the correspondence. Proposal: pass the completed correspondence to `EnsuresCheck.check`. Then a validator could read its witness from the correspondence, and the correspondence would be checked by construction.

## Measurements

All commands are run from the repository root after `npm run build`; `T` is this ticket's directory. Outputs are in `various/`.

### Images and correspondence

| Claim | Command | Result |
|---|---|---|
| The stepped image is `compileImage`'s, and the equation and decode validators accept, on every corpus project under r0, O2 and `speed`, default options | `node T/scripts/01-stepped-identity.mjs` | `150 compilations, 405 functions, 0 with a difference or a rejection` |
| The same under `{chains, coalesce, homes}` (the coalescing step and its validator run) | `node T/scripts/01-stepped-identity.mjs --options '{"chains":true,"coalesce":true,"homes":true}'` | `150 compilations, 405 functions, 0 with a difference or a rejection` |
| Through the runner with every check on: same image revision, and the composed correspondence relates the same entities as `imageCorrespondence` (same pairs, same removed sources, same inserted targets) | `tests/typed/backend-steps.test.mjs` (whole corpus at r0; four projects after O2), `node T/scripts/02-stepped-runner.mjs` | pass |
| The baselines | `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` | BASELINES |

"Equals today's `imageCorrespondence`" holds as relations: the composed correspondence has the same set of (source entity, image entity) pairs, the same removed source entities and the same inserted instructions. Its relation names differ (`covered-by > allocated > encoded` where the direct one says `covered-by`), so the two are not the same canonical text.

### Planted bugs

`node T/scripts/03-planted-bugs.mjs regalloc-lab bytecode-vm sha-chacha lz-roundtrip` (`various/03-planted-bugs.txt`). Each plant is one of the real step functions with one fault (`tests/typed/backend-steps-plants.mjs`); "today's check" is `rv32.image-agrees` (40 cases per function, seed 7) run on the same planted image.

| Plant | Project | Made by | Rejected by | What the check says | Traced to | Today's check |
|---|---|---|---|---|---|---|
| a subtraction selected as an addition | regalloc-lab | select | **select** | case mixer#0: statement s:mixer.8 (17 instructions from `add v18, v4, v5`): the run ends differently after it | s:mixer.8 | caught (mixer#0) |
| a fused branch inverted | regalloc-lab | select | **select** | case accum#0: statement s:accum.6 (`bge v6, v1, bb:accum.3`): after it, the machine code goes on to s:accum.21, the evaluator to s:accum.7 | s:accum.6 | caught (accum#0) |
| an interfering copy coalesced | bytecode-vm | coalesce | **coalesce** | `addi v9, v9, 2` writes v9, which still holds v9 (needed by `sw v34, v9, 0`) | s:runVm.12 | caught (runVm#0) |
| two live values in one register | regalloc-lab | allocate | **allocate** | `mul a0, a1, a2` writes a0, which still holds v0 (needed by `mul t1, a0, a3`) | s:mixer.1 | caught (mixer#0) |
| a value live across a call in a caller-saved register | regalloc-lab | allocate | **allocate** | `call step` the call may destroy t4, which still holds v0 (needed by `add t0, t4, t0`) | s:accum.14 | **not caught** |
| a spill reload dropped (`registers: 2`) | regalloc-lab | allocate (finish) | **allocate** | `mul t1, t5, t6` needs v0 in t5; followed back to the entry, that is a0 in a3, which on some path nothing puts there | s:mixer.8 | caught (mixer#0) |
| a spill store dropped (`registers: 2`) | regalloc-lab | allocate (finish) | **allocate** | `mul t1, t5, t6` needs v0 in t5; followed back to the entry, that is a0 in the slot at 8(sp), which on some path nothing puts there | s:mixer.8 | caught (mixer#0) |
| a callee-saved register not restored | regalloc-lab | allocate (finish) | **allocate** | `ret` needs s1 in s1; followed back to the entry, that is s1 in a0, which on some path nothing puts there | fn:accum | caught (accum#0) |
| `sub` encoded as `add` | regalloc-lab | encode | **encode** | the word at 32 reads `add t0, t0, t1`, not `sub t0, t0, t1` | s:mixer.8 | caught (mixer#0) |
| a branch encoded one instruction short | regalloc-lab | encode | **encode** | the word at 180 reads `blt s7, s2, 0xdc`, not `blt s7, s2, 0xe0` | s:accum.6 | caught (accum#0) |

- Every plant is rejected by the step that made it, never by a later one. The test asserts this, and that nothing of the rejected step or a later one is published.
- Allocation and encoding rejections name single instructions: the one at fault and, for a lost value, the one whose operand needed it.
- Selection rejections name a statement and its instructions, not one instruction (see below).
- A frame fault (`finish-no-restore`) traces to the function entity, not to a statement: frame code covers the function.
- **`allocate-caller-saved-across-call` is not caught by today's check**: the callee happens not to write `t4`, so every case agrees. The equation validator rejects it without running anything. This is the kind of bug a sampled end-to-end check cannot see and a convention-based proof cannot miss.

### The coalescing validator against forced merges

`node T/scripts/06-forced-merges.mjs` (`various/06-forced-merges.txt`), whole corpus at r0 under `{coalesce: true}`: in the 64 functions whose variant coalesces, each of the 59 copies the coalescer kept is merged anyway, one at a time.

| | 40 runs refute it | 40 runs agree |
|---|---|---|
| validator rejects | 48 | 8 |
| validator accepts | **0** | 3 |

No merge the validator accepts is refuted (no unsoundness observed). It accepts 3 merges the coalescer refused: its interference graph is conservative there, and the validator, which works on equations and not on liveness, is exact for moves. The 8 it rejects without a refuting run are bugs the cases miss or incompleteness of the validator; I did not decide them by hand.

### The interpreter against the emulator

`node T/scripts/07-interp-vs-emulator.mjs` and `--options '{"registers":2}'`: the machine interpreter on the physical stage against the vendored emulator on the image, 10 cases per function, comparing result, trap and instruction count.

| Options | Result |
|---|---|
| default | `1349 cases agree exactly, 0 differ, 1 hit a limit` |
| `{"registers":2}` (spill code everywhere) | `1349 cases agree exactly, 0 differ, 1 hit a limit` |

This supports the interpreter as a definition of the machine IR: on allocated code it is step for step the emulator.

### Cost

`node T/scripts/05-cost.mjs --rounds 3 --out T/various/05-cost-r0.json` (whole corpus, r0) and `--O2` on a sample. Each round runs every arm once, interleaved; the table gives the sum over projects of the per-project median, with the sums of the minima and of the maxima. The machine was shared and loaded.

COST

Reading it:

COSTREAD

### What the numbers support

- **Held:** byte-identical images on 300 compilations (two option sets); the composed correspondence relates the same entities; ten of ten plants rejected at their step; the equation validator sound on 59 forced merges and exact enough to accept every allocation and every coalescing the backend makes on the corpus without a corpus-specific rule.
- **Held with a qualification:** "traced to its source statement". Allocation, coalescing and encoding trace an instruction to its statement through the published correspondences. Selection traces to a statement by a second run and lists that statement's instructions; a wrong store to memory is blamed at the first statement whose locals or control show it. Frame code traces to its function.
- **Did not hold as hoped:** the stepped pipeline as published artifacts is not cheap. It is COST_STEPPED_VS_PENDING the unchecked lowering before any check runs.
- **Assumptions the proof rests on** (header of `equations.ts`): a callee reads its argument registers and memory only, defines its result registers, preserves the callee-saved registers and its caller's frame above the outgoing words; a program addresses a frame array inside the array area. The image check's emulator verifies the callee-saved part dynamically; the validator verifies it statically for each function (`ret` boundary), so across a whole image the first assumption is discharged by the validator itself for every callee in the image.
- **Common mode:** the interpreter and the evaluator share `stdlib/num/binary32`. A wrong float primitive would agree on both sides. The emulator is independent there (its own BigInt arithmetic), so `rv32.image-agrees` still adds something `rv32.mach-agrees` does not.

## The decision point: which validators are worth keeping

DECISION

## Changes to existing tests

None. No existing assertion was changed.

## Left out, and why

- **The end-to-end `rv32.image-agrees` inside `lowerImageStepped`.** `lowerImageChecked` still runs it. Adding it to the encoding step needs the `typed.blocks` artifact as a second input port of that step; I did not build that binding.
- **A strategy plan for the four steps** (design note, as built, item 7).
- **Making the stepped pipeline the default**, or changing `lowerToImage` / `lowerImageChecked`: the brief keeps existing pipelines unchanged.
- **Deciding the 8 forced merges** that the validator rejects and no run refutes.
- **Jump relations in the `rv32.mach` adapter** (it has `contains` only).

## Later

- Symbolic validation of selection per statement (a proof instead of sampling): needs a term language for RV32 with the division-by-magic and rounding identities.
- The validators as obligations of the existing one-step lowering, without intermediate artifacts (see the decision).
- `EnsuresCheck` given the step's correspondence, so `origin` is not carried twice.
- The equation validator in `src/stdlib/` once a second backend exists.
- An independent float implementation for the machine interpreter, to remove the common mode with the evaluator.

## What I would do next

NEXT
