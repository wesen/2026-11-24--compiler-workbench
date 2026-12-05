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
Summary: "R-A, cell Fable: the RV32 backend as four checked steps on rv32.mach. Images byte-identical on 300 compilations; ten planted bugs each rejected by the step that made them and traced; one static validator (Rideau-Leroy equations) proves allocation and coalescing per function at 1.2 times the cost of allocation, 0.5 of a compile; no unsound acceptance in 961 allocation mutants. Publishing the stages, not validating them, is what a stepped lowering costs, so lowerImageValidated runs the same checks in one transformation at 1.11 times today's checked lowering."
LastUpdated: 2026-11-28T09:50:49.649679185-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: R-A, the RV32 backend as checked machine-IR steps (cell Fable)

## The question

Can each backend step be a checked transformation of its own, on a machine IR, with a validator that is small and grounded in standard theory, so that a planted bug is caught at the step that caused it and traced back to its source statement?

**Answer: yes, at two different strengths, and at two very different prices.**

- Allocation (with spilling and the frame) and coalescing are validated by one static validator in the style of Rideau and Leroy. It is a proof per function and runs no case. Encoding is validated exhaustively by disassembly. Selection is validated by sampling against an interpreter of the machine IR, and located to a statement by a second run.
- Every planted bug was rejected by the check of the step that made it, never by a later one. One of them (a value left in a caller-saved register across a call) is not caught by today's `rv32.image-agrees` at all.
- The two static validators together cost about two thirds of one `compileImage` (0.65x). Publishing each stage as an artifact costs three times today's unchecked lowering before any check runs. So the lane built both arrangements: `lowerImageStepped` (four published steps) and `lowerImageValidated` (the same step functions and validators inside one transformation). The second costs 11 % more than today's checked lowering and names the faulty step for every plant.

## The design

The design note (`design-doc/01-design-note-checked-machine-ir-steps.md`) gives the design with the alternatives considered; its last section lists what changed while building.

```
typed.blocks --rv32.select--> rv32.mach (selected) --rv32.coalesce*--> rv32.mach (coalesced)
             --rv32.allocate--> rv32.mach (physical) --rv32.encode--> rv32.image
* only when a function's variant chose coalescing (IRWB-003 options)
```

| Step | Function it calls | Check (`ensures`) | Theory | Assurance recorded |
|---|---|---|---|---|
| `rv32.select` | `select` | `rv32.mach-agrees`: the machine interpreter on the selected code against the evaluator, on the cases of `rv32.image-agrees` (a `differential` contract) | differential testing against an executable semantics | `checked-sampled` (40 cases per function) |
| `rv32.coalesce` | `coalesceCopies` | `rv32.equations`, locations = virtual registers | Rideau and Leroy, CC 2010 | `checked-exact`: a proof per function |
| `rv32.allocate` | `allocate`, `finishAllocated` | `rv32.equations`, locations = physical registers and frame slots, the calling convention as boundary; register classes | Rideau and Leroy | `checked-exact`: a proof per function, under stated assumptions |
| `rv32.encode` | `relaxBranches`, `assembleImage` | `rv32.decodes`: each word, read by the reused disassembler, is its instruction; a far branch is the inverse over a jump | decode(encode(x)) = x | `checked-exact`: exhaustive over the image |

