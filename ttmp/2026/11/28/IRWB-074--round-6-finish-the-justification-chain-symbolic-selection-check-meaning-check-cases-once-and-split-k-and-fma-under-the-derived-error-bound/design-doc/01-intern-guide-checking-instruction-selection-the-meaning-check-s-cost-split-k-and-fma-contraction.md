---
Title: 'Intern guide: checking instruction selection, the meaning check''s cost, split-K and FMA contraction'
Ticket: IRWB-074
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Round 6: an exact symbolic check of RV32 instruction selection (J1), the meaning check's case cost and the Candela digest failure (J2), split-K and parallel reductions under the derived bound (T10), and checked FMA contraction (T11). For each lane: the problem, the theory, today's code, a proposed design, the files it owns, its acceptance and its decision points."
LastUpdated: 2026-11-28T13:39:15.556184327-05:00
WhatFor: "Read before working in a round 6 lane, or before reviewing one."
WhenToUse: "Starting J1, J2, T10 or T11; comparing their cells; deciding the scope questions in the last section."
---

# Intern guide: checking instruction selection, the meaning check's cost, split-K and FMA contraction

This guide is written against branch `research/r5` at commit `9ada638`. Each code reference was read at that commit. Anything described as a *proposal* is a design for a lane to build, test or reject; it does not exist in the code yet. Measured numbers come from earlier tickets, and each one names its source.

## 1. What this round is for

The IR Workbench compiles two languages on one framework, and it checks each step of compilation. **Typed** is a small statically typed language compiled to 32-bit RISC-V (RV32). **Tix** is an index-notation tensor language compiled to CUDA. Every optimization is a *checked transformation*: the framework runs the transformation, then runs a contract that compares what it produced with what it consumed, and the result is published only if the contract holds. Round 6 has four lanes. Two of them close gaps in what the checks prove on the Typed side. The other two make Tix kernels faster in ways that change rounding, which became checkable once round 5 derived a sound error bound.

| Lane | Ticket | Question | Cells |
|---|---|---|---|
| J1 | IRWB-075 | Can RV32 instruction selection be checked *exactly*, on every run, by evaluating each block symbolically, and what does that cost? | Opus (A), Codex Sol low (B) |
| J2 | IRWB-076 | Can the Typed meaning check stop regenerating and hashing every case of the program on every check (F45), stop crashing on Candela (F46), and re-check only the call closures an edit touches? | Codex Astra low |
| T10 | IRWB-077 | Can a split sum be lowered to split-K and to block- and warp-parallel reductions that are exact against the split program, and how much faster is that? | Opus (A), Codex Sol low (B) |
| T11 | IRWB-078 | Can multiply-add pairs be fused into FMA instructions by a checked pass, with an exact f32 meaning for the fused operation, and how much faster and how accurate is that? | Opus (A), Codex Astra low (B) |

J1 and J2 finish the *justification chain*: the record, for every step from source to machine code, of what was checked and how strongly. After round 5, every RV32 backend step but selection is checked exactly. Selection is checked by sampling, and the Typed meaning check costs far more than the edit it checks. T10 and T11 are the tensor stages that the derived error bound unblocked (BACKLOG T10 and T11).

## 2. Background you need, and where to read the rest

This guide does not repeat the earlier guides. Read them for the framework itself:

- **The framework and its vocabulary** (artifacts, IRs, adapters, transformations, contracts, correspondence, derivations, the runner): the IRWB-059 guide, `ttmp/2026/11/28/IRWB-059--v7-phase-4b-rules-over-a-term-signature-lowering-as-cross-ir-transformations-staged-choice/design-doc/01-intern-guide-the-ir-workbench-and-phase-4b-term-rules-cross-ir-lowering-staged-choice.md`. Its sections on term rules (`src/stdlib/term`) matter for J1.
- **Attribution as queries, and the E1 benchmark** (the cost of checking one edit): the IRWB-064 guide, `ttmp/2026/11/28/IRWB-064--.../design-doc/01-intern-guide-attribution-and-classification-as-queries-the-e1-benchmark-and-the-unused-engines.md`. E1 is J2's measure.
- **Round 5** (the core runtime on the analysis path, checked lowering by default, the machine IR and its validators, the e-graph, the derived error bound): the IRWB-068 guide, `ttmp/2026/11/28/IRWB-068--.../design-doc/01-intern-guide-incremental-checking-checked-lowering-a-checked-backend-equality-saturation-and-tolerance-calibration.md`. Every lane builds on one of its parts.
- **The whole v7 framework in one narrative:** the vault report `Projects/2026/11/28/PROJECT REPORT - IR Workbench - Framework v7 - Derivations, One Runner, Cross-IR Lowering, Decisions as Data and a Standard Library - A Technical Deep Dive.md` in the Obsidian vault.

Four ideas recur in every lane. Here they are briefly, so that you can read the lanes in any order.

1. **A relation.** Every transformation declares how its output must relate to its input. `exact` means the output computes the same results bit for bit. `tolerance` (Tix only) means the output's f32 results stay within an allowed error of the *origin's* f64 results. The origin is the program as the user wrote it, before any pass.
2. **A differential check.** Most meaning contracts are differential tests. They generate cases (inputs), run a *baseline* side and a *subject* side on each case, and compare the outcomes. The framework's implementation is `differential` in `src/framework/contracts/differential.ts` (line 105). Its evidence records how the cases were chosen. `assuranceOf` (line 412) maps that evidence to an *assurance*: `checked-sampled` for sampled cases, `checked-exact` for an exhaustive or exact method. The `Assurance` type in `src/framework/contracts/types.ts` (line 169) also has `proof`.
3. **The baselines are the oracle.** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions of every Tix program. A lane that changes any of them has changed existing behaviour. New behaviour goes behind a new option, pass or pipeline.
4. **Facts are premises.** Passes and the backend read analyses such as liveness and value ranges through declared needs. A check that relies on a fact must name that fact, so that the evidence states what it assumed.

## 3. Rules that apply to every lane

### 3.1 Ownership

The lanes run at the same time, in separate worktrees branched from `r6-base`. Each one owns a disjoint set of files, so that the coordinator can merge them. This table is the scope the briefs give (`various/prompts/r6-*/common.md` under the IRWB-039 ticket). Section 9 describes two places where T10 and T11 need each other's files, and proposes how to resolve them.

| Lane | Owns | Must not change |
|---|---|---|
| J1 | new modules in `src/typed/backend/`; `src/typed/backend/steps.ts` (to plug the check in); additions to `src/typed/rules/decide.ts`; domain-independent additions to `src/stdlib/term/`; tests | `src/framework/`, `src/typed/evaluate.ts`, `src/typed/analyses.ts`, `src/tensor/` |
| J2 | `src/framework/contracts/differential.ts`, `src/framework/contracts/analysis-manager.ts`, `src/framework/core/` (only if the cache needs it), `src/typed/evaluate.ts` and `src/typed/cases-strong.ts` (case generation only), the Typed meaning-check definition; tests | `src/typed/backend/`, `src/typed/rules/`, `src/tensor/` |
| T10 | `src/tensor/schedule.ts`, `strategy.ts`, `cuda-contraction.ts`, new reduction-lowering modules under `src/tensor/`, `src/tensor/cuda-source.ts` (reduction emission only); tests | `src/tensor/passes.ts`, `evaluate.ts`, `error-bound.ts`, `ir.ts`, `model.ts`, `src/framework/`, `src/typed/` |
| T11 | `src/tensor/ir.ts`, `model.ts` (the `fma` operation), `evaluate.ts`, `error-bound.ts`, `passes.ts` (the new pass), `src/tensor/cuda-source.ts` (`fma` emission only); tests | `schedule.ts`, `strategy.ts`, `cuda-contraction.ts`, `src/framework/`, `src/typed/` |

