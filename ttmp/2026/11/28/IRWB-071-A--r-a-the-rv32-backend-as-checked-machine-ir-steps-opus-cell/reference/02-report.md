---
Title: 'Report: the RV32 backend as checked machine-IR steps (R-A, Opus cell)'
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
Summary: "Four checked steps on a machine IR rv32.mach; one Rideau-Leroy equation validator for coalescing and allocation, an exact disassembler check for encoding, a sampled check for selection through a trivially correct reference allocation. Images byte-identical; seven planted bugs each rejected at their step; cost measured."
LastUpdated: 2026-11-28T12:00:00-05:00
WhatFor: "The lane's result for the coordinator: question, design, measurements, what held, what next."
WhenToUse: "Comparing the R-A cells, or deciding which backend validators to keep."
---

# Report: the RV32 backend as checked machine-IR steps

## The question

Can selection, coalescing and register allocation each be a checked transformation on a machine IR, with a small
validator grounded in standard theory, so that a planted backend bug is rejected by the step that made it and traced
to its source statement, at a cost that allows running it?

## Answer in one paragraph

Yes for coalescing, allocation and encoding; partly for selection. The backend now exists a second time as four
cross-IR transformations on a new IR `rv32.mach` (`typed.select`, `typed.coalesce`, `typed.allocate`,
`typed.encode`), running the same code as `compileImage`, so its image is byte-identical on the whole corpus
(baselines unchanged, plus 400 stepwise lowerings compared). One translation validator after Rideau and Leroy (an
equation dataflow over the output code, solved with the standard library's fixpoint solver) checks both coalescing
and allocation exactly, for every run; an independent disassembler check proves every image word reads as its
machine instruction. All three reject their planted bugs at their own step, name the instruction, and trace it to a
`typed.blocks` statement through the composed correspondences. Selection is checked by sampling (the reference
image under a spill-everything allocation that the equation validator itself proves correct), and that check
localizes a bug only to the function and the failing cases. The exact validators cost less than or about as much as the steps they check (coalescing 0.94×, encoding 0.64×), except allocation's (3.7× the linear scan, but 8 % of the whole compile, about a tenth of today's sampled end-to-end check). The sampled selection check costs 37× selection and more than the end-to-end check, and adds nothing the end-to-end check plus the exact validators do not already give by elimination; I would not keep it on by default.

## Design (as built)

```
typed.blocks --typed.select---> rv32.mach (virtual)   ensures rv32.mach-agrees      sampled (40 cases/fn, seed 7)
             --typed.coalesce-> rv32.mach (virtual)   ensures rv32.assignment-valid exact (equations)   [only if a function coalesces]
             --typed.allocate-> rv32.mach (physical)  ensures rv32.assignment-valid exact (equations)
             --typed.encode---> rv32.image            ensures rv32.encoding-faithful exact (disassembler)
                                                              rv32.image-agrees     sampled (the end-to-end check)
```

- **`rv32.mach`** (`src/typed/backend/mach.ts`): per function the step's `MInsn[]` (labels included), the selection
  facts later steps read (`fregs`, `localReg`, `hints`, `outgoing`, `arrays`, `leaf`, the IRWB-003 variant choice and
  the block frequencies coalescing orders copies by), and after allocation the frame facts. Entities `fn:NAME` and
  `mi:NAME.k`; `contains` relations; an adapter, so it is published, diffed and traced like any IR.
- **The steps** (`src/typed/backend/steps.ts`) are `CrossTransformation`s run by the one runner. Selection reads
  liveness and ranges only through its declared `needs`. `lowerImageInSteps(blocks, options, { manager, check?,
  store?, plant?, pending? })` applies them; a rejection throws `StepRejected` with the step, the reason, the
  evidence and the trace. `lowerToImage` and `lowerImageChecked` are unchanged.