- **`rv32.mach`** (`src/typed/backend/mach.ts`): one IR for the three stages, finite JSON, with an adapter. Entities are `fn:NAME` and `sel:|coa:|phy:NAME#INDEX`; the stage is in the id so two stages never share an instruction id.
- **The equation validator** (`equations.ts`): a skeleton check that makes the two control-flow graphs agree, then a backward dataflow of equations (source register, target location) on `stdlib/flow/solve` with the standard library's set lattice. Five rules: main instruction, move (exact substitution), call, `ret` boundary, trap. Its only input from the producer is `origin`, an untrusted witness; it reads no flag of the target code. Each equation remembers the instruction that first demanded it, so a rejection names two instructions: the one that breaks the equation and the one that needed it.
- **The machine interpreter** (`mach-interp.ts`): the meaning of `MInsn` code at every stage; floats through `stdlib/num/binary32`. Undefined values (a virtual register never written, a caller-saved register after a call that does not define it) are faults. On physical code it checks what the emulator checks (callee-saved registers, sp, the return address).
- **`lowerImageStepped`** (`steps.ts`): applies the steps by the runner, publishes each stage, composes the correspondences on first use. Liveness and ranges reach selection only as declared `needs`. A rejection is a `StepRejected` with the step, the check, the blamed instructions, and the statements they trace to through the correspondences of the steps before (`invertCorrespondence`, `traceEntity`). `endToEnd: true` adds a fifth application, `rv32.end-to-end`, whose `ensures` is today's contract.
- **`lowerImageValidated`** (`steps.ts`): one transformation, `rv32.lower-validated`. `prepare` runs the step functions in memory; `ensures` are `rv32.equations` and `rv32.decodes` on the stages it kept, then `rv32.image-agrees`. Selection is found **by elimination**: allocation is proved and encoding is checked word by word, so an image that passes both and disagrees with the evaluator was selected wrongly; the machine interpreter then locates the statement. The interpreter runs only on a failure.
- **Existing code:** `compileImage`, `lowerToImage`, `lowerImageChecked`, `imageCorrespondence` and `finish` keep their signatures and results. `finish` is now `finishAllocated` plus `relaxBranches`; `compileImage`'s layout half is `assembleImage`; a call records `defs`; `coalesceCopies` also returns `origin`. None of it is visible in an image.

**Size of the change:** 2270 lines in four new source files (steps.ts 1130, equations.ts 500, mach-interp.ts 430, mach.ts 215, headers included), 670 lines of tests and plants, and about 200 lines added or changed in five existing backend files. It is a large change for a research lane; `lowerImageValidated` needs all of it except the four transformation definitions and the composition (about 250 lines of steps.ts).

**Framework concepts used:** cross-IR transformations and the runner, `needs`, the `differential` contract, `EnsuresCheck`, `assuranceOf`, the IR store, correspondences with `composeCorrespondence`, `invertCorrespondence` and `traceEntity`, the standard library's fixpoint solver, set lattice and binary32.

**Machinery built inside the domain that the framework could own:**

1. *The equation validator.* Its theory is domain-independent (a simulation between two instruction lists under a renaming of locations); the code is written against `MInsn`. Its second client would be another backend; it has one today, and the library's admission rule asks for two, so it stays in `src/typed/backend/`.
2. *`correspondencePairs`* (steps.ts): equality of two correspondences as relations, ignoring relation names. The framework has none; `tests/typed/lowering.test.mjs` compares canonical text, which cannot hold for a composed correspondence, whose relation names are concatenations. Second use: any test that a refactored lowering relates the same entities.
3. *`traceBack`* (steps.ts): `traceEntity` over the inverted chain, three lines. A backward trace in `framework/ir` would serve attribution as well.
4. *An `ensures` check cannot see its step's correspondence* (`EnsuresContext` has `before` and `candidate`). The validator's witness therefore travels inside the candidate (`MachFn.origin`) and is published a second time as the correspondence. Proposal: give `EnsuresCheck.check` the completed correspondence. A validator would then read its witness there, and the published correspondence would be the checked one by construction.
5. *A contract among a step's `ensures` is verified with that step's correspondence.* The end-to-end contract (program to image) could therefore not be an obligation of the encoding step (machine code to image); it needed a transformation of its own that makes nothing.

## Measurements

Commands run from the repository root after `npm run build`; `T` is this ticket's directory; outputs are in `T/various/`. All numbers below are from the last commit's code.

### Images and correspondence

| Claim | Command | Result |
|---|---|---|
| The stepped image is `compileImage`'s and the equation and decode validators accept, every corpus project under r0, O2 and `speed`, default options | `node T/scripts/01-stepped-identity.mjs` | `150 compilations, 405 functions, 0 with a difference or a rejection` |
| The same under `{chains, coalesce, homes}` (the coalescing step and its validator run) | `node T/scripts/01-stepped-identity.mjs --options '{"chains":true,"coalesce":true,"homes":true}'` | `150 compilations, 405 functions, 0 with a difference or a rejection` |
| Through the runner, every check on, r0 and after O2, whole corpus: same image revision; the composed correspondence relates the same entities as `imageCorrespondence` | `node T/scripts/02-stepped-runner.mjs` | `100 lowerings, 0 bad` (`various/02-stepped-runner.txt`); also `tests/typed/backend-steps.test.mjs` |
| The baselines | `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` | `no differences from …/various/baselines/main.json` |