### 3.2 Acceptance common to all lanes

- The baselines check prints `no differences`.
- `tests/typed`, `tests/framework`, `tests/workbench`, `tests/stdlib`, and `tests/tensor` (except the `*-gpu.test.mjs` files) pass, run one file at a time with `node --test tests/<dir>/<name>.test.mjs`.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if the lane changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
- Each cell writes a short design note and commits it before changing code. It keeps a diary in its ticket and puts every probe in its ticket's `scripts/` directory.

### 3.3 Sharing the machine and the GPU

Other agents share this machine. **Never kill processes by name or pattern** (`pkill -f`, `killall`). Kill only the exact PIDs you started. Two round 5 cells used `pkill -f` and could have killed other cells' processes. Never use `git stash` either: every worktree shares one stash stack.

T10 and T11 share one GPU: an NVIDIA GB10 (`sm_121`) on the machine `bling`, reached over ssh by `tools/cuda-remote.mjs`. The sharing rule follows from how that tool works:

- `tools/cuda-remote.mjs` copies the source, compiles it once per content hash on the remote machine (a per-hash `flock` serializes compilation), then runs it.
- With `--timed`, the run holds an exclusive `flock ~/irwb-cuda/.gpu.lock` (`tools/cuda-remote.mjs` line 110), so timing runs never overlap.
- `runCudaBatch` in `src/tensor/cuda-runtime.ts` adds `--timed` whenever the caller asks for `benchmark: true` (line 133). T6's timing harness, which calls `runTixCuda(..., { benchmark: true })`, therefore always times under the lock.
- **Correctness runs may overlap; every timing run must use `--timed`.** A timing taken without the lock can include the other lane's kernels and is not evidence.

## 4. J1: checking instruction selection exactly

### 4.1 What selection does, and how it is checked today

Instruction selection turns each block of a Typed function into RV32 machine instructions on virtual registers. The input is the `typed.blocks` IR (`src/typed/ir.ts` line 292). A function is a list of blocks (`BlockRec` in `src/typed/model.ts` line 139). A block is a list of statements (`StmtRec`, line 148: `set`, `eval`, `store`, `zero`, `br`, `br_if`, `return`, `trap`). Statements refer to value trees (`ValueRec`, line 168), whose operators are `add`, `sub`, `mul`, `div`, `shl`, `load`, `call`, `fadd` and so on. The output is the `rv32.mach` machine IR (`src/typed/backend/mach.ts`) at stage `selected`: one `MachFn` per function, whose `code` is a list of `MInsn` (`src/typed/backend/encode.ts` line 215) on *virtual* registers (numbers 64 and up; register allocation later assigns physical ones).

The selector is `select` in `src/typed/backend/select.ts` (line 141). It *tiles* each value tree, choosing the largest machine pattern that covers part of the tree. Its header comment lists the tiles:

- `x + c` with `c` in 12 bits becomes `addi`; `load32[x + c]` becomes `lw` with the offset folded in; `x * 2^k` becomes `slli`.
- A comparison that feeds a branch is fused into the branch (`blt i, n, …`), and the branch may be inverted so that a successor falls through.
- `x / c` for a constant `c` becomes a multiply-high and shifts ("divmagic"), or a shift for a power of two. `a / b` becomes `div` behind tests for zero and for overflow, and the tests are dropped when value ranges prove them unnecessary.
- f32 operations map to `fadd.s` and the other RV32F instructions with the rounding mode named. `floor`, `ceil` and `trunc` become short sequences with branches.
- Assignments are *target-directed*: `s = s + x` computes straight into `s`'s register.

Each `MInsn` records which value and statement it implements in `covers`. A label `{ op: 'label', name, block }` marks where a block's code starts.

Round 5 (IRWB-071-B) made each backend step a checked transformation (`src/typed/backend/steps.ts`):

```text
rv32.select    typed.blocks -> mach (selected)    rv32.mach-agrees: machine interpreter against the evaluator (sampled)
rv32.coalesce  mach (selected) -> (coalesced)     rv32.equations, locations = virtual registers (exact)
rv32.allocate  mach (virtual) -> (physical)       rv32.equations, locations = physical registers and slots (exact)
rv32.encode    mach (physical) -> rv32.image      rv32.decodes: every word disassembles to its instruction (exact)
```

Three of the four checks are exact *validators*: given one input and one output, they decide for all inputs whether the output is correct. Selection's check is a differential test. `selectionContract` (`steps.ts` line 523) builds `rv32.mach-agrees`, which generates 40 cases per function (seed 7) with `casesFrom` (`src/typed/evaluate.ts` line 232). It runs each case on the evaluator and on the machine-IR interpreter `runMach` (`src/typed/backend/mach-interp.ts` line 80), and compares the outcomes with `agrees`. Its evidence is sampled. It also has no `baselineKey`, so it reuses nothing between runs.

Two consequences follow:

- **Selection is the weakest link.** A selection bug that the 40 cases do not reach passes, and the chain's assurance for the image is `checked-sampled`.
- **A bug is located to a statement, not an instruction.** When a case disagrees, `locateSelection` (`steps.ts` line 597) runs both sides again. The evaluator reports its locals before each statement, and the interpreter reports the locals' registers at the statement's first instruction. The first statement where they differ is blamed on the statement executed just before it. Stores are not compared per statement, so a wrong store is blamed late.

The check is also expensive. In IRWB-071-B's cost table (`reference/02-report.md`, section "Cost"), at r0 over 50 projects, `selectMach` costs 0.47 times `compileImage`, and `rv32.mach-agrees` costs **13.50** times `compileImage`. Of that, the evaluator takes 2487 ms and the interpreter 3477 ms. The two exact validators together cost 0.65 times `compileImage`.

### 4.2 The theory: translation validation by symbolic evaluation

A **translation validator** checks one run of a compiler instead of the compiler itself. After each compilation it is given the source and the target and decides whether the target is a correct translation of that source (Pnueli, Siegel and Singerman, *Translation Validation*, TACAS 1998; Necula, *Translation Validation for an Optimizing Compiler*, PLDI 2000). The validator must be sound: if it accepts, the translation is correct. It may be incomplete: it may fail to decide some correct translations, which then need another argument. A small validator is easier to trust than the compiler it checks, and round 5's equation validator is already one of these (Rideau and Leroy, *Validating Register Allocation and Spilling*, CC 2010).

For selection, the standard method is **symbolic evaluation** (King, *Symbolic Execution and Program Testing*, CACM 1976). Each side is run on symbols instead of numbers, and each computed value becomes a *term*, an expression over the inputs. Take a block entered with local `s` holding the symbol `S` and local `x` holding `X`. The source statement `s = s + x * 4` evaluates to the term `add(S, mul(X, 4))`. The selected code `slli t, x, 2; add s, s, t` evaluates to `add(S, shl(X, 2))`. The two terms are not syntactically equal, so the validator *normalizes* both under the semantics of 32-bit machine integers (arithmetic modulo 2^32, the *bit-vector* semantics of RV32). `shl(X, 2)` is `mul(X, 4)` modulo 2^32, and both terms normalize to the polynomial `S + 4·X`. Equal normal forms mean the two computations agree for every value of `S` and `X`.

Per-block validation works because selection does not move code across blocks. A block's machine code starts at its label and computes the block's effects. If every block's machine code computes, from the same entry state, the same exit state, effects and successor as the block, then the whole function is correct by induction over executions. The entry state has to be stated precisely, though. It is the values of the locals live on entry, the memory, and the agreement that each local `i` lives in the virtual register `localReg[i]` (`MachFn.localReg`).

