---
Title: 'Intern guide: incremental checking, checked lowering, a checked backend, equality saturation and tolerance calibration'
Ticket: IRWB-068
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
Summary: "Intern guide for the first round after v7: incremental checking on the core runtime (F44), checked lowering on default paths (F43), and three research lanes: the RV32 backend as checked machine-IR steps, an e-graph over value trees, and tolerance calibration for Tix."
LastUpdated: 2026-11-28T09:35:28.502651542-05:00
WhatFor: ""
WhenToUse: ""
---

# Intern guide: incremental checking, checked lowering, a checked backend, equality saturation and tolerance calibration

This guide prepares you for the first round of work after v7 of the IR Workbench framework. The round has five lanes. Two put to use machinery that v7 built but left switched off: incremental checking (F44) and the checked lowering (F43). Three are research questions answered by measurement: whether the RV32 backend can be checked step by step (R-A), whether an e-graph beats today's rewrite passes (R-B), and which bugs hide inside Tix's floating-point tolerance (R-C). Each lane section explains the problem, the standard theory it rests on, what the code does today, a proposed design, the files the lane owns, and how its result is judged.

Everything stated as current behaviour was read from branch `research/r5` at `700e686`, or measured there; where a number comes from a record, the record is named. Designs are labelled **proposal**: they are a starting point for the lane, not a decision.

## 0. Before you start: what you should already know

This guide does not re-teach the system. Read these first, in this order:

1. **The phase 4b guide** (`ttmp/2026/11/28/IRWB-059--v7-phase-4b-rules-over-a-term-signature-lowering-as-cross-ir-transformations-staged-choice/design-doc/01-intern-guide-the-ir-workbench-and-phase-4b-term-rules-cross-ir-lowering-staged-choice.md`), sections 1–4. It covers what the two compilers do (Typed → RV32, Tix → CUDA), artifacts and revisions, the store and atomic publication, `Transformation` and the one runner, the two drivers, contracts and assurance, correspondence and coverage, derivations, strategy plans, and decide/eligible/prepare.
2. **The phase 4c guide** (`ttmp/2026/11/28/IRWB-064--…/design-doc/01-intern-guide-attribution-and-classification-as-queries-the-e1-benchmark-and-the-unused-engines.md`), sections 2 ("The records a pass leaves behind") and 4 ("Lane 4.7: the E1 benchmark and the unused engines"). They cover the chain of records a compilation leaves behind (derivation steps, edit records, correspondences, the lowering's correspondence), and the E1 question this round's F44 picks up.
3. **The v7 project report** in the vault: `Projects/2026/11/28/PROJECT REPORT - IR Workbench - Framework v7 - Derivations, One Runner, Cross-IR Lowering, Decisions as Data and a Standard Library - A Technical Deep Dive.md` (in `/home/manuel/code/wesen/go-go-golems/go-go-parc`). It is the account of what v7 changed and why.

A one-paragraph recap, so the rest of this guide has its vocabulary. A **pass** is a `Transformation` (`src/framework/passes/transformation.ts`): it declares its `relation` (exact or tolerance), the analyses it `needs`, an `eligible` check, a `prepare` that builds the candidate, and `obligations` (`requires`, `ensures`, `preserves`). The **runner** (`runTransformation`) applies it, runs the obligations, and publishes the candidate to the IR store only if all of them pass. Every edit records a **derivation** step (which rule or decision, which entities it consumed and produced, which facts it relied on), and the runner computes the **correspondence** between the IR before and after from those steps. Since phase 4.2 the two lowerings are **cross-IR transformations** (`CrossTransformation<In, Out>`): `typed.lower-rv32` from `typed.blocks` to `rv32.image`, and `tensor.lower-cuda` from Tix to a CUDA unit. The **baselines** (`ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`) record every RV32 image hash, instruction count and edit record for the 50 corpus projects under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions of every Tix program; they are the oracle that a change does not alter what the compiler produces.

Two rules from the project frame this round:

- **Existing pipelines are frozen.** O2 reproduces Compiler Workbench's published numbers, and the default backend options and `speed` are what the baselines record. New behaviour goes into new pipelines and new options, so `02-baselines.mjs check` keeps printing `no differences`.
- **Theory first.** Machinery a domain builds for itself is a smell to be reported. Missing concepts go into the framework or the standard library (`src/stdlib/`), stated in standard theory, under the library's admission rule: a named algorithm, at least two clients, an executable test.

## 1. The round at a glance

| Lane | Question | Cells | Judged by |
|---|---|---|---|
| **F44** incremental checking | Re-check only what an edit can affect, with the core runtime's dependency tracking | Fable | the E1 benchmark (cost per edit against program size), identical verdicts and facts, all suites |
| **F43** checked lowering on default paths | Run the lowering's meaning check where the compiler produces images and CUDA for people to use | Opus | which paths run it, its measured cost, a planted bug caught on those paths |
| **R-A** a checked backend | Can selection, allocation and coalescing each be a checked step, so a backend bug is caught where it is made? | Opus, Fable | images byte-identical; planted bugs caught at their step and traced to source; cost |
| **R-B** an e-graph (A1) | Does equality saturation with the verified rules, extracted by RV32 cost, beat today's `simplify` and `fold`? | Opus, Fable | instructions against O2 and `speed`; share of value edits backed by proofs |
| **R-C** tolerance calibration (T4, F15) | Which bugs hide inside a tolerance loose enough to accept legal reassociation, and can the bound come from the computation? | Opus, Fable | mutants' miss rate by class; today's accepted passes still accepted |

**Adoption lanes and research lanes are judged differently.** F44 and F43 apply a decision the user already made (on 2026-11-28 the user answered "yes" to both). They have one cell each, and their acceptance is the usual one: tests, baselines, a measurement. The three research lanes have two cells each, Opus and Fable, working from the same brief. Their result is a measurement and a recommendation; the coordinator compares the two cells' numbers and designs, then merges one, combines them, or merges neither and records why. A research lane that finds its idea does not pay for itself has succeeded, provided the measurement is sound.

**Files are owned by one lane each.** Section 7 lists the ownership. Two lanes touching one file produce merge conflicts and, worse, two designs of the same thing.

## 2. F44: incremental checking on the core runtime

### 2.1 The problem

When a pass changes one function of a 50-function program, what must be checked again? Logically, only what the change can affect: the analyses of that function, and the meaning check of every function whose behaviour depends on it (the function itself and its callers). Today the framework re-checks the whole program.

The reason is how results are keyed. The analysis manager (`src/framework/contracts/analysis-manager.ts`, class `AnalysisManager`) stores analysis records and property facts keyed by the subject artifact's id and **revision** (see its `epochKey`, which combines the definition, the subject's id, revision, kind and schema version). A pass produces a new revision, so every record about the old one is a miss for the new one. Typed's analyses make this worse: each runs over all functions at once. `perFunction` in `src/typed/analyses.ts` maps a function over `storeOf(v).fns`, and `typed.cfg`, `typed.dominators` and `typed.loops` are defined as `perFunction(a.value, …)`. A one-function edit therefore recomputes the CFG, dominators and loops of every function.

