---
Title: 'T7 intern guide: autotuning by measured cost'
Ticket: IRWB-122
Status: active
Topics:
    - compiler
    - tensor
    - gpu
    - framework
    - autotuning
    - performance
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/check/evidence.ts
      Note: Evidence record the measured comparison produces
    - Path: repo://src/framework/strategy/chain.ts
      Note: the chain that gains choose and bind
    - Path: repo://src/framework/strategy/interpreter.ts
      Note: fork/chooseBest/require handlers compared with choose and bind
    - Path: repo://src/tensor/cuda-contract.ts
      Note: lowering and tensor.cuda-meaning check
    - Path: repo://src/tensor/cuda-source.ts
      Note: time_kernels, what a benchmark sample is
    - Path: repo://src/tensor/strategy.ts
      Note: schedule rules, plans and memo T7 changes
    - Path: repo://ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/03-knob-sweep.mjs
      Note: knob sweep probe
ExternalSources: []
Summary: 'Intern guide to T7 (round 7): choosing among checked variants of a Tix program''s CUDA lowering by measured GPU time, with the choice recorded as evidence. Written against research/r5 at 6a1c83f (p5-done plus documents). It teaches Tix from source to a timed GB10 run and the framework concepts used (transformation, outcome, evidence, relation, chain and certificate, plans, decisions, queries), inventories every schedule knob and where it is chosen, and reports four probes: GPU time noise and cost (bulk within 0.2-1.5 %, a 5-18 % slow tail, 2 % drift, a two-level layernorm kernel; 2-4 s per call, 2-3 s per check), separation power (3 samples never decide; 5-7 per side for 5 %), a 39-candidate knob sweep on softmax, layernorm, attention and mlp (fusion rule never beaten; per-statement splits 0.82 on layernorm, 0.89 on attention, losses where grids are full; all candidates checked exact), and the proposed decision rule simulated (no false switch in null trials) and replayed. It designs choose on the chain (alternatives as terms, incumbent rule, refusals dropped and recorded, a ChoiceRecord beside the meaning evidence, laws L1-L8), bind as a decided parameter, a Hodges-Lehmann/Moses comparison with a margin as sampled Evidence, observations as inputs compared within sessions, Tix''s schedule as a chain term (5B-4 partly), D6 decided (staged choice stays in tensor), the interface IRWB-123 can rely on, and a two-stage autotuner; lanes 7A, 7M, 7C-1, 7K, 7B, 7C-2, 7T in four waves, 18 findings, decisions T7-1 to T7-10, acceptance.'
LastUpdated: 2026-12-01T05:27:49.866062386-05:00
WhatFor: Briefing the T7 lanes (choose, bind and measured evidence on the chain; the Tix autotuner) and reconciling the framework interface with IRWB-123.
WhenToUse: Before launching any IRWB-122 lane; when reviewing a lane's interface choices; when IRWB-123's guide states what it needs from choose.
---

# T7 intern guide: autotuning by measured cost

This guide was written against branch `research/r5` at commit `6a1c83f`, which is tag `p5-done` (`7bb96ef`) plus ticket documents only (`git log -1 -- src` is `7bb96ef`). Every line reference was read there. The `dist/` build used by the probes is the one the coordinator made for phase 5's validation; it was not rebuilt. The baselines oracle (`node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`) printed `no differences` at that revision before any probe ran.

Four labels are used. **Exists** marks what the code does today. **Proposal** marks a design for a lane to build, test or reject. **Measured** marks a number from one of this ticket's probes, on the GB10 on 2026-12-01. **Not verified** marks a claim resting on a reading that was not run (section 10 collects these).

Four probes in this ticket's `scripts/` produced the numbers. Each writes its output beside it.

| Probe | GPU | What it shows |
|---|---|---|
| `01-noise-and-cost.mjs` | yes | the spread of one program's GPU time between processes and within one, the wall-clock cost of a measurement call, of a compile and of a meaning check (matmul 512³, softmax 4096×1024, matmul 2048³) |
| `02-separation.mjs` | no | from probe 01's samples: how many samples per side two decision rules (Mann–Whitney; a Hodges–Lehmann interval with a minimum effect) need to separate variants 1, 2, 5, 10 and 20 % apart, and how often they report a difference that is not there |
| `03-knob-sweep.mjs` | yes | for four corpus programs, candidates built the way an autotuner would build them (fusion partitions, fusion and tiling on and off, split widths per statement), each checked on the GPU and timed interleaved |
| `04-choose-rule.mjs` | no | the decision rule this guide proposes for `choose`, simulated on probe 01's samples (false switches, power, samples spent) and replayed on probe 03's measurements |

## 1. What T7 is for

**Tix** is the repository's tensor language: a program is a few statements in index notation (`y[i,j] = sum(k) a[i,k] * b[k,j]`), and the compiler turns one function into one CUDA *translation unit* (a `.cu` file with one or more GPU kernels and a host program) that runs on the GB10 GPU machine. Between the program and the CUDA text there is a *schedule*: which statements share a kernel (*fusion*), how a contraction's loops are tiled, whether a reduction is split into chunks that run in parallel (*split-k*), whether a split reduction uses the 32 threads of a warp. None of these choices changes what the program computes beyond what its checks allow; all of them change how fast it runs.