The comparison is **sound and incomplete** when it is done with sound normal forms. Round 5 added two such procedures in `src/typed/rules/decide.ts`. Polynomial normal forms over Z/2^32 (`polynomial`, line 50) cover `add`, `sub`, `mul`, and `shl` by a constant. Shift-amount congruence modulo 32 (`shiftAmountMethod`, line 117) covers shift amounts. A term outside them (a division, a comparison, an f32 operation) is compared structurally, as an *uninterpreted function*: `fadd.s(A, B)` equals `fadd(A, B)` because both name the same IEEE operation on equal arguments, without any reasoning about floating point. Where neither normal forms nor structure decide, the result is **inconclusive** for that block, and the sampled check remains its evidence.

### 4.3 Today's code you will use

| What | Where | Notes |
|---|---|---|
| The source IR | `src/typed/model.ts` `BlockRec` (139), `StmtRec` (148), `ValueRec` (168) | statements in order; values as trees referenced by id |
| The selected machine IR | `src/typed/backend/mach.ts` `MachFn`, `Rv32Mach`, `machId`, `validateMach` | stage `selected`: `code`, `localReg`, `vregs`, `fregs`, `outgoing`, `arrays`, `sig` |
| Machine instructions | `src/typed/backend/encode.ts` `MInsn` (215) | `op`, `rd`, `rs1`, `rs2`, `imm`, `target`, `callee`, `covers`, `rm`, labels with `block` |
| Selection | `src/typed/backend/select.ts` `select` (141); `steps.ts` `selectMach` (119), `stepFunctions.select` (89) | reads liveness, ranges and homes |
| The sampled check | `steps.ts` `selectionContract` (523), `locateSelection` (597) | to be kept as the fallback |
| Plugging into the chain | `steps.ts` `backendSteps` (691), `lowerImageStepped` (937), `lowerImageValidated` (1030), `checkEquations` (317) as a model of an exact step check | |
| The evaluator's semantics | `src/typed/evaluate.ts` `binop` (268) | e.g. `div` traps on `b === 0` and on `-2^31 / -1` |
| Terms | `src/stdlib/term/terms.ts`: `Signature<T>` (`op`, `args`, `constant?`, `attr?`, `equal?`), `match` (46), `structuralHash` (146), `structuralEqual` (152) | domain-independent |
| Normal forms | `src/typed/rules/decide.ts`: `Poly`, `polynomial` (50), `polynomialMethod` (98), `shiftAmountMethod` (117), `verifyAlgebraRule` (142) | see the warning below |
| The plants | `tests/typed/backend-steps-plants.mjs` | `select-wrong-opcode` (a `sub` selected as `add`), `select-wrong-branch` (a fused `blt`/`bge` inverted) |

**A warning about `polynomial`.** It works on rule patterns and templates (`Pat | Tpl` from `src/typed/rules/form.ts`), not on arbitrary terms: it reads `var`, `constVar`, `const` and `op` fields. J1 needs the same normal form over its own symbolic terms. The natural addition is a version of `polynomial` that takes any term through a `Signature` (so that `src/stdlib/term` can host it, domain-independent), with today's function rewritten as one client of it.

### 4.4 Proposal: a per-block symbolic validator

The following is a sketch for the cells to refine; it is not existing code.

**Terms.** Symbolic values are terms of one small signature:

```ts
// proposal (sketch): src/typed/backend/symbolic.ts
type Sym =
  | { op: 'in'; name: string }                     // a live-in local, a memory state, a call's result
  | { op: 'const'; value: number }                 // an i32 constant (f32 constants by their bits)
  | { op: string; args: Sym[]; imm?: number };     // add, sub, mul, shl, ..., load32(M, a), fadd(A, B), ...
```

Memory is a term too. The block starts with memory `M0`. A store `store32(M, a, v)` produces a new memory, and a load reads `load32(M, a)`. Two memories are equal when they are the same sequence of stores over the same initial memory, compared store by store. This is the "memory as a sequence of loads and stores" of the brief. It does not reason about aliasing, so a selection that reorders two stores is inconclusive, not wrong. Today's selector does not reorder stores.

**Effects and exits.** Besides locals and memory, a block produces:

- **calls**, each `(callee, argument terms, memory before)`, which yield fresh symbols for the results and the memory after;
- **traps**, each with the condition under which it happens, e.g. `div` traps under `eq(B, 0)` or under `and(eq(A, -2^31), eq(B, -1))` (`binop`, `evaluate.ts` line 276);
- **one exit**: `br` to a block, `br_if` with a condition and two targets, `return` with result terms, or `trap`.

**The algorithm.**

```text
validateSelection(blocks, mach, facts):                       -- proposal
  for each function f, for each block B of f:
    entry  := { local i -> in("L" i) for i in liveIn(B) },  memory := in("M0")
    src    := evalStatements(B.stmts, entry)                  -- typed.blocks semantics, symbolically
    regs   := { mach.localReg[i] -> in("L" i) for i in liveIn(B) }
    code   := the instructions from B's label to the next block label
    tgt    := evalInstructions(code, regs)                    -- RV32 semantics, symbolically; k = instruction index
    result[B] := compare(src, tgt, facts(B))                  -- facts(B): liveness and ranges at B
  return verdict over all blocks

compare(src, tgt, facts):
  for each local i in liveOut(B):
     normalize(src.local[i]) == normalize(tgt.reg[localReg[i]])     else differ at the instruction that last wrote it
  src.stores, src.calls, src.traps  ==  tgt's, in order, term by term      else differ at the first unmatched one
  src.exit == tgt.exit, allowing an inverted condition with swapped targets
  a source trap the code omits is accepted only if a fact in facts(B) implies its condition is false
  any term neither normal form nor structure decides               -> inconclusive (keep the sampled check for B)
```

`normalize` tries the polynomial normal form first. If the term is not a polynomial, it normalizes the polynomial subterms and compares the rest structurally. A comparison `lt(A, B)` and a fused `blt` compare as the same operator. `bge` is the negation of `blt`, which is how an inverted branch is checked against swapped targets.

**Locating a bug to an instruction.** `tgt` can record, for each register, the index of the instruction that last wrote it. When a live-out local differs, the validator walks back through the term that differs: it names the first instruction, in code order, whose result term does not normalize to the corresponding subterm of the source. The source subterm is found through `covers`, which names the value each instruction implements. That is the "first instruction whose term differs" of the brief.

**Constructs that need extra care.** Each one below is a place where a cell has to decide between a proof, a premise and inconclusive.

- **Division by a constant (divmagic).** `x / 7` becomes a multiply-high, shifts and a sign correction, and no polynomial identity relates the two. The standard argument is Granlund and Montgomery's (*Division by Invariant Integers using Multiplication*, PLDI 1994): for a divisor `d`, a magic multiplier `m` and a shift `s` that satisfy an inequality on `2^(32+s)`, `m` and `d`, the sequence computes `trunc(x / d)` for every 32-bit `x`. Checking that inequality for the constant at hand is a proof for that site, and costs a few big-integer operations. `divisionMagic` in `encode.ts` produces `m` and `s`. Without this rule, divmagic sites are inconclusive.
- **Division tests dropped by ranges.** If the range analysis proves `b ≠ 0`, the selector omits the zero test. The validator must then accept a source trap that the code lacks, but only with the range fact as a named premise. The fact comes from `RangeView` in `src/typed/analyses.ts`, read through the same need the selector uses. The evidence must say that the block's result depends on it.
- **Intra-block branches.** Division tests, `caddr`'s capacity check and `floor`/`ceil`/`trunc` sequences branch inside one block's code. The symbolic evaluator must follow both paths with a path condition, or treat a recognized shape (a test that branches to an `ebreak`) as a guarded trap.
- **Calls and the ilp32f convention.** Arguments are moved to `a0`–`a7`, `fa0`–`fa7` and outgoing stack words, and results are read back from them. The validator can treat a call as an uninterpreted effect over the argument locations that `argumentLocations` (`src/typed/ilp32f.ts`) gives, which keeps the convention itself out of the comparison.
- **Entry zeroing.** Locals that are live on entry and are not parameters are zeroed in the entry block (`MInsn.zero`). That is a fact about the function entry, not about a block.