So the cost of re-checking after an edit grows with the size of the program, not with the size of the edit. The meaning check has the same shape at a coarser grain: `meaningKept` (`src/typed/evaluate.ts`) checks sampled cases per root function. The project already has the identity it would need to do better. `src/typed/parts.ts` defines a **function part**, a frozen grouping of one function's records, with `partHash(part)` (a SHA-256 over its records) and `closureKey(value, f)` (a hash over every function reachable from `f` by calls, plus whether the program has frame arrays). Its header explains that `partsOf` returns the *same part object* for a function whose records did not change, so anything keyed on a part can be reused.

### 2.2 The standard theory: demand-driven incremental computation

The idea has a well-developed theory. **Adapton** (Hammer et al., PLDI 2014) and the **salsa** framework (used by rust-analyzer) both model a computation as a graph of *queries*. Each query records which inputs and which other queries it read while it ran. When an input changes, the system does not recompute everything. It walks the recorded dependencies, and a query is recomputed only when something it read has changed. Two refinements matter:

- **Fingerprints on dependencies.** A query records a fingerprint of each value it read. A dependency is "changed" only when its fingerprint differs, not merely because it was re-run.
- **Early cutoff.** If a recomputed query produces the same value as before, the queries that read it need not be recomputed, even though their dependency was re-run. A one-function edit that does not change a callee's summary stops propagating at the summary.

In this project the queries are analyses and meaning checks, the inputs are function parts and closure keys, and a dependency is "this check read the part of function `f`".

### 2.3 The runtime the repository already has

The repository contains such a runtime. Until IRWB-066 it lived in `src/framework/core/`; it is now in `src/labs/` (`runtime.ts` 914 lines, `query.ts` 220, `records.ts` 103; R3's "1,237-line core runtime"). Its main pieces:

- **`Compiler`** (`src/labs/runtime.ts`) holds registered passes (here: tasks) and named **inputs** (`setInput(key, value)`). `compiler.run(label, fn)` starts a run; inside it, `run.require(task)` returns a task's artifact, computing it or reusing it.
- **A cache entry** (`interface CacheEntry`) keeps, per task, its output artifact and its **dependencies**. A dependency (`src/labs/records.ts`) is either an `InputDependency` (`type: 'input'`, the key, the value's `fingerprint`) or a `TaskDependency` (`type: 'task'`, the task, the artifact read, its fingerprint, which is the artifact's revision).
- **Reuse.** When a task is required again, the runtime compares each recorded dependency with the current input or task output. If none changed, the cached artifact is returned (status `hit`). A task's output revision is a fingerprint of its value, so an unchanged value gives an unchanged revision, which is early cutoff for every task that depends on it.
- **`Queries`** (`src/labs/query.ts`) are read-only projections of the run records ("why was this recomputed", "what does this depend on").

### 2.4 What E1 measured

The E1 benchmark (IRWB-066, `ttmp/2026/11/28/IRWB-066--e1-benchmark-and-unused-engines/scripts/01-e1.mjs`, report `reference/02-e1-results-and-engine-disposition.md`) ran a stream of small edits and timed the re-check after each. Each edit swaps the operands of one i32 addition, so it changes one function and no meaning. It compared two paths:

- **today:** the revision-keyed `AnalysisManager`, recomputing CFG, dominators and loops and re-running the meaning check;
- **runtime:** one task per (analysis, function), reading the input `part/<fn>` (the part hash), and one meaning task per root function, reading `closure/<fn>` (the closure key).

Both paths computed the same facts and verdicts: all 42 paired edits matched. The medians, in milliseconds per edit:

| Program | Functions | Today | Runtime | Runtime / today |
|---|---:|---:|---:|---:|
| chess-controlled | 29 | 389.81 | 138.27 | 0.355 |
| chess-controlled | 40 | 492.85 | 200.96 | 0.408 |
| chess-controlled | 50 | 817.26 | 222.67 | 0.272 |
| chess-search (intact) | 50 | 2370.38 | 1061.38 | 0.448 |
| candela | 332 | 18454.00 | 683.90 | 0.037 |

The "controlled" rows edit the same two sites in `chessPerft` while adding unaffected functions around it. The speed-up is 2.82×, 2.45× and 3.67× on them, and 27× on Candela (18454.00 / 683.90). IRWB-066 read R3's gate, "adopt the runtime only if its per-edit checking cost falls with program size", as *absolute* cost. The runtime's median rose from 138 to 223 ms, so the cell called the gate failed and moved the runtime to `src/labs/`. The user has since decided to adopt it (BACKLOG F44), on the reading that the *relative* cost falls: the runtime's advantage grows with the amount of unaffected code.

The report also says where the runtime's own cost went, and this is the most useful input for the lane: "The runtime still enumerates requested tasks and derives closure keys over the revision. An invalidated root also goes through the existing invariant manager on the whole artifact." In other words, the benchmark's runtime path still did whole-program work per edit: listing every task, hashing every closure, and running the meaning check through a manager keyed on the whole revision.

### 2.5 Proposal

```mermaid
flowchart LR
  E[pass edits function f] --> P[partsOf: new part for f, same objects for the rest]
  P --> H[inputs: part/f changes; closure/g changes for every g that reaches f]
  H --> A[analysis tasks of f: recompute]
  H --> M[meaning tasks of f and its callers: recompute]
  A -->|same value| C[early cutoff: dependents reuse]
  A -->|new value| D[dependents recompute]
  style C fill:#d6f5d6
```

**Proposal**, in three parts:

1. **Bring the runtime back into the core** (`src/framework/core/`) as the framework's query engine, with its labs tests moving back too. It has no domain types, so it belongs below the contracts layer.
2. **Key the analysis manager's records by function part where the analysis is per function.** A per-function analysis declares itself so: for example, an optional `perPart` on `defineAnalysis`, or a separate `definePerFunctionAnalysis`. The manager then runs it as one runtime task per function, keyed on `part/<fn>`, and assembles the per-function results into today's value shape, so every caller still receives `Record<fn, R>`. Typed's `typed.cfg`, `typed.dominators` and `typed.loops` move to that form. `typed.liveness`, `typed.reaching` and `typed.ranges` are dataflow analyses (`src/framework/dataflow/analysis.ts`, `solveArtifact`). They are also per function, but check whether they read anything interprocedural before keying them by part.
3. **Run the meaning check per closure.** One task per root function reads `closure/<fn>` and returns that root's verdict, and the application's verdict is the combination of the roots'. Address the whole-program costs the report names: derive the closure keys incrementally from the changed parts (a part's callers are known from `calleesOf`), and do not enumerate every task per edit.

