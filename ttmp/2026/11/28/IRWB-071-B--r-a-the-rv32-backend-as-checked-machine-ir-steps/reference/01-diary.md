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

### What worked (added after the first runs)
- Probe 1 with default options: `150 compilations, 405 functions, 0 with a difference or a rejection` (`various/01-identity-default.txt`). The stepped image is `compileImage`'s on every corpus project under r0, O2 and speed, and the equation and decode validators accept all 405 functions without a single special case added for the corpus.

### What I learned
- The equation validator accepted `finish`'s f32 copies with a spilled side, dead definitions written to `zero`, the dropped exit and accesses at the caller's sp on the first run. The rules are few enough that the code paths of `finish` did not need one rule each.

### What warrants a second pair of eyes
- `equations.ts`, the `define` function and the call rule: these are where soundness lives.
- `compile.ts`, `finishAllocated`: `origin` must stay parallel to `final` through the jump-removal loop (`origin.pop()` on a removed jump, `final.length = origin.length = exitAt`).

### Code review instructions
- Start at `src/typed/backend/steps.ts` (header), then `equations.ts` (header, then `transfer`), then `mach.ts`.
- Run `node ttmp/2026/11/28/IRWB-071-B--*/scripts/01-stepped-identity.mjs first-steps regalloc-lab` (after `npm run build`); expect `6 compilations, … 0 with a difference or a rejection`.

## Step 4: first failure of the equation validator: `ra`

Probe 2 (`scripts/02-stepped-runner.mjs first-steps`, the steps through the runner) rejected every function that calls.

### What didn't work
- `first-steps r0: StepRejected rv32.allocate rejected by rv32.equations: [contractRejected] twice: \`call scale\` the source reads ra after a call that does not define it [from s:twice.1]`. The first full run of probe 1 showed the same on 31 of 150 compilations, all at calls.

### Why it failed
- The boundary at `ret` demands `(ra, ra)`. The exit sequence's `lw ra, k(sp)` turns it into `(ra, slot k)`, which then meets the call. I had treated `ra` as caller-saved on both sides. As a *location* of physical code it is (the call writes it). As a *name* of the source it is not: virtual code has no return address of its own; its `ra` means "the address this activation returns to", which a call does not change.

### What I did
- The call rule now loses a location `ra` only when the target has a frame (physical code), and never loses the name `ra`. After the change probe 2 accepts `first-steps` and `bytecode-vm` at r0 and after O2, with `image true` and equal correspondence pairs (58/58, 53/53, 984/984, 910/910).

### What I learned
- The validator's first rejection of correct code was a modelling error in the validator, found in one message, at the instruction (`call scale`) and statement (`s:twice.1`) concerned. The localization that the lane is about also debugs the validator.

### What warrants a second pair of eyes
- That `ra` as a name survives calls is an assumption about the source machine (the interpreter of the virtual stage implements it: it keeps return addresses on the host stack).

## Step 5: planted bugs, and locating a selection disagreement