- **Same code, same image.** `compile.ts` was refactored only to expose the pieces: `finishCode` (finish before
  branch relaxation, tagging each instruction's `origin`) and `encodeImage` (layout and encoding), which
  `compileImage` now calls. Under the IRWB-003 options the select step re-runs the existing variant choice to learn
  which variant to select.
- **Correspondence.** select from `covers`; the others from `origin` (spill code and the caller-sp address from the
  instruction they serve, frame and exit code from the function, deleted copies and jumps `removed`, every input
  entity explicitly mentioned because positional ids coincide across stages). Composed, it is the same relation as
  `imageCorrespondence` (same source-to-target pairs, same unreached targets) on every corpus project; relation
  names differ (`covered-by > rewritten > ...`), so the comparison is on pairs, as the brief's "equals" must mean.

### The validators

| Step | Check | Theory | Assurance |
|---|---|---|---|
| select | `rv32.mach-agrees`: the virtual code under a reference allocation (every virtual register in its own slot) agrees with the evaluator, `rv32.image-agrees`'s cases and verdict | differential testing; the reference allocation is validated by the equation validator first | sampled (`checked-sampled`) |
| coalesce | `rv32.assignment-valid` (virtual mode): the coalesced code is a correct renaming, every deleted copy redundant | Rideau & Leroy, CC 2010: backward dataflow of equations `value = location`, copy rule, kill check | exact for the run (`method: 'exact'`) |
| allocate | `rv32.assignment-valid` (physical mode): plus spill reloads/stores as slot moves, the frame, callee-saved and `ra` obligations at returns, call clobbers | same | exact for the run |
| encode | `rv32.encoding-faithful`: every word, read by the disassembler `decode`, is the text the physical instruction predicts, targets resolved from the code's labels; relaxed branches read as inverted branch + `jal` | translation validation by an independent decoder | exact for the run |
| encode | `rv32.image-agrees` (unchanged) | differential testing | sampled |

The equation validator (`src/typed/backend/validate.ts`) trusts nothing the allocator says: it reads only the two
codes. `origin` tags give the alignment, but each output instruction is interpreted by its own shape (a matched
instruction must have the input's op, immediate, target, callee, rounding mode and physical uses; spill code must be
a slot load or store in the spill area; frame code a frame adjustment, save or restore), origins must be monotone,
and every input instruction must be matched or be a deletable copy or a jump to the next label. The facts are the
least fixpoint over `setLattice` (stdlib `solve`); the failure conditions are monotone, so they are checked once on
the fixpoint. A failure names where the condition fails and, by a forward search for the step that introduces the
violated equation, the instruction that needs the lost value.

Assumptions the validator states (its supported domain): the callee preserves s0–s11, fs0–fs11 and sp and writes the
caller's memory only in its outgoing area; the input never writes sp; the input's direct sp-relative accesses stay
below the spill area (checked), its frame-array accesses through computed addresses are not bounded.

## Measurements

All commands run from the worktree root after `npm run build`; scripts are in this ticket's `scripts/`.

### Images and correspondence unchanged

- `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`: `no differences` (after the compile.ts
  refactor, commit c6d377d, and again on the last commit).
- `CHECK=1 node scripts/04-steps-corpus.mjs` (log `various/04-steps-corpus-checked.log`): 50 projects × r0/O2 ×
  options `{}`, `{registers: 2}`, `{coalesce: true}`, `{chains, coalesce, homes}` = **400 stepwise lowerings with
  every check: 0 image differences, 0 correspondence differences, 0 rejections** (run before the encoding check
  existed). `node scripts/08-encoding-corpus.mjs` (log `various/08-encoding-corpus.log`): the encoding check on
  the same 400 images: **0 rejected**, 1407 ms in total.
- `node scripts/02-validator-corpus.mjs`: the equation validator on every corpus function at r0 and O2 under five
  option sets (allocation, and coalescing then allocation): **1620 validations, 0 rejected**.

### The validator is not vacuous

`node scripts/03-validator-plants.mjs` (5 projects at O2, options `{}` and `{registers: 2}`):

| Mutation of the allocated code | Planted | Rejected | Accepted, then run 100 cases/fn end to end |
|---|---:|---:|---|
| source registers of an instruction swapped | 272 | 272 | — |
| a callee-saved register's save dropped | 17 | 17 | — |
| a spill reload dropped | 190 | 145 | 45: all agree (the value was still in the scratch register) |
| a second value moved onto another's register | 299 | 259 | 40: all agree (the intervals do not overlap) |

No accepted mutant disagreed with the evaluator: the accepted ones are equivalent mutants, as the theory predicts.

### The planted-bug table

`node scripts/05-planted-bugs.mjs`; the same plants are tests in `tests/typed/backend-steps.test.mjs` (fixture
`tests/typed/backend-steps-plants.mjs`). "End to end" is today's only check, `rv32.image-agrees` on the final image,
run on the same planted lowering with the step checks pending.

| Bug (project, options) | Rejected by | What the rejection says | Traced statement | End to end today |
|---|---|---|---|---|
| selection: a loop branch inverted (gcd) | `typed.select` (sampled) | `rv32.mach-agrees: 36/40 sampled cases disagree` | function `gcd` only | 36/40 disagree |
| selection: `add` selected as `sub` (checksum) | `typed.select` (sampled) | `39/40 sampled cases disagree` | function only | 39/40 disagree |
| coalescing: an interfering copy merged (gcd, `coalesce`) | `typed.coalesce` | `v1 is overwritten while it holds v0 (at mi:gcd.2, needed by mi:gcd.4)` | `s:gcd.0` (set) | 40/40 disagree |
| allocation: a spill reload dropped (pressure, `registers: 1`) | `typed.allocate` | `v26 is defined here into t5 but expected in t6 (at mi:mixer.80, needed by mi:mixer.82)` | `s:mixer.10` (return) | 40/40 disagree |
| allocation: two live values in one register (pressure) | `typed.allocate` | `a0 is overwritten while it holds v0 (at mi:mixer.3, needed by mi:mixer.24)` | `s:mixer.10` (return) | 39/40 disagree |
| allocation: a value live across a call in a caller-saved register (calls) | `typed.allocate` | `the call destroys t2, which holds v0 (at mi:energy.12, needed by mi:energy.29)` | at `s:energy.0` (set), needed by `s:energy.5` (return) | 39/120 disagree |
| encoding: a branch's register fields swapped (sort) | `typed.encode` (exact) | `insn:sort+0xc reads "blt t2, t1, 0x18", expected "blt t1, t2, 0x18"` | `s:sort.3` (br_if) | 38/40 disagree |

In every row the step that made the bug rejects it and nothing is published; for the exact validators the traced
statements (`traceEntity` over the inverted step correspondences, through a pending application of the rejected step
for its candidate's correspondence) equal the blamed instruction's own `covers`, which the test asserts.

### Cost

`REPS=5 node scripts/07-cost.mjs > various/07-cost.json` and `REPS=5 node scripts/09-encode-cost.mjs`: every corpus
project at O2, default options (coalescing under `{coalesce: true}`, on the functions whose variant choice takes it),
5 repetitions interleaved per project in a rotating order, medians summed over the 50 projects (per-project medians
and min–max spreads are in `various/07-cost.json`). The machine was shared and loaded; read the ratios, not the
milliseconds.

| Measured | Total ms | Against the step it checks | Against `compileImage` |
|---|---:|---:|---:|
| `compileImage` (today's whole backend, liveness and ranges solved inside) | 3614.4 | | 1 |
| select (the algorithm, facts given) | 112.9 | | 0.03 |
| allocate + finishCode | 76.9 | | 0.02 |
| coalesceCopies (coalescing functions) | 102.6 | | |
| relaxBranches + encodeImage | 38.6 | | 0.01 |
| **v.allocate** (equations, exact) | 282.2 | **3.7×** | 0.078 |
| **v.coalesce** (equations, exact) | 96.5 | **0.94×** | |
| **v.encode** (disassembler, exact) | 24.6 | **0.64×** | 0.007 |
| **v.select** (reference image + 40 cases/fn, sampled) | 4181.3 | **37×** | 1.16 |
| e2e `rv32.image-agrees` (40 cases/fn, today's checked lowering) | 2957.6 | | 0.82 |
| the four steps through the runner, checks pending | 11790.8 | | 3.3 |

The largest project, chess-search (50 functions, 3269 instructions): compile 788.5 ms [473–1148], allocate 33.3,
v.allocate 120.8 [92–185], v.select 2335 [1508–3288], e2e 1987 [868–2751], steps pending 5636.

What the numbers support:

- `compileImage` is dominated by solving liveness and ranges on `typed.blocks` (select and allocation together are
  5 % of it), so "the step" is small and every validator looks expensive against it. Against the compile, the three
  exact validators together cost 11 %.
- **Decision point.** Only the allocation validator costs more than its step (3.7×); it is the one that gives a
  proof per run, it costs a tenth of the end-to-end sampled check and 8 % of the compile. Keep it. Keep the
  coalescing and encoding validators (cheaper than their steps). The selection check costs more than the end-to-end
  check (the spill-everything code runs longer, and its image is built per run) and detects the same bugs on the
  same cases; once coalescing, allocation and encoding are proved, a failing end-to-end check already says
  "selection" by elimination. Do not run it by default; run it only to confirm an attribution.
- The stepwise path itself costs 3.3× the compile with every check pending: three intermediate artifacts per
  lowering (hashing, entity projections, the completed and validated correspondences) and the facts through a fresh
  manager. That cost is the framework's, not the validators'.

## What held and what did not

- **Held:** byte-identical images (by construction and measured); one validator for two steps (coalescing and
  allocation are both "is this a correct register assignment"); exact, per-run checks of coalescing, allocation and
  encoding with instruction-level localization traced to statements; the composed correspondence equal to today's
  as a relation.
- **Did not hold:** instruction-level localization for selection. A sampled differential names the function and
  the failing cases; below that it needs a state correspondence at statement boundaries (see Later).
- **Weaker than it looks:** the selection check shares `finishCode` and the encoder with the real path. Both are
  checked on that path by their own exact validators, and the reference allocation is proved by the equation
  validator on every run, so a disagreement is selection's; but it is sampled.

## Framework notes (machinery built in the domain)

- **The equation validator lives in the backend.** Its core (equation sets, the copy rule, the kill check, the
  check-on-fixpoint) is standard translation-validation dataflow, solved on the standard library's `solve` and
  `setLattice`; its transfer functions are RV32 semantics. It has two clients, both in this domain (coalescing and
  allocation), so the library's admission rule (two clients) is not met across domains; a second backend would be
  the second use.
- **Missing: the manager in `EnsuresContext`.** A cross step's `ensures` that must run a recorded invariant
  (`rv32.mach-agrees`, `rv32.image-agrees`) cannot use a v6 contract, because the runner checks a contract's
  correspondence requirements against the step's own correspondence (mach → image), which cannot name the program's
  entities. I passed the manager in the step's params (`StepParams.manager`). Proposed change: `EnsuresContext`
  carries the application's `manager` (optional), so an `ensures` can call `manager.checkInvariant`.
- **Missing: relational equality of correspondences.** `composeCorrespondence` composes relation names
  (`a > b`), so two chains that relate the same entities are not canonically equal. The test compares pairs
  (`relation()` in the test file). A `sameRelation(a, b)` (or `pairsOf`) in `framework/ir/correspondence.ts` would
  serve this and lowering.test's chain comparisons. Not added: the framework was out of this lane's need.

## Tests changed

No existing test was changed. New: `tests/typed/backend-steps.test.mjs` (13 tests) and its fixture.

## Later

- Selection localized to the statement: an interpreter for `rv32.mach` on virtual registers, run in lockstep with the
  evaluator, comparing locals (`localReg`) at block boundaries; or symbolic per-block equivalence for a proof.
- A reference allocation for functions whose spill-everything frame exceeds 2032 bytes (none in the corpus: max 368
  virtual registers, 1472 bytes); today `finishCode` refuses such a frame and the select step's check fails.
- `lowerImageChecked` as the composition of the steps (its result type and the canonical correspondence comparison
  of its callers would have to change).
- Bounding frame-array accesses through computed addresses in the equation validator's memory model.

## What I would do next

1. Keep the three exact validators and make them cheap to run on every compile: run them as additional `ensures` of
   today's single `typed.lower-rv32` transformation, on the per-step codes it already computes, instead of
   publishing three intermediate artifacts (the stepwise path is the diagnostic form, 3.3× the compile).
2. Replace the selection check by attribution by elimination (end-to-end fails, the exact validators pass), and
   build the lockstep interpreter for `rv32.mach` only if statement-level localization for selection is wanted.
3. Add `manager` to `EnsuresContext` and a relational comparison of correspondences to the framework (both
   proposed above), then drop `StepParams.manager`.
4. Make `lowerImageChecked` the composition (an option, so F43's callers keep their signature).