**What must not change:** every analysis value and every meaning verdict is identical to today's (E1 already checks this per edit; keep that check as a test), the baselines, and the record shapes that callers read. Assurance stays honest: a reused verdict is reported as reused, with the run that produced it.

**Files (F44 owns):** `src/framework/core/` (the runtime's new home), `src/labs/{runtime,query,records}.ts` and their tests (moved back), `src/framework/contracts/analysis-manager.ts`, `src/typed/analyses.ts`, `src/typed/parts.ts`, and the E1 benchmark (copied into the lane's ticket).

**Measure:** E1's table with the new path in place of the benchmark's prototype path. The relative cost should fall with program size on the controlled chess rows, and the absolute cost should grow more slowly than today's. Report Candela too. In addition: the O2 and `speed` corpus compile times before and after. A pass pipeline makes many edits in a row, and that is where incremental checking should show in practice.

## 3. F43: the checked lowering on default paths

### 3.1 The problem

Phase 4.2 made both lowerings transformations with a meaning check as their `ensures`. The Typed lowering's check is `rv32.image-agrees` (`imageAgrees` in `src/typed/backend/run.ts`): it runs each function on generated cases in the evaluator and in the RV32 emulator, and compares the outcomes. Its defaults are 40 cases per function, seed 7, an evaluator limit of 2e4 statements and an emulator limit of 2e5 instructions (`ImageCheckParams`). The Tix lowering's check is `tensor.cuda-meaning`, which runs the emitted CUDA on the GB10 and compares it bit for bit with the f32 interpreter.

The default entry points do not run these checks. They are **pending applications**: the runner applies the transformation, records each `ensures` as owed with a reason, and refuses to publish to a store.

```ts
// src/typed/backend/compile.ts
export function lowerToImage(blocks, options = {}, opts = {}): Lowered {
  ...applyTransformationSync(imageLowering(), blocks, {
       params: { options, facts },
       pending: { reason: 'lowerToImage: the image only; rv32.image-agrees is run by lowerImageChecked' },
     })
}
export async function lowerImageChecked(blocks, options, opts: { manager; check?; store?; id? }) { ... }

// src/tensor/index.ts
export function lowerTixCuda(program, fn, options) {   // pending: 'the unit only; tensor.cuda-meaning runs on the GPU in checkLowering'
export function cudaSource(program, fn, options)        // lowerTixCuda(...).artifact.value.source
export async function runTixCuda(program, fn, inputs, options)   // runs the unit on the GPU, unchecked
export function checkLowering(program, fn, options)     // the checked path: checkCudaLowering on the GPU
```

Nothing in `src/` calls `lowerImageChecked`. The compiler's own output is checked only in tests (`tests/typed/lowering.test.mjs`, which also plants a backend bug, a dropped spill reload, and sees it rejected) and in one tool.

### 3.2 The callers

These are every call of the default entry points in `src/` and `tools/` at `700e686`:

| Caller | What it lowers, and for whom |
|---|---|
| `src/workbench/programs.ts:453` (`lowerToImage(art, o, { id })`) | the workbench's image of a revision, shown to a person, with a per-image cache |
| `src/workbench/candela.ts:157` (`imageEngine`) | Candela's own RV32 image, run on the RV32 interpreter to render frames |
| `src/typed/attribute.ts:102`, `src/typed/missed.ts:121`, `src/typed/strategies.ts:79` | research tools: D1's attribution, D2's provenance, the strategy search's cost measure |
| `tools/reference-check.mjs:17` | with `--o2`, lowers O2 and **already checks** the image against the evaluator with 100 cases per function, through `Program.check` and `runImage` |
| `tools/candela-render.mjs:57` | renders Candela frames from the image |
| `src/tensor/index.ts` (`cudaSource`, `runTixCuda`) | CUDA source for the baselines and tests; GPU runs |

`src/typed/program.ts` and `src/typed/project.ts` do not lower to images today.

### 3.3 The cost question

A probe for this guide (`ttmp/2026/11/28/IRWB-068--…/scripts/01-checked-lowering-cost.mjs`; run it from the repository root after `npm run build`, optionally with project ids) timed both paths after O2, one run each, on the loaded shared machine:

| Project | Functions | `lowerToImage` | `lowerImageChecked` |
|---|---:|---:|---:|
| first-steps | 2 | 6.4 ms | 8.0 ms |
| bytecode-vm | 1 | 30.8 ms | 47.0 ms |
| regex-nfa | 2 | 86.0 ms | 108.7 ms |
| chess-search | 50 | 342.3 ms | 736.6 ms |

Treat these as orders of magnitude, not measurements: there was one run each, the plain path ran first and paid the JIT warm-up, and the checked path computed liveness and ranges through a fresh manager (IRWB-061 found that path costs about 1.6× the direct solve). The check roughly doubles the lowering on a 50-function program. Candela's 332 functions were not measured.

### 3.4 Proposal

**Proposal:** run the check wherever an image or a CUDA unit is produced for use, and keep the pending form only where the caller says, in its own code, why it does not need the check.