### 4.5 Where it plugs in

```text
            typed.blocks revision                        mach (selected)
                   │                                           │
                   ▼                                           ▼
        evalStatements(B) ─► terms ─┐           ┌─ terms ◄─ evalInstructions(code of B)
                                    ▼           ▼
                        normalize (decide.ts: Z/2^32 polynomials, shift congruence;
                                   structure for everything else) ── facts(B) as premises
                                    │
               ┌────────────────────┼─────────────────────┐
               ▼                    ▼                     ▼
          equal (exact)     differ at instruction k   inconclusive
                                    │                     │
                          rv32.select rejects;     run rv32.mach-agrees on
                          blame = (B, k, covers)   this function's cases only
```

The validator should be a second invariant of `rv32.select`, behind an option of `StepParams`, so that today's default path and its evidence stay as they are. Two arrangements exist already for the other steps: `lowerImageStepped` publishes each step, and `lowerImageValidated` runs all steps and validators inside one transformation. A cell should add the symbolic check to both. If every block of every function is decided, the step's evidence method is `exact` and `assuranceOf` returns `checked-exact`. If some block is inconclusive, the sampled check runs for the functions that contain such a block, and the evidence must report both methods and the share decided.

### 4.6 J1 acceptance and decision points

**Acceptance (from the brief):**

- Images are byte-identical (the baselines).
- Both selection plants are rejected by the symbolic check and located to an instruction, and so is every plant a cell adds. Good additional plants are a wrong immediate in `addi`, a wrong shift amount, an `lw` offset off by four, and a dropped division test without a range fact.
- The cell reports the share of corpus blocks decided, per construct that blocked a decision.
- The cell reports the cost against `selectMach` and against the sampled check, with IRWB-071-B's 13.5 times `compileImage` as the reference.

**Decision points:**

- *If fewer than half the corpus blocks can be decided,* the cell reports which constructs block it and keeps the sampled check as the default.
- *Facts as premises.* Accepting a dropped test on a range fact makes selection's correctness depend on the range analysis. The cell should say whether that analysis is itself checked (and how), or record the dependence in the evidence and leave it open.
- *Where normal forms live.* A term-generic `polynomial` belongs in `src/stdlib/term` only if it mentions no Typed type. Otherwise it stays in `decide.ts`.

## 5. J2: the meaning check's cost

### 5.1 The problem, measured

The Typed meaning check, `typed.meaning-kept`, is the contract every Typed pass carries. It is defined by `meaningKept` in `src/typed/evaluate.ts` (line 594) as a `differential`. The baseline is the origin (normally r0), the subject is the candidate revision, and the cases are 40 per function, seed 7, generated by `casesFrom`. Each case holds the arguments and a memory image.

