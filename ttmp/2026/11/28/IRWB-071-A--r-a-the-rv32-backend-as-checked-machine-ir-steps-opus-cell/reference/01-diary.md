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

## Step 2: expose the steps in compile.ts without changing an image

`compileImage` ran finish-with-relaxation and the layout/encoder inline. I split `finish` into `finishCode` (the
code before branch relaxation; every instruction made for an input instruction records its index as `origin`) and
`finish = relax ∘ finishCode`, and moved the layout and encoder into `encodeImage(head, perFn, keep)`, which
`compileImage` now calls. `MInsn` gained the optional `origin` field; `coalesceCopies` and the relaxation's inserted
`j` set it. Nothing that builds an image reads it.

### What I did
- `src/typed/backend/encode.ts`: `MInsn.origin`.
- `src/typed/backend/compile.ts`: `finishCode`, `FrameLayout`, `encodeImage`, `EncodeFn`; exported `compileFunction`,
  `factsFor`, `sigOf` for the steps module.
- `npm run build`; `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` → `no differences` (85 s).
- Commit c6d377d.

### Why
The steps must run the same code as `compileImage`, or "the images are identical" is a coincidence to be tested
instead of a consequence of the construction.

### What worked
The baselines check passed on the first run after the refactor.

### What didn't work
My first scripted rewrite missed `code: relaxBranches(final),` (four-space indentation in the source), so
`finishCode` still relaxed; caught by grepping the result before building.

### What I learned
The image records field order matters for its revision (canonical JSON of the value); `encodeImage` keeps the
exact field order of the old inline code.

### What was tricky
`finish` tags origins through a local `push` that sets `origin` on non-label instructions; the prologue and the exit
sequence are pushed with `out.push` directly, so they have no origin: that absence is what marks frame code.

### What warrants a second pair of eyes
That `origin` really never reaches an image: `encodeImage` copies named fields only.

### Code review instructions
`git show c6d377d -- src/typed/backend/compile.ts`; then the baselines check.

## Step 3: the equation validator (validate.ts), and two probes that it is neither too strict nor vacuous

`validateAssignment(input, output, mode, layout)` implements the Rideau–Leroy check described in the design note:
an alignment pass that turns the two codes into one sequence of steps (matched pairs, deleted copies and jumps,
output-only slot moves, the caller-sp address, frame code, returns), the backward fixpoint over equation sets with
the standard library's `solve` and `setLattice`, and a check pass over the fixpoint that reports the earliest
failure and the instruction that needs the lost value (a forward search for the step that introduces the violated
equation).

### What I did
- `src/typed/backend/validate.ts` (new).
- Probe 02 (`scripts/02-validator-corpus.mjs`): every corpus function at r0 and O2 under `{}`, `{registers: 1}`,
  `{registers: 3, order: 'callee'}`, `{coalesce: true}` (coalescing and the allocation after it) and
  `{spill: 'current', registers: 2}`: **1620 validations, 0 rejected**, 3.1 s of validation in total.
- Probe 03 (`scripts/03-validator-plants.mjs`): planted allocation bugs on five projects at O2 under `{}` and
  `{registers: 2}`: swapped source registers 272/272 rejected, dropped save 17/17, dropped reload 145/190, a second
  value moved onto another's register 259/299. Every one of the 85 accepted mutants was then run through the whole
  image against the evaluator on 100 cases per function: **0 disagree**. The accepted ones are reloads of a value
  already in the scratch register and pairs whose intervals do not overlap: equivalent mutants.
- Commit c5d537d.

### Why
A validator that accepts the corpus could be vacuous; one that rejects mutants could be too strict. The two probes
bound it from both sides: no false rejection on 1620 real allocations, no accepted mutant that changes behaviour on
100 cases per function.

### What worked
The alignment by `origin` with shape checks handled every `finish` special case on the first corpus run: f32 copies
with a spilled side (one `flw`/`fsw` and no copy), deleted copies, jumps to the next label, `jexit` as `ret`.

### What didn't work
- `tsc`: "Variable 'n' is used before being assigned" in the `neededBy` search (a closure over a loop variable);
  replaced the per-step `findIndex` by a precomputed `blockOf` array.
- First draft: the check pass used `solution.in.get(b) !== undefined` as reachability, which is always true; replaced
  by a search from the entry. And `neededBy` ran inside the check pass, before later blocks had facts; the pass now
  computes all facts first and picks the earliest failure after.