"Equals today's `imageCorrespondence`" holds as relations for `lowerImageStepped`: the composed correspondence has the same (source entity, image entity) pairs, the same removed source entities and the same inserted instructions. Its relation names differ (`covered-by > allocated > encoded` where the direct one says `covered-by`), so the canonical texts differ. For `lowerImageValidated` the correspondence is the direct one as canonical text (asserted in the test).

### Planted bugs

`node T/scripts/03-planted-bugs.mjs regalloc-lab bytecode-vm sha-chacha lz-roundtrip` (`various/03-planted-bugs.txt`). Each plant is one of the real step functions with one fault (`tests/typed/backend-steps-plants.mjs`). "Today's check" is `rv32.image-agrees` (40 cases per function, seed 7) on the same planted image; it reports a function and a case, for example `mixer#0 disagrees`.

| Plant | Project | Made by | Rejected by (`lowerImageStepped`) | What the check says | Traced to | Today's check | `lowerImageValidated` names |
|---|---|---|---|---|---|---|---|
| a subtraction selected as an addition | regalloc-lab | select | **select** | case mixer#0: statement s:mixer.8 (17 instructions from `add v18, v4, v5`): the run ends differently after it | s:mixer.8 | caught | select (by elimination) |
| a fused branch inverted | regalloc-lab | select | **select** | case accum#0: statement s:accum.6 (`bge v6, v1, bb:accum.3`): after it, the machine code goes on to s:accum.21, the evaluator to s:accum.7 | s:accum.6 | caught | select (by elimination) |
| an interfering copy coalesced | bytecode-vm | coalesce | **coalesce** | `addi v9, v9, 2` writes v9, which still holds v9 (needed by `sw v34, v9, 0`) | s:runVm.12 | caught | coalesce |
| two live values in one register | regalloc-lab | allocate | **allocate** | `mul a0, a1, a2` writes a0, which still holds v0 (needed by `mul t1, a0, a3`) | s:mixer.1 | caught | allocate |
| a value live across a call in a caller-saved register | regalloc-lab | allocate | **allocate** | `call step` the call may destroy t4, which still holds v0 (needed by `add t0, t4, t0`) | s:accum.14 | **not caught** | allocate |
| a spill reload dropped (`registers: 2`) | regalloc-lab | allocate (finish) | **allocate** | `mul t1, t5, t6` needs v0 in t5; followed back to the entry, that is a0 in a3, which on some path nothing puts there | s:mixer.8 | caught | allocate |
| a spill store dropped (`registers: 2`) | regalloc-lab | allocate (finish) | **allocate** | `mul t1, t5, t6` needs v0 in t5; followed back to the entry, that is a0 in the slot at 8(sp), which on some path nothing puts there | s:mixer.8 | caught | allocate |
| a callee-saved register not restored | regalloc-lab | allocate (finish) | **allocate** | `ret` needs s1 in s1; followed back to the entry, that is s1 in a0, which on some path nothing puts there | fn:accum | caught | allocate |
| `sub` encoded as `add` | regalloc-lab | encode | **encode** | the word at 32 reads `add t0, t0, t1`, not `sub t0, t0, t1` | s:mixer.8 | caught | encode |
| a branch encoded one instruction short | regalloc-lab | encode | **encode** | the word at 180 reads `blt s7, s2, 0xdc`, not `blt s7, s2, 0xe0` | s:accum.6 | caught | encode |

- Ten of ten plants are rejected by the step that made them. The test asserts it, and that nothing of the rejected step or a later one is published.
- Allocation and encoding rejections name single instructions. Selection rejections name a statement and its instructions (the evaluator has no values finer than statements to compare with). A frame fault traces to the function entity: frame code covers the function, not a statement.
- **The caller-saved plant passes today's check**: the callee happens not to write `t4`, so all 120 cases agree. The equation validator rejects it without running anything.