E1 is the benchmark for checking one edit. It edits one function, then measures what checking the edited program costs (IRWB-066's benchmark; IRWB-069 has a copy as `scripts/01-e1-irwb066-original.mjs` and the real-path version as `scripts/06-e1-real-path.mjs`). Round 5's F44 (IRWB-069) keyed Typed's analyses by function through the core runtime, which made the analyses 8 to 146 times cheaper per edit, but E1's wall time barely moved. The IRWB-069 report (`reference/02-report-...md`, section "Why E1 does not move") gives the reason:

- The meaning check is 89 to 99% of E1's CPU.
- In a profile of the meaning check alone (`scripts/09-profile-meaning.mjs`), 56% is spent in `caseDigest`: 28.3% in its `encode`, 11.7% in canonical encoding, 11.4% turning bytes into hex, and 5.0% in SHA-256. The evaluator, which runs only the edited function's cases, is 19%.
- On Candela (332 functions, 13,280 cases) this is 18 to 22 s of CPU per edit. IRWB-066's prototype, which checked only the edited root, took 684 ms per edit against 18,454 ms on the default path (BACKLOG F44). That factor of about 27 is J2's target.

F46 is the same code failing outright. `IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs` runs a 100-case meaning check, 33,200 cases with their memory images. `caseDigest` builds the encoding of all of them as one value, and turning it into one string throws `RangeError: Invalid string length`, because the text is longer than a JavaScript string can be. IRWB-069's `scripts/21-candela-100-case-check.mjs` reproduces it, and it fails at the base too.

### 5.2 Why `prepare` regenerates everything

The framework already reuses work across checks (IRWB-004 D1). Read `differential.ts` lines 56–70 and 150–252:

- `baselineKey(inputs)` is a promise by the check's author: the cases, and the baseline's outcome on each, are a function of this key and the spec alone. `meaningKept` uses the origin's revision (`evaluate.ts` line 634).
- `subjectKey(subject, case)` is a second promise: the subject's outcome on a case is a function of the case and this key. `meaningKept` uses `closureKey(candidate, c.fn)` (line 635), a hash of the functions the case's function can call (`src/typed/parts.ts` line 241).
- `prepare(spec, inputs, seed)` (line 224) looks up a `Reuse` entry by `id@version#seed#count#baselineKey`. The entry holds the cases, their digest, the baseline outcomes and the decided verdicts keyed by `index \0 subjectKey`. At most four entries are kept (`REUSE_MAX`), least recently used first out.

On a hit, `prepare` does this (lines 233–236):

```ts
const current = spec.cases(inputs, (spec.random ?? seededRandom)(seed), spec.count);
if (reuse.caseDigest !== caseDigest(current))
  throw new ContractError('baseline-key', `Differential baseline key ${bk} produced different cases`);
```

It regenerates every case of the program and digests all of them, *to check that the baseline key told the truth*. Verdicts are then replayed for every case whose closure key is unchanged, so only the edited closure is evaluated again. But the honesty check scales with the whole program on every check, and that is the 56%. `caseDigest` (line 187) encodes every value as nested arrays, every byte as two hex characters, and calls `fingerprint` once on the whole structure, so its memory also scales with the whole program (F46).

### 5.3 The theory

- **Memoization keyed by content.** A computation is reused when its inputs' fingerprints are unchanged. The fingerprint must cover everything the computation reads. The framework's `fingerprint` (`src/framework/core/data.ts` line 195) and the core runtime's tracked inputs are this idea.
- **Incremental computation with early cutoff.** A query system (salsa; Mokhov, Mitchell and Peyton Jones, *Build Systems à la Carte*, ICFP 2018) records what each query read. After a change it recomputes only queries whose inputs changed, and stops propagating where a recomputed result equals the old one. F44's `separable` (`src/framework/contracts/analysis-manager.ts` line 136) does exactly this for analyses: one query per part, keyed by the part's fingerprint, and one combining query.
- **Digests by parts.** A hash of a large value can be computed as a hash over the hashes of its parts (a Merkle tree). Then a changed part costs one part's hash, and nothing ever builds the whole encoding at once. `sha256Parts` (`src/framework/core/sha256.ts` line 178) already hashes a list of strings incrementally.
- **Checking a promise once.** A wrong `baselineKey` is a bug in the check's definition, not in a revision, so verifying it once per key catches it as well as verifying it on every hit.

### 5.4 Proposal: three steps, in order of cost

The sketch below is a proposal. Step 1 alone may remove most of the 56%, as the IRWB-069 report suggests.

**Step 1: verify the key once.**

```ts
// proposal (sketch), in prepare(): verify a reused key's cases once, not on every hit
if (reuse) {
  if (!reuse.verified) {
    const current = spec.cases(inputs, random(seed), spec.count);
    if (reuse.caseDigest !== caseDigest(current)) throw new ContractError('baseline-key', ...);
    reuse.verified = true;           // a test-only switch can force verification on every hit
  }
}
```

**Step 2: a digest that never builds one string (F46).** Encode and hash case by case into one incremental SHA-256. Hash typed-array bytes directly, or as one hex string per case rather than per program. Alternatively, take the digest of the list of per-case digests. The digest is compared only with a digest computed in the same process (`Reuse` lives in memory), so its format can change freely. It should still be canonical: equal case values give equal digests, including `-0`, NaN and typed-array types, as today's `encode` ensures.

**Step 3: cases and checks by call closure.** Make the meaning check separable over the partition of functions:

```text
part(f)         = the check of f's cases:
                  cases(f)      keyed by f's signature and locals, the store's tables, inputs[f], count, seed
                  baseline(f)   keyed by cases(f) and closureKey(origin, f)
                  verdicts(f)   keyed by baseline(f) and closureKey(candidate, f)
combine(parts)  = today's evidence: the same counts, counterexamples and assurance as one big check
```

`casesFrom` creates its own generator per function (`rnd = rng(seed)` inside `casesFrom`), so one function's cases do not depend on another's. That is why this partition is legal. An edit to `g` then changes `closureKey(candidate, f)` only for the functions `f` whose call closure contains `g`. Every other part is a cache hit and is not prepared at all.

This needs one framework addition. `separable` today accepts `AnalysisDefinition`s with no effects and a synchronous `part`, while the meaning check is an *invariant* whose results are `CheckResult`s, and whose cases can be decided on worker threads through the `decide` hook (IRWB-004 F4), which is asynchronous. The IRWB-069 report names both gaps. A cell can either add a separable path for invariants to the analysis manager, or keep the per-part caching inside `differential.ts` with keys of its own. The first reuses the runtime's records and early cutoff. The second is smaller.

```text
                 edit g
                    │
   ┌────────────────┼────────────────────────────────────────┐
   │   parts = functions of the program                       │
   │                                                          │
   │   f1: closure {f1}        key unchanged ── hit (no work) │
   │   f2: closure {f2, g}     key changed   ── recheck f2    │
   │   g : closure {g}         key changed   ── recheck g     │
   │   f3: closure {f3, f1}    key unchanged ── hit           │
   └────────────────┬────────────────────────────────────────┘
                    ▼
          combine → one evidence record, as today
```

### 5.5 J2 acceptance and decision points

**Acceptance (from the brief):**

- E1 before and after, on chess (29, 40 and 50 functions) and on Candela, on the real path.
- The Candela 100-case check passes.
- Tests show that an edit re-checks only its closure, and that cached cases equal regenerated ones.

**Decision points:**

- *What a function's cases depend on.* `casesFrom` reads `st.fn(fname)`, `tables(st)` and `inputs`. A cell must find the complete set and key on all of it. A case key that misses an input is the bug the honesty check exists to catch, so the per-part key should be checked against regeneration in a test.
- *The worker executor.* If per-part checks are queries, the asynchronous `decide` path needs an asynchronous part query, or the parallel path stays outside the runtime.
- *Evidence identity.* Today's evidence lists counterexamples in case order with at most five (`maxCounterexamples`). The combined evidence must be the same record whether parts were reused or recomputed.

## 6. Tensor background for T10 and T11

### 6.1 A Tix program and its meaning

A Tix function is a list of statements. Each one defines a tensor by an index expression. Here is the corpus matmul (`corpus/tensor/matmul/main.tix`):

```text
fn matmul(a: f32[M,K], b: f32[K,N]): f32[M,N] {
  y[i,j] = sum(k) a[i,k] * b[k,j];
  return y;
}
```

The model is in `src/tensor/model.ts`. An `Expr` is a literal, a shape symbol, a `load` with affine indices, an `op` with an `Op` (`'+' | '-' | '*' | '/' | 'neg' | 'exp' | 'log' | 'sqrt' | 'tanh' | 'max' | 'min'`) and its `args`, or a `reduce` (`'sum' | 'max'`) over `axes` with a `body`. An axis has an `Extent`: `dim` (a whole dimension), `blocks` (the dimension divided by `width`, rounded up or down), or `tail` (the at most `width` lanes of one block). `width` is the constant `4` (`model.ts` line 39).

The evaluator `evaluate(fn, inputs, precision, sampling, track)` (`src/tensor/evaluate.ts`) defines the meaning:

- In `'f32'` precision, every operation's result is rounded with `Math.fround`. In `'f64'` precision nothing is rounded.
- A `sum` starts its accumulator at `+0` and adds the terms **in order**, rounding after each addition: `acc = round(acc + x)`. The order is row-major over the reduction's axes. That is what "exact" refers to on the GPU: a kernel is exact if it performs these roundings in this order.
- A `blocks` axis has `ceil(dim / 4)` (or `floor`) iterations, and a `tail` axis has `min(4, dim - 4·block)` (lines 66–71).

### 6.2 `split-sum` and the relations

`splitPass` (`src/tensor/passes.ts` line 263) applies the rule `SPLIT_SUM` (line 74). A `sum` over exactly one `dim`-bound axis `k` becomes a sum over blocks of a sum over lanes:

```text
before:  sum(k in 0..K)                               a[i,k] * b[k,j]
after:   sum(k/block in 0..ceil(K/4))  sum(k/lane in 0..min(4, K - 4·block))  a[i, 4·block + lane] * b[4·block + lane, j]
```

In f32 this rounds differently from the original, because the additions are grouped differently. So the pass declares relation `tolerance`. Its contract, `tixMeaning` (line 193), calls `meaningGate(origin, relation, { rule })` (`src/tensor/contract.ts` line 166). Under `tolerance` it compares the candidate's f32 result with the *origin's* f64 result, and the tolerance rule decides how far apart they may be:

- `fixed` (the default, and what the baselines record) allows `|a − b| ≤ 2e-6 + 2e-5·|a|`.
- `running` (round 5, IRWB-073-B, F15) allows `|a − b| ≤ e`. Here `e` is the element's running error bound, computed with the reference by `evaluateBounded` (`evaluate.ts`) from the rules in `src/tensor/error-bound.ts`.

The CUDA lowering has its own contract, `tensor.cuda-meaning` (`src/tensor/cuda-contract.ts`), under relation `exact`. Its references are the *current revision's* f32 meaning (`cudaCases`, `contract.ts` line 123), and its `compare` (`cuda-contract.ts` line 202) checks the 32-bit words, so even `+0` against `−0` is a difference. Only NaN is compared as a class, because the GPU and V8 produce different NaN words. Together the two contracts form a chain: split program ≈ origin within the bound, and kernel = split program bit for bit.

### 6.3 The derived bound in one paragraph

`error-bound.ts` uses the standard model of floating-point arithmetic (Higham, *Accuracy and Stability of Numerical Algorithms*, §2.2): `fl(x op y) = (x op y)(1 + d) + n` with `|d| ≤ u` and `|n| ≤ η`, where `n` is 0 for `+` and `−`. `U` is `2^-24` widened slightly, because the reference is binary64 and not exact (line 22), and `ETA = 2^-150` (line 24). `opBound(op, a, ea, b, eb, y)` (line 40) bounds the error of one operation given its operands' bounds, with no first-order approximation, and adds one rounding. `sumBound(n, magnitudes, errors)` (line 73) bounds a sum of `n` terms **in any order** by `errors + γ(n−1)·magnitudes` (Higham eq. 4.4), with Infinity meaning no claim. Because the bound holds for every order of the additions, any reassociated program — a split, a split-K, a tree — passes under `running`, while a real bug is rejected (IRWB-073-B measured this on 903 mutants).

### 6.4 The lowering to CUDA, as it is today

`lowerSchedule(fn, fuse)` (`src/tensor/strategy.ts` line 225) builds a **schedule**, an artifact of the schedule IR (`src/tensor/schedule.ts`, from T6, IRWB-033-D). A schedule holds the unchanged Tix function and one *schedule kernel* per CUDA kernel. There are three kinds:

- `pointwise`: one thread per element.
- `rows`: block mode (stage 3). One block handles one row. In the term pass, the threads compute the reduction's terms into shared memory in parallel. Then each element of the member is computed by one thread with the scalar code, and for a row reduction such as softmax's `s[i] = sum(j) e[i,j]` that is a single thread folding the row in order (`cuda-source.ts`, `emitGroup` and the `reduce` case near line 281).
- `contraction`: a reduction whose body is a product of two loads, tiled (`contractionForm`, `schedule.ts` line 144). A variant is a loop nest over four dims `b`, `m`, `n`, `r`, each split into levels with a `factor` and a `bind` (`serial`, `block.x`, `thread.y`, `unroll`, …). Three tile variants exist (`strategy.ts` `tiles`), and a launch rule picks one by the number of blocks per SM (`selection`).

Two facts about the contraction kernel matter for this round:

- `accumulationViolation(v)` (`schedule.ts` line 460) rejects any variant that binds a reduction loop to a parallel index, or puts a loop outside the loops that order it. It works on dependence direction vectors (`stripMine`, `orderViolation` in `src/stdlib/affine/directions.ts`). That is why T6's kernels are exact: each output's additions happen in the order k = 0, 1, ….
- Each thread accumulates with `acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))` (`cuda-contraction.ts` line 264). The `_rn` intrinsics round separately and are never fused by `nvcc`, which otherwise contracts `a*b + c` into an FMA by default.

`contractionForm` refuses a split program. It returns `'a reduction extent is not a dimension (split-sum)'` when an axis is `blocks` or `tail`, and `'it does not have exactly one reduction'` for the nested sums. **Today a split matmul falls back to the scalar code, so splitting makes it slower.**

### 6.5 Today's numbers

From T6's report (`ttmp/2026/11/27/IRWB-033-D--.../reference/02-report-a-schedule-ir-and-exact-tiled-contractions.md`, the contraction table, column "Fused ms", where *fused* means T3's kernel fusion, not FMA; protocol: median of 5 alternating `benchmark: true` calls, `scripts/03-bench.mjs`; cuBLAS in FP32 pedantic math, `scripts/07-report-tables.mjs`):