Wrote `tests/typed/backend-steps-plants.mjs` (ten plants, each one of the real step functions with one fault), `scripts/03-planted-bugs.mjs` (the table, with today's `rv32.image-agrees` run on the same planted image) and `scripts/04-one-plant.mjs`.

### What worked
- First run on `regalloc-lab`: every allocation, finish and encoding plant was rejected by its own step, with the instruction and its statement, for example `\`mul a0, a1, a2\` writes a0, which still holds v0 (needed by \`mul t1, a0, a3\`)` traced to `s:mixer.1`, and `\`call step\` the call may destroy t4, which still holds v0 (needed by \`add t0, t4, t0\`)` traced to `s:accum.14`.
- The caller-saved plant is **not caught by `rv32.image-agrees`**: the callee `step` happens not to write `t4`, so all 120 cases agree. The equation validator rejects it without running anything.

### What didn't work
- Selection plants were rejected by `rv32.mach-agrees` (`39/120 sampled cases disagree`) but with no instruction: a differential check knows a function and a case, not a place.
- After adding `locateSelection` the problems list was still empty. Cause: the plants were stateful ("strike the first place once"), and locating selects the program again; the second selection was the unplanted one. Not a bug in the pipeline, a flaw in the plants. They now strike one function and strike it again whenever it is compiled again.
- The dropped-restore message read `needs s1 in a0, but on some path from the entry nothing puts it there`: the equation as rewritten by substitutions on its way to the entry, with no instruction (boundary equations had no demander). Equations now remember the instruction and the equation first demanded, and a `ret` demands its boundary: `\`ret\` needs s1 in s1; followed back to the entry, that is s1 in a0, which on some path nothing puts there`.
- `coalesce-interfering` found no place on the first three projects: my search for a kept copy was too narrow (it wanted the destination rewritten, then the source read). Widened to either side rewritten and the other read afterwards.

### What I did
- `locateSelection` (steps.ts): on the first disagreeing case both sides run again, the evaluator with its `observe` hook (statement, locals), the interpreter with a new `observe` option (instruction, register reader). The first statement where the locals' registers differ from the evaluator's locals, or where the two execute different statements, blames the statement executed just before in that activation. `select-wrong-branch` now reports `statement s:accum.6 (… \`bge v6, v1, bb:accum.3\`): after it, the machine code goes on to s:accum.21, the evaluator to s:accum.7`.

### What I learned
- Selection is localized to a statement, not to an instruction: the evaluator has no values finer than statements to compare with. The allocation and encoding validators blame single instructions.

### What was tricky
- Statement starts in machine code. An instruction starts a statement when its statement differs from the previous instruction's or a block label lies between; labels inside a statement (division checks, `round`) must not count, so only labels with `block` set reset.

### What warrants a second pair of eyes
- `locateSelection` does not compare memory per statement: a wrong store is blamed where a local or the control flow first shows it, or at the last statement reached.

## Step 6: the test file, forced merges, the interpreter against the emulator

Wrote `tests/typed/backend-steps.test.mjs` (7 tests) and probes 6 and 7.

### What I did
- Tests: the four transformations and their ensures; the whole corpus at r0 through the runner (image and correspondence pairs equal to the direct construction; 6 cases per function to keep it near a minute); four projects after O2 with the default 40 cases, and publication to a store; the IRWB-003 options and a two-register budget; the machine interpreter on the physical stage against the emulator on the image; every plant rejected by its own step and traced; the equation validator on hand-written code (a valid merge, an invalid one, a wrong witness, a dropped reload).
- Probe 6 (`06-forced-merges.mjs`): every copy the coalescer kept is merged anyway, one at a time, and judged twice: by the equation validator and by 40 runs against the evaluator.
- Probe 7 (`07-interp-vs-emulator.mjs`): the interpreter on the physical stage and the vendored emulator on the image, case by case, including the instruction count.

### What worked
- Probe 1 under `{chains, coalesce, homes}`: `150 compilations, 405 functions, 0 with a difference or a rejection` (`various/01-identity-irwb003.txt`): the coalescing validator accepts every merge the coalescer makes on the corpus, including the IRWB-034-G case (`a <- s; b <- s` in one register), which needs the exact move rule.
- Probe 6 on five projects: `{"functions":7,"kept":27,"bothAccept":0,"bothReject":26,"onlyValidator":1,"onlyRuns":0}`. The validator rejects all 27 forced merges; 40 runs refute 26; no merge the validator accepts is refuted.
- Probe 7 on four projects: `90 cases agree exactly, 0 differ, 0 hit a limit`.

### What didn't work
- First run of the test file: `✖ the machine interpreter runs the physical stage as the emulator runs the image … assert.ok(n > 20)`: `bytecode-vm` has one function, so ten cases. The test now takes four projects.
- `✖ each planted bug … coalesce-interfering found no place in regalloc-lab, bytecode-vm, sha-chacha, lz-roundtrip`: my widened pattern still found nothing, because the copies the coalescer keeps interfere across blocks, not within one. Probe 6 showed that every kept copy is a valid plant, so the plant now merges the first kept copy.

### What I learned
- The interpreter's instruction counts equal the emulator's on every compared case: its control flow, calls and frames are the emulator's, which is evidence for the interpreter as a definition of the machine IR independent of the selection it checks.
- One forced merge is rejected by the validator and not refuted by 40 runs. Either the cases miss it or the validator is incomplete there; the validator's message names the instruction, so it can be decided by hand (not done in this session; listed in the report).

### What warrants a second pair of eyes
- The corpus-wide test uses 6 cases per function for selection. The 40-case default runs on four projects after O2 and in probe 2.

## Step 7: where the time goes

First cost numbers (`05-cost.mjs --rounds 2` on four projects) and probe 8.

### What I measured
- Direct calls, sums over four projects (ms): compile 90, select 31, allocate 41, encode 12; `v.equations` 62, `v.decode` 33, `v.select` 957 (evaluator 269, interpreter 673).
- Through the runner: `pending` (today's `lowerToImage`) 728, `checked` (today's `lowerImageChecked`) 1866, `stepped-` (four steps, nothing checked) 3297, `stepped` 4090.

### What I learned
- The validators are not what makes the stepped pipeline slow. With no check at all it costs 4.5 times today's unchecked lowering, and 36 times `compileImage`.
- Probe 8 (`08-step-overhead.mjs`), `sha-chacha`: selection's function 93 ms, making its output an artifact 200 ms, the pending application 1868 ms; composing the three correspondences 1591 ms. The cost of a step is its publication: freezing and hashing the value, listing entities on both sides, completing and validating the correspondence. (The machine was loaded during this run; the proportions are what matters.)
- I had composed the correspondences eagerly in `lowerImageStepped`. It is now computed on first use.

### What was tricky
- Fairness of the arms. `compile`, `select` and `pending` are given the facts; `checked` and the stepped arms compute liveness and ranges through a fresh manager. Added a `facts` arm so the report can say what part of the difference is analysis.

### What warrants a second pair of eyes
- Whether the runner's cost per cross-IR application (`prepareCross`: both entity lists, `makeCorrespondence` with a canonical text per entry) is something the framework lanes want to reduce; it dominates every measurement of a checked lowering here.

## Step 8: corpus-wide results of probes 3, 6 and 7; a first acceptance run

Ran, in the background and one after the other: the acceptance commands on the build of commit `bca94ee` (before the changes of step 9; the final run is in step 10), and probes 6, 7 and 3 over the corpus.

### What I measured
- Probe 6, whole corpus (`various/06-forced-merges.txt`): `{"functions":64,"kept":59,"bothAccept":3,"bothReject":48,"onlyValidator":8,"onlyRuns":0}`.
- Probe 7 (`various/07-interp-vs-emulator*.txt`): `1349 cases agree exactly, 0 differ, 1 hit a limit`, with default options and with `{"registers":2}`.
- Probe 3 (`various/03-planted-bugs.txt`): ten plants, ten rejected by the step that made them.
- Baselines on that build: `no differences from …/various/baselines/main.json`.

### What I learned
- The validator accepts 3 merges the coalescer refused (`bounds-lab/pairs item 19 (addi v5, v3, 0)` and two more) and no run refutes them. The coalescer's interference graph is conservative; the equations are exact for moves. A validator can be more permissive than the heuristic it checks without being less safe.
- `calls/clamp item 9 (addi v0, v2, 0)` forced: `\`jexit\` needs a0 in a0; followed back to the entry, that is a0 in a2, which on some path nothing puts there`. The message is the right diagnosis: after the merge the returned value would be whatever the third parameter held.

### What was tricky
- I had misjudged the time. I believed the session was three and a half hours old and had started cutting scope (no end-to-end check in the stepped pipeline, no look at the validator's speed). `date` said 10:28; the ticket was created at 09:50. I went back to the items I had cut.

## Step 9: a second pass over the validators

With the time recovered I re-read `equations.ts` and `steps.ts` for what a faulty step could still get past them, and profiled the validator.

### What I did
- **Move rule:** it applied whenever both sides were copies, even of different opcodes (`addi` against `fsgnj.s`). Now it requires the same opcode; otherwise the general rule reports the mismatch.
- **Carried facts:** `checkEquations` now rejects a step that changes a function's id, outgoing words, array bytes, register count, f-register set or signature, or the value's program, source revision or options. `checkEncoding` does the same for the image's header and each function's signature. A step that corrupted the signature would have changed how `runImage` calls the function, with every instruction still validated.
- **Boundary:** `(r, r)` for a register neither code writes holds everywhere, so it is left out of the `ret` boundary. Before, every function carried all 27 convention equations through every instruction.
- **End to end:** `lowerImageStepped(…, { endToEnd: true })` applies a fifth transformation, `rv32.end-to-end`, from the revision to the finished image, whose `ensures` is the lowering's own contract (`rv32.image-agrees`). Its `prepare` makes nothing; it returns the image with the correspondence its `covers` declare.
- Probe 9 (`09-equations-bench.mjs`): the validator against `allocateMach` over the corpus, repeated, for profiling.

### Why
- The end-to-end check through the encoding step's own `ensures` does not work: a contract among a step's `ensures` is verified with that step's correspondence, which here runs from machine code to the image, while the contract's `covers` requirement runs from the program to the image. A separate application from the revision has the right ports and the right correspondence.

### What I measured
- Probe 9 before the boundary change, whole corpus at r0, machine loaded: `50 projects, 135 functions, 9728 physical items, 3458 block visits, largest equation set 61`, `allocate+finish 138.7 ms (min 72.6)   equations 132.5 ms (min 83.4)   ratio 0.96`. The profile attributes 3.6 % of the run to `plainInsn`, which is my step wrapper's cleaning of instructions for JSON, inside the `allocate` arm; so against the bare `allocate` and `finish` the validator costs somewhat more than the step. (After the change: step 10.)

### What warrants a second pair of eyes
- The boundary pruning: `written` collects `rd` of every item of both codes, and `ra` for a call. If a way to write a register exists that is neither, the pruning is unsound. In `MInsn` there is none: `encodeOne` writes only `rd`, and a call's link register.

## Step 10: the checks without the artifacts (`lowerImageValidated`)

The cost numbers of step 7 say the validators are cheap and the published stages are not. So I built the other arrangement the numbers suggest and measured it, instead of only recommending it.

### What I did
- `lowerImageValidated(blocks, options, { manager, check, store, fns, endToEnd })` in `steps.ts`: one cross-IR transformation, `rv32.lower-validated`, from the revision to the image. Its `prepare` runs the four step functions in memory and keeps the stages in a closure; its `ensures` are `rv32.equations` (coalescing, then allocation) and `rv32.decodes` on those stages, then the lowering's own contract (`rv32.image-agrees`). Its correspondence is `coverEntries`, so it is today's `imageCorrespondence` as canonical text, not only as pairs.
- Selection has no check of its own in this arrangement. It is found **by elimination**: allocation and coalescing are proved, encoding is checked word by word, so an image that passes those and disagrees with the evaluator was selected wrongly (or breaks a stated assumption). The disagreeing case is then run on the selected code by the machine interpreter and located (`locateSelection`). The interpreter is used only on a failure.
- Test: three projects give the direct construction's revision and correspondence and publish to a store; every plant (except the coalescing one, on a project that does not coalesce) is named by the step that made it.
- Probe 3 prints, per plant, what `lowerImageValidated` names; probe 5 has the arms `validated-` and `validated`; probe 10 gives the per-function ratio of the equation validator to the bare `allocate` and `finish`.

### Why
- The standing instruction says to build one path for each job. This is a second arrangement of the same step functions and the same validators, not a second validator; it exists because the brief's decision point asks which checks are worth keeping, and the answer depends on what they cost without publication.

### What worked
- `✔ lowerImageValidated: the same image and checks in one transformation; plants named by step`. The selection plants come back as `StepRejected` with step `rv32.select`, check `rv32.image-agrees`, and the statement.

### What didn't work
- A first idea was to add the validators to today's `typed.lower-rv32` through `TransformationOptions.ensures`. Two obstacles: the application's obligations run after the transformation's own, so `rv32.image-agrees` would reject first and name no step; and `compileImage` keeps no stages, so the obligation would have to compile again. A transformation of its own, created per call so its closure can hold the stages, has neither problem.
- I tried to stop leftover test processes with `pkill -f "tests/typed/.*test.mjs"` after stopping a background run. The permission system refused it, rightly: other agents run the same test files on this machine. I listed node processes whose working directory is my worktree instead; there were none.

### What I learned
- The elimination argument turns today's end-to-end check into a selection check, at no extra cost on the success path. It is only as strong as the validators' assumptions; a violated assumption would be blamed on selection.

### What was tricky
- `rejected()` traced a problem's input entity through the chain of step correspondences. In the one-transformation arrangement there is no chain; it now falls back to the instruction's `covers`, which is where the correspondences come from in the first place.

### What warrants a second pair of eyes
- `lowerImageValidated` creates a transformation object per call (the closure over `stages`). The framework's records key on id and version, both fixed, so this is not visible there; but a cache keyed on the object identity of a transformation would miss.

### Code review instructions
- `src/typed/backend/steps.ts`: `lowerImageValidated`, then `firstDisagreement` and `locateSelection`.
- `node --test --test-name-pattern="lowerImageValidated" tests/typed/backend-steps.test.mjs`.

## Step 11: random mutants of allocations, and what they showed about the interpreter

Forced merges test the coalescing use of the validator. For allocation I had ten hand-made plants. Probe 11 (`11-allocation-mutants.mjs`) makes random mutants instead: per function, three of each kind from a seeded generator, each judged by the validator and by runs.

### What I did
- Kinds: `reassign` (one virtual register gets another register of its class, then `finishAllocated` as usual), `drop-glue` (one reload, spill store, save or restore removed), `operand` (one operand of one finished instruction replaced).
- First oracle: the machine interpreter on the mutated physical code against the evaluator, 40 cases.

### What didn't work
- First whole-corpus run: `| operand | 405 | 337 | 60 | 7 | 1 |` and `UNSOUND chess-search/chessSearch operand item 17 addi: rs1 a0 -> a3: runs-only`. A mutant the validator accepts and a run refutes.
- Read by hand with probe 12 (`12-show-stages.mjs chess-search chessSearch 0 30`): item 17 is `addi t0, a0, 0`, the copy of a call's result into `v5`, which is never read (`t0` is overwritten two instructions later). The mutant copies `a3` instead. On the target that is harmless: a dead register gets another dead value. The interpreter faults because `a3` is undefined after the call. **The validator is right and my oracle was too strict**: the interpreter refuses any read of an undefined register, the validator proves that everything observable is equal.
- The same run showed a gap in the other direction: `first-steps/twice drop-glue item 2 (save ra) dropped: validator-only`. The interpreter returned through the host stack and never looked at `ra`, so physical code that loses its return address ran fine. The emulator checks it.

### What I did about it
- Probe 11 now judges by the vendored emulator on the encoded mutant (the target's semantics, with its convention checks); `--strict` keeps the interpreter as judge.
- The interpreter's physical stage now links through `ra`: each call writes a fresh address, and `ret` faults unless `ra` is the address the function was called with; it also checks sp alignment at calls, as the emulator does. Probe 7 after the change: `1349 cases agree exactly, 0 differ, 1 hit a limit`.
- Tests: the interpreter on hand-written code (a register a call does not define, a virtual register never written, a function that calls and does not restore `ra`).

### What I measured
- Emulator as judge, 40 cases, whole corpus (`various/11-allocation-mutants.txt`): reassign 403 mutants: 81 both reject, 38 validator only, 284 both accept, 0 runs only; drop-glue 153: 111, 38, 4, 0; operand 405: 309, 88, 8, 0.

### What I learned
- 284 of 403 reassignments are other valid allocations, and the validator accepts all of them: it does not depend on how the allocator chose.
- It accepts 4 dropped reloads (`sha-chacha/sha256Block drop-glue item 516 (reload) dropped: both-accept`): the scratch register still held the value from the previous reload. A redundant-reload elimination would validate with no change to the validator.
- "Reads no undefined register" and "computes the same observable result" are different properties. The validator establishes the second. The interpreter enforces the first on selected code, where it is the right demand (selection has no business reading a register a call did not define), and it is the wrong oracle for allocation mutants.

### What warrants a second pair of eyes
- The 164 mutants the validator rejects and 40 runs do not refute. The ones I read are real bugs on inputs the cases do not reach (`chessDense`: `srli t0, a0, 28` instead of on the sign word, wrong only for negative arguments; `chessAttacked`: a register that still holds `v1` is overwritten on a path the cases do not take). The 400-case run (`various/11-allocation-mutants-400.txt`) says how many more cases refute; I did not prove the rest by hand.

## Step 12: the cost run, and the decode check made cheaper

Ran `05-cost.mjs --rounds 3` over the corpus at r0, then probes 10, 9 and 8 (commit `4d23dc8`'s build). I stopped the chain after these to change the decode check, so the numbers below are the first run; the report uses the second (step 13).

### What I measured (first run)
```
50 projects, 135 functions, 7541 instructions, 3 rounds; sums of per-project medians in ms (sum of minima - sum of maxima)
  facts           1603.5  (1418.7 - 1868.0)  5.68x compile
  compile          282.4  (228.3 - 479.0)  1.00x compile
  select           116.2  (105.4 - 183.6)  0.41x compile
  allocate         110.8  (88.7 - 158.3)  0.39x compile
  encode            39.6  (34.0 - 72.8)  0.14x compile
  v.select        3582.3  (3142.7 - 4382.8)  12.69x compile
  eval            1104.6  (982.7 - 1427.4)  3.91x compile
  interp          2473.3  (2045.0 - 2981.6)  8.76x compile
  v.equations      142.6  (126.1 - 317.9)  0.51x compile
  v.decode         126.9  (93.6 - 299.8)  0.45x compile
  pending         2388.4  (1985.3 - 3224.1)  8.46x compile
  checked         7977.5  (6537.0 - 10105.6)  28.25x compile
  stepped-        7125.4  (6183.6 - 8623.5)  25.23x compile
  stepped        12621.3  (10722.7 - 17074.6)  44.69x compile
  validated-      4603.5  (4126.0 - 5466.4)  16.30x compile
  validated       8446.2  (7127.1 - 10738.5)  29.91x compile
```
- Probe 10 (per function, minimum of 7 runs, against the bare `allocate` and `finish`): `allocate+finish 55.4 ms   equations 68.4 ms   ratio of sums 1.23`; `per-function ratio equations / step: 10% 1.05  median 1.50  90% 2.23  max 2.84`; by size, 1.53 below 50 items, 1.35 from 50 to 200, 1.09 from 200 to 1000.

### What I learned
- **The decision point applies to two validators.** The equation validator costs 1.1 to 1.5 times the step it checks (more for small functions, where its fixed setup shows). The decode check cost 3.2 times encoding.
- In absolute terms both are small: together 270 ms for the corpus, less than one `compileImage` of it (282 ms), and a thirtieth of today's checked lowering (7978 ms).
- The sampled selection check costs 31 times selection, and two thirds of it is my interpreter (2473 ms against the evaluator's 1105 ms on the same cases).
- `validated` (the step functions, both static validators, then `rv32.image-agrees`) costs 8446 ms against 7978 ms for today's `checked`: 6 % more for a proof of allocation and an exhaustive check of encoding. `stepped` costs 12621 ms: 58 % more than `checked`, and 7125 ms of it is spent before any check runs.
- `facts` (liveness and ranges) cost 5.7 times `compileImage`. Every arm that goes through a fresh manager pays it; it is the largest single cost of an unchecked lowering and has nothing to do with this lane.

### What I did
- The decode check called the disassembler up to three times per word (twice to find relaxed branches, once to compare) and compared `covers` through `canonical`, a JSON encoding per instruction. It now disassembles each word once and compares the lists directly.
- Reading the function for this I found a latent error: whether an item was a relaxed branch was derived from the next item's position, with the image's total as the fallback for a function's last item. No function ends in a branch, so it could not fire, but it was wrong. Pass 1 now records per item whether it found the relaxed form.
- Test: a hand-built function whose branch reaches 4416 bytes: encoding relaxes it (`bne a0, zero, 0x8`, `jal zero, …`), the correspondence maps the one branch to the two words, the check accepts, and rejects the same words against code that branches elsewhere.

### What warrants a second pair of eyes
- No corpus function has a far branch at r0, so before this test the relaxed path of the decode check had never run.

## Step 13: the final cost run, the report

### What didn't work
- The chain I started after step 12 never ran: `(eval):1: no matches found: …/various/acceptance-*.txt`. Under zsh an unmatched glob in `rm -f a b*` aborts the whole command line, so the `&&` chain stopped before its first probe, and the commit it contained did not happen either. The decode change and its test went into the next commit (`a9a973c`, whose message says only "diary step 12"). I restarted the chain without the glob.

### What I measured (the code of the last commit)
- `05-cost.mjs --rounds 3`, corpus at r0 (`various/05-cost-r0.txt`): compile 445, select 207, allocate 263, encode 76, `v.select` 6002, `v.equations` 235, `v.decode` 54, pending 3068, checked 9960, stepped- 9148, stepped 16354, validated- 5928, validated 11097 (ms, sums of medians).
- `v.decode` fell from 127 ms (0.45 of a compile, 3.2 times encoding) to 54 ms (0.12, 0.7 times encoding) with the change of step 12.
- Probe 10: `allocate+finish 64.6 ms   equations 78.8 ms   ratio of sums 1.22`; per-function median 1.53.
- After O2 on ten projects (`various/05-cost-O2.txt`): `v.equations` 0.55 of a compile, stepped 1.82 times checked, validated 0.89 times checked.

### What I learned
- The machine was more loaded than during the first run (`compile` 445 ms against 282 ms), and the ratios between arms held to a few percent (`stepped`/`checked` 1.58 then 1.64, `validated`/`checked` 1.06 then 1.11, `v.equations`/`compile` 0.51 then 0.53). Interleaving the arms inside each round is what makes that so.
- After O2 `validated` measured below `checked` and `validated-` below `pending`. `validated-` does strictly more work than `pending` (it also computes the facts), so this is noise from three rounds; the report says so instead of claiming a saving.

### What I did
- Wrote the report (`reference/02-report.md`): the question and answer, the design, every measurement with its command, what held and what did not, the decision table, what is left out, and what I would do next.

### What was tricky
- Stating the decision without overstating. The equation validator does cost more than its step (1.2 times in sum, 1.5 at the median function), which is the brief's trigger. It is also 2.4 % of today's checked lowering. Both are in the table.

### What warrants a second pair of eyes
- The recommendation rests on `validated`/`checked` near 1.1 at r0. Candela (332 functions) is not in this measurement; F43's open question about its cost applies to `lowerImageValidated` as well.

## Step 14: acceptance on the last code, the remaining probes, closing

The chain of step 13 went on, after the cost probes, to the acceptance commands and then to every correctness probe again, all on the build of the last code change (`a9a973c`; later commits change documents and recorded outputs only).

### What I ran and what it gave
- `npm run check`: clean.
- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`: `no differences from …/various/baselines/main.json`.
- `node --test tests/typed/*.test.mjs`: `tests 213, pass 211, fail 0, skipped 2` (the two Candela tests behind `IRWB_CANDELA=1`); the 11 tests of `backend-steps.test.mjs` are among the passes.
- `tests/framework`: 168 pass. `tests/workbench`: 25 tests, 24 pass, 1 skipped (`IRWB_FULL=1`). `tests/stdlib`: 67 pass. `tests/tensor` without `*-gpu`: 64 pass.
- `npm run format:check`: warns about `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`. `git diff --stat 49603e2` shows none of them changed in this lane; the lane's own files pass `prettier --check`.
- Probe 1, default and IRWB-003 options: `150 compilations, 405 functions, 0 with a difference or a rejection`, twice.
- Probe 2, whole corpus through the runner at r0 and after O2, 40 cases: `100 lowerings, 0 bad`.
- Probe 3: ten plants, each rejected by its step under `lowerImageStepped` and named by its step under `lowerImageValidated`.
- Probe 6 at 40 and at 400 cases: `{"functions":64,"kept":59,"bothAccept":3,"bothReject":48,"onlyValidator":8,"onlyRuns":0}` both times.
- Probe 7: `1349 cases agree exactly, 0 differ, 1 hit a limit`, both option sets.
- Probe 11: no mutant accepted by the validator and refuted by the emulator, at 40 and at 400 cases.

### What I learned
- The 8 forced merges the validator rejects are not refuted by 400 cases either. I read `heat-lab/sort` by hand (`scripts/13-show-coalesced.mjs`): `v3 <- v2` is the inner index `j = i` of an insertion sort; merging them makes the outer loop continue from `j + 1`. Every intermediate value differs, and the array still ends sorted, because the prefix below is already sorted. So "the validator rejects and no run refutes" has a third explanation beside a missed bug and incompleteness: a different computation with the same result. A translation validator rejects those by design.

### What was tricky
- Keeping "the last commit holds the acceptance" true while the measurements kept suggesting changes. I restarted the acceptance four times (after the second pass over the validators, after `lowerImageValidated`, after the evidence method, after the decode check). The order that finally worked was: measurements that may suggest code changes first, acceptance after them, on code I no longer intended to touch.

### What warrants a second pair of eyes
- `equations.ts`: the call rule and the boundary pruning (soundness).
- `steps.ts`, `lowerImageValidated`: the elimination argument blames selection for anything the static validators accept and the image check rejects, including a violated assumption of the validators.
- The cost numbers are from a shared, loaded machine and three rounds; the ratios held within a few percent between two runs, and the report states them at that precision.

### Code review instructions
- Read `reference/02-report.md` first; then `src/typed/backend/steps.ts` (header), `equations.ts` (header, `transfer`), `mach.ts`, `mach-interp.ts`; then the changes in `compile.ts` (`finishAllocated`, `assembleImage`).
- `npm run build && node --test tests/typed/backend-steps.test.mjs` (about two minutes).
- `node ttmp/2026/11/28/IRWB-071-B--*/scripts/03-planted-bugs.mjs regalloc-lab bytecode-vm` for the planted-bug table; `…/scripts/11-allocation-mutants.mjs --per 1 regalloc-lab calls` for a small mutant run; `…/scripts/05-cost.mjs --rounds 2 first-steps regalloc-lab` for the cost arms.