- **The workbench image view** (`programs.ts`) calls `lowerImageChecked` and shows its verdict, its assurance and, on a rejection, the counterexample next to the image. The check runs once per cached image, so a revision viewed twice is checked once.
- **Candela** (`candela.ts`, `tools/candela-render.mjs`): check once per artifact, before the first frame. Measure the cost on Candela and report it. If it is too slow for interactive use, check in the background, mark the image "unchecked" until the check completes, and say so in the UI.
- **`tools/reference-check.mjs --o2`** already does a stronger check (100 cases) by another route. Make it use `lowerImageChecked` with `count: 100`, so there is one checking path, and confirm it reports the same totals.
- **The research tools** (`attribute.ts`, `missed.ts`, `strategies.ts`) measure instructions; they lower many revisions. Leave them pending, with the reason in the call, or check once per distinct image if the cost allows.
- **Tix:** make `runTixCuda`, which already runs the unit on the GPU, run `tensor.cuda-meaning` on the same request by default, with an option to skip it that a caller must name. Keep `cudaSource` pending: the baselines and the CPU tests read its text, and the GPU is not available to them.
- **A corpus check:** a test, or a tool next to `02-baselines.mjs`, that applies `lowerImageChecked` to every corpus project at O2 and `speed`, so the compiler's own output on the corpus is checked once per change, not only in `lowering.test.mjs`.

**Files (F43 owns):** `src/workbench/`, `tools/` (except the baselines script, which is the coordinator's), `src/tensor/index.ts`, `src/typed/program.ts` and `src/typed/project.ts` if the lane adds a checked compile entry point there. It does not change `src/typed/backend/` (R-A's), and it calls `lowerImageChecked` through its current signature.

**GPU.** The Tix half needs the GPU. F43 is the only lane in this round allowed to run the `*-gpu.test.mjs` files and the remote runner (`tools/cuda-remote.mjs`), one job at a time.

**Acceptance:** the baselines unchanged; on every path the lane switches, a planted wrong image (as in `lowering.test.mjs`) or a planted wrong CUDA kernel is rejected and reported to the caller; the cost per path, measured with repeated runs, in the lane's report.

## 4. R-A: the RV32 backend as checked machine-IR steps

### 4.1 What the backend does today

The Typed backend turns a `typed.blocks` revision into an RV32 image. `compileImage` (`src/typed/backend/compile.ts:343`) compiles each function with `compileFunction` (`compile.ts:301`), then lays out the functions and encodes them. One function's compilation is a fixed sequence:

```ts
// compileFunction, compile.ts:301–323 (abridged)
let sel = select({ st, f, o, live: liveView(liveness, st, f.name), ranges: ..., homes, onConst });  // select.ts
if (hooks.coalesce) sel = coalesceCopies(sel, hooks.coalesce).sel;                                // coalesce.ts
const leaf  = !sel.code.some(m => m.op === 'call');
const alloc = allocate(sel.code, sel.hints, opts, leaf, sel.fregs);                               // regalloc.ts
const fin   = finish(f, sel.code, alloc, leaf, sel);                                              // compile.ts:78
```

The steps work on one machine representation, an array of `MInsn` (`src/typed/backend/encode.ts:215`). An `MInsn` has an `op`, registers `rd`, `rs1` and `rs2`, an `imm`, a branch `target` or a `callee`, and `covers`: the `typed.blocks` entity ids the instruction implements. Register numbers below 64 are physical; numbers from 64 up are virtual (`machineCode` prints them as `v0`, `v1`, … and `vf…` for f32).

| Step | Input → output | What it decides |
|---|---|---|
| `select` (`select.ts:141`) | blocks of one function → `Selection`: `MInsn[]` on virtual registers, plus `localReg`, `hints`, `vregs`, `fregs`, `outgoing`, `arrays` | which instructions compute each value |
| `coalesceCopies` (`coalesce.ts:28`, only under the `coalesce` option) | `Selection` → `Selection` | which register copies (`mv`) to merge away |
| `allocate` (`regalloc.ts:225`) | virtual code → `Allocation`: `assign` (virtual → physical), `spilled`, `intervals` | linear scan: which register each value lives in, which values live in stack slots |
| `finish` (`compile.ts:78`) | virtual code + allocation → `Finished`: physical code with frame, spill code (reload into `t5`/`t6`, `ft10`/`ft11`), saved registers, exit sequence | the frame layout and the code that realizes the allocation |
| `relaxBranches`, layout, `encodeOne` | physical code → image words | branch ranges, function order, encoding |

The allocator is a port of Compiler Workbench's linear scan (`regalloc.ts` header). Its pools are `t0`–`t4` and, in leaf functions, `a0`–`a7` (caller-saved), and `s1`–`s11` (callee-saved), with `t5`/`t6` held back as spill scratch. An interval that spans a call must be in a callee-saved register or spilled. f32 values form a second class with their own pools.

Only one check covers all of this: `rv32.image-agrees`, on the finished image, against the source program's evaluator. When it fails, the counterexample says "function `pressure` returns 7 where the evaluator returns 9". It does not say which step went wrong, and nothing ties the failing instruction to the decision that produced it.

### 4.2 The standard theory: translation validation per step

**Translation validation** (Pnueli, Siegel and Singerman, 1998; Necula, PLDI 2000) checks each *run* of a compiler step rather than proving the step correct once for all inputs: given the input and the output, a validator decides whether they are equivalent, and a failed validation stops the compilation at that step. CompCert uses this design for the steps that are hard to prove directly. The validator is proved correct; the step itself, written in any style, is not.

The best-known validator of this kind is for register allocation: **Rideau and Leroy, "Validating register allocation and spilling" (CC 2010)**. Its idea is a dataflow analysis over the code after allocation that tracks a set of *equations* "virtual register `v` currently lives in location `l`" (a register or a stack slot). Walking each instruction backwards, the validator checks that every use of `v` in the original reads a location that holds `v` at that point, and it updates the equations at moves, spills, reloads and calls. A call destroys the equations of the caller-saved registers. If the fixpoint reaches the function's entry with only the equations the calling convention establishes, the allocation is correct. The check needs no execution and no sampled cases. It is a proof for this function, at a cost linear in code size times the number of live values.