| Contraction | Shape (M × N × K) | T6 kernel, ms | TFLOP/s | cuBLAS, ms | ratio to cuBLAS |
|---|---|---:|---:|---:|---:|
| attention-score | 1024 × 1024 × 64 | 0.0320 | 4.19 | 0.0177 | 1.81 |
| attention-out | 1024 × 64 × 1024 | 0.0467 | 2.87 | 0.0216 | 2.16 |

attention-out is the skinny GEMM the brief means by 1024×64×1024: 65,536 outputs, each a sum of 1,024 products. With 32×32 tiles it launches 32 × 2 = 64 blocks. The GB10 has 48 SMs (`strategy.ts`: 16 blocks per SM is 768 blocks), so the GPU is barely filled. That is the case split-K is for. BACKLOG T6 also records cuBLAS at 0.0329 ms for 512³ and 19.2 TFLOP/s at 4096³, and that an exact kernel's ceiling is about half of cuBLAS on large matrices, because it issues two instructions per multiply-add (T11's motivation).

## 7. T10: split-K and parallel reductions

### 7.1 The problem

A sum of `K` terms computed in order by one thread takes `K` dependent additions. On a GPU the sum should instead be computed in parallel: split into partial sums computed by different threads or blocks, then combined. Combining in a different order changes the f32 result. The framework's answer has two halves: express the new order *in the Tix program* by a tolerance pass checked against the origin under the derived bound, then lower that program *exactly*. The lowering is then checked bit for bit against the split program, which says precisely which order is computed.

### 7.2 The theory

- **Split-K GEMM.** When `M·N` gives too few output tiles to fill the GPU, the reduction dimension `K` is split into `S` chunks. Each chunk's partial product is computed by its own block, and the partials are combined afterwards: by a separate reduction kernel (CUTLASS's parallel split-K), by the blocks in turn behind a semaphore (its serial split-K), or with atomics. Atomics fix no order and so can never be exact. The other two can, if they add the partials in a fixed order.
- **Parallel tree reduction.** A block reduces `n` values in `log2 n` steps: in shared memory (Harris, *Optimizing Parallel Reduction in CUDA*, NVIDIA 2007), or within a warp by register shuffles (`__shfl_down_sync`; Luitjens, *Faster Parallel Reductions on Kepler*, NVIDIA 2014). With offsets 1, 2, 4, … a shuffle tree adds neighbours first, which is the association of nested binary splits over contiguous lanes. With offsets 16, 8, 4, … it adds lanes `i` and `i+16` first, which is a strided association.
- **Dependence and legality.** Binding a loop to parallel hardware is legal when no dependence is carried along it. The schedule IR already decides this with direction vectors (`accumulationViolation`). A split program has a different dependence structure: each partial accumulates its own lanes, and only the fold over the partials depends across blocks. So the partials may run in parallel, as long as the fold runs in order.

### 7.3 What today's code allows, and what it does not

These facts limit any design, and a cell must deal with each one:

1. **The split width is fixed at 4.** `blocks` and `tail` extents carry no width. The evaluator, the CUDA source (`cuda-source.ts` lines 236–239) and the rule (`passes.ts` line 83) all read the global `width = 4`. A split-K with chunks of 128 or 256 cannot be written today.
2. **Splits do not nest.** The guard `splitGuardHolds` admits a `sum` over exactly one `dim`-bound axis, and a split produces `blocks` and `tail` axes. A tree of splits cannot be built by applying `split-sum` again.
3. **The split program's fold over blocks is sequential.** To be exact against `sum(block) sum(lane) …`, a kernel must add the block partials in order, each partial being its lanes added in order from `+0`. That allows a two-phase scheme. Phase 1 computes all partials in parallel. Phase 2 folds them in order, which is cheap when the partials are few.
4. **The accumulator starts at +0, and exactness is bitwise.** A tree that starts from the leaves without adding them to `+0` gives `−0 + −0 = −0` where the evaluator gives `+0`. The CUDA cases include a `zero` stream (`i % 2 ? -0 : 0`, `contract.ts` cases), so this difference *will* be caught. A sum that starts from `+0` never yields `−0` in round-to-nearest, so it is enough to normalize the leaves with one `__fadd_rn(0.0f, x)` or to start each partial at `+0`.
5. **`contractionForm` refuses split programs** (section 6.4), so the tiled kernels must learn the split form, or a new kernel kind must handle it.

### 7.4 Proposal

The sketch below is one design. A cell may choose another and say why.

**A split with an explicit chunk length.** Give `blocks` and `tail` extents an optional width, `{ kind: 'blocks', dim, rounding, width? }` and `{ kind: 'tail', dim, block, width? }`, defaulting to today's 4, so that every existing program and its CUDA source stay byte-identical. A new pass `split-k(C)` (in its own module; see section 9) rewrites `sum(k) body` to `sum(s in 0..ceil(K/C)) sum(l in 0..min(C, K − C·s)) body[k := C·s + l]`. It is checked under `tolerance` like `split-sum`, and with `running` it is sound for every `C`, because the bound holds in any order. **The width touches `model.ts` and `evaluate.ts`, which the briefs give to T11; see section 9.**

**Two-phase split-K for contractions.**

```text
phase 1 (S·tiles blocks):  partial[s][i][j] = sum(l in chunk s, in order, from +0) a[i, C·s+l] * b[C·s+l, j]
phase 2 (tiles blocks):    y[i][j]          = sum(s in 0..S, in order, from +0) partial[s][i][j]
```