### Random mutants of allocations

`node T/scripts/11-allocation-mutants.mjs --per 3` (`various/11-allocation-mutants*.txt`): per function of the corpus, three mutants of each kind from a seeded generator; each judged by the equation validator and by the vendored emulator on the encoded mutant against the evaluator.

| Kind | Mutants | Both reject | Validator rejects, 40 runs agree | Both accept | Validator accepts, a run refutes |
|---|---|---|---|---|---|
| `reassign`: one virtual register given another register of its class | 403 | 81 | 38 | 284 | **0** |
| `drop-glue`: one reload, spill store, save or restore removed | 153 | 111 | 38 | 4 | **0** |
| `operand`: one operand of one finished instruction replaced | 405 | 309 | 88 | 8 | **0** |

With 400 cases per function (`--cases 400`): reassign 82 / 38 / 284 / 0 of 404, drop-glue 112 / 37 / 4 / 0, operand 323 / 74 / 8 / 0.

- **No mutant the validator accepts is refuted by a run**, at 40 cases and at 400.
- 284 of 403 reassignments are other valid allocations; the validator accepts all of them. It also accepts 4 dropped reloads (the scratch register still held the value), so a redundant-reload elimination would validate unchanged.
- The mutants it rejects and the runs do not refute (164 of 961 at 40 cases) are of three kinds, which this measurement cannot separate: bugs on inputs the cases do not reach; different computations that happen to give the same result (see the forced merges below); and incompleteness of the validator. Ten times the cases refute 15 more. The ones I read by hand are real bugs (diary step 11: `chessDense`, a shift of the wrong register that differs only for negative arguments; `chessAttacked`, a register overwritten on a path the cases do not take). I did not decide the rest.
- With the machine interpreter as judge (`--strict`) one mutant is "accepted and refuted": a copy of a call's result into a register that is never read, changed to copy an undefined register. On the target that is harmless. The interpreter refuses every read of an undefined register; the validator proves the observable result equal. They are different properties, and for allocation the validator's is the right one.

### The coalescing validator against forced merges

`node T/scripts/06-forced-merges.mjs` (`various/06-forced-merges.txt`), corpus at r0 under `{coalesce: true}`: in the 64 functions whose variant coalesces, each of the 59 copies the coalescer kept is merged anyway, one at a time, and judged by the validator and by the machine interpreter on 40 cases.

| | a run refutes it | 40 runs agree |
|---|---|---|
| validator rejects | 48 | 8 |
| validator accepts | **0** | 3 |

The same with 400 cases per function (`--count 400`, `various/06-forced-merges-400.txt`): 48, 8, 0, 3. The 8 are not refuted by ten times the cases. I read one by hand (`heat-lab/sort`, with `scripts/13-show-coalesced.mjs`): merging the inner index of an insertion sort into the outer one makes the outer loop resume from where the inner one stopped. The computation differs at every step and the array still ends sorted. So this class contains mutants that are different computations with the same result, which no translation validator accepts and no run refutes; it is not evidence of incompleteness.

No merge the validator accepts is refuted. It accepts 3 merges the coalescer refused: the coalescer's interference graph is conservative there, and the move rule of the equations is exact.

### The interpreter against the emulator

`node T/scripts/07-interp-vs-emulator.mjs` (and `--options '{"registers":2}'`): the machine interpreter on the physical stage against the vendored emulator on the image, 10 cases per function, comparing result, trap and instruction count.

| Options | Result |
|---|---|
| default | `1349 cases agree exactly, 0 differ, 1 hit a limit` |
| `{"registers":2}` (spill code everywhere) | `1349 cases agree exactly, 0 differ, 1 hit a limit` |

On allocated code the interpreter is step for step the emulator, which supports it as the definition of the machine IR it is used as on selected code.

### Cost

`node T/scripts/05-cost.mjs --rounds 3 --out T/various/05-cost-r0.json` (`various/05-cost-r0.txt`): 50 projects, 135 functions, 7541 instructions, at r0. Each round runs every arm once, interleaved, after one warm-up round. The table gives the sum over projects of the per-project median, and the sums of the minima and of the maxima. The machine was shared and loaded; read the ratios, not the milliseconds. `facts` is liveness and ranges: `compile`, `select` and `pending` are given them; `checked` and the `stepped` and `validated` arms compute them through a fresh analysis manager.