The other steps have simpler validators:

- **Coalescing:** a removed copy `v1 ← v2` is valid when `v1` and `v2` do not interfere, meaning neither is live where the other is defined with a different value. This is the same check a coalescer makes; a validator re-derives it from the liveness of the code after the change.
- **Selection** maps IR values to instruction sequences. Checking it exactly means symbolic evaluation of each block. A practical validator runs the selected code on virtual registers in an interpreter and compares it with the evaluator on the same sampled cases as `rv32.image-agrees`. That gives sampled assurance, recorded as such.
- **Finish** (frame, spill code, exit): the spill code is part of what Rideau and Leroy validate. Frame layout and saved registers can be checked structurally: every callee-saved register written is saved and restored, and the stack pointer is restored on every exit path.

### 4.3 Proposal

```mermaid
flowchart LR
  B[typed.blocks] -->|typed.select<br/>ensures: sampled on vregs| V[rv32.mach virtual]
  V -->|typed.coalesce<br/>ensures: no interference| V2[rv32.mach virtual]
  V2 -->|typed.allocate<br/>ensures: Rideau–Leroy equations| P[rv32.mach physical]
  P -->|typed.encode<br/>ensures: decode equals| I[rv32.image]
  B -. composed correspondence .-> I
```

**Proposal:**

1. **A machine IR artifact,** for example `rv32.mach`, whose value is per-function `MInsn[]` together with the information later steps need (`localReg`, `hints`, `fregs`, frame sizes). It has an adapter, so it can be published and diffed like any IR, and entities, so correspondence can name instructions. It is a new IR type next to `rv32.image` in `src/typed/backend/image.ts`, or a new file.
2. **Each step a transformation,** from IR to IR: `select` (`typed.blocks → rv32.mach`), `coalesce` (`rv32.mach → rv32.mach`, under its option), `allocate` (virtual → physical, including what `finish` does with spills and the frame), `encode` (`rv32.mach → rv32.image`). Each records its correspondence. `covers` already maps instructions to IR entities, and allocation maps virtual instructions to physical ones. Each states its own `ensures`.
3. **The validators** as above. The allocation validator follows Rideau and Leroy and is the lane's main research object: implement it, state its assurance (`proof` for the function), and measure its cost.
4. **`lowerToImage` and `lowerImageChecked` keep their signatures** and become the composition of the steps (a strategy plan, or one cross transformation that applies the four). The whole-image `rv32.image-agrees` stays as the end-to-end check.
5. **Planted bugs,** one per step: a selection bug (a wrong opcode for one value kind), a coalescing bug (merging two interfering registers), an allocation bug (two overlapping intervals given one register, a reload dropped, a caller-saved register live across a call), and an encoding bug. Each must be rejected *by its own step's validator*. The rejection must name the instruction and, through the composed correspondence, the `typed.blocks` statement it came from (`composeCorrespondence` and `traceEntity` in `src/framework/ir/`).

**Files (R-A owns):** `src/typed/backend/`, except the signatures of `lowerToImage` and `lowerImageChecked`, which F43's callers rely on, and except `src/typed/analyses.ts` (F44's). The lane reads liveness through the backend's existing facts.

**Acceptance and measure:**

- images byte-identical on the corpus (the baselines);
- every planted bug caught at its step, with the trace to source;
- the validators' cost per function and per project, against the compile time;
- the assurance each step records.

The research question is whether the allocation validator is cheap enough to run on every compile. If it is, the compiler's register allocation is verified on every run.

**Two cells.** Opus and Fable get the same brief. Compare them on the validators' strength (a proof, or sampled), on how well a planted bug is localized, on cost, and on the size of the change.

## 5. R-B: an e-graph over value trees with verified rules (A1)

### 5.1 What the rewrite passes do today