Phase 1 is T6's tiled kernel restricted to one chunk, with the chunk index bound to `block.z` (or folded into the grid). In the schedule IR, `r` gets a new outer level that is *parallel because the program says the partials are independent*. `accumulationViolation` must then use the split program's dependence vectors, which carry no dependence between chunks, rather than the single forward vector of an unsplit sum. Phase 2 reads `S` partials per output. For attention-out with `S = 4` that is 256 blocks in phase 1 instead of 64.

**Row reductions as trees.** For softmax's `s[i] = sum(j) e[i,j]` (rows of 1,024), a nested split expresses the order of a block-level tree:

```text
sum(w in 0..W) sum(t in 0..32) sum(q in chunk(w,t)) e[i, ...]     -- per-thread chunks, then a warp tree, then warps
```

Each thread folds its chunk in order from `+0`, a warp combines 32 thread values with shuffles in the order the program states, and one thread folds the `W` warp results in order. Writing the warp level as the IR's sequential `sum(t in 0..32)` would force a sequential fold. So either the IR gains a *tree* sum (a reduce whose meaning is a balanced binary association, with its evaluator semantics), or the warp level is written as five nested binary splits. Both need IR and evaluator changes, which is the same ownership question.

**The check chain.**

```text
origin  ──split-k(C) / tree (tolerance, running bound)──►  split program  ──lowering (exact, tensor.cuda-meaning)──►  CUDA
  f64 reference with bound e                               f32 meaning, the new order        bit-for-bit words
```

### 7.5 T10 measurement, acceptance and decision points