| Arm | What it is | ms, sum of medians (minima to maxima) | x `compile` |
|---|---|---|---|
| *direct calls: no runner, no artifacts* | | | |
| `facts` | liveness and ranges | 2434 (1896 to 3452) | 5.48 |
| `compile` | `compileImage`, facts given | 445 (299 to 556) | 1.00 |
| `select` | `selectMach` | 207 (172 to 356) | 0.47 |
| `allocate` | `allocateMach` (`allocate`, `finishAllocated`) | 263 (201 to 519) | 0.59 |
| `encode` | `encodeMach` | 76 (61 to 121) | 0.17 |
| `v.select` | `rv32.mach-agrees` by hand: evaluator 2487 + interpreter 3477 + comparing | 6002 (5000 to 7148) | 13.50 |
| `v.equations` | `checkEquations(selected, physical)` | 235 (206 to 444) | 0.53 |
| `v.decode` | `checkEncoding(physical, image)` | 54 (33 to 111) | 0.12 |
| *through the runner* | | | |
| `pending` | `lowerToImage`: today's unchecked lowering (facts given) | 3068 (2678 to 3776) | 6.90 |
| `checked` | `lowerImageChecked`: today's checked lowering | 9960 (9139 to 13211) | 22.41 |
| `stepped-` | `lowerImageStepped`, `validate: false`: four steps, nothing checked | 9148 (8204 to 13170) | 20.58 |
| `stepped` | `lowerImageStepped`: four steps, every check | 16354 (14540 to 20360) | 36.79 |
| `validated-` | `lowerImageValidated`, `endToEnd: false`: static validators only | 5928 (4857 to 8199) | 13.34 |
| `validated` | `lowerImageValidated`: static validators, then `rv32.image-agrees` | 11097 (9756 to 13906) | 24.97 |