Today each choice is made by a hand-written rule whose thresholds were set from measurements taken in earlier rounds and copied into source comments (`src/tensor/strategy.ts:45-89`, `src/tensor/fusion.ts:113-143`). The width of a split is not chosen at all: the caller of `split-k` passes one. Round 6 found the consequence: splitting a reduction whose kernel already fills the GPU loses time (attention's `score` went from 0.033 to 0.063 ms, IRWB-077-A report §5 item 3), so the width has to be chosen *per statement*, and the only reliable judge of "faster" on a real machine is a measurement.

**T7 is choosing among correct variants of a Tix program's CUDA lowering by measured GPU time, with the choice recorded as evidence.** Three properties define it:

- **Correctness is never decided by time.** Every candidate passes the same check a default lowering passes, `tensor.cuda-meaning` (`src/tensor/cuda-contract.ts:306-371`): the unit's output on the GPU equals its program's f32 meaning bit for bit. Timing only ranks candidates that were checked.
- **A choice is evidence.** "Candidate A is faster than candidate B on this GPU at these shapes" is a claim with a verdict (`holds`, `fails`, `unknown`), a strength (`sampled`, since it rests on samples) and counts, of the same `Evidence` shape every check in the framework returns. A measurement that cannot separate two candidates says `unknown`, and the choice then keeps the default.
- **The mechanism belongs to the framework.** Choosing among alternatives by a cost is not about tensors. The query language of IRWB-123 will choose join orders and physical operators by an estimated or measured cost on the CPU; Typed's backend already chooses among per-function compilations by a static cost estimate (`src/typed/backend/variants.ts:32`). So the chain, the framework's composition of checked steps, gains `choose` (run alternatives, keep one by a cost) and `bind` (a decision's result becomes a later step's parameter), and the check library gains a comparison of two sets of measurements.

**The headline.** Section 5 has the numbers; in short:

- **A GPU time on the GB10 is precise but has a slow tail, and a measurement is expensive because of transport.** For most programs the bulk of the samples lies within 0.2–1.5 % of the median, but about one sample in ten is 5–18 % slow, the level drifts by about 2 % within minutes, and some kernels (layernorm's fused rows kernel) alternate between two levels 25 % apart (probes 01 and 03). One measurement call costs 2–4 s of wall clock, almost all of it ssh and copying inputs; one meaning check costs 2–3 s; a compile adds 0.7–2.2 s. So the statistics must be rank-based and the sample counts small.
- **Five samples per candidate decide a 5 % difference for kernels of 0.4 ms and above; small kernels need seven.** Three samples can never decide at 95 % confidence (probe 02). The rule this guide proposes never switched away from the default in 2,000 simulated trials where nothing was faster, even with eight challengers, and found a 5 % faster alternative in 99–100 % of trials (probe 04).
- **The knobs matter, unevenly.** All 39 candidates built for four corpus programs passed the meaning check. Today's fusion rule was never beaten (other partitions 1.26–2.26 times slower). Splitting reductions per statement gains 18 % on layernorm and 11 % on attention, nothing on softmax and mlp, and loses 21–32 % where a contraction already fills the GPU. Replayed on these measurements, the proposed rule chose the fastest candidate on layernorm and attention and kept the default on softmax and mlp (probes 03 and 04).
- **The design.** `choose` is a chain term whose alternatives are terms; it runs each on the same input, drops the refused ones, measures the accepted ones together, and keeps the fastest only when a comparison says it is faster than the first alternative (the *incumbent*, normally today's default) by at least a minimum effect. Its record goes into the certificate beside, not inside, the meaning evidence, because "this unit is correct" and "this unit is faster" are different claims with different strengths. Measurements are stored as *observations* keyed by what produced them, and a choice is a pure function of the observations it used, so the record reproduces the choice. Tix's schedule plan becomes a chain term with `bind`; the plan interpreter stays for Typed's workbench presets. Staged choice (`LaunchSelect`) stays in `src/tensor/` (D6).

```mermaid
flowchart LR
  subgraph W1["Wave 1: independent additions"]
    A["7A: measured comparison<br/>framework/check/compare.ts"]
    M["7M: observations, costs, stores<br/>framework/measure/"]
    C1["7C-1: the lowering takes a schedule plan<br/>tensor/cuda-contract.ts, strategy.ts"]
    K["7K: per-kernel timing (optional)<br/>tensor/cuda-source.ts, cuda-runtime.ts"]
  end
  subgraph W2["Wave 2: the chain"]
    B["7B: choose and bind<br/>framework/strategy/chain.ts, choose.ts"]
  end
  subgraph W3["Wave 3: Tix"]
    C2["7C-2: the schedule as a chain term<br/>tensor/strategy.ts"]
    T["7T: the autotuner<br/>tensor/autotune.ts (new)"]
  end
  subgraph W4["Wave 4"]
    Z["acceptance on the GPU, census, cleanup<br/>(coordinator)"]
  end
  A --> B
  M --> B
  B --> C2
  B --> T
  M --> T
  C1 --> T
  K -.-> T
  C2 --> Z
  T --> Z
```

The rest of the guide is in four parts. Sections 2 and 3 teach what a newcomer needs: Tix from source to a timed GPU run, and the framework concepts T7 builds on. Sections 4 and 5 describe every knob as it exists and what the measurements show. Section 6 is the design, with options and a recommendation for each of the brief's seven points. Sections 7 to 9 are the implementation plan, the findings and the acceptance.

## 2. Tix in one page

This section follows one program, softmax, from its source text to a timed run on the GPU. Each paragraph names the file that does the work.

### 2.1 A program and its IR (exists)

```text
fn softmax(x: f32[N,C]): f32[N,C] {
  m[i] = max(j) x[i,j];
  e[i,j] = exp(x[i,j] - m[i]);
  s[i] = sum(j) e[i,j];
  y[i,j] = e[i,j] / s[i];
  return y;
}
```

A **function** has tensor parameters with symbolic shapes (`N`, `C`), a list of **statements**, and a result. Each statement defines a tensor by an expression over its index axes; `max(j)` and `sum(j)` are **reductions** over an axis. The parser (`src/tensor/parser.ts`) produces a `Module` of `Fn` values (`src/tensor/model.ts:34-44`): a statement has `axes` (each with an `extent`, normally `{ kind: 'dim', dim: <affine form over the shape symbols> }`) and an `expr` tree of `literal`, `shape`, `load`, `op` and `reduce` nodes. The module is wrapped as a framework **artifact**, an immutable revision of a value of one IR with a content hash (`compileTix`, `src/tensor/index.ts:37-40`), and the IR type `TixIR` with its adapter (`src/tensor/ir.ts`) tells the framework what the program's entities are (one per statement and parameter).

The program's **meaning** is what the reference interpreter computes: `evaluate(fn, inputs, 'f32')` (`src/tensor/evaluate.ts`) gives the result tensor's f32 words, with every reduction summed in index order. Everything below is checked against that meaning.

### 2.2 Passes and their relations (exists)

A **pass** rewrites the program into another revision of the same IR. Four matter to T7:

| Pass | File | What it does | Relation |
|---|---|---|---|
| `tensor.inline` | `passes.ts:238` | substitutes a pointwise statement (no reduction) read exactly once into its reader (`inline`, `:162-191`) | exact: same f32 words |
| `tensor.split-sum` | `passes.ts:280` | regroups a sum into blocks of four | within a bound of the origin |
| `tensor.split-k` | `split-k.ts:136` | `sum(k) body` → `sum(s in blocks(K, C)) sum(l in tail(K, s, C)) body[k := C·s + l]`, at a width `C` given as a parameter, for every sum or the named statements | within a bound of the origin |
| `tensor.split-max` | `split-k.ts:138` | the same rewrite of a `max` | exact (f32 `max` is associative) |

A *relation* (section 3.3) is what a pass claims about its output. `split-k` cannot be exact, because a split sum adds in a different order and f32 addition rounds; it is checked against the *origin* (the unedited program) evaluated in f64, within a bound derived by Higham's running-error rule (`inputs: { toleranceRule: 'running' }`). This matters to T7: **two candidates with different split widths are two different programs**. Their outputs differ in the last bits, each is within the bound of the origin, and neither is "the" answer. A choice among them is a choice among programs that each carry their own `within` claim.

### 2.3 The schedule IR (exists)

The lowering to CUDA does not print the program directly. It first builds a **schedule** (`src/tensor/schedule.ts:1-140`), a second IR whose value is the function plus a list of **schedule kernels**, one per CUDA kernel:

- `pointwise`: one GPU thread per element of each statement in the kernel;
- `rows`: *block mode*, one thread block per row, for statements that reduce along a row; a multi-statement `rows` kernel has a **gate**, a launch-time choice between running fused and running its statements one at a time (`GateSelect`, `:119-123`);
- `contraction`: a kernel whose one reduction is a product of two loads (a matrix-multiply-like *tileable contraction*), with several **variants** (loop nests: a plain one and three tilings from `tiles`, `strategy.ts:51-55`) and a **launch rule** that picks a variant from the grid's size (`select`, `:103-110`).

A schedule starts as stage 2's one pointwise kernel per statement (`initialSchedule`, `:386`) and is changed by three **decision transformations** (section 3.6), each taking a plan as its parameter: `fusePass` (`:423`, the plan is a `FusionChoice`: which consecutive statements share a kernel and at what depth), `loopsPass` (`:621`, a `LoopPlan`: which contraction kernels get which variants and launch rule) and `warpPass` (`:701`, a `WarpPlan`: which one-statement kernels with a split reduction use one warp per element). Softmax's fused schedule is one `rows` kernel, `k0:rows[m,e,s,y]` with a gate.

### 2.4 Lowering to CUDA and the manifest (exists)

`tensor.lower-cuda` (`cuda-contract.ts:389-398`) is a *cross-IR transformation* from the Tix IR to `tensor.cuda-source`. Its `prepare` (`lowerTix`, `:132-185`) calls `scheduleFunction(fn, fuse)` (or `scheduleSplitFunction` with `split`), which runs the schedule plan (section 4.2), then `emitScheduleProgram` (`cuda-source.ts:907-909`) prints the source and returns the **manifest**, one `CudaKernel` per kernel (`:170-177`: its name, mapping `thread`/`block`/`tiled`, the statements it computes, its launch rule, whether it is gated, its variant count). The result is a `CudaUnit { fn, source, kernels }` (`cuda-contract.ts:38-46`). `lowerTixCuda(program, fn, { fuse, split })` (`index.ts:119-124`) applies the lowering with its GPU check left owed and is what `cudaSource` and the baselines print.

### 2.5 The meaning check on the GPU (exists)

The lowering's obligation is `tensor.cuda-meaning`, a **differential check** (`cuda-contract.ts:306-371`): it generates cases (`cudaCases`, `contract.ts:125-127`: small shapes, extents up to about 11, several value streams including signed zeros), computes each case's reference with the interpreter, runs the CUDA unit on the GPU with every case, and compares the f32 words exactly (NaN as a class). Because a gate and a launch rule choose a side at launch time from the shapes, and small cases would reach few sides, every case runs in every *mode*: each variant forced in turn (`--variant=N`), each gate side forced (`--gate=fused|unfused`) (`modesOf`, `:241-255`). The verdict is cached per subject revision, check profile and host (`subjectKey`, `:339`), so checking the same unit twice costs a few milliseconds (probe 01: 17 ms for the second matmul, whose unit was the first's).

Two consequences for T7. First, **the check does not depend on the shape a unit is timed at**: its cases have their own shapes, so one check covers every timing. Second, **a unit is checked as a whole program**, so any candidate unit, however its schedule was chosen, can be checked by supplying it: `checkCudaLowering(program.current, fn, unit)` runs the same transformation with `prepare` replaced by "the candidate is this unit" (`supplied`, `:400-407`).

### 2.6 Running and timing on the GB10 (exists)

`runCudaBatch(source, fn, cases, { kernels, benchmark?, gate?, variant?, host? })` (`cuda-runtime.ts:107-166`) encodes the cases into one binary request, writes `main.cu` and `inputs.bin` into a temporary directory, and runs `tools/cuda-remote.mjs`. That tool tars the directory, copies it over ssh to `manuel@bling` (the GB10: sm_121, CUDA 13), compiles `main.cu` with `nvcc -O3 -arch=sm_121` unless a binary for the same source hash is cached in `~/irwb-cuda/build/<hash>`, runs it, and copies `out/` back (`tools/cuda-remote.mjs:226-330`). With `benchmark: true` it passes `--timed`, which holds an exclusive `flock` on the GPU for the run, and the program gets `--benchmark`.

What `--benchmark` measures is fixed in the emitted support code (`cuda-source.ts:89-106`):

```cpp
template <class Launch> static double time_kernels(const Launch& launch, bool benchmark) {
  Event start, stop;
  if (benchmark) { launch(); check(cudaDeviceSynchronize()); }     // one warm-up
  std::array<float, 3> ms{};
  const int repeats = benchmark ? ms.size() : 1;                   // three timed repetitions
  for (int i = 0; i < repeats; ++i) {
    check(cudaEventRecord(start.handle)); launch(); check(cudaEventRecord(stop.handle));
    check(cudaEventSynchronize(stop.handle)); check(cudaEventElapsedTime(&ms[i], start.handle, stop.handle));
  }
  if (benchmark) std::sort(ms.begin(), ms.end());
  return ms[repeats / 2];                                          // their median
}
```

`launch` is every kernel launch of one case, in order (`emitProgram`, `cuda-source.ts:859-861`). So a **sample** is the median of three timed runs of the *whole program* on one case, after one warm-up, measured with CUDA events, excluding copies to and from the device. Each case of a batch yields one sample (`CudaResult.gpuMs`). There is no per-kernel time.

```mermaid
sequenceDiagram
  participant N as Node (probe or autotuner)
  participant R as runCudaBatch
  participant T as tools/cuda-remote.mjs
  participant G as GB10 (ssh)
  N->>R: source, fn, cases, { benchmark, kernels }
  R->>T: dir with main.cu, inputs.bin; --timed
  T->>G: tar over ssh into ~/irwb-cuda/run/<uuid>
  G->>G: nvcc -O3 (cached by source hash)
  G->>G: flock .gpu.lock; ./prog --benchmark
  G->>G: per case: upload, warm-up, 3 timed runs, median, download
  T->>G: fetch out/ (results.bin), rm the run directory
  T-->>R: JSON { compiled, compileMs, runMs, exit }
  R-->>N: CudaResult[] (shape, f32 words, gpuMs, gate sides)
```

## 3. The framework concepts T7 uses

The framework (`src/framework/`, public barrel `src/framework/index.ts`) supplies the vocabulary both compilers share. This section defines each concept T7 relies on, with the file that holds it. Phase 5's guide (IRWB-113 §2) explains the runner's internals in more depth.

### 3.1 Transformation, application, outcome (exists)

A **transformation** is versioned code from one IR to another (or to the same IR), declared with `transformation({ id, version, ir | from/to, relation, eligible?, prepare, obligations })` (`passes/transformation.ts`). `eligible` decides whether it applies; `prepare` produces a *candidate*; the **obligations** are checks the candidate must pass before it is published. One **application** is one transformation on one input artifact with parameters and an origin. Its result is an **outcome**, a value with one of five statuses (`passes/outcome.ts:307-321`): `accepted` and `unchanged` carry a `result`; `ineligible` (eligibility said no), `rejected` (an obligation failed) and `undecided` (an obligation could not decide, or was left owed) carry an error and the evidence. A thrown exception is reserved for faults. `orThrow(outcome)` turns a refusal back into a thrown `PassError` for callers that want that.

### 3.2 Evidence (exists)

Every check returns **evidence** (`check/evidence.ts:31-50`):

```ts
interface Evidence {
  claim: string;                          // e.g. 'tensor.lower-cuda'
  verdict: 'holds' | 'fails' | 'unknown';  // Kleene's three values
  strength: 'proved' | 'sampled' | 'declared';
  method: string;  premises: readonly string[];
  counts?: { unit: string; holds: number; fails: number; unknown: number };
  witness?: unknown;  parts?: readonly Evidence[];  reason?: string;  detail?: unknown;
}
```

`unknown` means the check did not decide. Strength says how the verdict was reached: `proved` for every input in the stated domain, `sampled` on the cases that were decided, `declared` when nobody checked. Four combinators exist: `all` (Kleene conjunction; strength is the weakest of the deciding parts), `either` (alternative evidence for one claim), `firstDecided` (checks of one claim, strongest first) and `byParts` (one claim per part, with `counts`). A measured comparison (section 6.4) is a new *producer* of this record; it needs no new combinator.

### 3.3 Relation (exists)

A **relation** (`relation.ts`) is what a step claims about its output, as a comparison of *observations* (`observe`, for Tix `'tix.f32-words'`) with an *anchor*: `exact` (the observations are equal, anchored at the step's input or the chain's origin) or `within` (within a bound, named by `bound`, of the origin's observation). `composeRelation(soFar, step)` composes them along a chain: `exact` is the unit, a later `within` replaces an earlier one, and two different observations do not compose.

### 3.4 The chain and its certificate (exists)

The **chain** (`strategy/chain.ts`) composes applications as a *term*:

| Constructor | Line | Meaning |
|---|---|---|
| `step(t, { relation?, observe?, obligations?, also?, params?, external?, outputId? })` | `:95-104` | one application of `t` |
| `seq(...terms)` | `:107-109` | each term on the previous one's result |
| `attemptStep(t, { tolerate, refusedBy })` | `:111-121` | `t`, or the identity when it refuses in a tolerated way |
| `spanning(seq, ...checks)` | `:123-125` | checks from the chain's input to its result |

`run(term, input, ctx)` and `runSync` (`:480-495`) run a term under the asynchronous or synchronous driver, in one of two **modes**: `stepwise` prepares, checks and publishes one step at a time; `fused` prepares every step on the previous candidate, discharges every obligation, and publishes once. The outcome is the runner's outcome plus a **certificate** (`:152-164`): the origin, the input, the result, the composed relation, the evidence (`all` over the kept steps), each step's report and the composed correspondence. `composeCertificate(a, b)` (`:205-225`) is `seq` stated on certificates.

The chain has no choice, no repetition and no binding (IRWB-113 §6.5). T7 adds the first and the third.

### 3.5 Plans (exists)

A **plan** (`strategy/ir.ts`, `builders.ts`) is serializable JSON interpreted by `execute`/`executeSync` (`strategy/interpreter.ts:395-418`). Its node kinds are `apply`, `sequence`, `fork`, `chooseBest`, `repeatUntilStable`, `require` and `attempt` (`ir.ts:34-98`). Leaves name *algorithms* by id and version in an `AlgorithmRegistry`; `passAlgorithm` (`strategy/leaves.ts:42-77`) makes a transformation into a leaf that runs on the chain's loop. Three node kinds matter here:

- `fork` runs branches on the same input and returns a `strategy.candidates` value; `chooseBest` (`interpreter.ts:215-317`) asks a metrics algorithm for a map of numbers per candidate, drops infeasible ones by constraints, sorts by one objective metric (`min` or `max`), breaks ties by candidate name, records a `selection` evidence entry with every alternative, and returns the winner's value. Typed's `fastest` preset is a `fork`/`chooseBest` plan over four pipelines ranked by instructions executed (`src/typed/strategies.ts:396-401`).
- `require` calls an analysis algorithm and binds its value under a name; a later `apply` reads it with `binding(name)` (`interpreter.ts:351-361`). Tix's schedule is two such pairs (section 4.2).
- `repeatUntilStable` repeats a body until the value's identity stops changing.

`chooseBest` already does half of T7: it ranks alternatives by a metric and records the alternatives. What it cannot do is treat a metric as noisy: two candidates 0.1 % apart are ordered as confidently as two candidates 50 % apart, and the record has numbers but no verdict.

### 3.6 Decisions (exists)

A **decision** (`passes/decision.ts:7-39`) is a transformation whose parameter is a *plan* computed by untrusted code: `decision({ eligible(s, plan), prepare(s, plan), conforms(candidate, plan, before) })`. `eligible` validates the plan, `prepare` applies it, and the obligation `conforms` checks that the candidate realizes the plan. This is translation validation's division of labour: whoever proposes the plan need not be trusted, because the plan is checked and the result is checked against it. `fusePass`, `loopsPass` and `warpPass` are decisions. For T7 this is the key fact: **an autotuner may propose any plan it likes**, and the decisions decide whether it is legal.

### 3.7 Queries and caches (exists)

The **query runtime** (`core/runtime.ts:101`, `QueryRuntime`) caches results of registered functions by the fingerprints of the inputs they read, with early cutoff; Typed's analyses run on it. Design §4.2 proposes that every cache be such a query, and states the law a query must obey: *agreement with a clean run* (with reuse on or off, the answer is the same). Several caches are still hand-written maps: the differential check's case and verdict reuse (`contracts/differential.ts:159-184`, `REUSE` and `IN_FLIGHT`) and the schedule memo (`tensor/strategy.ts:268`). Section 6.5 explains why a measurement cannot be a query in this sense, and what it is instead.

## 4. The current state: every knob

This section lists every choice the Tix lowering makes that changes speed and not meaning, where it is made today, and how it could be measured.

### 4.1 The knobs (exists)

| Knob | Where it lives | Chosen today by | Changes the program? | Measurable separately |
|---|---|---|---|---|
| **Fusion grouping**: which consecutive statements share a kernel, at what depth | `FusionChoice`, `fusion.ts:163-167`; applied by `fusePass` | `chooseFusion` (`strategy.ts:96-107`): the greedy grouping (`decideFusion`, `fusion.ts:169-206`), or the grouping that keeps tileable contractions out of block mode | no (schedule only) | yes: build the schedule from any eligible grouping |
| **Fusion on or off** | `LoweringOptions.fuse`, `index.ts:106-111` | the caller (default on) | no | yes; but `fuse: false` also skips tiling (`strategy.ts:285`) |
| **Tiling of contractions**: variants and launch rule | `LoopPlan`, `schedule.ts:446-457` (`KernelLoops`, `LoopPlan`); `loopsPass` | `chooseLoops` (`strategy.ts:143-185`): every tileable contraction gets the plain variant and the three `tiles`, with `selection` or `splitSelection` | no | yes, through `loopsPass` |
| **Variant at launch** | `VariantArm[]`, `schedule.ts:103-110` | the launch rule at run time: thresholds on blocks per SM and terms (`strategy.ts:56-89`) | no | yes, `--variant=N` forces one |
| **Gate at launch**: a fused rows kernel runs fused or one statement at a time | `GateSelect`, `schedule.ts:119-123`; `gate`, `fusion.ts:143` | a C++ condition on row length, grid size and lanes (`gateRule`, `fusion.ts:144-148`) | no | yes, `--gate=fused|unfused` |
| **Term staging** in block mode | `staging.cheapOperations`, `fusion.ts:121` | a constant: bodies with four or more cheap operations get a term pass | no | only by editing the constant (not a plan parameter) |
| **Split width per reduction** | `SplitParams { width, statements? }`, `split-k.ts:34-37` | the caller of `split-k` / `split-max`; no rule | **yes**: a new program, `within` the origin (sum) or exact (max) | yes, one program per width |
| **Split strategy** | `LoweringOptions.split` | the caller; needed for a split program to be tiled in two phases | no | yes |
| **Warp lanes** for a split one-statement kernel | `WarpPlan`, `schedule.ts:682-684`; `warpPass` | `chooseWarps` (`strategy.ts:210-212`): every kernel that can | no | yes, through `warpPass` |
| **Tile shapes** | `tiles`, `strategy.ts:51-55` | constants from IRWB-033-D's probe | no | by editing `tiles`, or a `LoopPlan` with other variants |

Everything in the table except the term-staging constant and the tile shapes can be varied today from outside `src/` by building a schedule through the three decisions with chosen plans (probe 03 does exactly that). The split width is the only knob that produces a different *program*; every other knob produces a different *unit of the same program*.

### 4.2 Where each knob is chosen today (exists)

Three places choose:

1. **The schedule plan.** `scheduleWith(fn, fuse, split)` (`strategy.ts:280-296`) runs `schedulePlan` or `splitSchedulePlan` (`:231-259`) under `executeSync` with a registry of five decision algorithms (three for the split strategy) and the three passes as leaves:

   ```text
   tix.schedule.split = sequence(
     require('decide-fuse',  tensor.schedule.decide-fuse-split,  as 'fusion'),
     apply  ('fuse',         tensor.schedule.fuse,   args: binding('fusion')),
     require('decide-loops', tensor.schedule.decide-loops-split, as 'loops'),
     apply  ('loops',        tensor.schedule.loops,  args: binding('loops')),
     require('decide-warp',  tensor.schedule.decide-warp,        as 'warps'),
     apply  ('warp',         tensor.schedule.warp,   args: binding('warps')))
   ```

   Each `require` runs a rule (`chooseFusion`, `chooseLoops`, `chooseWarps`) on the current schedule; each `apply` hands the bound plan to the decision transformation, which checks it. The result is memoized in a module map keyed by `JSON.stringify([fn, fuse, 'split'])` (`:268`, `:281`). The lowering calls this; nothing lets a caller hand the lowering a different plan.

2. **The launch rules**, compiled into the unit: the variant arms and the gate are *staged choices*, decided on the GPU at each launch from the actual shapes. Every arm is checked (section 2.5), so any arm is correct, and the rule only picks a fast one.

3. **The caller**, for `fuse`, `split` and the split widths. T10's bench script is the only place widths were chosen, by hand (`IRWB-077-A/scripts/05-bench.mjs`).

### 4.3 What `benchmark` measures, and what it does not (exists)

`benchmark: true` on `runCudaBatch` or on `runTixCuda`/`runCudaUnit` (`index.ts:130-138`, `:174-190`) gives one sample per case: the median of three timed runs of every launch of the program, after one warm-up (section 2.6). Three facts shape the design:

- **One call is one sample per case.** Earlier rounds took five calls per side and their medians (T6's protocol, `strategy.ts:57`; T10's `05-bench.mjs`). There is no notion of how many samples are enough.
- **The time is the program's, not a kernel's.** A per-statement choice (a split width for `out`, another for `z`) is visible only through the whole program's time. With `k` statements and `w` widths each, the combinations grow as `w^k` (section 6.10 and finding 6).
- **The time is the shape's.** A unit is shape-generic (it runs at any `N`, `C`), but its time is measured at one shape. A choice made at 4096×1024 is evidence about 4096×1024.

## 5. What the measurements show

All numbers in this section are **measured** on the GB10 on 2026-12-01, one GPU job at a time, with the `dist/` of `p5-done`. Inputs are `seededRandom(20)` values in [−0.1, 0.1] (`eps` is 1e-5), as in T10's probes. The raw samples are in the probes' `.out.txt` files.

### 5.1 Noise and the cost of a measurement (probe 01)

Three programs, each one unit, measured twenty times between processes (one case per call, the programs interleaved) and twenty times within one process (one call with twenty copies of the case):

| Program | Kernels | Median (ms) | Robust CV between | Robust CV within | Max / median | Wall per call | 20 cases in one call | Check | Call with compile |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| matmul 512³ | `k0:tiled` (4 variants) | 0.0457 | 1.13 % | 0.78 % | 1.088 / 1.092 | 2.1 s | 4.4 s | 2.7 s | 2.8 s |
| softmax 4096×1024 | `k0:block` (gated) | 0.3859 | 0.62 % | 0.34 % | 1.007 / 1.008 | 3.1 s | 25.6 s | 2.2 s | 4.2 s |
| matmul 2048³ | `k0:tiled` (4 variants) | 2.0648 | 0.17 % | 0.52 % | 1.010 / 1.184 | 4.0 s | 40.9 s | 0.02 s | 6.2 s |

The *robust CV* is 1.4826 × the median absolute deviation, divided by the median: the spread of the bulk of the samples, unaffected by a few outliers. *Max / median* is given between processes and then within one.

What to take from it:

- **The bulk is tight, the tail is not.** Half the samples lie within about 1 % of the median, but the slowest sample in twenty is 1–18 % slower. A rule that uses means, or the minimum, or a single sample, is at the mercy of that tail.
- **There is drift.** Softmax's twenty between-process samples fall into two groups, 0.379–0.381 and 0.385–0.389 ms, in an order that is not alternating: the GPU spent minutes in one state and then minutes in the other. Two alternatives measured one after the other could differ by 2 % for this reason alone. Interleaving gives both alternatives the same share of each state.
- **A measurement is paid for in transport.** A call costs 2–4 s of wall clock for a GPU time under 2 ms; the difference is ssh, copying the inputs (2, 16 and 32 MiB here) and starting a process. Putting several cases in one call amortizes the fixed part: twenty cases of matmul 512³ cost 4.4 s in one call and 42 s in twenty.
- **A check is cheap to repeat.** The second matmul is the same unit as the first, at another shape; its check took 17 ms because the verdict is cached per unit (section 2.5).

Probe 03 adds a fact probe 01 could not show: **some kernels have two time levels.** Layernorm's fused rows kernel gave samples around 0.13–0.15 ms and around 0.17–0.18 ms, mixed within single calls (robust CV 4.5 %); its split variants show the same pattern (robust CV 2.5–6.4 %). So the spread is a property of the alternative, not a constant of the machine, and a decision rule must look at each alternative's own samples.

### 5.2 How many samples (probe 02)

Probe 02 asks: if B is really `d` slower than A, how often does a rule, given `n` samples of each, say so? It resamples probe 01's between-process samples (B's multiplied by `1 + d`), 2,000 times per cell. Two rules: the Mann–Whitney test at α = 0.05, and the rule of section 6.4 (Moses' interval for the Hodges–Lehmann log-ratio, confidence ≥ 0.95, "slower" only when the interval lies above a 1 % margin). The table gives the interval rule's rate, with Mann–Whitney's in parentheses.

| n per side | matmul 512³, d = 5 % | d = 10 % | d = 20 % | softmax, d = 2 % | d = 5 % | matmul 2048³, d = 2 % |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| 4 | 0.71 (0.79) | 0.83 (0.97) | 1 (1) | 0.19 (0.58) | 1 (1) | 0.84 (1) |
| 5 | 0.75 (0.78) | 0.88 (1) | 1 (1) | 0.21 (0.83) | 1 (1) | 0.88 (1) |
| 7 | 0.92 (0.96) | 0.99 (1) | 1 (1) | 0.40 (0.96) | 1 (1) | 0.99 (1) |
| 10 | 0.98 (0.99) | 1 (1) | 1 (1) | 0.54 (1) | 1 (1) | 1 (1) |
| 20 | 1 (1) | 1 (1) | 1 (1) | 0.85 (1) | 1 (1) | 1 (1) |

With `d = 0` (no difference) the interval rule said "slower" in 0–0.2 % of trials, Mann–Whitney in 2–6 %, which is its α.

- **Three samples per side can never decide at 95 %.** With 3 and 3 samples there are 20 equally likely orderings under "no difference"; the most extreme one in either direction has probability 2/20 = 0.1. The rows for n = 3 are zero for that reason, not because of noise.
- **Small kernels need more samples, because of the tail.** For matmul 512³ (0.046 ms), a 5 % difference needs 7 per side; one slow sample among five of the faster alternative breaks the near-complete separation that n = 5 requires. For kernels at 0.4 ms and above, 4–5 per side decide 5 %.
- **The margin trades power for honesty.** At d = 2 %, Mann–Whitney is right more often than the interval rule, but it would also call a 0.3 % difference significant with enough samples. The interval rule answers the question the choice needs ("at least m faster?"), and at d = 1 % with a 1 % margin it says "faster" in 2–4 % of trials, as it should at the boundary.

### 5.3 What the knobs change (probe 03)

Probe 03 built 39 candidates for four programs the way an autotuner would (section 4.1: the program, split at chosen widths and checked against the origin under the running rule; then a schedule from `fusePass`, `loopsPass` and `warpPass` with chosen plans; printed by `emitScheduleProgram`), checked each on the GPU, and timed them in five interleaved rounds of one call per candidate with three cases per call (15 samples each, about 20 minutes, 195 calls). For each program it also confirmed that building the default plan this way prints today's source byte for byte (`builderEqualsToday: true` four times). **Every one of the 39 candidates passed `tensor.cuda-meaning`.** Every candidate of the same program had the same output words as the default; every split candidate had its own.

Medians in ms, and the ratio to the default:

| Program (shapes) | Candidate | Kernels | Median | Ratio |
|---|---|---|---:|---:|
| layernorm (x 4096×1024) | **default** | `k0:block[mean,centered,variance,y]` gated | 0.1710 | 1 |
| | stage 2 (`fuse: false`) | four thread kernels | 0.4740 | 2.771 |
| | best other partition: `mean \| centered,variance,y` | thread + block | 0.2347 | 1.372 |
| | worst other partition: `mean \| centered,variance \| y` | thread + block + thread | 0.3869 | 2.262 |
| | split `mean=16, variance=16` | as default | 0.1405 | 0.822 |
| | split `mean=64, variance=64` | as default | 0.1415 | 0.827 |
| | split `mean=128, variance=128` | as default | 0.1404 | **0.821** |
| | split `mean=64` only | as default | 0.1588 | 0.928 |
| | split `variance=64` only | as default | 0.1486 | 0.869 |
| softmax (x 4096×1024) | **default** | `k0:block[m,e,s,y]` gated | 0.3855 | 1 |
| | stage 2 | four thread kernels | 0.7944 | 2.061 |
| | best other partition: `m,e \| s,y` | block + block | 0.4859 | 1.260 |
| | worst other partition: `m \| e,s \| y` | thread + block + thread | 0.7036 | 1.825 |
| | split `s=32`, max `m^32` | as default | 0.3822 | 0.992 |
| | split `s=8`, max `m^8` | as default | 0.3817 | 0.990 |
| attention (q, k, v 1024×64) | **default** | `k0:tiled[score]`, `k1:block[shift,e,z,weight]` gated, `k2:tiled[out]` | 0.1837 | 1 |
| | stage 2 | six thread kernels | 1.0498 | 5.716 |
| | unfused, tiled | tiled + four thread + tiled | 0.4171 | 2.271 |
| | split `out=128` | as default | 0.1721 | 0.937 |
| | split `out=256` | as default | 0.1674 | 0.912 |
| | split `out=256, z=32`, max `shift^32` | as default | 0.1632 | **0.888** |
| | split `score=32` | as default | 0.2226 | 1.212 |
| | split all four | as default | 0.2040 | 1.111 |
| mlp (x 1024×256, w 256×1024, v 1024×256) | **default** | `k0:tiled[h,g]`, `k1:tiled[y]` | 0.2176 | 1 |
| | stage 2 | three thread kernels | 0.9453 | 4.344 |
| | unfused, tiled (= partition `h \| g \| y`) | tiled + thread + tiled | 0.2501 / 0.2496 | 1.149 / 1.147 |
| | split `y=256` | as default | 0.2193 | 1.008 |
| | split `y=128` | as default | 0.2225 | 1.023 |
| | split `h=64` | as default | 0.2870 | 1.319 |
| | split `h=256, y=256` | as default | 0.2524 | 1.160 |

The kernels column shows the manifest; "as default" means the same kernel structure, with split reductions inside.

What the table says:

- **Today's greedy fusion was never beaten.** Every other eligible partition of softmax and layernorm (six each) was 1.26–2.26 times slower, and unfusing attention and mlp while keeping their tiling cost 2.27 and 1.15 times. The fusion rule is right on this corpus at these shapes; stage S of the autotuner (6.10) will mostly confirm it. That is still worth having as evidence, and it is cheap (its candidates share one program).
- **`fuse: false` is not a fusion knob.** Stage 2 is 2.1–5.7 times slower than the default, mostly because it also drops tiling: attention unfused but tiled is 2.27, stage 2 is 5.72.
- **Splits help row reductions and the contraction with a short grid, and hurt a contraction with a full grid.** Layernorm gains 18 % from splitting both sums (block-mode rows of 1,024 elements, folded by more threads); attention gains 11 % from splitting `out` (1,024 × 64 outputs, K = 1,024), `z` and `shift`; softmax gains 1 %, below any sensible margin (its time is in `exp`, as T10 found); mlp's `y` gains nothing, and splitting `score` (attention) or `h` (mlp), whose grids are already full, loses 21 % and 32 %.
- **The width matters less than whether to split.** Layernorm at widths 16, 64 and 128 is within 1 %; attention's `out` at 128 and 256 within 3 %.
- **Per-statement effects nearly add up.** Layernorm: `mean` alone 0.928, `variance` alone 0.869, together 0.821 (the sum of the two gains predicts 0.797). Attention: `score` alone +21 %, `out, z, shift` −11 %, all four +11 % (predicted +10 %). This is what makes the per-statement search of 6.10 sound.
- **Identical units are identical observations.** mlp's "unfused, tiled" and partition `h | g | y` are the same unit (same source; the second check took 30 ms because the verdict was cached), measured at 0.2501 and 0.2496: one unit, two medians 0.2 % apart. Law L3 in section 6.3 makes such pairs one observation.

### 5.4 The proposed rule, simulated and replayed (probe 04)

Probe 04 runs the decision procedure of section 6.4 (looks of 5, 10 and 15 samples; margin 2 %; α 0.05 split over the looks; the challenger is the alternative with the least median; incumbent kept unless the challenger's comparison holds).

**Simulated**, with k alternatives besides the incumbent drawn from probe 01's samples, one of them faster by d (2,000 trials per cell):

| Program | k | d = 0: switched | d = 2 %: found | d = 5 %: found | d = 10 %: found | samples spent at d = 0 |
|---|---:|---:|---:|---:|---:|---:|
| matmul 512³ | 1 | 0 | 0.026 | 0.988 | 0.999 | 17.6 |
| | 8 | 0 | 0.029 | 0.987 | 0.998 | 89.6 |
| softmax | 1 | 0 | 0.026 | 1 | 1 | 13.6 |
| | 8 | 0 | 0.024 | 1 | 1 | 73.6 |
| matmul 2048³ | 8 | 0 | 0.015 | 1 | 1 | 45 |

The rule never left the incumbent when nothing was faster (0 of 2,000 in every cell, with up to eight challengers, despite picking the best-looking challenger first), found a 5 % faster alternative in 99–100 % of trials, and, correctly, rarely acted on a difference equal to the margin. With nothing to find, it spent 5–10 samples per alternative.

**Replayed** on probe 03's real candidates, in the order their samples were taken:

| Program | Candidates | Chosen | Look | Comparison (speedup interval) | Chosen / default |
|---|---:|---|---:|---|---:|
| layernorm | 13 | split `mean=128, variance=128` | 5 | holds, [1.040, 1.520], estimate 1.253 | 0.821 |
| softmax | 10 | default | 15 | unknown, [1.004, 1.021], estimate 1.010 | 1 |
| attention | 8 | split `out=256, z=32, shift^32` | 5 | holds, [1.123, 1.152], estimate 1.137 | 0.888 |
| mlp | 8 | default | 5 | fails, [0.991, 1.011] | 1 |

In each program the rule chose the fastest candidate by median where it was faster by more than the margin, and kept the default where it was not. Softmax shows the margin at work: its best split is about 1 % faster, the interval cannot exclude 2 %, and the default stays after fifteen samples. Layernorm decided at the first look despite its two-level noise, because the gap (18 %) is large; its interval is wide, which is the honest consequence of that noise.

## 6. Design (proposal)

This section designs the brief's seven points. It starts with one concrete choice and the record it should leave, because every interface below exists to produce that record. Each point then gives the options, a recommendation and the reason.

### 6.1 One choice, and the record it leaves

Take attention at `q, k, v: [1024, 64]` and four alternatives from probe 03: today's default lowering, the program with `out` split at width 256, the program with `out`, `z` and `shift` split, and the program with `score` split at 32. Each alternative is a short chain: zero or more `split-k` / `split-max` steps (each a `within` or `exact` step against the origin), then the lowering (exact on the GPU). The autotuner runs all four on the same input program, keeps the ones whose checks hold, measures them together, and keeps one.

The record it should leave, written out (proposal; numbers from probe 03's attention rows, the first look, five samples each):

```text
choice tix.autotune.attention
  cost      tensor.gpu-time@1, unit ms, sampled
  workload  q:[1024,64] k:[1024,64] v:[1024,64], data seededRandom(20) in [-0.1, 0.1]
  device    manuel@bling, NVIDIA GB10, sm_121, nvcc /usr/local/cuda-13.0, -O3; protocol events/warm-up 1/median of 3
  session   <hash of the four observation keys and the above>
  incumbent default
  alternatives
    default                     accepted  relation exact @input            samples 5  median 0.1836
    split:out=256               accepted  relation within higham-running   samples 5  median 0.1679
    split:out=256,z=32,shift^32 accepted  relation within higham-running   samples 5  median 0.1631
    split:score=32              accepted  relation within higham-running   samples 5  median 0.2224
  comparisons
    faster(split:out=256,z=32,shift^32, default) by 2 %:  holds, sampled,
              speedup 1.137 in [1.123, 1.152] at confidence 0.984, counts { pair: 25 holds, 0 fails, 0 unknown }
  chosen    split:out=256,z=32,shift^32 (reason: faster, at the first look)
```

Three things in this record deserve attention before any interface is drawn.

- **The meaning claim and the speed claim are separate.** The chosen unit's certificate says what it means: its program is within Higham's running bound of the origin, and the unit is exact against that program on the GPU, `holds`/`sampled` because the GPU check samples cases. The comparison says how fast it is. If the comparison had been `unknown`, the unit would be exactly as correct; only the choice would have fallen back to the default. So the comparison cannot be a part of the certificate's `all(...)`: a conjunction would turn a correct, undecidedly-faster unit into an `unknown` one.
- **Every alternative is recorded, including the refused ones.** A refused alternative is information: it says the proposer (the code that suggests alternatives) proposed something its checks reject. It is never silently dropped.
- **The record carries the samples.** With them, anyone can recompute every comparison and the choice without a GPU. That is what "the choice's evidence reproducible" means in section 9.

### 6.2 `choose` on the chain

**The term.** A `choose` term names its alternatives and a cost. The first alternative is the *incumbent*: the one kept unless another is shown to be better.

```ts
// proposal: src/framework/strategy/chain.ts (the term) and strategy/choose.ts (the decision)
interface ChooseTerm {
  readonly kind: 'choose';
  readonly id: string;
  /** The alternatives in order; the first is the incumbent. A function computes them from the current artifact. */
  readonly alternatives: readonly Alternative[] | Proposer;
  readonly cost: Cost<any>;
  readonly options: ChooseOptions;
}
interface Alternative { readonly name: string; readonly term: Term }
interface Proposer {                      // untrusted: what it proposes is checked like anything else
  readonly id: string; readonly version: string;
  alternatives(current: Artifact<any>): readonly Alternative[];
}
interface ChooseOptions {
  readonly margin?: number;               // minimum relative effect to leave the incumbent (default 0.02; 0 for exact costs)
  readonly alpha?: number;                // total error rate for leaving the incumbent wrongly (default 0.05)
  readonly looks?: readonly number[];     // samples per alternative at each look (default [5, 10, 15])
}
function choose(id: string, alternatives: readonly Alternative[] | Proposer, cost: Cost<any>,
                options?: ChooseOptions): ChooseTerm;
```

A `Term` becomes `StepTerm | SeqTerm | AttemptTerm | ChooseTerm`, so a `choose` may sit anywhere in a `seq`, and an alternative may be any term, including a `seq` or another `choose`.

**What running it does (stepwise).**

```text
run choose(id, alts, cost, opts) on artifact x, in context ctx:
  alts := alts is a Proposer ? alts.alternatives(x) : alts
  for each alternative a_i, in order:
      o_i := runSteps(a_i.term, x, ctx with no store)          -- a nested chain; it publishes nothing
  accepted := [ i | o_i.status ∈ {accepted, unchanged} ]
  if accepted is empty:      return o_0 with a choice record (reason 'none-accepted')
  if |accepted| = 1:         winner := that one (reason 'only-one-accepted'); no measurement
  else:                      winner := decide(cost, accepted, opts)          -- section 6.4
  publish o_winner's result into ctx.store, if there is one
  return o_winner, its certificate composed after the prefix, plus the choice record
```

**Refused alternatives.** An alternative can be refused in three ways, and each has a reason to be treated differently. The options:

| Option | `ineligible` | `rejected` | `undecided` | Consequence |
|---|---|---|---|---|
| (a) drop every refusal, refuse only when none is accepted | dropped | dropped | dropped | the proposer may propose anything; a GPU outage drops every alternative and `choose` returns the incumbent's `undecided` outcome |
| (b) a rejection is a fault | dropped | `choose` rejected | dropped | catches a wrong proposer early; but candidates are untrusted by design, so a rejection is an expected answer |
| (c) any undecided alternative makes `choose` undecided | dropped | dropped | `choose` undecided | conservative about an alternative that might have been fastest; one flaky check blocks every choice |

**Recommendation: (a).** Candidates come from an untrusted proposer, and the decisions and the GPU check are exactly what make that safe; a rejection is that safety working, and the record shows it. When no alternative is accepted, `choose` returns the incumbent's own outcome, so that `choose` of one alternative is that alternative (law L1 below).

**Why alternatives publish nothing until the choice.** A nested chain run without a store discharges every obligation and keeps its candidate in memory, as the `pending` path already does for its preparation (`chain.ts:230-233`). The winner's result is published once. This gives the law "`choose` publishes exactly one alternative", and it reuses the fused mode's mechanism of holding records (`Publication`, `chain.ts:243-244`). An implementer should read `Publication` in `check/application.ts` before deciding whether the winner's held records are committed or the winner is re-run with the store: after phase 5 no domain obligation holds a manager record (IRWB-113 step 7), so re-running costs one cached check (17 ms in probe 01) and is the simpler of the two.

**Modes.** In `fused` mode the chain prepares every step on the previous candidate and discharges at the end. A `choose` cannot wait for the end: the cost of an alternative can be measured, and the choice made, only after its obligations are discharged, and the steps after the `choose` must be prepared on the winner. So a `choose` is a *discharge point*: in fused mode its alternatives are run (and discharged) when the `choose` is reached, on the current candidate; the steps before it keep their deferred discharge. The law between the modes (section 4.6 of the design) still holds for the result: given the same observations, both modes choose the same alternative and give the same artifact.

**Pending.** Under `ctx.pending` (or `owed` for external steps), an alternative's GPU check is left owed, so no alternative is accepted in the sense above. Then `choose` returns the incumbent's pending outcome with reason `pending`. This keeps `cudaSource`, the baselines' printer, deterministic: a pending lowering never measures anything.

**The certificate.** `Certificate` gains one optional field:

```ts
interface Certificate { /* ...as today (chain.ts:152-164)... */
  readonly choices?: readonly ChoiceRecord[];   // absent when no choose ran
}
interface ChoiceRecord {
  readonly id: string;
  readonly cost: { readonly id: string; readonly version: string; readonly unit: string; readonly kind: 'exact' | 'sampled' };
  readonly proposer?: string;                   // id@version, when the alternatives were generated
  readonly incumbent: string;
  readonly chosen: string;
  readonly reason: 'faster' | 'incumbent-not-beaten' | 'only-one-accepted' | 'none-accepted' | 'pending';
  readonly alternatives: readonly {
    readonly name: string;
    readonly status: Outcome<any>['status'];
    readonly result?: RevisionRef;
    readonly relation?: Relation;
    readonly refusal?: string;                  // the refusing check's reason
    readonly observation?: Observation;         // the samples or the value (section 6.5)
  }[];
  readonly comparisons: readonly Evidence[];    // every comparison the decision made, in order
  readonly looks: number;                       // looks taken
}
```

`composeCertificate` concatenates `choices`; the chosen alternative's own `choices` (a nested `choose`) come first. The certificate's `relation` and `evidence` are the chosen alternative's, composed after the prefix, exactly as if the winner had been written in the chain directly. That is the point of law L1.

**Options for where the speed claim goes**, for the record:

| Option | Where | Consequence |
|---|---|---|
| (i) in `evidence`, `all('chain', ...steps, comparison)` | the meaning evidence | an `unknown` comparison makes a correct unit `unknown`; the strength of the chain drops to `sampled` because of timing, not checking |
| (ii) in a `choices` list beside `evidence` | the certificate | meaning and speed stay separate claims; a reader asks each its own question |
| (iii) only in the outcome, not in the certificate | the outcome | `composeCertificate` loses it; a later chain cannot say why its prefix looks as it does |

**Recommendation: (ii).**

### 6.3 Laws of `choose`

The laws are what tests check (lane 7B). Write `a ≡ b` for: equal outcome status, equal result revision, equal relation, equal meaning evidence, and certificates equal except for `choices`.

- **L1, unit.** `choose(id, [a], c) ≡ a`. No measurement is taken; the record has one alternative and reason `only-one-accepted` (or `none-accepted`, with `a`'s refusal as the outcome).
- **L2, the incumbent stays unless beaten.** The chosen alternative is the incumbent unless a comparison "it is faster than the incumbent by at least the margin" has verdict `holds`. With a sampled cost this is the property the acceptance asks for, "never slower than the default beyond noise": leaving the incumbent wrongly is bounded by `alpha`, and probe 04 measures the actual rate.
- **L3, idempotence.** `choose(id, [a, a], c) ≡ choose(id, [a], c)`. Two alternatives with the same result have the same observation key (section 6.5), are measured once, and a comparison of an observation with itself is `fails` (its speedup interval is exactly [1, 1], below 1 + margin), so the incumbent stays. This law is why identical units must share their observation.
- **L4, order matters.** `choose` is not commutative: swapping the incumbent changes which alternative the burden of proof is on. This is deliberate, as for `orElse`.
- **L5, a shared prefix factors out.** `seq(p, choose(id, [a, b], c)) ≡ choose(id, [seq(p, a), seq(p, b)], c)` when `p` is deterministic: both forms run `p` on the same input and measure the same results. The reverse, factoring a shared *suffix*, does not hold: `seq(choose(id, [a, b], c), s)` measures the results of `a` and `b`, while `choose(id, [seq(a, s), seq(b, s)], c)` measures them after `s`. They agree only when `s` preserves the cost's order. For Tix this is decisive: a GPU time exists only for a CUDA unit, so **every alternative must end at the lowering**, and a choice among schedules or split widths is written as a choice among complete pipelines.
- **L6, flattening, for exact costs only.** With an exact cost and margin 0, `choose(id, [a, choose(id2, [b, c], k)], k) ≡ choose(id, [a, b, c], k)`: both keep the least value with ties to the earlier alternative. With a sampled cost this fails in general (the inner choice compares `b` with `c`, the outer the winner with `a`), so the autotuner flattens where it can (section 6.10).
- **L7, modes.** `run(t, x, { mode: 'stepwise' })` and `{ mode: 'fused' }` choose the same alternative and give the same artifact, given the same observations.
- **L8, replay.** A `choose` run with an observation store that already holds the session it needs takes no new measurement and produces the same `ChoiceRecord`. The decision is a pure function of the observations.

### 6.4 Evidence for a measured comparison

**The claim.** "Alternative A is faster than alternative B by at least a margin m, on device D, for workload W": writing `t_A` and `t_B` for their typical times, the *speedup* `t_B / t_A` is at least `1 + m`. Its evidence is the framework's `Evidence` record with strength `sampled`, produced by a new function in the check library:

```ts
// proposal: src/framework/check/compare.ts
interface Samples {                           // what a comparison needs; section 6.5's Observation has these fields and more
  readonly key: string;                       // what produced them (section 6.5)
  readonly values: readonly number[];         // the samples, in the order taken; one value for an exact cost
}
function compareSampled(a: Samples, b: Samples,
                        options: { margin: number; confidence: number; premises?: readonly string[] }): Evidence;
function compareExact(a: Samples, b: Samples, options?: { margin?: number; premises?: readonly string[] }): Evidence;
```

**The statistics, plainly.** Every pair of one sample of A and one sample of B gives a ratio `b_j / a_i`. With 5 samples each there are 25 ratios. The *Hodges–Lehmann estimate* of the speedup is the median of those 25 ratios (computed on logarithms, so that a ratio and its inverse are treated symmetrically). *Moses' interval* takes, from the sorted list of the 25 log-ratios, the k-th smallest and the k-th largest, where k comes from the exact distribution of the Mann–Whitney statistic: for 5 and 5 samples and 95 % two-sided confidence, k = 3, and the interval [D₍₃₎, D₍₂₃₎] has confidence 0.968 (probe 02 computes these by recursion). At the confidence the decision procedure below uses per look (1 − 0.05/3), k = 2 and the interval [D₍₂₎, D₍₂₄₎] has confidence 0.984. The verdict compares the interval with `1 + m`:

| Interval of the speedup | Verdict | Meaning |
|---|---|---|
| lower end ≥ 1 + m | `holds` | A is faster by at least m, at this confidence |
| upper end < 1 + m | `fails` | A is not faster by m (it may be slower, equal, or faster by less than m) |
| otherwise | `unknown` | the samples cannot tell; `reason` gives the interval |

The record's other fields carry the rest of the statistics:

- `counts: { unit: 'pair', holds, fails, unknown }`: of the n·m pairs, how many had A faster, how many B faster, how many tied. `holds` is the Mann–Whitney statistic U, so the test itself is visible in the record.
- `detail: { n: [nA, nB], median: [mA, mB], speedup: { estimate, lower, upper, confidence }, margin, keys: [kA, kB] }`.
- `premises`: the device, the workload and the protocol, as strings. The claim holds *given* them: it says nothing about another GPU or another shape.
- `method: 'hodges-lehmann/moses'`; `claim: 'faster:<A>:<B>'`.

**Why this test and not another.** The choice follows from what probe 01 measured.

- *Not a t-test on means.* About one sample in ten is 5–18 % slow (probe 01). A mean is pulled by such a sample; a median is not. Rank methods use only the order of samples, so one slow sample changes U by at most n, whatever its size.
- *Not a bare Mann–Whitney test.* The test answers "do the distributions differ?", with no effect size. A 0.3 % difference is detected by enough samples and is not worth a different schedule. The interval answers the question the choice asks: by how much, and is that at least the margin? The two agree at the boundary: the interval excludes zero shift exactly when the test rejects at that level.
- *Not a bootstrap interval on the ratio of medians.* The bootstrap is approximate at small n (with 5 samples there are few distinct resamples, and percentile intervals under-cover), and its result depends on a random seed. Moses' interval is exact for any n under its assumption, and deterministic, which law L8 needs.
- *Its assumption.* The interval is exact when B's log-times are A's shifted by a constant: the two alternatives have the same noise, scaled. Timings of two kernels on one GPU in one interleaved session are close to that. When an alternative has a different tail (a candidate whose slow samples are more frequent), the interval remains a sound test of "A's times tend to be smaller", and its endpoints are approximate. Section 10 lists this as not verified beyond the four programs measured.

**Exact costs.** For a cost that is a deterministic value (instructions executed on an emulator, a cardinality estimate), `compareExact` answers `holds` when `a < b / (1 + m)` and `fails` otherwise, with strength `proved`: the claim is about the cost's value, which is computed, not sampled. Its premise names the cost model (`'cost cardinality-estimate@1'`), because "proved cheaper by the estimate" is not "faster". This is what IRWB-123's estimated cost and Typed's instruction counts produce.

**The decision procedure.** `decide` (in `strategy/choose.ts`) turns comparisons into a choice. It takes samples in *looks*: a look is a point at which the procedure examines all samples taken so far and either decides or asks for more. Looking several times lets a large difference be settled with five samples while a small one gets fifteen, and the price of looking more than once is paid by splitting `alpha` among the looks.

```text
decide(cost, accepted alternatives A_0 (incumbent), A_1 .. A_k, opts):
  confidence := 1 - opts.alpha / |opts.looks|                     -- Bonferroni over the looks
  for each look n in opts.looks:
      obs := cost.observe(accepted, n)                             -- at least n samples each, interleaved
      challenger := the A_i, i ≥ 1, with the least median of its first n samples
      e := compareSampled(obs[challenger], obs[A_0], { margin, confidence })
      record e
      if e.verdict = holds:  return challenger, reason 'faster'
      if e.verdict = fails:  return A_0, reason 'incumbent-not-beaten'
  return A_0, reason 'incumbent-not-beaten'                        -- still unknown after the last look
```

For an exact cost there is one look and `compareExact` over all alternatives (the least value, ties to the earlier alternative).

The procedure compares only the best-looking challenger with the incumbent. Picking the best of k by median before testing inflates the chance that a challenger looks faster by luck (the selection effect); the margin is what absorbs it, and probe 04 measures the result. Testing every challenger against the incumbent and choosing among those that hold would spend more comparisons; probe 04 shows that the simpler procedure already never switched wrongly in its null trials.

**Defaults, and why.** `margin` 2 %: softmax's samples drifted between two levels 2 % apart within four minutes (probe 01), and a difference smaller than the drift is not worth a different schedule. `looks` [5, 10, 15]: five per side decides 5 % at 0.4 ms and 10 % at 0.05 ms (probe 02); fifteen decides 5 % at 0.05 ms. `alpha` 0.05, split over three looks.

### 6.5 Measurement as cached observations

**A measurement is not a query.** Design §4.2's law for a query is agreement with a clean run: with or without the cache, the same answer. A GPU time violates it by nature: run it twice, get two different samples. *Build Systems à la Carte* (Mokhov, Mitchell, Peyton Jones, ICFP 2018) has a name for such a task, *volatile* (Shake's `alwaysRerun`), and the standard treatment is to make its result an *input*: record what was observed, and compute everything downstream from the record. So the design splits the cache in two:

- **Observations are inputs.** An observation is a set of samples with a key saying what produced them. It is stored, never recomputed.
- **Comparisons and choices are pure functions of observations.** Given the same observations, `compareSampled` and `decide` give the same evidence and the same choice. They obey the query law, and they need no cache of their own: they take microseconds.

**The key of an observation.** Everything that can change a time, and nothing else:

| Part | Content | Why |
|---|---|---|
| unit | SHA-256 of the CUDA source and of the canonical manifest | the same text compiles to the same binary (the remote build cache already keys on it, `tools/cuda-remote.mjs:226-232`) |
| launch | forced gate or variant, or none | a forced arm is a different program path |
| workload | the input shapes; the data generator's id and seed | time depends on shape; data matters only through special values, so the generator stands for the data |
| device | host; GPU name and driver version; nvcc path and version; `-arch`; compile flags | another GPU or compiler is another claim |
| protocol | harness version (warm-up 1, three repetitions, median; one case per sample); cases per call | a change to `time_kernels` changes what a sample is |

**Sessions.** Probe 01 shows drift: softmax's samples sat at two levels 2 % apart within four minutes, and both levels occur within a single process. Comparing A measured at 10:00 with B measured at 10:30 would mix that drift into the comparison. So observations are compared only within a **session**: one interleaved measurement of one set of alternatives (in each round, one call per alternative, in a shuffled order). The store keeps sessions:

```ts
// proposal: src/framework/measure/observations.ts
interface Session {
  readonly key: string;                          // hash of the sorted observation keys, the workload, device, protocol
  readonly started: string;                      // ISO time, for people
  readonly observations: Readonly<Record<string, Observation>>;   // by observation key
}
interface ObservationStore {
  session(key: string): Session | undefined;
  save(session: Session): void;                  // a session only grows: more looks append samples
}
function memoryStore(): ObservationStore;
function sessionKey(keys: readonly string[], context: { workload: string; device: string; protocol: string }): string;
```

**Reuse and invalidation.** A rerun of a `choose` whose alternatives produce the same observation keys, on the same device and workload, finds the session and takes no new sample (law L8). Any change to a key's parts is a miss: another unit (any edit to the program, the schedule or the emitter), another shape, another driver, another protocol version. There is no time-based expiry: an old session is still a true record of what was observed then, and a caller who wants fresh evidence asks for it (`fresh: true` on the cost). A session is never merged with another; a different set of alternatives starts a new session.

**Where it lives.** The ChoiceRecord carries its observations, so reproducing a choice needs no store at all. The store exists to save GPU time when the same choice is asked again (tests, a user iterating). The options for the persistent store:

| Option | Where | Problem |
|---|---|---|
| (a) a JSON-file store in `src/framework/measure/` | the framework | the framework has no `node:` import today (checked: none in `src/framework` or `src/stdlib`), and the site bundles framework code |
| (b) in `src/tensor/` | the Tix domain | a domain-independent thing in a domain: the smell the standing rule reports, and IRWB-123 would copy it |
| (c) interface and memory store in the framework; a Node file store as a separate module, `src/framework/measure/file-store.ts`, reachable through a second, Node-only entry (`src/framework/node.ts`) that the browser never imports | the framework, split by platform | one more entry point for the public-API test to allow |

**Recommendation: (c).** The file store writes one JSON file per session under a directory (default `$IRWB_MEASURE_DIR`, else `os.tmpdir()/irwb-measure`), named by the session key, written atomically (write a temporary file, then rename). The memory store is the default, so tests and the browser never touch a disk.

**What measures.** A cost is the bridge between a `choose` and a device:

```ts
// proposal: src/framework/measure/cost.ts
interface Cost<T> {
  readonly id: string; readonly version: string; readonly unit: string;
  readonly kind: 'exact' | 'sampled';
  /** Observations of the candidates, taken together; for a sampled cost, at least `n` samples each, from one session. */
  observe(candidates: readonly Artifact<T>[], n: number): Steps<readonly Observation[]>;
}
function exactCost<T>(id: string, version: string, unit: string,
                      value: (a: Artifact<T>) => number | Promise<number>): Cost<T>;
```

A sampled cost is written by the domain, because only the domain knows how to run its artifacts: Tix's `gpuTime` (section 6.10) and IRWB-123's CPU time. The framework helper for it, `sampledCost({ id, version, unit, key, sample, store, device, protocol })`, owns the session logic (look up, interleave rounds in a seeded shuffled order, append, save) so that each domain writes only `key(artifact)` and `sample(artifacts, rounds) → number[][]`.

### 6.6 `bind`

**The problem.** A decision computed from the *current* artifact becomes the parameter of the next step. Tix's schedule is the example in the repository: the loop plan is decided from the *fused* schedule, which exists only after the fusion step ran. Today that is a plan with `require` and `binding` (section 4.2). The chain cannot express it: a `step`'s `params` are fixed when the term is built.

**The options.**

| Option | Spelling | Inspectable before running | Covers |
|---|---|---|---|
| (a) a continuation | `bind(decider, value => term)` | no: the rest of the term is a function | everything, including terms whose shape depends on the value |
| (b) a named environment | `bind(name, decider, body)` and `step(t, { params: use(name) })` | yes | values used by several later steps; the plan language's `require` exactly |
| (c) a decided parameter | `bind(decider, t)`: a step whose parameter is `decider(input)` | yes | a decision applied by the next step, which is every use in the repository |

**Recommendation: (c), named `bind` for continuity with the design.**

```ts
// proposal: src/framework/strategy/chain.ts
interface Decider<S, P> {
  readonly id: string; readonly version: string;
  decide(input: Artifact<S>): P | Promise<P>;      // untrusted: the step's eligible and conforms check what it proposes
}
function bind<S, P>(decider: Decider<S, P>, t: Transformation<S, any, P>, options?: StepOptions): StepTerm;
// the step's report gains:  decided: { by: 'tensor.schedule.decide-loops@1', params: <canonical JSON hash>, value }
```

Every domain use in the repository is "decide from my input, apply with that plan": Tix's three schedule decisions, and IRWB-123's physical planning (a join order decided from the logical plan and applied by the step that builds the physical plan). Option (b) is what a compiler from the plan language would need (a `require` whose binding is read by two `apply` nodes), and no domain plan does that (a labs conformance example does, finding 14); it can be added when a domain needs it. Option (a) makes a term opaque, which loses the inspection the workbench and the certificate rely on.

The decider is untrusted, as the plan's `require` algorithms are today: Tix's `fusePass`, `loopsPass` and `warpPass` check every plan with `eligible` and `conforms` (section 3.6). The step report records which decider produced which plan, so the certificate says not only that a fusion was applied but which grouping and on whose proposal.

**A choice's result as a parameter.** The brief also asks for "a choice's result becoming the next step's parameter". With law L5, that is not needed as a separate operator: a choice among parameter values of one step is `choose(id, values.map(v => ({ name, term: seq(step(t, { params: v }), ...suffix) })), cost)`, with the suffix that makes the cost measurable. A helper `chooseParams(id, t, values, suffix, cost)` spells it; it is sugar, not a concept.

### 6.7 Plans and the chain (decision 5B-4)

Phase 5 kept the plan interpreter because three plan operators had no chain counterpart (IRWB-113 §6.5). With `choose` and `bind`, two of them do:

| Plan node | Chain term | Equal? |
|---|---|---|
| `apply` | `step` | yes (`passAlgorithm` already runs a leaf on the chain's loop, `leaves.ts:42-77`) |
| `sequence` | `seq` | yes |
| `attempt` with `codes` | `attemptStep` with `tolerate` | yes, by status instead of code |
| `require` + `binding` | `bind` | when the binding is read by the next node only; every domain plan in the repository |
| `fork` + `chooseBest` | `choose` with an exact cost | the winner, yes; differences: ties broken by name in `chooseBest`, by position in `choose`; `chooseBest`'s constraints (`feasible`/`infeasible` by thresholds) have no counterpart; the execution record is a `selection` entry, not a `ChoiceRecord` |
| `repeatUntilStable` | none (`repeat` not built) | — |

Three things still separate a plan from a term. A plan is data whose leaves are names resolved in a registry; a term holds code. A plan's execution record (`StrategyExecution`, node records) is what the workbench shows (`src/workbench/workbench.ts:653-834`); a term's is a certificate. And `repeat` has no client in T7.

**The options.** (a) Keep the plan interpreter and every plan as it is; `choose` and `bind` are added for T7 only. (b) Move Tix's schedule plan to a chain term with `bind`; keep the interpreter for Typed's workbench presets and projects' `strategies/*.json`. (c) Compile every plan to a term (`compilePlan(plan, registry): Term`), with `repeat` added and `chooseBest` reimplemented as `choose`; the workbench shows certificates.

**Recommendation: (b) this round.** Tix's schedule is `bind`'s first client, and moving it gives the lowering the parameter T7 needs (section 6.10) in its natural form: the schedule term takes the fusion plan as a given value or as a decider's output. It deletes Tix's last use of the plan interpreter (`schedulePlan`, `splitSchedulePlan`, `makeScheduleRegistry`, `scheduleRegistry` and the five decision algorithms, `strategy.ts:187-259`), and it must leave every schedule, and so every CUDA hash in the baselines, unchanged. Option (c) waits for a workbench that shows certificates; when it comes, `fastest` becomes `choose` with an exact cost and `chooseBest` can be implemented by it. Typed's `chooseVariant` (`typed/backend/variants.ts:32`: try each option on top of the best so far, keep it only if the static cost estimate is lower, ties keep the incumbent) is the same rule as `choose` with an exact cost and margin 0, written by hand; it is a finding for a later round, not a T7 lane, because moving it touches every RV32 image hash.

### 6.8 D6: staged choice

**What it is.** A *staged choice* defers a decision to launch time: the unit contains every arm (each contraction variant, both sides of a gate), and a rule compiled into the host program picks an arm from the actual shapes at each launch (`LaunchSelect`, `schedule.ts:103`). Every arm is checked: the meaning check forces each one (section 2.5). T7's choice is made earlier, offline, for one workload, by measurement.

**The options.** (a) `LaunchSelect` stays in `src/tensor/`. (b) The framework gains a staged-choice concept: an artifact with guarded arms, a check that covers every arm, and a rule as data with its evidence.

**Recommendation: (a), and D6 is decided.** The standing rule asks for two users before a concept moves into the framework, and there is one. Typed has no launch-time dispatch. IRWB-123's adaptive execution (choosing a join algorithm from actual cardinalities at run time) would be a second, but its first version interprets plans, and nothing in its brief asks for it. T7 does not need staged choice in the framework either: the autotuner times a unit with its launch rules active, so each sample is the time of the arms the rule takes at that shape. What T7 adds next to staged choice is *calibration*: the launch rules' thresholds were set from hand measurements quoted in comments (`strategy.ts:45-89`, `fusion.ts:113-143`). With forced arms (`--variant=N`, `--gate=…`) and `compareSampled`, a tool can test each threshold's claim ("variant 2 wins from 256 terms") and report where a measurement contradicts it. That is a probe and a report, not a framework concept; section 7 lists it as an optional lane.

### 6.9 The interface IRWB-123 can rely on

The query language will choose join orders and physical operators by cost, estimated from cardinalities or measured on the CPU. This is what this guide commits to; the IRWB-123 guide states its requirements, and the coordinator reconciles the two.

1. **`choose(id, alternatives | proposer, cost, options?)`** as in 6.2, in any position of a chain term, under both drivers and both modes. The first alternative is the incumbent. A `Proposer` computes the alternatives from the current artifact (a query's join orders depend on the query).
2. **Two kinds of cost.** `exactCost(id, version, unit, value)` for an estimate: comparisons are `proved` with the cost model as premise, margin 0 by default, ties to the earlier alternative. A sampled cost built with `sampledCost(...)` for a measurement: IRWB-123 supplies `key(artifact)` and `sample(artifacts, rounds)`, and gets sessions, interleaving, looks and the store from the framework. A CPU sampler in Node has noise of its own (JIT warm-up, garbage collection); the warm-up and repetition count are the sampler's, recorded in its `protocol` string.
3. **`compareSampled` and `compareExact`** as functions, usable outside `choose` (a report that compares two plans).
4. **`bind(decider, t)`**: a decision from the current artifact as the next step's parameter (the physical planner's join order).
5. **The record**: `Certificate.choices`, one `ChoiceRecord` per `choose`, with every alternative's status and observation, and every comparison as `Evidence`.
6. **The laws L1–L8** of 6.3, in particular: a refused alternative is dropped and recorded; the result's relation is the chosen alternative's (alternatives may claim different relations; for bag-equal alternatives they are all one); only a shared prefix factors out.
7. **Size.** `choose` runs every alternative it is given. A space that grows factorially (join orders) is pruned by the domain's proposer before `choose` sees it, for example dynamic programming over join subsets by the estimate, then the best k as alternatives measured by time. The framework provides no search strategy in this round.

Not provided, so that IRWB-123 does not plan on it: several objectives at once (time and memory), constraints in the manner of `chooseBest`, cross-session pooling of observations, a search strategy (beam, dynamic programming, Bayesian optimization), and a staged choice concept (D6).

### 6.10 The Tix autotuner

**What it produces.** For a program, a function and a workload (shapes), the autotuner returns the chosen program revision (the origin, or a split revision within its bound), the chosen schedule as a plan (data), the CUDA unit, and a certificate whose `choices` record every choice. The default lowering is untouched: `cudaSource(program, fn)` and `lowerTixCuda` without a schedule plan print exactly what they print today.

```ts
// proposal: src/tensor/autotune.ts (Node only, like cuda-runtime.ts)
interface SchedulePlan {                              // what the lowering accepts (lane 7C-1)
  readonly fusion?: FusionChoice | 'rule' | 'unfused';  // 'rule' is chooseFusion
  readonly loops?: 'rule' | 'none';                     // chooseLoops, or no tiling
  readonly warps?: 'rule' | 'none';
  readonly split?: boolean;                             // the split-aware decisions
}
interface AutotuneOptions {
  readonly shapes: Readonly<Record<string, readonly number[]>>;
  readonly host?: string;
  readonly store?: ObservationStore;               // default memoryStore()
  readonly space?: Partial<SearchSpace>;
  readonly margin?: number; readonly looks?: readonly number[]; readonly alpha?: number;
  readonly casesPerCall?: number;                  // default 5: one call gives one sample per case
}
interface SearchSpace {
  readonly partitions: number;                     // at most this many fusion partitions (default 8)
  readonly widths: readonly number[];              // split widths tried per statement (default [8, 32, 64, 256])
  readonly splitStatements: 'each' | 'none';
}
function gpuTime(program: TixProgram, fn: string, options: AutotuneOptions): Cost<CudaUnit>;
async function autotuneTix(program: TixProgram, fn: string, options: AutotuneOptions): Promise<{
  readonly program: TixProgram; readonly unit: Artifact<CudaUnit>; readonly plan: SchedulePlan;
  readonly certificate: Certificate; readonly choices: readonly ChoiceRecord[];
}>;
```

**The search, in two stages, each one flat `choose`.** Probe 03 found that fusion choices and split choices behave differently, and that per-statement split choices on statements in different kernels are close to additive. The search uses both facts:

1. **Stage S (schedule of the same program).** Alternatives: the default (incumbent: `fusion: 'rule'`), stage 2 with tiling (`unfused`, `loops: 'rule'`), and up to `partitions` other eligible contiguous partitions. All alternatives are units of the same program, so the comparison is between equal f32 words.
2. **Stage W (split widths), one statement at a time.** For each statement with a one-axis `sum` or `max` whose extent at the workload exceeds the width, in statement order: a `choose` whose incumbent is the current best program and whose alternatives split that statement at each width (or not at all), each followed by the lowering under the split-aware rules. This is coordinate descent: `|widths| + 1` alternatives per statement instead of `(|widths| + 1)^statements` combinations. It is exact when the program's time is the sum of independent per-statement times, and probe 03's layernorm rows show how close that is (`mean` alone 0.928, `variance` alone 0.869, both 0.82: the parts sum to a speedup of 0.20 against a measured 0.18).
3. **Final.** `choose(final, [stage W's winner, stage S's winner])`, which can only leave the stage W result for a measured gain.

Every stage starts from the result of the one before, so the default is the first incumbent and every move away from it needs a `holds`.

```mermaid
flowchart TB
  P["program, fn, shapes"] --> S["choose stage S<br/>default | unfused+tiled | partitions"]
  S --> W1["choose width of statement 1<br/>none | 8 | 32 | 64 | 256"]
  W1 --> W2["choose width of statement 2"]
  W2 --> Wn["…"]
  Wn --> F["choose final<br/>stage W result | stage S result"]
  F --> R["program revision, SchedulePlan, unit,<br/>certificate with choices"]
```

**What it costs.** From probe 01 and 03: a check is 2–3 s per alternative; a call with three cases of a 16 MiB input took 5–8 s in probe 03, with three cases of attention's 768 KiB about 2 s. A look of 5 samples is one call per alternative. Attention with stage S (three alternatives) and stage W (four statements, five alternatives each, about 23 alternatives in all) is about 23 × (2.5 s + 1–3 looks × 3 s) ≈ 3–5 minutes. That is an offline price; the session store makes a rerun free.

**What is measured, exactly.** The cost `gpuTime(program, fn, options)` encodes the workload once (`seededRandom` with a recorded seed, values in [−0.1, 0.1], as T10's probes), and for a look with `n` samples per alternative runs `ceil(n / casesPerCall)` rounds; in each round one `runCudaBatch(..., { benchmark: true })` call per alternative, in a seeded shuffled order, each with `casesPerCall` copies of the case. Interleaving is what makes samples of one round comparable; the shuffle keeps a fixed order from favouring one alternative.

**A finding the autotuner must respect.** `fuse: false` today means stage 2 without tiling (`strategy.ts:285`), which probe 03 measures at 2.1 times softmax's default, 2.8 times layernorm's and 5.7 times attention's. As a knob, "fusion off" must be "every statement alone, tiling by rule", which only the schedule plan parameter can say.

### 6.11 The API in one place (proposal)

Names are provisional; lane 7B's tests settle them.

```ts
// --- src/framework/check/compare.ts (lane 7A)
interface Samples { key: string; values: readonly number[] }
function compareSampled(a: Samples, b: Samples,
                        o: { margin: number; confidence: number; premises?: readonly string[] }): Evidence;
function compareExact(a: Samples, b: Samples, o?: { margin?: number; premises?: readonly string[] }): Evidence;
function hodgesLehmann(a: readonly number[], b: readonly number[], confidence: number):
  { estimate: number; lower: number; upper: number; confidence: number };      // speedup b/a, Moses' interval
function mannWhitneyCounts(a: readonly number[], b: readonly number[]): { less: number; greater: number; ties: number };

// --- src/framework/measure/ (lane 7M); an Observation is a Samples with more fields, so 7A and 7M import nothing from each other
interface Observation { key: string; kind: 'sampled' | 'exact'; values: readonly number[]; unit: string }
interface Session { key: string; started: string; observations: Readonly<Record<string, Observation>> }
interface ObservationStore { session(key: string): Session | undefined; save(s: Session): void }
function memoryStore(): ObservationStore;
function sessionKey(keys: readonly string[], context: { workload: string; device: string; protocol: string }): string;
interface Cost<T> { id; version; unit; kind: 'exact' | 'sampled';
                    observe(candidates: readonly Artifact<T>[], n: number): Steps<readonly Observation[]> }
function exactCost<T>(id, version, unit, value: (a: Artifact<T>) => number | Promise<number>): Cost<T>;
function sampledCost<T>(spec: { id; version; unit; device: string; workload: string; protocol: string;
                                key(a: Artifact<T>): string;
                                sample(candidates: readonly Artifact<T>[], rounds: number): Steps<number[][]>;
                                store?: ObservationStore; fresh?: boolean; seed?: number }): Cost<T>;
// src/framework/node.ts (Node-only entry): fileStore(dir?: string): ObservationStore

// --- src/framework/strategy/chain.ts and choose.ts (lane 7B)
type Term = StepTerm | SeqTerm | AttemptTerm | ChooseTerm;
function choose(id: string, alternatives: readonly Alternative[] | Proposer, cost: Cost<any>, o?: ChooseOptions): ChooseTerm;
function bind<S, P>(decider: Decider<S, P>, t: Transformation<S, any, P>, o?: StepOptions): StepTerm;
interface Certificate { /* as today */ readonly choices?: readonly ChoiceRecord[] }

// --- src/tensor (lanes 7C-1, 7C-2, 7T)
interface CudaLoweringParams { fn; fuse; split?; host?; schedule?: SchedulePlan }      // absent: today's rule
function scheduleTerm(plan?: SchedulePlan): Term;                                       // 7C-2: the schedule on the chain
function gpuTime(program: TixProgram, fn: string, o: AutotuneOptions): Cost<CudaUnit>;
function autotuneTix(program: TixProgram, fn: string, o: AutotuneOptions): Promise<Autotuned>;
```

What a domain writes with it, for one Tix choice (proposal):

```ts
const lower = (p: SchedulePlan) => step(cudaLowering, { params: { fn: 'attention', fuse: true, schedule: p } });
const widths = [undefined, 64, 256].map(w => ({
  name: w ? `out=${w}` : 'none',
  term: w ? seq(tixStep(splitKPass, 'running', { width: w, statements: ['out'] }), lower({ split: true }))
          : lower({}),
}));
const o = await run(choose('tix.width.out', widths, gpuTime(program, 'attention', { shapes })), program.current,
                    { origin: program.origin, inputs: { toleranceRule: 'running' } });
// o.certificate.relation: within (higham-running) at the origin if a split won, exact otherwise
// o.certificate.choices[0]: { chosen: 'out=256', reason: 'faster', comparisons: [faster:out=256:none holds/sampled …] }
```

## 7. Implementation plan

The plan has seven lanes in four waves. Framework lanes add new forms beside the existing ones and change no existing behaviour; Tix lanes change the lowering's interface without changing a default unit; the autotuner comes last. Every lane's acceptance includes the baselines (`node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints `no differences`) and every CPU suite; the GPU suites run at merge, by the coordinator only.

### 7.1 Who owns what

| Lane | Wave | Owns (edits) | Creates | Deletes |
|---|---|---|---|---|
| **7A** measured comparison | 1 | `src/framework/check/index.ts`, `src/framework/index.ts` (its names) | `src/framework/check/compare.ts`, `tests/framework/c7-compare.test.mjs` | — |
| **7M** observations, costs, stores | 1 | `src/framework/index.ts` (its names), `tests/framework/public-api.test.mjs` (the Node-only entry) | `src/framework/measure/{observations,cost,index}.ts`, `src/framework/measure/file-store.ts`, `src/framework/node.ts`, `tests/framework/c7-measure.test.mjs` | — |
| **7C-1** the lowering takes a schedule plan | 1 | `src/tensor/cuda-contract.ts` (`CudaLoweringParams`, `lowerTix`), `src/tensor/strategy.ts` (`scheduleWith` with a plan; the memo's key), `src/tensor/index.ts` (`LoweringOptions.schedule`), `src/tensor/split-lowering.ts` | `tests/tensor/schedule-plan.test.mjs` | — |
| **7K** per-kernel timing (optional, decision T7-4) | 1 | `src/tensor/cuda-source.ts` (an emission option only), `src/tensor/cuda-runtime.ts` (decode) | `tests/tensor/kernel-timing.test.mjs`, `tests/tensor/kernel-timing-gpu.test.mjs` | — |
| **7B** `choose` and `bind` | 2 | `src/framework/strategy/chain.ts`, `src/framework/strategy/index.ts`, `src/framework/index.ts` | `src/framework/strategy/choose.ts`, `tests/framework/c7-choose.test.mjs` | — |
| **7C-2** the schedule as a chain term | 3 | `src/tensor/strategy.ts`, `src/tensor/cuda-contract.ts` (`lowerTix` calls the term), tests `plans.test.mjs` (`:158-166` read the decisions from `execution`; `:198-214` serialize and rerun `schedulePlan`), `schedule.test.mjs:60-61` | — | `schedulePlan`, `splitSchedulePlan`, `makeScheduleRegistry`, `scheduleRegistry`, the five decision algorithms (`strategy.ts:187-217`), `Scheduled.execution` |
| **7T** the autotuner | 3 | `src/tensor/index.ts` (exports) | `src/tensor/autotune.ts`, `tests/tensor/autotune.test.mjs` (CPU, with a scripted cost), `tests/tensor/autotune-gpu.test.mjs`, `scripts/` acceptance script in this ticket | — |
| census, cleanup, acceptance | 4 | by the census | — | by the census |

**Where lanes would collide, and how the waves avoid it.**

- `src/framework/index.ts`: 7A, 7M (wave 1) and 7B (wave 2) each add their names. Each name is one line; a merge conflict between 7A and 7M is a one-line resolution for the coordinator.
- `src/tensor/strategy.ts`: 7C-1 (wave 1: `scheduleWith`'s plan and memo key) and 7C-2 (wave 3: the plan replaced by a term). Different waves.
- `src/tensor/cuda-contract.ts`: 7C-1 (wave 1, the params) and 7C-2 (wave 3, `lowerTix`'s call). Different waves.
- `src/tensor/index.ts`: 7C-1 (wave 1) and 7T (wave 3).
- `src/tensor/cuda-source.ts`: 7K only.
- 7T and 7C-2 run in parallel in wave 3 and share no file: 7T calls the lowering through `CudaLoweringParams.schedule` (7C-1's interface), which 7C-2 keeps.

**The order, and why.** Wave 1's four lanes are independent: two new framework modules, one new Tix parameter, one emitter option. 7B needs 7A's `compareSampled` and 7M's `Cost`. 7C-2 needs `bind`. 7T needs `choose`, `Cost`, sessions and the schedule plan parameter.

### 7.2 Lane 7A: the measured comparison

**What it builds.** `compare.ts` as in 6.4 and 6.11. The exact null distribution of the Mann–Whitney statistic for sample sizes up to 30 per side by the recursion `f(n, m, u) = f(n − 1, m, u − m) + f(n, m − 1, u)` (probe 02's `uCounts` is a reference implementation, 20 lines); above 30, the normal approximation with tie correction. Ties among samples (timings are rounded to 10 ns) are handled by mid-ranks for `counts` and by the normal approximation for the interval when the exact one does not apply; with no ties the interval is exact.

**Tests** (`c7-compare.test.mjs`): the distribution against published values (n = m = 5: P(U ≤ 2) = 4/252; n = m = 4: P(U ≤ 0) = 1/70); Moses' k for (5, 5, 0.05) is 3 with confidence 0.968; `compareSampled(x, x)` is `fails` with speedup [1, 1]; a 20 % shift of fixed samples `holds`; a 1 % shift with margin 2 % `fails`; interleaved samples `unknown`; `counts.holds` equals U; `compareExact` strengths and ties. Probe 02's power table, rerun against the lane's function instead of the probe's, must agree within simulation error (a script, not a test).

**Exposure.** None: a new module, no caller. **Size** S.

### 7.3 Lane 7M: observations, costs and stores

**What it builds.** `Observation`, `Session`, `ObservationStore`, `memoryStore`, `sessionKey`, `Cost`, `exactCost` and `sampledCost` (6.5, 6.11). `sampledCost.observe(candidates, n)`: compute every candidate's key; identical keys are one observation (law L3); look up the session for the sorted keys; if every key has at least `n` samples, return them; otherwise run rounds (`sample(unique candidates, rounds)`, with the candidates in a seeded shuffled order per round, recorded) until each has `n`, append, save. The Node-only entry `src/framework/node.ts` exports `fileStore(dir)`. The public-API test (`tests/framework/public-api.test.mjs`) learns that a domain may import `src/framework/node.ts` from a Node-only module (`src/tensor/autotune.ts`, `tools/`), and that no file reachable from `site-src` may.

**Tests** (`c7-measure.test.mjs`): a scripted sampler (fixed samples per key) shows: identical keys measured once; a second `observe` with the same keys and `n` takes no sample; a larger `n` appends; a different key set starts a new session; `fresh` ignores the store; the file store round-trips a session and survives a concurrent writer (two processes save; the file is one of the two whole sessions).

**Exposure.** None. **Size** S.

### 7.4 Lane 7C-1: the lowering takes a schedule plan

**What it builds.** `CudaLoweringParams.schedule?: SchedulePlan` and `LoweringOptions.schedule` (6.10). `lowerTix` builds the schedule from the plan when one is given: `fusePass` with the given `FusionChoice` (or `chooseFusion`, or `unfusedChoice`), then `loopsPass` with `chooseLoops` or nothing, then `warpPass` with `chooseWarps` or nothing, through the existing plan interpreter with literal arguments, or directly through `applyTransformationSync` (the lane chooses; 7C-2 replaces both). Absent, it calls `scheduleFunction` exactly as today. The memo (`strategy.ts:268`) keys on `canonical([fn, plan])`; or, if the lane measures scheduling at under a millisecond per corpus function, it goes (design §4.2: a hand cache is a defect to report).

**Tests** (`schedule-plan.test.mjs`): for every corpus program, `schedule: { fusion: 'rule', loops: 'rule', warps: 'rule' }` gives today's source byte for byte (probe 03's `builderEqualsToday` is the same check, true on four programs); `{ fusion: 'unfused', loops: 'rule' }` gives a unit whose contraction kernels are tiled; an ineligible `FusionChoice` gives an `ineligible` outcome with `fusionEligible`'s reason, not a throw.

**Exposure.** The baselines print `cudaSource` with no plan: unchanged by construction; run them. The lowering's `version` stays `'5'` if the absent plan is today's behaviour (no record of an existing application changes). **Size** S–M.

### 7.5 Lane 7K: per-kernel timing (optional)

**What it builds.** An emission option, `emitScheduleProgram(schedule, { timing: 'kernels' })`, whose host code records a CUDA event between consecutive launches in benchmark mode and writes one time per kernel after the program's time; `decodeCudaCases` reads them when told the unit was emitted so. The default emission is byte-identical to today's.

**The catch.** An instrumented unit is a different artifact from the checked unit: its host code differs, its kernels do not. The options: (a) check the instrumented unit as well (one more check per candidate, 2–3 s); (b) measure the instrumented unit under the premise "kernels identical to unit X", which a test can confirm by comparing the kernel source text. **Recommendation** (a): simple, and the check cache makes a repeat free.

**Decision T7-4** (section 7.10) is whether to build it this round. **Size** M. **Exposure** none if the default emission is unchanged; the baselines confirm it.

### 7.6 Lane 7B: `choose` and `bind`

**What it builds.** `ChooseTerm`, `choose`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation, as in 6.2–6.6 and 6.11. In `runChain` a `choose` is a new item kind: the loop runs each alternative with `runSteps(alt.term, current, { ...ctx, store: undefined })`, collects outcomes, calls `decide` (`choose.ts`) and continues from the winner. `flatten` must stop at a `choose` (today it flattens only `seq`, `chain.ts:170-171`).

**Tests** (`c7-choose.test.mjs`), all on the CPU with Typed or toy transformations and scripted costs:

- the laws L1–L8 (6.3), each a test: L1 with an accepted and a refused single alternative; L2 with a scripted sampled cost whose challenger is 1 % faster (incumbent stays) and 20 % faster (challenger wins); L3 with two equal alternatives; L5 with a deterministic prefix; L6 with an exact cost; L7 in both modes; L8 with a memory store holding the session (the sampler is not called);
- refusals: an `ineligible`, a `rejected` and an `undecided` alternative are dropped and recorded; all refused gives the incumbent's outcome;
- `pending`: the incumbent's pending outcome, reason `pending`, no observation;
- the certificate: `relation` and `evidence` are the winner's composed after the prefix; `choices` absent when no `choose` ran (so no existing certificate test changes);
- `bind`: the decider's plan reaches the step; an ineligible plan is the step's `ineligible`; the step report records the decider and the plan.

**Exposure.** None: no existing term contains a `choose`, and `choices` is absent unless one ran. **Size** M–L.

### 7.7 Lane 7C-2: the schedule as a chain term

**What it builds.** `scheduleTerm(plan?)`: `seq(bind(fuseDecider(plan), fusePass), bind(loopsDecider(plan), loopsPass), bind(warpDecider(plan), warpPass))`, the deciders being today's rules (`chooseFusion`, `chooseLoops`, `chooseWarps`) or the plan's given values. `scheduleWith` runs it with `runSync`; `Scheduled.results` comes from the certificate's steps; `Scheduled.execution` goes. The plan objects, the registry and the decision algorithms are deleted.

**Tests.** `plans.test.mjs:198-214` serializes `schedulePlan` and runs it against `scheduleRegistry`, and `:158-166` read the decisions from the execution records: they are rewritten to assert the same schedule from `scheduleTerm`, or deleted with a line in the lane's report saying why. `r3-tix-in-plans.test.mjs` pins `tixAlgorithm` (Tix passes as plan leaves for Typed-style plans), which stays.

**Exposure.** Every CUDA hash in the baselines depends on the schedules: the baselines must print `no differences`. **Size** M.

### 7.8 Lane 7T: the autotuner

**What it builds.** `autotune.ts` as in 6.10: `gpuTime` (a `sampledCost` whose `key` is the unit's source hash and manifest, whose `sample` runs interleaved `runCudaBatch` rounds), the search of stages S and W and the final choice, each a `choose` term, and `autotuneTix`, which runs them and returns the chosen program, plan, unit and certificate. The device string comes from one `nvidia-smi --query-gpu=name,driver_version --format=csv,noheader` over ssh per session (the lane may add a `--describe` flag to `tools/cuda-remote.mjs` instead; that file is then in its ownership), plus the nvcc path and the `-arch` flag.

**Tests.** `autotune.test.mjs` (CPU): with a scripted `Cost` and the check replaced by `createCudaLowering`'s injectable `executeBatch` (`cuda-contract.ts:304`) fed by the reference interpreter, the search proposes the alternatives of 6.10 for softmax and attention, never measures a refused one, and returns the incumbent when the scripted times are equal. `autotune-gpu.test.mjs` (GPU, coordinator only): softmax and attention at reduced shapes (`[1024, 256]`, `[256, 64]`): the chosen unit is checked (`tensor.cuda-meaning` holds); every switch has a `holds` comparison; replaying the record (`compareSampled` over its observations, `decide` over the alternatives) gives the same choice.

**Exposure.** None to the baselines (nothing calls it). **Size** L.

### 7.9 Tests that only the coordinator runs

The GPU suites (`tests/**/*-gpu.test.mjs`, 31 at `p5-done`) run at merge, one at a time, never concurrently with another GPU user. New in this round: `kernel-timing-gpu` (7K, if built) and `autotune-gpu` (7T). The acceptance script (section 9) runs once at the end of wave 4, on the full corpus shapes.

### 7.10 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| T7-1 | Refused alternatives in `choose` | (a) dropped, recorded; (b) a rejection is a fault; (c) an undecided one makes `choose` undecided | (a) (6.2) |
| T7-2 | Where the speed claim goes | (i) in `evidence`; (ii) `Certificate.choices`; (iii) only in the outcome | (ii) (6.2) |
| T7-3 | The persistent store | (a) in the framework barrel; (b) in `src/tensor/`; (c) a Node-only framework entry | (c) (6.5) |
| T7-4 | Per-kernel timing (7K) this round | (a) no: coordinate descent on program time; (b) yes, instrumented units checked too | (a) this round: probe 03 found per-statement effects close to additive, so coordinate descent on the program's time is sound; build 7K when a program with many reductions makes stage W too slow |
| T7-5 | `bind`'s form | (a) continuation; (b) named environment; (c) decided parameter | (c) (6.6) |
| T7-6 | Plans and terms (5B-4) | (a) plans unchanged; (b) Tix's schedule to a term; (c) every plan compiled to a term | (b) this round (6.7) |
| T7-7 | D6, staged choice | (a) stays in `src/tensor/`; (b) a framework concept | (a), decided (6.8) |
| T7-8 | The test | Hodges–Lehmann with Moses' interval and a margin; Mann–Whitney alone; bootstrap on the ratio of medians | Hodges–Lehmann/Moses (6.4) |
| T7-9 | Defaults | margin 2 %, looks [5, 10, 15], alpha 0.05, five cases per call | as stated, revisited after the acceptance run |
| T7-10 | The schedule memo (`strategy.ts:268`) | keyed by the plan; or deleted | delete if 7C-1 measures scheduling under 1 ms per corpus function; else key by the plan |

### 7.11 Cells

The matrix since 2026-11-28: Opus and Codex Sol or Astra medium for design-bearing work; Pi DeepSeek Flash xhigh for specified moves; Codex Terra low for small fixes; few Fable cells.

| Lane | Size | Cells | Why |
|---|---|---|---|
| 7A | S | Codex Sol medium | specified mathematics with table-checked tests |
| 7M | S | Codex Terra low, or Sol medium | small types and a store, fully specified |
| 7C-1 | S–M | Pi DeepSeek Flash xhigh | a specified parameter with a byte-identity acceptance |
| 7K | M | Codex Astra medium | emitter work under a byte-identity constraint |
| 7B | M–L | Opus; Codex Astra medium; chosen by blind review | the laws and the record are copied by every client, IRWB-123's included |
| 7C-2 | M | Codex Sol medium | a specified move with the baselines as acceptance |
| 7T | L | Opus | search design, GPU-aware cost, the acceptance script |

## 8. Findings

**Blocking** marks a finding a brief must settle before its lane launches.

1. **The lowering cannot be given a schedule.** `lowerTix` always runs the rule (`cuda-contract.ts:142`), and `fuse: false` also turns tiling off (`strategy.ts:285`): "fusion off" today is stage 2. Probe 03 measures stage 2 at 2.1–5.7 times the default (attention unfused but tiled: 2.3 times). An autotuner can build units outside the lowering (probe 03 does) and check them as supplied units, but then the certificate's correspondence comes from the manifest, not from the schedule chain (as T10 found for `split-lowering.ts`). *Changes the plan: lane 7C-1 first.* **Blocking for 7T.**
2. **A sample is the whole program's time.** `time_kernels` wraps every launch of a case (`cuda-source.ts:89-106`, `:859-861`), so a per-statement choice is visible only through the program's time. *Changes the search: coordinate descent per statement (6.10), with per-kernel timing as optional lane 7K.* Not blocking.
3. **Three samples cannot decide.** With 3 and 3 samples the smallest two-sided Mann–Whitney p-value is 0.1 (probe 02: power 0 at every effect). Earlier rounds compared medians of five calls with no test (T6's protocol, `strategy.ts:57`; T10's `05-bench.mjs`). Not blocking; it sets the looks.
4. **GPU times have a slow tail and, for some kernels, two levels.** Probe 01: one sample in ten is 5–18 % slow for matmul 512³ and 2048³. Probe 03: layernorm's fused rows kernel alternates between about 0.13–0.15 and 0.17–0.18 ms within one process (robust CV 4.5 %, against 0.3–1.5 % for most candidates). A fixed sample count or a mean would mislead; rank statistics and looks up to 15 handle it. Not blocking.
5. **Drift within minutes.** Probe 01: softmax's samples sat at two levels 2 % apart within one four-minute run. *Changes the cache: observations are compared only within a session (6.5).* Not blocking.
6. **A measurement's cost is transport.** Probe 01: 2.1 s per call for 2 MiB of inputs, 3.1 s for 16 MiB, 4.0 s for 32 MiB; twenty cases in one call cost 4.4 s instead of 42 s (matmul 512³). *Changes the cost: several cases per call (default five).* Not blocking.
7. **The meaning check does not depend on the timed shape, and its verdict is cached per unit.** Probe 01: the second matmul's check took 17 ms. So checking every candidate costs one check per unit (2–3 s), whatever the number of workloads. Not blocking; good news.
8. **Split alternatives are different programs.** Their output words differ (probe 03: every split candidate has its own digest; every same-program candidate shares the default's). `choose` must not compare outputs across alternatives, and the result's relation is the winner's (6.2, 6.9). Not blocking.
9. **The meaning check's cases are small (extents up to about 11),** so a split wider than the case's extent has one chunk per case (IRWB-077-A report §5 item 5). Widths of 64 and 256, which the autotuner will choose, are checked on the GPU mostly in their one-chunk form; the split program's own check (against the origin, under the running rule) covers every width, and T10 compared full-size words against the checked scalar lowering by hand. *Changes the acceptance: compare the chosen unit's full-size output words with the scalar lowering of the same program (section 9, item 4).* Not blocking.
10. **The schedule memo is still a hand cache** (`strategy.ts:268`, keyed by `JSON.stringify([fn, fuse, 'split'])`, unbounded), the one design §4.2 names. A plan parameter must be in its key. Not blocking; decision T7-10.
11. **`chooseBest` treats every metric as exact** (`interpreter.ts:289-296`: sorted by value, ties by name) and records numbers without a verdict. Typed's presets are deterministic (instructions, bytes), so this is correct for them; it would not be for a time. Not blocking: plans stay (T7-6).
12. **Typed's `chooseVariant` is a hand-written `choose`** with an exact cost and the incumbent rule (`typed/backend/variants.ts:1-8`, `:32`). It is the second existing client of the concept in the repository, after Tix's schedule. Not blocking; a later round (moving it moves every RV32 image hash).
13. **The framework has no persistent store and no `node:` import** (no match for `from 'node:` in `src/framework` or `src/stdlib`). A store for observations needs a Node-only entry. Decision T7-3. Not blocking.
14. **No domain plan reads a binding anywhere but in the next node.** Tix's schedule reads each binding in the next node (`strategy.ts:231-259`); Typed's presets use no `require` (`typed/strategies.ts:380-392`). The one plan that does otherwise is a labs conformance example, whose `checkpoint` reads two bindings made earlier (`src/labs/conformance/03-strategy-contracts.ts:148-162`); it stays on the plan interpreter. This is why `bind` can be a decided parameter (6.6). Not blocking.
15. **The baselines record only default units.** `02-baselines.mjs:59` prints `cudaSource(p, f.name)` and `{ fuse: false }`; nothing records a plan, a measurement or a certificate. A plan parameter that defaults to today's rule cannot move them; 7C-2 (the schedule as a term) can, and must not. **Blocking for 7C-2's acceptance.**
16. **Today's greedy fusion was never beaten.** Probe 03: every other eligible partition of softmax and layernorm was 1.26–2.26 times slower than `chooseFusion`'s; unfusing attention or mlp with tiling kept was 2.27 and 1.15 times slower. Stage S of the autotuner is evidence for the rule more than a source of gains, on this corpus at these shapes. Not blocking.
17. **Splitting where the grid is full loses; splitting a row reduction in block mode gains.** Probe 03: splitting both of layernorm's sums gives 0.82 of the default, attention's `out`, `z` and `shift` 0.89; softmax 0.99 (below the margin); mlp's `y` 1.01; attention's `score` 1.21 and mlp's `h` 1.32 (full grids). The width matters less than the decision to split (layernorm at 16, 64, 128 within 1 %). This is the round 6 finding (IRWB-077-A report §5 item 3), now measured per statement. Not blocking: it is what stage W chooses.
18. **T10's layernorm baseline differs from today's by 20 %.** T10 measured "today" at 0.140–0.158 ms (IRWB-077-A report §4.2), probe 03 measured the same program's default at 0.171 ms with the same data generator. The emitter changed between the two (round 6's fused accumulation, IRWB-102's fused-sum policy), so this is not proof of drift across days, but it is a reason never to compare times from different sessions, and to re-measure an incumbent rather than read it from a report. Not blocking.

## 9. Acceptance

T7 works when the following hold, demonstrated by one script (lane 7T writes it into this ticket's `scripts/`; the coordinator runs it on the GPU at the end of wave 4) and by the suites.

1. **On every corpus program but conv2d** (softmax, layernorm, attention, mlp, matmul) at the shapes of probe 03 (matmul 512³), `autotuneTix` returns a unit whose `tensor.cuda-meaning` holds, and every alternative it measured was checked first (the record shows a status for each, and an observation only for accepted ones).
2. **Never slower beyond noise.** For each program, a fresh session comparing the chosen unit with the default (15 samples each, interleaved) does not give `holds` for "default faster than chosen by 2 %". Where the chosen unit is not the default, the record has a `holds` comparison for it.
3. **At least as fast, and faster where probe 03 found room.** On layernorm and attention, where probe 03 found split alternatives faster by 18 % and 11 %, the autotuner leaves the default. On programs where nothing was faster, it keeps it, with reason `incumbent-not-beaten` or `only-one-accepted`.
4. **The words are right at full size.** For each chosen split program, the chosen unit's output words at the workload's shape equal those of the scalar lowering (`fuse: false`) of the same program, which is checked on the GPU (finding 9).
5. **The evidence reproduces.** Recomputing every comparison and every choice from the certificate's `choices` (their observations) with `compareSampled` and `decide` gives the same evidence and the same winners, without the GPU. A second `autotuneTix` with the same file store takes no new sample (law L8).
6. **The laws hold on the CPU.** `c7-choose.test.mjs` passes, with one test per law.
7. **Nothing else moved.** The baselines print `no differences`; every CPU suite passes; the GPU suites pass at merge.
8. **The interface is IRWB-123's.** The names and signatures of 6.9 are what the IRWB-123 lanes import, as reconciled by the coordinator.

## 10. What was not verified

- **The shift assumption of Moses' interval** was not tested on alternatives with different tails. Probe 04 replays the rule on probe 03's real candidates, which include such pairs (layernorm's two-level default against its split alternatives), but four programs are not a population.
- **Drift over hours and days.** Probe 01 ran for under five minutes; probe 03 for about 20 minutes. Whether sessions an hour apart differ by more than 2 % on the same unit was not measured; the session design does not depend on it.
- **The cost of the search** (6.10) is an estimate from probe 01 and 03's per-call times, not a run of the proposed autotuner.
- **Additivity of per-statement split choices** rests on layernorm's three rows and attention's rows in probe 03; mlp and softmax were measured with fewer combinations.
- **The GPU's clock behaviour.** The GB10 ran at 2,411 MHz of 3,003 at the start of probe 01 (`nvidia-smi`); clocks were not pinned or recorded per sample.
- **Whether re-running the winner with the store (6.2) is cheaper than holding its records.** Read in outline only (`Publication`, `check/application.ts`); the lane decides.
- **`tools/cuda-remote.mjs` under concurrent timed jobs.** Only one GPU job ran at a time in this ticket, as the brief required; the `flock` path was exercised but not contended.
- **Literature** is cited from standard sources (Hollander and Wolfe, *Nonparametric Statistical Methods*, for Hodges–Lehmann and Moses' interval; Mann and Whitney, 1947; Mokhov, Mitchell and Peyton Jones, *Build Systems à la Carte*, ICFP 2018); no citation was re-checked for this document.

## 11. References

**Design documents.** IRWB-079 design (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md`) §4.2, §4.3, §4.6, §7.4, §14; IRWB-113 guide (`ttmp/2026/11/30/IRWB-113--*/design-doc/01-*.md`) §2, §6.5–6.7, §9; IRWB-113 diary steps 7–8; IRWB-077-A report (`ttmp/2026/11/28/IRWB-077-A--*/reference/02-report-*.md`) §4–7; IRWB-123 brief (`ttmp/2026/12/01/IRWB-123--*/various/01-*.md`).

**Framework.** `src/framework/strategy/chain.ts` (terms `:55-81`, `step` `:95-104`, `seq`/`attemptStep`/`spanning` `:107-125`, `RunContext` `:127-143`, `Certificate` `:152-164`, `composeCertificate` `:205-225`, `runChain` `:227-468`, `run`/`runSync` `:480-495`); `strategy/interpreter.ts` (`fork` `:170-214`, `chooseBest` `:215-317`, `require` `:351-361`); `strategy/ir.ts` (node kinds `:34-98`); `strategy/leaves.ts` (`passAlgorithm` `:42-77`); `check/evidence.ts` (`Evidence` `:31-50`, `all` `:91-111`, `either` `:121-140`, `firstDecided` `:162-189`, `byParts` `:195-220`); `passes/decision.ts`; `passes/outcome.ts`; `relation.ts`; `core/runtime.ts:101`; `contracts/differential.ts:159-184`.

**Tix.** `src/tensor/strategy.ts` (tiles and launch rules `:45-89`, `chooseFusion` `:96-107`, `chooseLoops` `:143-185`, decisions and registry `:187-228`, plans `:231-259`, memo and `scheduleWith` `:268-296`); `schedule.ts` (`LaunchSelect` `:103`, `fusePass` `:423`, `LoopPlan` `:446-457`, `loopsPass` `:621`, `warpPass` `:701`); `fusion.ts` (`staging` `:121`, `gate` `:143`, `decideFusion` `:169`, `fusionEligible` `:225`); `split-k.ts`; `cuda-contract.ts` (`lowerTix` `:132-185`, `modesOf` `:241-255`, the check `:306-383`, the lowering `:389-398`, `supplied` `:400-407`); `cuda-source.ts` (`time_kernels` `:89-106`, `CudaKernel` `:170`, the timed launch `:859-861`, `emitScheduleProgram` `:907`); `cuda-runtime.ts` (`runCudaBatch` `:107-166`); `index.ts` (`lowerTixCuda` `:119-124`, `runCudaUnit` `:174-190`); `tools/cuda-remote.mjs`.

**Probes.** This ticket's `scripts/01-noise-and-cost.mjs`, `02-separation.mjs`, `03-knob-sweep.mjs`, `04-choose-rule.mjs` and their `.out.txt` files; the diary, `reference/02-guide-writer-diary.md`.