- **Measure** (`--timed`, T6's harness `scripts/03-bench.mjs` under IRWB-033-D and its protocol): attention-out and attention-score, and the row reductions of softmax and layernorm at the harness's shapes (`x: [4096, 1024]`), against today's kernels and cuBLAS (0.0216 and 0.0177 ms for the two attention GEMMs).
- **Acceptance:** both relations hold on every corpus program (the split under `running`, the lowering exact). The existing lowering's CUDA source is byte-identical. The cell reports the timing table (kernel, today, its own, cuBLAS where it applies) and a design note.
- **Decision: who changes the extents and the evaluator** (section 9). Without an explicit width there is no split-K, only the width-4 split, whose partials are too short to pay for a second phase.
- **Decision: the chunk count `S`.** It can be chosen from the grid size, the way the launch rule picks a tile variant. The rule should be recorded in the schedule, not hidden in the emitter.
- **Decision: a tree sum in the IR, or nested binary splits.** A tree sum is a new IR construct with its own meaning, which every evaluator and lowering must then implement. Nested splits need only the width and nesting, but produce a deep program.

## 8. T11: checked FMA contraction

### 8.1 The problem

A fused multiply-add computes `a·b + c` with one rounding: `fma(a, b, c) = fl(a·b + c)`. The f32 meaning rounds twice: `fl(fl(a·b) + c)`. An FMA is one instruction instead of two, and T6's kernels issue `__fmul_rn` and `__fadd_rn` separately. BACKLOG T6 estimates that an exact kernel's ceiling is about half of cuBLAS on large matrices, and records that two R2 cells found cuBLAS at 4096³ to equal a sequential FMA fold bit for bit. Fusing changes results, so it must be a pass with relation `tolerance`, and the lowering must stay exact against the *contracted* program, which needs an exact f32 meaning for `fma` in JavaScript.

### 8.2 The theory

- **Why `Math.fround(a*b + c)` is wrong.** For f32 `a` and `b`, the product has at most 48 significant bits, so it is exact in binary64. But `a*b + c` rounds once to binary64, then `Math.fround` rounds again to binary32. This *double rounding* can give a result one ulp from the correctly rounded one, when the first rounding lands exactly on a binary32 midpoint. BACKLOG records that `Math.fround(a*b + c)` fails all 65,536 constructed near-midpoint cases of an R2 cell's test.
- **Error-free transformations.** TwoSum (Knuth, TAOCP vol. 2; Møller 1965) computes `s = fl(x + y)` and `t` such that `x + y = s + t` exactly, in six operations. TwoProduct (Dekker 1971, with Veltkamp splitting) does the same for a product. Here the product is already exact, so only TwoSum is needed.
- **Rounding to odd.** Boldo and Melquiond (*Emulation of FMA and Correctly Rounded Sums: Proved Algorithms Using Rounding to Odd*, IEEE Trans. Computers 57(4), 2008) prove the following. Round the exact value to binary64 *with rounding to odd* (truncate, and set the last bit if anything was lost), then round that to binary32 to nearest. The result is the correctly rounded binary32 value, because binary64 has at least two more bits than binary32. Rounding to odd can be emulated from TwoSum: if `t ≠ 0` and the last significand bit of `s` is 0, move `s` one binary64 ulp toward `t`.

```ts
// proposal (sketch): an exact f32 fma for the evaluator
function fmaF32(a: number, b: number, c: number): number {
  const p = a * b;                         // exact: two 24-bit significands
  const s = p + c;                         // binary64, round to nearest
  if (!Number.isFinite(s)) return Math.fround(s);  // infinities and NaN pass through (check the IEEE cases)
  const bp = s - c, t = (p - bp) + (c - (s - bp));  // TwoSum: p + c = s + t exactly
  // round to odd: if s is inexact and its last bit is even, step one ulp toward t (via the bits of s)
  const odd = t !== 0 && lastBitEven(s) ? nextToward(s, t) : s;
  return Math.fround(odd);                 // one rounding to binary32
}
```

`lastBitEven` and `nextToward` read and adjust the binary64 bits through a `DataView`. The cell must test the function exhaustively on small formats or against an adversarial set: near-midpoint cases, subnormal results, cancellation to zero with both zero signs (`fma(+0, −1, +0)` is `+0` in round-to-nearest), overflow and NaN propagation. A second implementation (for example with `BigInt` arithmetic on exact rationals) is a good oracle.

### 8.3 What the error bound already covers

Section 6.3's model allows any `d` with `|d| ≤ u`, including `d = 0`. An FMA evaluation of `a·b + c` is the two-rounding evaluation with `d = 0` for the product. The `'*'` rule's bound covers the propagated error alone, which is all an exact product has. The `'+'` rule is monotone in its operands' bounds. So, by this argument (not yet tested), **the existing `running` bound computed on the origin already covers every contracted evaluation of it**, including a fused accumulation inside a sum, where each term is an exact product and each addition one rounding, which `sumBound` covers. The IRWB-073-B report says the opposite in its section 6, "What held and what did not" ("A tolerance pass of another kind (FMA contraction, T11 …) needs its own rule in `error-bound.ts`"). The cell should settle this with a test, a contracted corpus that passes `running` with today's rules, before writing a new one.

An FMA rule is still needed for a different purpose. `evaluateBounded` on a program that *contains* `fma` must give a bound, for example when a contracted program becomes the origin of a later tolerance pass, or to measure how tight the bound is on contracted programs. The rule: the propagated error of `a·b + c` (`|a|·eb + |b|·ea + ea·eb + ec`), then one rounding of the result, as `rounded` does. Its soundness test is the same kind as round 5's for the other rules.

### 8.4 Where the multiply-add pairs are, and a gap in the brief

The brief says the pass "marks multiply-add pairs as fused" and that T11 adds "an `fma` operation" with its emission. In the corpus, explicit pairs `x * y + z` appear in pointwise code: layernorm's `… * gamma[j] + beta[j]`, and mlp's `h[i,j] + 0.044715 * h[i,j] * h[i,j] * h[i,j]`. A ternary `fma` op covers these.

**The GEMMs are not such pairs.** In `sum(k) a[i,k] * b[k,j]` the addition is the reduction's accumulation, implicit in `reduce`, and there is no `+` node to fuse with. The speed-up the brief measures ("TFLOP/s on T6's kernels") needs a *fused accumulation*: a reduce whose meaning is `acc = fma(x, y, acc)` when its body is a product. The proposal is a flag on the reduce, `{ kind: 'reduce', op: 'sum', fused: true, … }`, with the evaluator's `reduce` case using `fmaF32`. The contraction kernel must then emit `acc = __fmaf_rn(a[i], b[j], acc)` at `cuda-contraction.ts` line 264, and the scalar fold must do the same near `cuda-source.ts` line 287. `cuda-contraction.ts` is T10's file. If T11 leaves it alone, the exact lowering contract rejects every fused contraction kernel. That is safe, but then T11 can measure nothing on GEMMs.

### 8.5 Proposal

```text
origin ──contract (tolerance, running bound)──► contracted program ──lowering (exact)──► CUDA with __fmaf_rn
            marks: op fma(a, b, c) for x*y + z        evaluator: fmaF32 at each mark        exactly at the marks,
                   reduce.fused for sum of products                                         nowhere else
```

- `contract` is a new pass in `passes.ts`, built with the same `pass(name, 'tolerance', transform)` helper as `split-sum`. Its rules are written over `exprSig` with the term library, as `SPLIT_SUM` is.
- The evaluator implements `fma` and `fused` in both precisions. In `'f64'` the fused value is `a*b + c` without rounding, which is the reference for tolerance checks.
- `cuda-source.ts` emits `__fmaf_rn(a, b, c)` for the `fma` op next to the other ops (near line 261). A program with no marks emits exactly today's source.
- **Measure** (`--timed`): TFLOP/s on T6's kernels with and without contraction; error against f64 and against the uncontracted f32 meaning; and the bound's tightness on contracted programs.

### 8.6 T11 acceptance and decision points

- **Acceptance:** the exactness tests of `fmaF32`; the timing table; the error table; both relations hold on the corpus; existing pipelines and CUDA source byte-identical; the design note.
- **Decision: the representation.** A ternary `fma` op plus a `fused` flag on `reduce`, or only one of them. The ternary op covers pointwise pairs only. The flag covers the GEMMs.
- **Decision: is an FMA rule needed for checking against the origin?** See section 8.3. If the test confirms the argument, the rule is for bounding contracted programs, and the report should say so.
- **Decision: the contraction kernel line.** Section 9.

## 9. How T10 and T11 stay apart, and where they cannot

The briefs separate T10 and T11 by files. T10 owns the schedule, strategy and contraction-kernel files and the *reduction* emission in `cuda-source.ts`. T11 owns the IR, model, evaluator, error bound, passes and the *`fma`* emission in `cuda-source.ts`. The reading above found two places where each lane needs the other's files:

| Need | Lane | Files it needs | Owned by |
|---|---|---|---|
| An explicit width on `blocks`/`tail` extents (split-K chunks) and its evaluation | T10 | `model.ts`, `evaluate.ts` (lines 66–71), `cuda-source.ts` (lines 236–239); a `split-k` rule in `passes.ts` or a new module | T11 (all but the new module) |
| A fused accumulation in the contraction kernel | T11 | `cuda-contraction.ts` line 264 | T10 |

Three ways to resolve this, in the order this guide recommends:

1. **Land a small base change before launch.** The coordinator adds the optional `width` to `blocks` and `tail` extents (default `width`, read in `evaluate.ts`, `cuda-source.ts` and the IR's validation in `ir.ts`) on `r6-base`, and checks that the baselines print `no differences`. T10 then writes its `split-k` pass in a new module of its own (for example `src/tensor/split-k.ts`, using the exported `transformation` helper and `tixMeaning`). T11's scope is widened to the accumulation statement in `cuda-contraction.ts` and the `sum` fold in `cuda-source.ts`. The two lanes then touch the same files only at these named lines, and the merge is mechanical. The base change does not give T10 a tree sum; with it, T10 can still write a tree as nested splits in its own rule, and a new tree construct would again need the evaluator.
2. **Widen both scopes and accept merge conflicts.** Each lane edits what it needs, and the coordinator merges by hand. That is simpler at launch and riskier at merge.
3. **Keep the scopes.** T10 builds only the two-phase scheme over width-4 splits and the row trees it can express, and T11 measures only pointwise contraction. Both lanes then miss their main measurement.

Whatever is chosen, the GPU rule of section 3.3 stands: timing runs only under `--timed`. T10's runs are long (several shapes and variants), so keep each timing run short and do not run the whole GPU suite more than needed.

## 10. Before launch: findings that may change the briefs

Each is a fact about the code at `9ada638`, or a short argument from such facts; the section named gives the evidence.

1. **T10 cannot express split-K with today's model:** the split width is a global 4 and splits do not nest (7.3). The fix lives in T11's files (9).
2. **T11's GEMM speed-up needs a fused accumulation, not only an `fma` op,** and its line is in T10's `cuda-contraction.ts` (8.4).
3. **T11's check against the origin may need no new bound rule** (8.3). A rule is still needed to bound programs that contain `fma`.
4. **J2's closure-level reuse partly exists:** verdicts are replayed per call closure since IRWB-004; what scales is regenerating and digesting every case on each reuse (5.2). Step 1 alone may give most of the factor.
5. **J1 needs normal forms over its own terms:** `polynomial` reads rule patterns, not terms (4.3).
6. **J1 is exact only relative to the range facts** that let selection drop division tests (4.4).
7. **The briefs' first paragraph is stale:** all four `common.md` files say "this round is ticket IRWB-059"; this round is IRWB-074.

## 11. References

**Code** (branch `research/r5`, commit `9ada638`): the tables in sections 4.3 and 3.1 and the line numbers in the text. Tests and fixtures to start from: `tests/typed/backend-steps.test.mjs` and `backend-steps-plants.mjs` (J1), `tests/typed/candela.test.mjs` and `tests/framework/separable-analysis.test.mjs` (J2), `tests/tensor/tolerance.test.mjs` and `mutants.mjs` (T10, T11).

**Records:** IRWB-071-B report (selection cost); IRWB-069 report and `scripts/09`, `scripts/21` (F45, F46); IRWB-073-B report (the bound); IRWB-033-D report and `scripts/03-bench.mjs`, `scripts/07-report-tables.mjs` (T6 timings, cuBLAS); `BACKLOG.md` (T6, T10, T11, F44–F46).

**Literature:**

- A. Pnueli, M. Siegel, E. Singerman. Translation Validation. TACAS 1998.
- G. C. Necula. Translation Validation for an Optimizing Compiler. PLDI 2000.
- J. C. King. Symbolic Execution and Program Testing. CACM 19(7), 1976.
- S. Rideau, X. Leroy. Validating Register Allocation and Spilling. CC 2010.
- T. Granlund, P. L. Montgomery. Division by Invariant Integers using Multiplication. PLDI 1994.
- A. Mokhov, N. Mitchell, S. Peyton Jones. Build Systems à la Carte. ICFP 2018.
- N. J. Higham. Accuracy and Stability of Numerical Algorithms, 2nd ed. SIAM 2002 (§2.2, §3.3, §4.2).
- M. Harris. Optimizing Parallel Reduction in CUDA. NVIDIA, 2007.
- T. J. Dekker. A Floating-Point Technique for Extending the Available Precision. Numer. Math. 18, 1971.
- D. E. Knuth. The Art of Computer Programming, vol. 2, §4.2.2 (TwoSum).
- S. Boldo, G. Melquiond. Emulation of FMA and Correctly Rounded Sums: Proved Algorithms Using Rounding to Odd. IEEE Trans. Computers 57(4), 2008.