Per function (`node T/scripts/10-per-function.mjs`, minimum of 7 runs, against the bare `allocate` and `finish` without the step's copying for JSON):

```
135 functions at r0, 9728 physical items; minimum of 7 runs each
allocate+finish 64.6 ms   equations 78.8 ms   ratio of sums 1.22
per-function ratio equations / step: 10% 1.09  median 1.53  90% 2.37  max 2.95
     0-50       items:  96 functions  step 5.7 µs/item  equations 8.8 µs/item  ratio 1.56
    50-200      items:  25 functions  step 4.6 µs/item  equations 5.9 µs/item  ratio 1.29
   200-1000     items:  14 functions  step 7.9 µs/item  equations 8.7 µs/item  ratio 1.10
```

After O2 on ten projects (`--O2`, `various/05-cost-O2.txt`, `various/10-per-function-O2.txt`):

| Arm | ms (minima to maxima) | x `compile` |
|---|---|---|
| `facts` | 1070 (836 to 1405) | 6.29 |
| `compile` | 170 (107 to 218) | 1.00 |
| `select`, `allocate`, `encode` | 92, 89, 50 | 0.54, 0.53, 0.30 |
| `v.select` | 2778 (2044 to 2960) | 16.34 |
| `v.equations` | 94 (70 to 132) | 0.55 |
| `v.decode` | 37 (25 to 49) | 0.22 |
| `pending` | 2707 (2287 to 3443) | 15.92 |
| `checked` | 4537 (3862 to 6137) | 26.68 |
| `stepped-` | 4025 (3663 to 4797) | 23.67 |
| `stepped` | 8238 (7589 to 9440) | 48.45 |
| `validated-` | 2594 (2186 to 3261) | 15.26 |
| `validated` | 4027 (3571 to 6742) | 23.68 |

10 projects, 75 functions, 6107 instructions. Per function after O2 (whole corpus, 135 functions): `allocate+finish 34.0 ms   equations 43.9 ms   ratio of sums 1.29`, median 1.41, 90 % 2.06, max 4.02. The picture is the same: `v.equations` about half a compile, `stepped` 1.8 times `checked`. `validated` came out below `checked` here (0.89) and `validated-` below `pending`; with three rounds on a loaded machine the ranges overlap, so after O2 I read `validated` as equal to `checked` within the noise, not as cheaper.

Where an unchecked step's time goes (`node T/scripts/08-step-overhead.mjs`, `sha-chacha`): selection's function 21 ms, making its output an artifact 96 ms, the pending application 520 ms; allocation 23, 138, 285; encoding 7, 173, 422; composing the three correspondences 1603 ms (now done on first use only).

Reading the numbers:

- **Each validator against its step.** `v.equations` is 0.89 of the `allocate` arm, and 1.22 times the bare `allocate` and `finish` (the arm includes the step's copying of instructions for JSON). Per function the median is 1.53; the ratio falls with size, from 1.56 below 50 items to 1.10 above 200, so it is fixed setup, not growth. `v.decode` is 0.71 of `encode`. `v.select` is 29 times `select`.
- **Against today's compile.** The two static validators together are 289 ms, 0.65 of one `compileImage` of the corpus and 3 % of today's checked lowering.
- **Publication, not validation, is what a stepped lowering costs.** `stepped-` checks nothing and costs 9148 ms: 3068 for what `pending` does, 2434 for the facts, and about 3650 for making two more stages into artifacts with entity lists and correspondences. With the checks on, `stepped` is 1.64 times `checked`.
- **The same checks without the stages.** `validated-` is `pending` plus the facts plus about 430 ms. `validated` is 1.11 times `checked` (1.06 in an earlier run of the same arms, `diary` step 12): two proofs and step-level blame for about a tenth more than today's checked lowering.
- **The selection check costs what the image check costs.** `v.select` (6002) and the sampled part of `checked` (9960 minus `pending` and `facts`, about 4460) run the same cases; my interpreter is slower per case than the emulator on these small functions (a 64 KiB stack is allocated per case on both; the interpreter also dispatches on strings).
- **Spread.** The machine was loaded: `compile` summed to 282 ms in the earlier run and 445 ms in this one. The ratios between arms moved by a few percent between the two runs (`stepped`/`checked` 1.58 and 1.64; `v.equations`/`compile` 0.51 and 0.53), which is the precision to read them at.

## What held and what did not

- **Held:** byte-identical images on 300 compilations (two option sets, three pipelines); the composed correspondence relates the same entities; ten of ten plants rejected at their step and traced; no unsound acceptance in 961 allocation mutants and 59 forced merges; the validator accepts every allocation and every coalescing the backend makes on the corpus, including under a two-register budget, with no rule written for a corpus case.
- **Held with a qualification:** "traced to its source statement". Allocation, coalescing and encoding trace an instruction to its statement through the published correspondences. Selection is located to a statement by a second run, and a wrong store to memory is blamed at the first statement whose locals or control flow show it. Frame code traces to its function.
- **Did not hold as hoped:** steps as published artifacts are not cheap. `stepped-`, with no check at all, costs 3.0 times today's unchecked lowering.
- **Decision point reached:** the equation validator costs more than the step it checks for most functions (median 1.5 times), and the sampled selection check costs about 29 times selection. See the next section.
- **What the proof assumes** (header of `equations.ts`): a callee reads its argument registers and memory only, defines its result registers, preserves the callee-saved registers and its caller's frame above the outgoing words; a program addresses a frame array only inside the array area. The validator establishes the callee-saved part for every function of the image at its `ret`, so within one image that part is discharged, not assumed. The frame-array part is the assumption the image check makes too.
- **Common mode:** the interpreter and the evaluator share `stdlib/num/binary32`. A wrong float primitive would agree on both sides. The emulator has its own arithmetic, so `rv32.image-agrees` adds something `rv32.mach-agrees` does not; `lowerImageValidated` keeps it.

## The decision point: which validators are worth keeping

The brief asks: if a validator costs more than the step it checks, say so and say which are worth keeping.

| Validator | Cost against its step | Against today's checked lowering | What it gives | Keep? |
|---|---|---|---|---|
| `rv32.equations` on allocation | 1.2 times `allocate`+`finish` in sum, 1.5 at the median function | 2.4 % | a proof per function; rejected the one plant today's check passes; no unsound acceptance in 961 mutants | **Keep, on every checked compile.** It costs more than its step and far less than anything else in a checked lowering |
| `rv32.equations` on coalescing | the same code on shorter code | below that | a proof per function; accepts merges the coalescer's own graph refuses | **Keep whenever coalescing runs** |
| `rv32.decodes` | 0.7 times `encode` | 0.5 % | exhaustive over the words, independent of the encoder | **Keep** |
| `rv32.mach-agrees` (selection, sampled) | 29 times `select` | 60 % | the same assurance as `rv32.image-agrees` one stage earlier, with a shared float library | **Not on every compile.** It duplicates the image check's cases. Keep the machine interpreter for locating a failure |
| publishing the stages (`lowerImageStepped`) | 3 times the unchecked lowering before any check | 92 % with no check | every stage as a revision that can be shown, diffed and traced | **On demand**: a workbench view or a debugging session, not the default path |

So the arrangement I recommend is `lowerImageValidated`: the step functions, the two static validators, then today's `rv32.image-agrees` as the selection check by elimination. It costs 1.11 times today's checked lowering. On the corpus it gives the same image and the same correspondence text, names the faulty step for every plant, and proves allocation on every compile, which is the question the guide ends its R-A section with.

## Acceptance, on the last commit's code

| Check | Result |
|---|---|
| `npm run check` (tsc) | clean |
| `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` | `no differences from …/various/baselines/main.json` |
| `tests/typed/*.test.mjs` | 213 tests, 211 pass, 0 fail, 2 skipped (Candela, behind `IRWB_CANDELA=1`) |
| `tests/framework/*.test.mjs` | 168 pass, 0 fail |
| `tests/workbench/*.test.mjs` | 25 tests, 24 pass, 0 fail, 1 skipped (Candela, behind `IRWB_FULL=1`) |
| `tests/stdlib/*.test.mjs` | 67 pass, 0 fail |
| `tests/tensor/*.test.mjs` without `*-gpu` | 64 pass, 0 fail |
| `tests/typed/backend-steps.test.mjs` (in the typed suite) | 11 tests pass |
| `node tools/build-site.mjs` | not needed: nothing under `src/framework/`, `src/stdlib/` or `src/workbench/` changed |
| `npm run format:check` | the files of this lane are formatted; it warns about 6 files this lane did not touch (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`) |

Outputs: `various/acceptance-*.txt`.

## Changes to existing tests

None. No existing assertion was changed.

## Left out, and why

- **Making either new lowering the default**, or changing `lowerToImage` and `lowerImageChecked`: the brief keeps existing pipelines unchanged, and F43 owns the callers.
- **A strategy plan for the four steps:** `lowerImageStepped` applies them in a fixed order with one conditional; a plan would declare that order and add nothing the tests or the measurements use.
- **Deciding by hand** the mutants and forced merges that the validator rejects and no run refutes.
- **Jump relations in the `rv32.mach` adapter** (it has `contains` only).
- **Per-statement comparison of memory** in `locateSelection`.

## Later

- Symbolic validation of selection per statement (a proof instead of sampling): needs a term language for RV32 with the division-by-magic and rounding identities.
- `EnsuresCheck` given the step's correspondence, so `origin` is not carried twice.
- The equation validator in `src/stdlib/` once a second backend exists.
- An independent float implementation for the machine interpreter, to remove the common mode with the evaluator.
- A bit-set solver for the equations, if the validator's share of compile time matters: half of its time is the generic solver and set copies.

## What I would do next

1. Offer `lowerImageValidated` to F43 as the checked lowering for the default paths, after measuring it on Candela's 332 functions. It has `lowerImageChecked`'s result and adds two proofs and the name of the faulty step.
2. Give `EnsuresCheck` the correspondence (framework), then delete `MachFn.origin` from the IR.
3. Reduce what an application costs in the runner for a cross-IR step (`prepareCross`: both entity lists and a canonical text per correspondence entry); it dominates every checked lowering measured here, stepped or not.
4. Decide the undecided mutants with a path-exhaustive oracle on small functions, to know whether the validator has any incompleteness on this backend.