### What I learned
- The return needs the result registers itself, not only at the `jexit`: otherwise a restore into `a0` in the exit
  sequence would go unnoticed (the jexit's equation is established before the exit sequence runs).
- A deleted `jexit` must fall through to an `exit` label that exists; my first draft also accepted "falls off the
  end", which would accept a function that returns by running past its last instruction.

### What was tricky
Where a deleted copy sits among its group's spill code: it may be placed anywhere inside its group, because nothing
else of the input executes there; I place it after the loads and before the first store.

### What warrants a second pair of eyes
The memory assumptions in the module comment: the validator does not bound the input's frame-array accesses through
computed addresses, and trusts the callee to preserve s-registers and write only the caller's outgoing area.

### Code review instructions
Read `validate.ts` top to bottom (the module comment is the specification). Re-run probes 02 and 03.

## Step 4: rv32.mach and the four steps (mach.ts, steps.ts); probe 04

`rv32.mach` is a v6 IR with an adapter (entities `fn:NAME`, `mi:NAME.k`; `contains` relations). `steps.ts` defines
`typed.select`, `typed.coalesce`, `typed.allocate` and `typed.encode` as `CrossTransformation`s and
`lowerImageInSteps`, which applies them in order through the one runner.

### What I did
- `src/typed/backend/mach.ts`, `src/typed/backend/steps.ts` (new).
- The selection check `rv32.mach-agrees` is a `differential` like `rv32.image-agrees`, whose subject run is the
  reference image (`referenceImage`: every virtual register spilled, `finishCode`, `encodeImage`), cached per value;
  the reference allocation is also validated by the equation validator before the sampled run.
- `ensures` that need the manager (the two differentials) are `EnsuresCheck`s calling `manager.checkInvariant`,
  with the manager passed in the step's params; the program reaches the encode step's check through the
  application's `inputs`.
- Probe 04 (`scripts/04-steps-corpus.mjs`): on first-steps, pressure, calls, records and f32-dsp, under four option
  sets, with every check: 40 lowerings, every image revision equal to `lowerToImage`'s and every composed
  correspondence the same relation as `imageCorrespondence`.
- Commit (steps).

### Why
Cross transformations are the framework's concept for a step from one IR to another; each step's correspondence is
explicit, so the runner completes it over both projections and `composeCorrespondence` composes the chain.

### What worked
The composed correspondence equals today's as a relation without any special case: spill code inherits the covers
of the instruction it serves, frame code is mapped from the function, and deleted copies are `removed` on both paths.

### What didn't work
- `tsc`: "Property 'resolve' is missing" for the adapter; added `resolveMachEntity` with a per-value index.
- `IRError: Unknown traced entity mi:gcd.4`: a failure at a deleted copy has no output instruction; the validator
  now reports points as `{ output?, input? }`, and the trace runs through the input's chain for an input point.

### What I learned
An `EnsuresCheck` has no manager in its context; a contract does, but a contract's correspondence requirements are
checked against the step's own correspondence (mach → image), which cannot name the program's entities. Passing
the manager in params is the smallest way to run a recorded invariant from a cross step's `ensures`.

### What was tricky
`IR data cannot contain undefined`: `finish` leaves `rs1: undefined` on copies of instructions; `plainInsn` drops
undefined fields before an instruction enters an IR value.

### What warrants a second pair of eyes
Manager-in-params (`StepParams.manager`): it works, but it is a workaround for the missing "manager in
EnsuresContext" (see the report's framework notes).

### Code review instructions
`steps.ts`: `originEntries`, `referenceImage`, `machAgrees`, then the four step definitions and `lowerImageInSteps`.

## Step 5: the planted-bug fixture and the test file; the first full run

`tests/typed/backend-steps-plants.mjs` holds the plants (each a mutation of one step's output through the test-only
`Plant` parameter, chosen by the code's structure: the first branch, the first `add`, the copy the coalescer kept,
the last reload, the first pair of overlapping intervals, the first interval that spans a call).
`tests/typed/backend-steps.test.mjs` checks the steps' declarations, the whole corpus at r0 and O2 (pending: image
revision and correspondence relation equal to `lowerToImage`'s), the IRWB-003 options, a fully checked and published
run, the validator over five larger projects under four option sets, the reference allocation's validity, and one
test per plant: today's end-to-end check rejects the planted image (the bug is real), the stepwise path rejects it at
the expected step, nothing is published, and for the exact validators the blamed instruction traces to statements
that equal its own `covers`.

### What I did
- Probe 05 (`scripts/05-planted-bugs.mjs`) prints the table for the report.
- Probe 06 (`scripts/06-find-coalesce-plant.mjs`) lists where coalescing happens: my first plant project
  (regalloc-lab) had no copy left after coalescing, so the plant was a no-op and was accepted, correctly; gcd keeps
  two interfering copies, so the plant moved there.
- Background run of probe 04 with every check over the whole corpus (old encode step, before step 6):
  **400 lowerings** (50 projects × r0/O2 × 4 option sets), **0 differences, 0 rejections**.
- `node --test tests/typed/backend-steps.test.mjs`: 12/12 pass (221 s; the whole-corpus test is 169 s of it).
- Commit 7e02da2.

### What didn't work
- The first trace was always null: an `EnsuresCheck`'s evidence reaches `PassError.evidence` directly, not under
  `.evidence`.
- The across-a-call plant first gave the value `t0`, which another value already used; the validator rejected it,
  but as "t0 is overwritten", not as the call. The plant now picks a caller-saved register no value of the function
  uses, and the rejection reads "the call destroys t2, which holds v0".

### What I learned
A plant must be checked to be a bug (the end-to-end assertion in each test): two of my first candidates were not.

### What warrants a second pair of eyes
The selection plants are rejected by a sampled check, which localizes to the function and the failing cases only.

### Code review instructions
`node --test tests/typed/backend-steps.test.mjs`; `node ttmp/2026/11/28/IRWB-071-A--…/scripts/05-planted-bugs.mjs`.

## Step 6: an exact check for the encode step (encode-check.ts)

The design note left the encoder checked only end to end. With time left I added `rv32.encoding-faithful`: every
image word, read back by the disassembler `decode` (independent code from `encodeOne`), must give the text the
physical instruction predicts (`expectedText`), with targets resolved from the code's own labels and the image's
entries; an expanded branch must read as the inverted branch over the next word plus `jal zero` to its target. It
runs before `rv32.image-agrees` in the encode step's `ensures`. A seventh plant swaps a branch's rs1/rs2 fields.

### What I did
- `src/typed/backend/encode-check.ts` (new); `steps.ts`: the check, the `encoded` plant hook, reason prefixes.
- Probe 08 (`scripts/08-encoding-corpus.mjs`): the check on the whole corpus (see step 7 for the result).
- Probe 05: the branch plant is rejected by `typed.encode`: `reads "blt t2, t1, 0x18", expected "blt t1, t2,
  0x18"`, at `insn:sort+0xc`, traced to `s:sort.3 (br_if)`; end to end it is "38/40 sampled cases disagree".

### What didn't work
A scripted edit asserted on an `obligations` block that prettier had reflowed, and aborted before writing; the
second script applied half the edits. I re-applied the missing ones (the plant hook) and checked with grep.

### What I learned
The disassembler prints pseudo-instructions (`fmv.s` for `fsgnj.s` with equal sources, `ret`), so `expectedText`
must produce the same pseudo forms.

## Step 7: the suites, the corpus runs and the cost measurement

### What I did
- Suites (on commit 26838e9's code, the encode check in place): `tests/framework` + `tests/stdlib` 235/235;
  `tests/typed` 213 pass, 2 skipped (the Candela tests gated on `IRWB_CANDELA=1`), 0 fail of 215;
  `tests/workbench` + `tests/tensor` (without `*-gpu`) 88 pass, 1 skipped, 0 fail of 89.
- Probe 08 over the whole corpus: 400 images, the encoding check rejects none, 1407 ms in total.
- Probe 07 (`REPS=5`, interleaved, rotating order) → `various/07-cost.json`; probe 09 (encode against its check)
  → `various/09-encode-cost.json`. Totals over the corpus at O2 (medians): compile 3614 ms, select 113, allocate 77,
  coalesce 103, encode 39; v.allocate 282 (3.7× its step), v.coalesce 97 (0.94×), v.encode 25 (0.64×), v.select
  4181 (37×), e2e 2958, the stepwise path with checks pending 11791 (3.3× compile).
- Probe 09's first run showed v.encode at 1.6× encode on chess-search: `checkEncoding` filtered all image
  instructions per function (quadratic in functions). It now slices each function's contiguous range; chess-search
  29.4 → 12.9 ms, the corpus 43.0 → 24.6 ms. Re-ran probe 08 on three projects: no rejection.
- Wrote `reference/02-report.md`.

### Why
The decision point asks for each validator against the step it checks; the compile time alone would hide that
`compileImage` is mostly the solving of liveness and ranges.

### What I learned
- `compileImage`'s time is 95 % facts: select plus allocate are 190 ms of 3614. Every validator looks large against
  "the step" and small against "the compile"; the report gives both.
- The selection check is the costliest and the least needed: with coalescing, allocation and encoding proved, a
  failing end-to-end check already blames selection by elimination.

### What warrants a second pair of eyes
The cost of the stepwise path (3.3× compile with checks pending) is framework overhead of intermediate artifacts;
the recommendation (validators as `ensures` of the single lowering) is not built or measured here.

### Code review instructions
`REPS=5 node ttmp/2026/11/28/IRWB-071-A--…/scripts/07-cost.mjs > out.json`; read the rows with the spreads.

## Step 8: final checks on the last code commit (58cb05c)

- `npm run build`, `npm run check`: clean. Prettier on every file I created or changed: clean (`index.ts` was
  reformatted after my export block). `npm run format:check` still lists six files I did not touch
  (framework/core/data.ts, framework/ir/store.ts, typed/candela-render.ts, typed/evaluate.ts, typed/ir.ts,
  typed/model.ts): they were unformatted before this lane.
- `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`: `no differences`.
- `node --test tests/typed/backend-steps.test.mjs`: 13/13 after the last change to `encode-check.ts`; the other
  suites were run on 26838e9 (step 7), whose code differs from the last commit only in `checkEncoding`'s
  per-function slice and `index.ts` formatting.
- The coordinator's tickets (IRWB-039, IRWB-068): no changes (`git diff --stat 49603e2 -- …` is empty).
- `src/framework/`, `src/stdlib/`, `src/workbench/` unchanged, so the site build is not required.