Typed's value-level optimizations are rule tables applied by passes. `SIMPLIFY_RULES` (`src/typed/rules/simplify.ts`) holds algebraic identities such as `add-zero` (`x + 0 → x`), `sub-self` (`x - x → 0` where `x` is pure) and `mul-pow2` (`x * 2^k → x << k`). `FOLD_RULES` (`fold.ts`) evaluates constant operations, and `IDENTITY_RULES` (`identities.ts`) holds the identities D2 found. The passes built on them (`tablePass('simplify' | 'fold')` in `src/typed/rules/passes.ts`) walk each statement's value tree. At each node they take the **first rule that matches** (`firstMatch` in `src/stdlib/term/terms.ts`, over Typed's term signature `valueSig` in `src/typed/rules/compile.ts`), rewrite, and continue. The pipelines run these passes several times in a fixed order: O1 is `cfg, fold, simplify, constprop, fold, simplify, dce, cfg` (`PIPELINES` in `src/typed/passes.ts`), and O2 and `speed` extend it.

Every rule carries recorded **evidence** from `verifyRule` (`src/typed/rules/verify.ts`), and its strength is one of `proof`, `exhaustive`, `reduced-width+argument`, `sampled` or `by-construction`. Counting the recorded evidence of all 70 rules (`ALL_EVIDENCE` in `src/typed/rules/listing.ts`, at `700e686`) gives 16 `proof`, 6 `exhaustive`, 8 `reduced-width+argument`, 40 `by-construction` (the fold rules, whose right-hand side is the evaluator's own value), and none merely `sampled`. Since phase 4.1 every rule application is recorded as a derivation step citing the rule; on the O2 corpus 183 edit records cite a rule.

First-match rewriting has a known weakness: **the order of rules and passes decides the result**. Rewriting `x * 8` to `x << 3` early may prevent a later rule that needed the multiplication, and two rewrites that would each pay off only together are never tried, because each looks unprofitable alone. The project's ordering search (the `O2+` pipeline's comment: "found by the ordering search … 11 of the 12 projects that beat O2 do so this way") is a symptom.

### 5.2 The standard theory: equality saturation

**Equality saturation** (Tate, Stepp, Tatlock and Lerner, POPL 2009) removes the ordering problem by not choosing while rewriting. All rewrites are applied *non-destructively* to an **e-graph**, a data structure that represents many equivalent terms at once, and the best term is chosen only at the end. **egg** (Willsey et al., POPL 2021) is the standard modern implementation and the model to follow:

- An **e-node** is an operator applied to e-classes, for example `mul(c1, c2)`. An **e-class** is a set of e-nodes known to be equal. A union-find over e-class ids records which classes are merged.
- A **hashcons** maps each canonical e-node to its e-class, so adding a term that exists already finds it.
- **Rewriting** matches a rule's left-hand side against the e-graph (e-matching), adds the right-hand side, and merges the two classes. Nothing is removed.
- **Rebuilding** restores the congruence invariant after merges (if `a ≡ b` then `f(a) ≡ f(b)`). egg does this in batches.
- **Saturation** stops when no rule adds anything, or at a budget of nodes, iterations or time.
- **Extraction** picks one term per e-class by a cost function, bottom-up for an additive cost.
- **Explanations** (egg's proof production) recover, for any two equal terms, the chain of rule applications that proved them equal. Here that chain becomes the derivation steps of the edit, each citing its rule.

### 5.3 Proposal

```mermaid
flowchart LR
  T[a statement's value tree] --> E[e-graph: add the tree]
  R[verified rule tables<br/>simplify, fold, identities] --> S[saturate to a budget]
  E --> S --> X[extract by RV32 cost]
  X --> D[edit + derivation steps<br/>from the explanation]
  D --> P[the runner: meaning check, publish]
```

**Proposal:**

1. **The e-graph** over `stdlib/term`'s `Signature<T>` (`op`, `args`, `constant`, `attr`), so it works for any domain with a term signature: e-nodes, e-classes, union-find, hashcons, e-matching of `stdlib/term` patterns, rebuilding, a budget, extraction by a supplied cost, and explanations. **Placement** follows the library's admission rule, which asks for two clients. If only Typed uses it, it is `src/typed/egraph.ts`. Tix's expressions have a signature too (`exprSig` in `src/tensor/passes.ts`, used by `inline` and `split-sum` since 4.6), so a second client is available if the lane wants to try it. Then it goes in `src/stdlib/egraph/`.
2. **A pass** `eqsat` in Typed's `PASSES` (`src/typed/passes.ts`). For each statement's value tree it builds the e-graph, saturates with the verified rules of the three tables, extracts, and, if the extracted tree differs, writes the edit through Typed's transaction (`src/typed/tx.ts`) with derivation steps from the explanation. Rules with guards (`where: [{ pure: 'x' }]`, `pow2`) are checked during e-matching. One condition is essential: an e-graph assumes that equal terms can replace each other anywhere, which holds only for pure values. A value that calls, loads or may trap (division, a checked address) must not be duplicated, dropped or moved by extraction; treat such a value as an opaque leaf of the tree, as the `pure` guards already do for the rules that would drop or duplicate an operand (`hasEffect` and `isPure` in `src/typed/analyses.ts` decide it).
3. **A cost model.** Extraction needs a cost per e-node that predicts RV32 instructions. The backend's static estimate (`estimateCost` in `src/typed/backend/frequency.ts`, used by `chooseVariant` in `variants.ts`) works on machine code, not value trees. A per-operator cost from `select.ts`'s instruction sequences is a first approximation. The lane states the model and measures how well it predicts.
4. **A new pipeline,** for example `O2-eq`: O2 with `simplify` and `fold` replaced by `eqsat`, plus the same for `speed` (`speed-eq`). O2 and `speed` stay exactly as they are, and the baselines unchanged.
5. **No downloaded code.** BACKLOG A1 leaves open whether to vendor a solver (z3 compiled to WebAssembly). That is downloaded code and the user's call, and it is not in this lane. The rules the e-graph uses are the existing tables with their recorded evidence. A new rule enters only through `verifyRule`, with the strength it earns. A small decision procedure written in the lane is allowed, if the lane needs one.

**Files (R-B owns):** `src/typed/egraph.ts` or `src/stdlib/egraph/` (new); additions to `src/stdlib/term/` only if the e-graph needs a primitive there; additions only (a new pass and new pipelines) to `PASSES` and `PIPELINES` in `src/typed/passes.ts` and to the strategy files that list pipelines; its tests. It does not change the rule tables' existing rules or the existing passes.

**Measure:**

- instructions executed on the corpus under `O2-eq` against O2, and `speed-eq` against `speed` (the emulator's counts, as the corpus tables use);
- the share of value edits whose derivation cites only rules of strength `proof` or `exhaustive`, against the same share under O2;
- compile time, and how often the budget was hit;
- the meaning check passing on every application, as for every pass.

**Two cells.** Compare the cells on instructions saved, on the soundness argument (every rule verified, guards respected), on cost, and on how much of the e-graph is domain-independent.

## 6. R-C: tolerance calibration with mutants (T4 and F15)

### 6.1 What Tix's tolerance does today

Some Tix passes change floating-point results on purpose. `split-sum` (`splitPass = pass('split-sum', 'tolerance', split)` in `src/tensor/passes.ts`) rewrites a sum over one axis into a sum over blocks of a sum over lanes. That is a reassociation: exact in real arithmetic, different in f32. Such a pass declares the relation `tolerance`, and its meaning gate (`meaningGate(origin, relation)` in `src/tensor/contract.ts`) compares differently from an exact one:

- **The reference.** For `tolerance`, the expected value is the **origin** program evaluated in **f64** (`evaluate(fn, inputs, 'f64')`). The candidate is evaluated in f32.
- **The bound.** `compare` accepts a candidate element `b` against a reference `a` when `b` is finite and `|a − b| ≤ 2e-6 + 2e-5·|a|` (`contract.ts:108`). The bound is the same for every program and every element.
- **The cases.** `cases()` generates shapes from the sizes 1, 3, 4, 7, "mixed" (every shape symbol a different size), all-zero and one-zero, over input streams `signed`, `positive` and `half-ulp`. A case whose f64 reference is not finite is **skipped** for `tolerance`, not compared.

BACKLOG F15 records what is wrong with this. The bound has no derivation from the computation. In earlier rounds the same rule falsely rejected correct passes, and two implementations rejected on ill-conditioned cases where the origin itself fails the bound. Those implementations proposed two remedies: a *running first-order error bound* computed with the reference, and a rule that the case is *inconclusive when the origin fails*. T4 asks the converse question, which nobody has measured: which real bugs does a tolerance loose enough to accept legal reassociation also accept?

### 6.2 The standard theory

**Floating-point error analysis** (Higham, *Accuracy and Stability of Numerical Algorithms*, chapters 2–4) gives bounds that depend on the computation. For recursive summation of `n` terms in a precision with unit roundoff `u` (2⁻²⁴ for f32), the computed sum `ŝ` satisfies

```text
|ŝ − s| ≤ γ(n−1) · Σ |xᵢ|,   where γ(k) = k·u / (1 − k·u)
```

and a blocked sum like `split-sum`'s has a smaller constant: roughly, the longest chain of additions any term passes through (for blocks of `w` lanes over `n` terms, about `w + n/w`) replaces `n − 1`. The bound scales with `Σ|xᵢ|`, not with `|s|`. That is why a relative bound on `|s|` fails on cancelling sums, where `s` is small and the terms are large. A **running error bound** computes such a bound alongside the value, accumulating `|x|` and the rounding error of each operation as the evaluation proceeds (Higham, §3.3). It is cheap, and it is specific to the inputs.

**Mutation analysis** (DeMillo, Lipton and Sayward, 1978) measures a test's strength by planting faults: each **mutant** is the program with one small change, and a test **kills** a mutant if it fails on it. The kill rate estimates how many real faults of those kinds the test catches. **Equivalent mutants**, which change nothing observable, must be identified and excluded. The project used this for Typed's meaning check in IRWB-005 (`src/typed/mutate.ts`, `tools/mutation-score.mjs`, `tools/mutation-classify.mjs`); that is the model for Tix.

### 6.3 Proposal

```mermaid
flowchart LR
  P[Tix pass] --> M[mutants by class]
  M --> G[meaning gate under a tolerance rule]
  G --> K{killed?}
  K -->|per class, per rule, per case count| T[miss-rate table]
  L[legal passes: split-sum, today's accepted] --> G
  G -->|must accept| A[false-rejection count]
```

**Proposal:**

1. **Mutants by class,** applied to the Tix passes' output (or to the passes, as `src/typed/mutate.ts` does for Typed). The classes a reassociation-tolerant check might miss are the point: a dropped or duplicated term of a sum, an off-by-one block boundary in `split-sum`, a wrong index (a transposed read), a wrong sign, a constant perturbed by a few ulps, an accumulation in lower precision, and a legal reassociation (an equivalent mutant: it must be accepted). Classify each mutant, as `tools/mutation-classify.mjs` does.
2. **Tolerance rules to compare:**
   - (a) today's fixed bound;
   - (b) a running first-order bound computed with the f64 reference, specific to each element: `|a − b| ≤ c · γ(depth) · Σ|terms|`, with the constant stated and justified;
   - (c) (b) plus F15's rule that a case is *inconclusive* when the origin's own f32 evaluation fails the bound, and that identical non-finite values agree.
3. **Case counts:** today's case set, then larger samples, to separate a weak rule from too few cases.
4. **The miss-rate table:** per mutant class, the share each rule misses at each case count, and the false-rejection count on the legal passes.

**Constraint:** every pass the gate accepts today must still be accepted under the rule the lane recommends. Check it on the corpus (`corpus/tensor/`) and the tensor tests. CPU only: the meaning gate evaluates on the interpreter, so this lane runs no GPU tests.

**Files (R-C owns):** `src/tensor/contract.ts`, `src/tensor/evaluate.ts` (for a running error bound in the f64 evaluation), the mutant generator and its tools (in the lane's ticket `scripts/`, or `tools/` with a name of its own), and tests in `tests/tensor/`. It does not change `src/tensor/index.ts` (F43's) or the passes' rewrites.

**Two cells.** Compare the cells on the miss-rate table's coverage of bug classes, the soundness of the derived bound (does it hold for every legal pass, with what constant), and false rejections.

## 7. Who owns which files, and where lanes meet

| Lane | Owns | Must not change |
|---|---|---|
| F44 | `src/framework/core/`, `src/labs/{runtime,query,records}.ts` and their tests, `src/framework/contracts/analysis-manager.ts`, `src/typed/analyses.ts`, `src/typed/parts.ts` | `src/typed/backend/`, `src/tensor/` |
| F43 | `src/workbench/`, `tools/` (not the baselines script), `src/tensor/index.ts`, `src/typed/program.ts`, `src/typed/project.ts`; the GPU | `src/typed/backend/` internals, `src/tensor/contract.ts` |
| R-A | `src/typed/backend/` (keeping `lowerToImage`'s and `lowerImageChecked`'s signatures) | `src/typed/analyses.ts`, `src/workbench/` |
| R-B | `src/typed/egraph.ts` or `src/stdlib/egraph/`, additions to `src/stdlib/term/`, additions to `PASSES` and `PIPELINES` | existing rules and passes, existing pipelines |
| R-C | `src/tensor/contract.ts`, `src/tensor/evaluate.ts`, Tix mutant tooling, `tests/tensor/` additions | `src/tensor/index.ts`, `src/tensor/passes.ts` rewrites |

Where the lanes meet:

- **F43 and R-A** meet at `lowerImageChecked`. F43 calls it, and R-A may rebuild it from checked steps. Its signature is the contract between them.
- **F44 and R-A** meet at the analysis manager. The checked lowering's `needs` (liveness, ranges) are computed through the manager, which F44 changes. R-A must not depend on the manager's internals, only on `needs`.
- **F44 and R-B** both make compilation faster or better, and both affect compile-time measurements. Each lane measures against the base, not against the other.

## 8. How the work is validated, and how research results are compared

**Every lane, at its last commit:**

- `npm run build` and `npm run check` (tsc) are clean.
- The suites pass: `tests/typed`, `tests/framework`, `tests/workbench`, `tests/stdlib`, `tests/labs`, and `tests/tensor` without the `*-gpu` files. Only F43 runs the GPU files, one job at a time.
- `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` prints `no differences`. R-B's new pipelines are not in the baselines; its measurements are its own.
- The site builds (`node tools/build-site.mjs`) if the lane changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

**The coordinator then scores each cell on its commit**, not on its final message (`ttmp/2026/11/27/IRWB-039--…/scripts/07-score-lanes.sh`, which runs all of the above and checks that the cell did not touch the coordinator's tickets). It reads the design-bearing diffs, merges by cherry-pick, and runs the GPU suite at merge. IRWB-039's `reference/02-handoff.md` §5 describes a round end to end.

**Research lanes report a measurement and a recommendation.** Each cell's report contains:

- the question in one sentence;
- the method, with the scripts in its ticket `scripts/`, so the coordinator can re-run them;
- the numbers, with spreads: the machine is shared and loaded, so measure interleaved, not one configuration after the other;
- what the numbers support, stated at that strength;
- what the cell would do next.

The coordinator compares the two cells of a lane on the same questions: does the result hold, how strong is its evidence (a proof, exhaustive, sampled), what does it cost, and how much new code does it add for what it shows. The outcome is one of three:

- merge one cell;
- combine them: one cell's design with the other's validator or measurement;
- merge neither, and record what the measurement showed.

A negative result recorded with a sound measurement is a result: IRWB-058 withdrew partial evaluation's `unfold` at its gate, and that decision is in the v7 record.

**Diaries.** Every cell keeps a detailed diary in its ticket (`reference/01-diary.md`), one step per significant action, in the investigation format the briefs specify, and commits as it goes.

## 9. API and file reference

| Area | Path | Names |
|---|---|---|
| runner | `src/framework/passes/transformation.ts` | `Transformation`, `CrossTransformation`, `transformation`, `runTransformation`, `applyTransformation`, `applyTransformationSync`, options `pending` and `outputId` |
| drivers | `src/framework/core/steps.ts` | `Steps`, `driveSync`, `driveAsync`, `drive` |
| analysis manager | `src/framework/contracts/analysis-manager.ts` | `AnalysisManager`, `analyse`, `analyseSync`, `epochKey`, `invalidate` |
| correspondence | `src/framework/ir/correspondence.ts` | `Coverage`, `checkCoverage`, `composeCorrespondence`, `traceEntity` |
| derivations | `src/framework/ir/derivation.ts` | `DerivationStep`, `makeDerivation`, `correspondenceFromDerivation` |
| runtime (labs) | `src/labs/runtime.ts`, `query.ts`, `records.ts` | `Compiler` (`register`, `setInput`, `run`, `require`), `CompilationRun`, `Queries`, `InputDependency`, `TaskDependency` |
| E1 | `ttmp/2026/11/28/IRWB-066--e1-benchmark-and-unused-engines/` | `scripts/01-e1.mjs`, `02-summarize.mjs`, `reference/02-e1-results-and-engine-disposition.md` |
| function parts | `src/typed/parts.ts` | `partsOf`, `partHash`, `calleesOf`, `closureOf`, `closureKey`, `assembleParts` |
| Typed analyses | `src/typed/analyses.ts` | `ANALYSES`, `cfgAnalysis`, `dominatorsAnalysis`, `loopsAnalysis`, `livenessAnalysis`, `reachingAnalysis`, `rangesAnalysis`, `perFunction` |
| meaning check | `src/typed/evaluate.ts` | `meaningKept` (40 cases per root, seed 7) |
| Typed lowering | `src/typed/backend/compile.ts` | `compileImage`, `compileFunction`, `finish`, `imageLowering`, `lowerToImage`, `lowerImageChecked`, `machineCode` |
| image check | `src/typed/backend/run.ts` | `imageAgrees`, `ImageCheckParams`, `loweringContract`, `runImage` |
| backend steps | `src/typed/backend/select.ts`, `coalesce.ts`, `regalloc.ts`, `encode.ts`, `frequency.ts`, `variants.ts` | `select`, `Selection`, `coalesceCopies`, `allocate`, `Allocation`, `intervals`, `machineBlocks`, `MInsn`, `encodeOne`, `estimateCost`, `chooseVariant` |
| rules | `src/typed/rules/` | `SIMPLIFY_RULES`, `FOLD_RULES`, `IDENTITY_RULES`, `tablePass`, `verifyRule`, `Strength`, `ALL_EVIDENCE` |
| terms | `src/stdlib/term/terms.ts`, `verify.ts` | `Signature`, `match`, `firstMatch`, `instantiate`, `structuralHash`, `verifyRule` |
| pipelines | `src/typed/passes.ts` | `PASSES`, `PIPELINES` (O0, O1, O2, O2+, speed, …) |
| Tix lowering | `src/tensor/index.ts`, `cuda-contract.ts` | `lowerTixCuda`, `cudaSource`, `runTixCuda`, `checkLowering`, `checkCudaLowering` |
| Tix tolerance | `src/tensor/contract.ts`, `evaluate.ts`, `passes.ts` | `meaningGate`, `compare` (bound `2e-6 + 2e-5·|a|`), `cases`, `evaluate(fn, inputs, 'f32' \| 'f64')`, `splitPass`, `exprSig` |
| mutation (Typed) | `src/typed/mutate.ts`, `tools/mutation-score.mjs`, `tools/mutation-classify.mjs` | IRWB-005's method |
| probe for this guide | `ttmp/2026/11/28/IRWB-068--…/scripts/01-checked-lowering-cost.mjs` | checked against pending lowering, after O2 |

## 10. Open questions

1. **F44: what counts as an input.** The meaning check of a root reads its call closure. Do dataflow analyses (`liveness`, `reaching`, `ranges`) read anything outside one function? If any does, its key is a closure, not a part. The lane must check before keying.
2. **F44: does a pipeline benefit?** E1 measured single edits. A pipeline applies many passes, each changing many functions. Whether incremental checking shortens O2 and `speed` compiles is the practical question, and only a measurement answers it.
3. **F43: Candela's cost.** The checked lowering's cost on 332 functions is unmeasured. It decides between checking before the first frame and checking in the background.
4. **R-A: how strong can the selection validator be?** Sampled differential checking on virtual registers is straightforward. Symbolic checking per block would give a proof, at an unknown cost. The lane decides and states the assurance it records.
5. **R-B: the cost model.** Extraction is only as good as its cost estimate. A per-operator estimate may mis-rank trees whose instruction count depends on register pressure. The lane reports how often the extracted tree was not the one that compiled to fewer instructions.
6. **R-C: which constant in the derived bound.** A first-order bound needs a constant chosen with care, and it must hold for every legal pass the corpus has. The lane states it and shows it holding.
