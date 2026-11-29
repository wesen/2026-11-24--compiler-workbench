---
Title: 'Phase 2 intern guide: relations, seq and the certificate, and the four adoptions'
Ticket: IRWB-099
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Intern guide to phase 2 of the IRWB-079 consolidation round, written against research/r5 at p2-base (2b32508). Much of lane 2A exists as phase 0's prototype (relation.ts, strategy/chain.ts with seq, both modes and a certificate); what is missing is that the chain is not built on the runner, so it drops preservation claims and per-application obligations, cannot say which refusals an attempt tolerates, and its fused mode costs 1.20x (geometric mean, probe 01). The guide explains the runner and Outcome, evidence, relations, the chain, the plan interpreter, Typed's backend and its two lowerings, the Tix pipeline and lowering, Typed's four pipeline loops and planPass, with two compilations traced; then gives each lane its current state, target, design, files, tests and baseline exposure; proposes three waves with 2C split in two; lists 24 findings (7 blocking); and estimates the two measures (384 names, 42,220 lines) after the phase."
LastUpdated: 2026-11-29T18:30:00-05:00
WhatFor: "Writing and reviewing the briefs of phase 2's lanes (2A, 2B, 2C-1, 2C-2, 2D, 2E), choosing their waves and cells, and applying the stop-and-review rule after the phase."
WhenToUse: "Before writing any phase 2 brief or todo test; when a cell asks what a term means, which files it owns or what a baseline records; when merging phase 2 lanes."
---

# Phase 2 intern guide: relations, seq and the certificate, and the four adoptions

This guide was written against branch `research/r5` at tag `p2-base` (commit `2b32508`); every line reference was read there. Three labels are used. **Exists** marks what the code does today. **Proposal** marks a design for a lane to build, test or reject. **Not verified** marks a claim resting on a document, a search or a measurement under load (section 12). "The design" is IRWB-079's design doc (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md`); "the phase 1 guide" is `ttmp/2026/11/28/IRWB-083--*/design-doc/01-*.md`; "report 18" and "report 19" are the vault reports on phase 1 and on the cleanup (`go-go-parc/Projects/2026/11/29/`).

Five probes in this ticket's `scripts/` were run against a fresh `npm run build` of `p2-base`; each has its `.out.txt` beside it:

| Probe | What it shows |
|---|---|
| `01-mode-cost.mjs` | CPU cost of the chain's two modes against `lowerImageStepped` and `lowerImageValidated`, 50 projects, 3 rounds |
| `02-chain-drops-obligations.mjs` | which claims the chain checks for a Typed pass, against the runner as `Program.apply` uses it |
| `03-surface-by-file.mjs` | exported names of `src/framework` per file (the `c0-laws` rule), and the line counts |
| `04-trace-two-compilations.mjs` | the two traces of section 2 (`first-steps` through Typed, `mlp` through Tix) |
| `05-coalesce-plant.mjs` | the planted coalescing bug under today's stepped lowering and under the chain |

## 1. What phase 2 is for

The IR Workbench is a compiler framework in TypeScript with two compilers built on it. **Typed** is a small statically typed language compiled to 32-bit RISC-V; **Tix** is an index-notation tensor language compiled to CUDA. Every compilation step is a *transformation*: versioned code that produces a candidate from an input artifact. The framework's *runner* applies it, runs its *obligations* (checks comparing the candidate with what it was made from), and publishes the candidate only if they hold. A whole compilation is a chain of such steps.

Phase 1 gave every check a three-valued verdict and a strength (`Evidence`), and gave every application a value as its result (`Outcome`). What the framework still cannot state is what a *chain* established. Take Tix's `mlp` compiled with `inline` and `split-sum`: `split-sum` is checked against the origin within a rounding bound, the lowering is checked bit for bit against `split-sum`'s output, and the claim a user wants is the composition: the kernel's output is within the bound of what the source program means. No value holds that claim. Typed's backend has the mirror problem: its four checked steps are composed twice by hand, once publishing each stage (`lowerImageStepped`) and once in memory (`lowerImageValidated`).

Phase 2 makes the composition a framework operation and has the domains use it. Its five lanes are (design 7.2):

- **2A** — `Relation` with `observe`, `anchor`, `bound`; `composeRelation`; `origin` as a field of the application; the string spellings accepted and normalized; `seq` with `stepwise` and `fused` modes; `Certificate`; the correspondence in the check's context.
- **2B** — Typed's backend on `seq`: the two lowerings become two modes of one term; `StepRejected` is built from the certificate; `traceBack` and `correspondencePairs` move to `ir/correspondence.ts`.
- **2C** — the Tix chain: `optimizeTix` and the lowering as one strategy; a certificate on `CudaRun`; T10's and T11's passes declare `within` with their bound; the split lowering option as a parameter of the lowering; the fused-sum staging refusal moved into `fusion.ts`'s policy.
- **2D** — Typed's pipelines on `seq` and `attempt`: `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's loop; `typed/strategy.ts` deleted or made the only form.
- **2E** — `decision` in the framework; `planPass` deleted; `fuse`, `loops` and Typed's `variants.ts` choice on it.

**The headline of this guide is that much of 2A already exists, and the part that does not is what blocks 2B and 2D.** Phase 0's spike (IRWB-081-A) built `src/framework/relation.ts` and `src/framework/strategy/chain.ts`: relations with an anchor, `composeRelation`, `seq`, an attempt, both modes and a certificate, all passing the law tests. But the chain is built *beside* the runner, not on it. It makes each candidate with the runner in its "owed" mode and then re-checks the step's own `ensures` itself. That design drops two things the runner does: preservation claims and the obligations an application adds (Typed's meaning contract is one; probe 02). It also fixes which refusals an attempt tolerates, which breaks the mode law on a planted coalescing bug (probe 05), and its fused mode is 1.20× slower than `lowerImageValidated` by geometric mean (probe 01). Section 3 lists what exists item by item.

```mermaid
flowchart LR
  subgraph W1["Wave 1"]
    A["2A: the chain on the runner<br/>framework/strategy/chain.ts, passes/transformation.ts,<br/>check/application.ts, relation.ts, passes/outcome.ts"]
    E["2E: decision<br/>framework/passes/decision.ts (new), tensor/schedule.ts"]
    C1["2C-1: Tix lowering and policy<br/>cuda-contract.ts, split-lowering.ts, split-k.ts,<br/>fusion.ts, cuda-source.ts"]
  end
  subgraph W2["Wave 2"]
    B["2B: Typed backend on seq<br/>typed/backend/steps.ts, chain.ts, index.ts;<br/>ir/correspondence.ts (additions)"]
    C2["2C-2: Tix chain and certificate<br/>tensor/index.ts, passes.ts, chain.ts"]
    D["2D: Typed pipelines on seq<br/>typed/program.ts, project.ts, sccp.ts, strategy.ts;<br/>workbench/programs.ts"]
  end
  subgraph W3["Wave 3"]
    K["cleanup: passSequence, the numbers,<br/>stop-and-review"]
  end
  A --> B
  A --> C2
  A --> D
  C1 --> C2
  B --> K
  C2 --> K
  D --> K
```

The split of 2C into a part that needs 2A and a part that does not is a proposal of this guide (section 6). So is the third wave.

## 2. The system at `p2-base`

This section explains every part phase 2 changes, in the order they depend on each other, and traces one compilation through each domain.

### 2.1 The runner, the application and `Outcome`

A transformation is declared with `transformation(spec)` (`src/framework/passes/transformation.ts:192-238`). A same-IR one names its `ir`, `adapter` and `writes`; a cross-IR one (a lowering) names `from` and `to`. Both declare `id`, `version`, `needs` (analyses the step reads), `relation` and `prepare`, and optionally `eligible` and `obligations: { requires, ensures, preserves }`. The relation is a string today:

```ts
// src/framework/passes/transformation.ts:86
export type Relation = 'exact' | 'tolerance';
// :205-206: transformation() refuses anything else
if (spec.relation !== 'exact' && spec.relation !== 'tolerance')
  throw new Error(`Pass ${spec.id} must declare its relation: 'exact' or 'tolerance'`);
```

The runner is `runApplication` (`:303-654`), one generator of steps driven asynchronously or synchronously. Its lifecycle is: needs, requires, eligible, prepare, unchanged?, writes, then (unless the application is *pending*) ensures, preserves, publish. A *pending* application (`options.pending`, `:262`) makes the candidate, records each `ensures` as owed and publishes nothing (`:463-484`); `lowerToImage` and `cudaSource` use it to get an image or a CUDA unit without running the expensive check.

After `prepare`, the runner builds one `Application`, the value every obligation is checked on (`:486-505`):

```ts
const app: Application<any, any> = {
  step: t.id, before, candidate: after,
  origin: (inputs.origin as Artifact | undefined) ?? before,      // :490, from the untyped inputs bag
  relation: relationOf(t.relation, cross ? cross.to.ir.id : same!.ir.id),
  spelling: t.relation, correspondence, params, inputs, facts,
  ...(options.manager ? { manager } : {}), cross: !!cross,
  ports: () => cross?.bind?.(...) ?? { inputs: { input: before, ...inputs }, outputs: { output: after } },
  publication: new Publication(),
};
```

Notice three things. The origin is read from `inputs.origin`, a key in an untyped bag; Typed's meaning contract depends on that key, because its v6 port `origin` is bound from `inputs` through the default `ports` (`src/typed/passes.ts:287-293`). The `Application` has `facts` and `correspondence`, but an `ensures` *function* does not see them: `functionSteps` (`src/framework/check/application.ts:164-179`) calls it with an `EnsuresContext` of `before`, `candidate`, `relation` (the string), `params` and `inputs` only (`transformation.ts:104-110`). And the `Publication` holds a v6 contract's prepared execution, committed at the one publication point (`publishAccepted`, `:617`) or rolled back in a `finally`.

The ensures loop (`:539-576`) runs a v6 contract through `contractSteps` and a function through `functionSteps`. The preservation loop (`:578-616`) checks each analysis the step claims to preserve, by a transfer rule or by recomputing and comparing, *when the analysis is already cached on the input* (`manager.hasAnalysis`). The runner returns an `Outcome` (`src/framework/passes/outcome.ts:34-48`):

| Status | Meaning | Carries |
|---|---|---|
| `accepted`, `unchanged` | published (or the identity) | `result: TransformationResult`, `evidence`, `obligations` |
| `ineligible` | `requires` or `eligible` said no | `reason`, `error: PassError('illegal')` |
| `rejected` | an obligation's verdict is `fails` | `candidate`, `error` |
| `undecided` | an obligation is `unknown`; or the application was pending | `candidate`, and `error` or (pending) `result` |

`orThrow(o)` (`outcome.ts:51-54`) returns the result or throws the exact error today's callers expect, and `runTransformation` (`:685-692`), `applyTransformation` and `applyTransformationSync` are `orThrow` over the runner. `applyOutcome` and `applyOutcomeSync` (`:694-735`) return the value. One application may carry at most one v6 contract (`:318`).

Every `Outcome` carries `evidence`, the `all` over the ensures and preservation claims that ran, and `obligations`, one `ObligationEvidence { phase, id, evidence, status?, check }` per obligation (`:267-275`). The `evidence` field there is the legacy record (a contract's checks, a validator's detail); `check` is the `Evidence`.

### 2.2 Evidence, briefly

Phase 1's guide (section 2) explains evidence; this is what phase 2 needs. `Verdict = 'holds' | 'fails' | 'unknown'` and `Strength = 'proved' | 'sampled' | 'declared'` (`src/framework/check/evidence.ts:22-24`). An `Evidence` (`:32-50`) has `claim`, `verdict`, `strength`, `method`, `premises`, and optionally `counts`, `witness`, `parts`, `reason`, `detail`. `all(claim, ...parts)` (`:92-112`) is Kleene conjunction: a `holds` is as strong as its weakest part, a `fails` as its strongest failing part. `firstDecided` (`:134-161`) runs checks of one claim until one decides. `byParts` (`:167-191`) conjoins one claim per part with the decided share as `counts`.

A function obligation answers a `CheckResult { ok, verdict?, reason?, evidence? }`. `toCheckResult(e)` (`:198-205`) is the view of an `Evidence`, and keeps `e.detail ?? e` as its `evidence`; `fromCheckResult` (`application.ts:123-140`) reads it back and sets `premises: []` (`:134`). So a check that built proper evidence, with premises, loses them on the way through the runner. Probe 04 shows it: Typed's allocation validator states its assumptions as premises (`EQUATIONS_PREMISES`, `steps.ts:369`), and the runner records `rv32.equations holds/proved method=exact premises=0`.

### 2.3 Relations (exists, as phase 0's prototype)

A relation says what a transformation claims about its output. Write ⟦a⟧ for the *observation* of an artifact: for Typed, the result, trap class and memory of each function on each input; for Tix, the f32 words of the returned tensor. The prototype's type (`src/framework/relation.ts:17-19`):

```ts
export type Relation =
  | { readonly kind: 'exact'; readonly observe: string; readonly anchor: 'input' | 'origin' }
  | { readonly kind: 'within'; readonly observe: string; readonly anchor: 'origin'; readonly bound: string };
```

`observe` names the observation (`'typed.run'`, `'tix.f32-words'`). `exact` means equal observations; its anchor records whether the check compared with the step's input or with the chain's origin, which has no logical content because equality is transitive. `within(bound)` means the candidate is within a derived bound of the *origin's* observation in higher precision; it is always anchored at the origin, because "within ε of the previous step" composes only by adding bounds. `bound` names the rule that derives the bound.

`composeRelation(soFar, step)` (`:37-43`) is the design's table (4.4): undefined across observations; a later `within` replaces what came before (it is a claim about the origin directly); an `exact` keeps what was established. On one observation it is a monoid with `exact` as unit. `relationOf(spelling, observe, bound = 'declared by the step check')` (`:49-55`) maps today's string onto it: `'exact'` is exact at the input, `'tolerance'` is within an unnamed bound. The law tests (`tests/framework/c0-laws.test.mjs:125-146`) check the table and associativity, and pass.

### 2.4 The chain: terms, two modes and a certificate (exists, as prototype)

`src/framework/strategy/chain.ts` (461 lines) is a small strategy language whose terms hold transformations directly:

```ts
type Term = StepTerm | SeqTerm | AttemptTerm;                    // :44-66
step(t, { relation?, observe?, obligations?, params?, external?, outputId? }): StepTerm   // :81-92
seq(...terms): SeqTerm                                           // :95-97
attemptStep(stepTerm): AttemptTerm                               // :99-103, a step only
spanning(seqTerm, ...checks): SeqTerm                            // :105-107, checks on the chain's input and result
run(term, input, ctx): Promise<Outcome>;  runSync(term, input, ctx): Outcome        // :447-461
interface RunContext { origin?, manager?, store?, mode?: 'stepwise' | 'fused', owed?, params?, inputs? }  // :109-120
```

A step's relation defaults to `relationOf(t.relation, outputIR)`, and its obligations default to the transformation's own `ensures`, each turned into a `Check<Application>` by `fromEnsures` (`:87`). Nothing else: not the `preserves`, and not the `ensures` an application adds through `TransformationOptions.ensures`.

`runChain` (`:284-444`) works like this:

```text
for each step s of the flattened term (attempt marks a step optional):
  made = make(s)            // runTransformation(t, current, { pending }) — the runner, owed mode (:195-201)
                            // illegal → ineligible (:203); not changed → unchanged
                            // re-reads the needs facts from the manager (:209-211), builds an Application (:213-232)
  if stepwise:
    evidence = checkAll(s.obligations, made.app)     // :237-252; owed if s.external and ctx.owed (:341)
    settle: holds → publish(made) one step (:259-282); fails and optional → skip the step (:357-360);
            otherwise end the chain rejected or undecided
  current = made.after
if fused: checkAll for every made step in order, then publish the last candidate once (:393-436)
spanning checks, if any, on (input, current) (:402-435)
certificate = { origin, result, relation: composeRelation over kept steps, evidence: all(...),
                correspondence (composed when read), steps: [{ id, status, evidence }] }
```

The `Certificate` (`:132-142`) is the value no other part of the system holds: for `mlp` it reads origin `b9c0b911`, relation `within` at the origin on `tix.f32-words` with bound `tix.fixed/binary32`, evidence `unknown` with reason `owed: …` when the lowering is left owed (probe 04).

Three properties of this design matter for phase 2:

- **The mode law has a precondition.** Stepwise skips an optional step whose check fails and goes on; fused has already prepared the later steps on that step's output and rejects the whole run (`:357-363`). So "both modes give the same artifact, pairs and evidence" holds only when every step that runs is accepted (design 13.1, correction 3). Probe 05 makes it concrete: on `bytecode-vm`, `sha-chacha` and `lz-roundtrip` with the planted coalescing bug, `lowerImageStepped` throws `StepRejected` at `rv32.coalesce`; the chain stepwise is *accepted* (coalescing skipped), and fused is rejected.
- **`owed` reaches only steps declared `external`** (`:341`; design 13.1, correction 5). The Tix lowering is `external: 'gpu'` (`src/tensor/chain.ts:21`), so a run without a GPU still runs both meaning gates and leaves only the lowering owed. There is no "owe everything" mode, which `lowerImageStepped({ validate: false })` needs.
- **The chain fakes a v6 record.** `publish` hands `publishAccepted` an object cast to `PreparedTransformation` (`:276-280`), and copies the runner's head-and-generation logic (`:259-275`).

The chain exports its own `Outcome` (`:143-162`), with `artifact` where the runner's has `result`. The two `Outcome` types are exported by different barrels (`strategy/index.ts:8`, `passes/index.ts:4`) and documented as a one-phase duplication (`outcome.ts:19-21`). `RevisionRef` (`chain.ts:123-126`) duplicates `ir/types.ts:8-11` field for field.

### 2.5 The plan interpreter, a second strategy language

The framework has a second, older composition language: *strategy plans* (`src/framework/strategy/ir.ts`, `builders.ts`, `interpreter.ts`). A plan is serializable JSON whose nodes are `apply`, `sequence`, `fork`, `chooseBest`, `repeatUntilStable`, `require` and `attempt`; its leaves name *algorithms* by id and version in an `AlgorithmRegistry`. The workbench lists, edits and runs plans (`src/typed/strategies.ts`, `src/workbench/workbench.ts:657-760`), which is why the design keeps them as data (4.6). The cleanup rewrote the interpreter as a table of handlers, one per kind (`interpreter.ts:152`), with `registerStrategyLeaf` (`:379-393`) as the extension point for leaf kinds outside the framework.

A transformation becomes a plan leaf through the *bridge*, `passAlgorithm(pass, options)` (`src/framework/passes/bridge.ts:36-75`): it runs `runTransformation`, turns `PassError('contractRejected')` into a plan rejection (`ctx.reject('contract-rejected', …)`), and lets any other error through as a fault. `passSequence(id, passes)` (`builders.ts:88-103`) builds a `sequence` with one `attempt` per tolerated pass whose fallback is the identity, tolerating the code `contract-rejected`.

The chain and the plan interpreter do not know each other. The design's 2A row assigns `strategy/builders.ts` and `strategy/interpreter.ts` to 2A, because it wrote `seq` as a plan operator; the spike put `seq` in `chain.ts` instead. Section 4 recommends that phase 2 leave the plan interpreter alone (finding 3).

### 2.6 Typed's backend: four steps, two lowerings, one prototype term — traced

The default lowering used everywhere outside tests is one transformation, `typed.lower-rv32` (`src/typed/backend/compile.ts:543-577`): its `prepare` calls `compileImage`, and its one obligation is the v6 contract `loweringContract` (`rv32.image-agrees`: the emulator on the image against the evaluator). `lowerToImage` (`:590-604`) is a pending application of it, and is what the baselines hash.

Beside it, `src/typed/backend/steps.ts` (1,414 lines) has the backend as four cross-IR steps on a machine IR, `rv32.mach` (`backendSteps`, `:937-1040`):

| Step | From → to | Obligation | Strength |
|---|---|---|---|
| `rv32.select` (`:944`) | `typed.blocks` → mach, virtual registers | v6 contract `rv32.mach-agrees` (machine interpreter vs evaluator, sampled), or J1's `rv32.select-symbolic` | sampled; per block proved or sampled |
| `rv32.coalesce` (`:971`) | mach → mach | `rv32.equations` (translation validation) | proved |
| `rv32.allocate` (`:993`) | mach → physical | `rv32.equations` | proved |
| `rv32.encode` (`:1015`) | physical → `rv32.image` | `rv32.decodes` (every word disassembles) | proved |

Coalescing is `eligible` only when some function's variant chose it (`:978-979`).

The four steps are composed by hand twice. `lowerImageStepped` (`:1200-1290`) applies each with `applyOutcome`, publishes each to the store when given, folds the correspondences, and turns a refusal into `StepRejected` (`:1050-1065`): the step, the check, and the source statements the blamed instruction traces to through the correspondences of the earlier steps (`traceBack`, `:1075-1081`; `rejected`, `:1094-1126`). Coalescing runs whenever a function chose it (`:1252`), and a coalescing failure throws. `validate: false` makes every step pending. `endToEnd: true` adds `rv32.end-to-end`, a transformation that makes nothing and carries `loweringContract` (`:1138-1162`).

`lowerImageValidated` (`:1292-1398`) is one transformation, `rv32.lower-validated`, whose `prepare` runs the four step functions on plain values (`:1326-1338`) and whose ensures are `rv32.equations` over coalescing and allocation, `rv32.decodes`, and the end-to-end contract. Selection has no check of its own: when the static validators pass and the image disagrees, selection is blamed by elimination (`:1284-1290`, `:1388-1395`). Each failing check tags its evidence with `step` and `check` (`failed`, `:1317-1318`) so the rejection names the step.

Neither lowering has a caller in `src/` or `tools/` outside `steps.ts` and the backend barrel (`src/typed/backend/index.ts:91-92`); their callers are tests (`backend-steps`, `select-symbolic`, `backend-chain`, `c1-typed-evidence`, `c0-laws`). They are the research form of the backend, not the production path (finding 9).

Phase 0's prototype term is `backendChain` (`src/typed/backend/chain.ts:82-105`):

```ts
seq(step(select), attemptStep(step(coalesce)), step(allocate), step(encode))   // every relation exact on 'typed.run'
// endToEnd: spanning(…, contractCheck(loweringContract(check), { bind, correspondence: covered }))
```

**The trace.** Probe 04 lowers `first-steps` at r0 (abridged):

```text
lowerToImage: img:first_steps b3a73a91 insns=18 bytes=72 pairs=58
  stepped rv32.select    -> mach:first_steps:selected ebbf7507
      ensures rv32.select: holds/sampled method=contract counts={"unit":"case","holds":80,…}
  stepped rv32.allocate  -> mach:first_steps:physical 2cac7103
      ensures rv32.equations: holds/proved method=exact premises=0
  stepped rv32.encode    -> img:first_steps b3a73a91
      ensures rv32.decodes: holds/proved method=exhaustive premises=0
  validated rv32.lower-validated image same: true
      ensures rv32.equations holds/proved; rv32.decodes holds/proved; typed.lower-rv32 holds/sampled (80 cases)
  chain stepwise: accepted, image same
      certificate relation={"kind":"exact","observe":"typed.run","anchor":"input"}
      evidence holds/sampled parts=[rv32.select:holds/sampled, rv32.allocate:holds/proved, rv32.encode:holds/proved]
      steps rv32.select:accepted rv32.coalesce:ineligible rv32.allocate:accepted rv32.encode:accepted; pairs=58
  chain fused: the same
```

What to notice: all four routes give the same image `b3a73a91` and the same 58 pairs; the chain's certificate is the only record that states the chain's claim (exact on `typed.run`, sampled because selection is sampled); coalescing is ineligible here (no variant chose it), so it does not appear in the stepped list; and the validators' premises are lost on the way into the runner's record (section 2.2). The default term checks selection with `rv32.mach-agrees`, which `lowerImageValidated` does not run; the two run the same checks only for `selection: 'symbolic'` with the end-to-end check, which is the pairing phase 0 measured.

### 2.7 The Tix pipeline and lowering — traced

A Tix program is `{ origin, current }`, two artifacts of the `tensor.tix` IR (`src/tensor/index.ts:35-42`). Three passes are on the framework's runner: `tensor.inline` (exact), `tensor.split-sum` (tolerance) and `tensor.contract` (T11, tolerance), each built by `pass(name, relation, transform)` (`src/tensor/passes.ts:206-218`) with the one obligation `tixMeaning` (`:197-205`). T10's `tensor.split-k` (tolerance) and `tensor.split-max` (exact) are in `src/tensor/split-k.ts:127-151`. The gate reads the origin from `inputs.origin` and the rule from `inputs.toleranceRule` (`fixed` by default, or `running`), and compares with `before` for an exact pass and with the origin for a tolerance pass (`src/tensor/contract.ts:200-207`). Its claim is named `tensor.meaning.tolerance` or `tensor.meaning.tolerance.running` (`:203`): the bound is chosen by the *application's* rule, not by the pass.

`optimizeTix(program, passes)` (`index.ts:71-113`) knows only `inline` and `split-sum`. It builds a plan (`passSequence` with every pass tolerated), registers each pass through the bridge (`tixAlgorithm`, `:116-121`), runs it under the synchronous interpreter, and rebuilds each step's `TixStep { pass, accepted, changed, reason?, evidence? }` from the plan's execution records. `split-k`, `split-max` and `contract` are applied only by tests.

The lowering is `tensor.lower-cuda` (`src/tensor/cuda-contract.ts:397-410`), a cross-IR transformation with params `{ fn, fuse }` (`:109-112`). Its `prepare`, `lowerTix` (`:122-175`), calls `scheduleFunction(f, fuse)` (`src/tensor/strategy.ts:272`), which runs a second plan: decide the fusion, apply `fusePass`, decide the loops, apply `loopsPass` (`schedulePlan`, `:230-240`), each `*Pass` a checked transformation on the schedule IR made by `planPass` (section 2.9). The lowering composes the correspondence from the schedule chain and emits the CUDA source; its v6 contract `tensor.cuda-meaning` runs on the GPU, bit for bit against `before`. `cudaSource` and `lowerTixCuda` (`index.ts:132-141`) are pending applications; `runTixCuda` and `runCudaUnit` (`:167-226`) check the unit and run it, and return a `CudaRun` whose `lowering` field is `{ status: 'accepted', check, relation: 'exact' | 'tolerance' }` or `{ status: 'pending', … }` (`:153-161`). T10's split strategy is a separate entry point, `lowerSplitCuda` (`src/tensor/split-lowering.ts:18-29`), which calls `scheduleSplitFunction` and wraps the emitted source as a supplied unit, so its correspondence is the manifest's, not the schedule chain's.

**The trace.** Probe 04 on `mlp`:

```text
origin tix b9c0b911 functions=mlp
  optimizeTix inline    accepted=true changed=true evidence=tensor.inline holds/sampled
  optimizeTix split-sum accepted=true changed=true evidence=tensor.split-sum holds/sampled
  current 884a4a42
  schedule mlp: initial kernels=2 -> k0:rows   (plan nodes decide-fuse, fuse, decide-loops, loops: succeeded)
  lowerTixCuda mlp: tix-cuda/mlp ee9c71d3 kernels=k0 pending="the unit only; …" relation=exact
  chain (lowering owed): undecided; relation={"kind":"within","observe":"tix.f32-words","anchor":"origin",
        "bound":"tix.fixed/binary32"}; evidence unknown/declared reason=owed: no GPU in this probe
  runSync(inline ; split-sum) = optimizeTix: true
```

What to notice: `optimizeTix` is a plan, not a chain, and its result carries no certificate; the program `{ origin, current }` that leaves it carries no record of how `current` was reached, so `runTixCuda` cannot state the end-to-end claim even in principle (finding 13); and the spike's chain gives `optimizeTix`'s revision on this program (and on every corpus program, `tests/tensor/chain.test.mjs:25-46`).

### 2.8 Typed's pipelines: four loops and one unused plan form — traced

A Typed *pipeline* is a named list of passes (`PIPELINES`, `src/typed/passes.ts:1231`; `O2` has 16 entries). Typed passes are same-IR transformations built by `typedPass` (`:216-240`) with **no `ensures` of their own** and with `preserves` declared per pass (`:235`). The meaning check, `typed.optimization`, is added per application as `options.ensures: [optimizationContract(...)]` (`:279-302`), checked against `inputs.origin`. Four loops apply a pipeline:

| Loop | Where | What it does per pass | A refusal |
|---|---|---|---|
| `Program.pipeline` | `src/typed/program.ts:396-441` | `applyWithOutcome` (`:290-356`): the contract, `inputs.origin`, and on a change pushes a revision into `this.revisions` (`:324-334`) | rejected or undecided: recorded, continue; ineligible or a false preservation claim: thrown |
| `runPipeline` | `src/typed/project.ts:105-169` | `applyOutcome` with the contract, over artifacts; returns `PipelineStep`s | the same |
| `runPasses` | `src/typed/sccp.ts:242-262` | a host's `applyWithOutcome`, with the SSA passes (`sccp`) resolvable | the same |
| the workbench's | `src/workbench/programs.ts:694-748` | `Program.pipeline` when every step is checked; else its own loop with `check: false` or steps switched off | the same |

Each of the four has its own copy of `lyingAboutPreservation`, the test "the failing evidence part claims `preserves:`" (`program.ts:409`, `project.ts:136`, `sccp.ts:250`, `programs.ts:724`): `Outcome` does not say what refused (report 18, section 10). `Program.applyWithOutcome` still digs the meaning check's count out of the contract's execution record (`program.ts:335-340`).

`src/typed/strategy.ts` (61 lines) builds the same pipeline as a plan, `pipelinePlan` and `pipelineRegistry`, through the bridge. Its only callers are tests (`tests/typed/passes.test.mjs:104-118`); the workbench has its own `pipelinePlan` (`workbench.ts:657-658`) built from `typed/strategies.ts`.

**The trace.** Probe 04 runs `Program.pipeline('O2')` on `first-steps`: 16 steps, of which `fold`, `constprop`, `simplify` and `dce` change the program (each checked on 80 cases, `check=80/80`), and four revisions are recorded; the census the baselines take from them is `fold:1 constprop:1 simplify:1 dce:1`.

Probe 02 then puts the same passes on the chain, `runSync(step(pass), cur, { manager, origin })`, with the preserved analyses computed first:

```text
fold      preserves [typed.cfg, typed.dominators, typed.loops, typed.liveness, typed.reaching]
  runner accepted  typed.optimization:holds/sampled  preserves:typed.cfg:holds/proved  … preserves:typed.reaching:holds/sampled
  chain  accepted  typed.fold:holds/declared
```

The chain makes the same artifact and checks nothing: Typed passes have no `ensures` for `step()` to take, and the chain never runs `preserves`. This is the central blocking finding for 2D (finding 5).

### 2.9 `planPass` and the choices it serves

A *decision* is a choice an untrusted function makes, passed to a transformation as its parameter: the transformation's `eligible` validates the plan, `prepare` applies it, and an `ensures` check, `conforms`, confirms the candidate realizes it. This is translation validation's division of labour: the chooser need not be trusted. `planPass<P>` (`src/tensor/schedule.ts:365-392`, 28 lines) builds such a transformation on the schedule IR, with id `tensor.schedule.<name>`, relation `exact`, fixed `writes`, and one ensures `tensor.schedule.conforms`. It has **three** users, not the design's two: `fusePass` (`:450-467`), `loopsPass` (`:644-686`) and T10's `warpPass` (`:720-747`). The choosers are plan-interpreter `analysis` algorithms in `tensor/strategy.ts` made by a local helper itself named `decision` (`strategy.ts:186-192`).

Typed's `variants.ts` choice (`chooseVariant`, `src/typed/backend/variants.ts:32-76`) is a different shape: inside `compileFunction` (`compile.ts:341-369`), during the cross-IR selection, it compiles each function under up to three option variants and keeps the cheapest by a static estimate. There is no same-IR plan to validate, and any variant is correct because the lowering's own checks run on whatever is chosen (finding 20).

### 2.10 What the baselines see

`ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs` records, per corpus project and pipeline (`r0`, `O2`, `speed`), the SHA-256 of `lowerToImage(p.artifact()).image`, its byte size, RV32 instruction counts at two seeds, and the census `{ pass: edit records }` from `p.revisions` after `p.pipeline(pipe)` (`:33-49`); per Tix program and function, the hash of `cudaSource` fused and unfused, and the revisions of `optimizeTix` with `['inline']` and `['inline', 'split-sum']` (`:51-61`). It records no evidence. So each lane's exposure is fixed by which of these entry points it rebuilds:

| Entry point | Baseline | Lane |
|---|---|---|
| `Program.pipeline` | census, image hash, instructions (through the final artifact) | **2D** |
| `lowerToImage` (`typed.lower-rv32`) | image hash, bytes | none (2B does not touch it) |
| `optimizeTix` | its two revisions | **2C-2** |
| `cudaSource` → `tensor.lower-cuda` → `scheduleFunction` → `fusePass`, `loopsPass` | CUDA source hashes | **2C-1** (the lowering's params), **2E** (the three passes) |

## 3. What 2A already has, item by item

| 2A item (design 7.2) | Exists at `p2-base` | Missing | Premise |
|---|---|---|---|
| `Relation` with `observe`, `anchor`, `bound` | `relation.ts:17-31` | nothing in the type | holds; done |
| `composeRelation` | `relation.ts:37-43`; laws pass (`c0-laws:125-146`) | — | done |
| `origin` a field of the application | `Application.origin` (`application.ts:94`), filled from `inputs.origin` (`transformation.ts:490`); `RunContext.origin` (`chain.ts:111`) | `TransformationOptions.origin`; `EnsuresContext.origin`; the default ports' `origin` | half done |
| string spellings accepted and normalized | `relationOf` (`relation.ts:49-55`), used by the runner (`:491`) and `step` (`chain.ts:86`) | `transformation()` refuses a `Relation` object (`:205-206`); the bound of a normalized tolerance is a placeholder | half done |
| `seq` with `stepwise` and `fused` | `chain.ts:95-97`, `:284-444` | built beside the runner: no `preserves`, no per-application obligations, fixed tolerance, no "owe all", fused 1.20× | built as a prototype; the premise "add seq" no longer holds, "put seq on the runner" does |
| `Certificate` | `chain.ts:132-142` | one `Outcome` type; the step's correspondence list; a composition of two certificates | mostly done |
| the correspondence in the check's context | `Application.correspondence` (`application.ts:99`) for `Check<Application>` | `EnsuresContext` (`transformation.ts:104-110`) has neither `correspondence` nor `facts` | half done |

The gaps phase 1's cells reported, verified one by one:

| Gap (report 18, section 10) | Verified | Phase 2? |
|---|---|---|
| `fromCheckResult` drops premises | yes: `application.ts:134`; probe 04 shows `premises=0` for `rv32.equations` | **2A** (one function, in its file) |
| `EnsuresContext` has no `facts`, so `selectedWith` stays | yes: `transformation.ts:104-110`; the `WeakMap` at `steps.ts:761-768`, set at `:954`, read at `:965` | **2A** adds the field, **2B** deletes the map |
| the differential needs `stopAt` and an exported `tally` | yes: `tally` is private (`differential.ts:287`), no early stop | **no**: `differential.ts` is phase 3's (3B); `compareOn` (`mutate.ts:592`) is its only client |
| fused costs 1.25×; the fix is lazy correspondence and stages as values | yes: probe 01 at `p2-base`, CPU, 50 projects: fused/validated **1.271 by sum, 1.201 geometric mean, 41 of 50 projects over 5%**; the cause is that `make` runs `prepareCross` (`define-pass.ts:238-276`), which creates and hashes each stage's artifact and completes its correspondence | **2A**, with a measured gate |
| stepwise failed per project in cells B and C | yes, here too: stepwise/stepped 0.945 by sum, 0.994 geometric mean, but **19 of 50 projects over 5%** (mostly projects under 100 ms, where three rounds are noise; not verified as a cause) | a gate decision for the coordinator (finding 8) |
| `Outcome` does not say what refused | yes: four copies of `lyingAboutPreservation` (section 2.8) | **2A** adds the field, **2D** deletes the copies |

## 4. Lane 2A: the chain on the runner

### 4.1 Current state and target

The chain exists and is tested; what it lacks is that it is a second runner. `make` calls the runner in owed mode and then re-implements, in `checkAll`, `settle` and `publish`, the parts of the lifecycle the owed mode skipped: ensures (only the transformation's own), no preserves, publication with a faked record. Every adoption lane then inherits the gaps.

The target is one runner whose lifecycle is split at the two points where the modes differ, so that a chain is a loop over those phases and nothing else:

```mermaid
sequenceDiagram
  participant C as run(term)
  participant P as prepareSteps (runner, phase 1)
  participant D as dischargeSteps (runner, phase 2)
  participant U as publish (runner, phase 3)
  Note over C: stepwise
  loop each step
    C->>P: t, current, ctx
    P-->>C: Prepared { candidate, correspondence (lazy), facts, app } | ineligible | unchanged
    C->>D: Prepared
    D-->>C: evidence over ensures + extra obligations + preserves
    C->>U: Prepared (held records committed)
  end
  Note over C: fused
  loop each step
    C->>P: t, current, ctx
  end
  loop each prepared step
    C->>D: Prepared
  end
  C->>U: last Prepared, with every step's held records
```

### 4.2 Design (proposal)

**(a) Expose the runner's phases.** `runApplication` (`transformation.ts:303-654`) is already ordered as prepare, discharge, publish. Split it into three generators that share one `Prepared` record, and keep `runApplication` as their composition so every existing caller is unchanged:

```ts
// passes/transformation.ts (proposal; names provisional)
interface Prepared<S, Out> {
  readonly t: AnyTransformation; readonly before: Artifact<S>;
  readonly candidate: Artifact<Out>;                  // a getter in fused mode, see (f)
  readonly correspondence: EntityCorrespondence;      // a getter, completed on first read
  readonly app: Application<S, Out>; readonly made: …; readonly head?: Artifact; readonly generation?: number;
}
function* prepareSteps(t, before, options): Steps<Prepared | Outcome /* ineligible, unchanged */>;
function* dischargeSteps(p, options): Steps<{ evidence: Evidence; obligations: ObligationEvidence[]; refused?: … }>;
function publishPrepared(p, options, held: readonly Held[]): void;     // today's publishAccepted call
function* runApplication(t, before, options) {                          // unchanged behaviour
  const p = yield* prepareSteps(t, before, options); if (!isPrepared(p)) return p;
  try { const d = yield* dischargeSteps(p, options); if (d.refused) return refusedOutcome(p, d);
        publishPrepared(p, options, [p.app.publication]); return accepted(p, d); }
  finally { /* today's rollback and invalidation, :629-640 */ }
}
```

`dischargeSteps` runs exactly today's ensures loop and preservation loop (`:539-616`), plus the obligations the caller adds. The `finally` cleanup is the one subtle part: a synchronous driver abandons a run with `return()`, so rollback must stay in a `finally` (phase 1 guide 4.2; report 18, section 2.4). In fused mode the chain owns the cleanup of all prepared steps.

**(b) Rebuild `runChain` on the phases.** `make` becomes `prepareSteps`, `checkAll` becomes `dischargeSteps`, `publish` becomes `publishPrepared`. This deletes the second facts read (`chain.ts:209-211`), the copied head logic and the fake `PreparedTransformation` (`:259-282`), and gives both modes the preservation claims and the per-application obligations. Each `StepReport` carries the application's `Outcome` (so `result.obligations` is today's record, which `tests/typed/backend-steps.test.mjs:101-110` reads) and its correspondence.

**(c) One `Outcome`.** The chain's outcome becomes the runner's plus `certificate`:

```ts
type ChainOutcome<In, Out> = Outcome<In, Out> & { readonly certificate: Certificate };
// accepted/unchanged: result.artifact is the chain's result; rejected/undecided: candidate, error
```

`Status` becomes `Outcome<any>['status']`, and the chain's `RevisionRef` is deleted in favour of `ir/types.ts:8`. Callers that read `o.artifact` (`c0-laws.test.mjs`, `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs`) read `o.result.artifact`, or a getter is kept for one phase; the decision is 2A-2.

**(d) Steps that say what they tolerate, and per-run obligations.**

```ts
attempt(s: StepTerm, options?: { tolerate?: readonly ('ineligible' | 'rejected' | 'undecided')[];
                                 refusedBy?: readonly ('ensures' | 'preserves')[] }): AttemptTerm;
step(t, { …, also?: readonly Ensures[] })            // obligations after the transformation's own, as options.ensures
RunContext { …, pending?: { reason: string } }        // owe every step's obligations (lowerImageStepped validate:false)
Outcome.refused?: { phase: 'requires' | 'ensures' | 'preserves'; id: string }   // which obligation refused
```

Today's `attemptStep` tolerates `ineligible` (`chain.ts:375`) and, stepwise only, `rejected` (`:357`), and never `undecided`. Each adoption needs a different set (finding 4): Typed's loops tolerate `rejected` and `undecided` from the meaning contract but throw on `ineligible` and on a false preservation claim; `optimizeTix`'s plan tolerates `contract-rejected`, which covers `undecided` too; the backend's coalescing tolerates only `ineligible`. The default should be the one that keeps the mode law: `tolerate: ['ineligible']`. Then a tolerated rejection can only occur when the caller asked for it, and the law's precondition is the caller's statement. The name: keep `attemptStep` for one phase, or rename it to `attempt` and the plan builder's `attempt` stays as is in its own barrel (they are already in different modules; the barrel `strategy/index.ts` exports both, which is the clash that made the spike rename it). Decision 2A-3.

**(e) Relations, origin and the check's context.**

```ts
// transformation(): relation accepts both spellings; the frozen transformation keeps both forms
spec.relation: Relation | 'exact' | 'tolerance'
t.relation: 'exact' | 'tolerance'     // the spelling: EnsuresContext.relation, TransformationResult.relation, tests
t.claimed: Relation                   // normalized: relationOf(spelling, outputIR) or the object given
// TransformationOptions gains origin; Application.origin = options.origin ?? inputs.origin ?? before
// the default ports put origin beside input, so Typed's v6 port `origin` binds without the bag
// EnsuresContext gains: origin, facts, correspondence (a getter), claimed
```

`isTransformation` (`:240-243`) tests `typeof relation === 'string'`, so keeping the spelling in `relation` keeps it working; the Tix gate (`tensor/contract.ts:10-16`) re-exports the string type under the name `Relation`, so the string type keeps that name in this phase (finding 22).

**(f) Fused mode without the representation cost.** Probe 01 and phase 0's profile agree: fused is slower because every intermediate stage becomes an artifact (validated, frozen, hashed) with a completed correspondence, while `lowerImageValidated` keeps stages as values. Two changes, both in 2A's files: complete a step's correspondence when first read (a getter on `Prepared` and `Application`); and in fused mode make an intermediate stage's artifact on first read of `app.candidate` or of its revision (a check that reads only `candidate.value`, as `rv32.equations` and `rv32.decodes` do, never triggers it). A v6 contract on an intermediate stage reads the artifact and pays as today. **Gate:** probe 01's fused/validated pairing at or under 1.05 by geometric mean; the coordinator decides whether a per-project gate applies (finding 8). Profile chess-search's end-to-end check first: phase 0 found 3.75 s for it inside the chain against 2.5 s for all of `lowerImageValidated`, unattributed.

**(g) Two small additions with two clients each.**

```ts
composeCertificate(a: Certificate, b: Certificate): Certificate | undefined   // b.origin must be a.result
//   relation = composeRelation(a.relation, b.relation); evidence = all('chain', a.evidence, b.evidence);
//   correspondence = compose (lazy); steps = [...a.steps, ...b.steps]
Certificate.chain: readonly EntityCorrespondence[]      // the kept steps' correspondences, in order (lazy)
```

`composeCertificate` serves 2C-2 (the optimization certificate of a `TixProgram` followed by the lowering in `runCudaUnit`) and 2B/2D (a pipeline's certificate followed by the backend's). Its law, `composeCertificate(run(a).certificate, run(b).certificate) ≡ run(seq(a, b)).certificate` on relation, evidence core and pairs, is `seq`'s associativity stated on certificates. `Certificate.chain` serves 2B's `StepRejected` traces (`traceBack` needs the list, not the composition) and the spanning check's `Application.chain`, which today is built separately (`chain.ts:424`).

**(h) Evidence that keeps its premises.** Let an `ensures` function answer `Evidence` as well as `CheckResult`: `functionSteps` detects an `Evidence` (it has `verdict`, `strength` and `premises`), uses it as the obligation's `check`, and records `e.detail ?? e` as the legacy `evidence`, which is exactly what `toCheckResult` produces today. Typed's validators then return `equationsEvidence(...)` directly (2B's file) and the premises reach the certificate. The alternative, a field on `CheckResult`, changes property fact ids, because a fact's id fingerprints its `CheckResult` (phase 1 guide 4.6).

### 4.3 What 2A deletes, and leaves

Deleted from the framework: the chain's `make`, `checkAll`, `publish` and its faked record; the chain's `Outcome`, `Status` and `RevisionRef` types; `functionCheck`, `differentialCheck` and `fromEnsures` (`application.ts:182-216`, `:360-362`): the chain is the only user of `fromEnsures` and, through it, of `functionCheck`, and `differentialCheck` has no user (grep: no domain, tool or test imports any of the three). Left alone: the plan interpreter, `builders.ts`, the bridge (5B's), `differential.ts` (3B's), `analysis-manager.ts` (3B's and S2's), and the unreachable fatal-over-rejection branch of the interpreter's `group` (`interpreter.ts:670-710`; report 19 left it "for phase 2's runner work", but it is the plan interpreter's, and nothing in phase 2 changes it).

### 4.4 Files

Owned: `src/framework/strategy/chain.ts`, `src/framework/passes/transformation.ts`, `src/framework/passes/define-pass.ts` (`prepareCross`, `prepareNative`, `publishAccepted` only), `src/framework/passes/outcome.ts`, `src/framework/check/application.ts`, `src/framework/relation.ts`, `src/framework/strategy/index.ts`. Tests: `tests/framework/c0-laws.test.mjs` (adapt names only), a new `tests/framework/c2-chain.test.mjs`, and the call shapes in `tests/typed/backend-chain.test.mjs` and `tests/tensor/chain.test.mjs` if (c) renames `artifact`. Not owned: `strategy/builders.ts`, `strategy/interpreter.ts` (finding 3), `ir/correspondence.ts` (2B's additions), `passes/index.ts` (2E adds one line), anything in `src/typed` or `src/tensor` beyond the two prototype chain modules' import lines.

### 4.5 Tests

Existing tests that pin the behaviour 2A must keep: `tests/framework/c1-evidence.test.mjs` (the five statuses, `orThrow`'s exact error, obligation evidence), `one-runner.test.mjs`, `cross-transformation.test.mjs` (the exact result shape), `transformation-drivers.test.mjs`, `native-pass-sync.test.mjs`, `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs`, and the nine law tests of `c0-laws.test.mjs`.

**No `todo` law test in `c0-laws.test.mjs` is left for phase 2 to flip.** At `p2-base` it has eleven tests: ten pass, including both chain tests, and the one `todo` is the round's surface target (`exportedNames() <= 269`, `:249-255`), which phase 2 cannot reach (section 11). The coordinator's new `todo` tests for 2A should state:

1. A step runs its transformation's `preserves` claims in both modes; a false claim refuses with `refused.phase === 'preserves'`.
2. `step(t, { also: [contract] })` runs the added obligation; the Typed meaning contract runs through the chain (probe 02 inverted).
3. `attempt(coalesce)` with the default tolerance rejects the planted coalescing bug in both modes (probe 05 inverted); the mode law holds on it.
4. `RunContext.pending` owes every step's obligations and publishes nothing.
5. `transformation({ relation: within('tix.f32-words', 'b') })` is accepted, keeps `relation === 'tolerance'`, and its application's `Application.relation` is the object.
6. `TransformationOptions.origin` reaches `EnsuresContext.origin` and the default port `origin`, with `inputs` empty.
7. An `ensures` returning `Evidence` with premises keeps them in `ObligationEvidence.check` and in the certificate.
8. `composeCertificate` against `seq` on relation, evidence core and pairs.
9. One `Outcome`: the chain's accepted outcome has `result.obligations` equal, field by field, to the application's.

### 4.6 Baseline exposure

None directly: no baselined entry point goes through the chain at `p2-base`. Split (a) changes `runApplication`, which every pass application in every baseline goes through, so 2A carries the full risk of a runner refactor and must run the baselines after the split and again after (f).

### 4.7 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 2A-1 | Where the chain lives | (i) `strategy/chain.ts` on the runner's phases; (ii) `seq` as plan nodes in the interpreter (the design's file list) | (i): plans are JSON for the workbench and hold algorithm ids, the chain holds transformations and checks; unifying them is 5B's question |
| 2A-2 | The chain's `artifact` field | rename call sites to `result.artifact`; keep a getter one phase | rename: two test files and two prototype modules |
| 2A-3 | `attempt`'s name and default tolerance | `attemptStep` or `attempt`; default `['ineligible']` or today's `['ineligible', 'rejected']` | keep `attemptStep`; default `['ineligible']` |
| 2A-4 | Fused intermediate artifacts | lazy getter; or the stages as plain values in a separate check context | lazy getter: no check changes its signature |
| 2A-5 | The cost gate | geometric mean ≤ 1.05; or per project | the coordinator's; per project needs more rounds than three to be meaningful below 100 ms |

## 5. Lane 2B: Typed's backend on `seq`

### 5.1 Current state and target

Section 2.6: two hand-written compositions (about 200 lines with their helpers) and a prototype term beside them in `typed/backend/chain.ts`. The target: one term, `backendTerm(options)`, and the two lowerings as thin wrappers that keep their signatures and their errors:

```ts
// typed/backend/steps.ts (proposal)
function backendTerm(o: { options?, check?, fns?, selection?: 'sampled' | 'symbolic' | 'elimination', endToEnd? }): SeqTerm {
  const s = backendSteps(o.check, { ...stepFunctions, ...o.fns }, o.selection);
  const rel = exact(TYPED_RUN, 'input');
  const term = seq(step(s.select, { relation: rel, ...(o.selection === 'elimination' ? { obligations: [] } : {}) }),
                   attemptStep(step(s.coalesce, { relation: rel })),       // 2A's default: tolerates ineligible only
                   step(s.allocate, { relation: rel }), step(s.encode, { relation: rel }));
  return o.endToEnd ? spanning(term, endToEndCheck(o.check)) : term;
}
async function lowerImageStepped(blocks, options, opts) {
  const o = await run(backendTerm({ options, …opts }), blocks,
                      { manager: opts.manager, store: opts.store, params: { options }, mode: 'stepwise',
                        ...(opts.validate === false ? { pending: { reason: … } } : {}) });
  if (o.status === 'accepted') return stepped(o);        // image, lazy correspondence, steps, chain
  throw stepRejected(o, blocks, opts);                   // the refused step, its evidence's problems, traceBack over certificate.chain
}
async function lowerImageValidated(blocks, options, opts) {
  const o = await run(backendTerm({ options, selection: opts.selection ?? 'elimination', endToEnd: opts.endToEnd !== false, … }),
                      blocks, { …, mode: 'fused' });
  if (o.status === 'accepted') return { image, correspondence, result };
  // the static validators held and the spanning check failed: selection, by elimination
  throw stepRejected(o, blocks, opts, { blame: firstRefused(o) ?? 'rv32.select' });
}
```

`StepRejected` is built from the certificate: the refused step's id; the check from the step's refusing obligation (`refused.id`); the problems from that obligation's evidence (`detail.problems`, which `fromCheckResult` keeps as `detail`); the traces through `certificate.chain` up to the refused step. A sampled selection rejection still re-runs `locateRejectedSelection` (`steps.ts:1164-1184`) to locate the case, as today.

With 2A's context fields, `rv32.select-symbolic` reads `facts` from its context, and `selectedWith` and `factsFor` (`:761-768`) are deleted. With 2A (h), the validators return their `Evidence` and their premises reach the certificate. `typed/backend/chain.ts` is merged into `steps.ts` (`backendChain` becomes `backendTerm`), or kept as the term's module if the lane splits `steps.ts` by step, which design 12.3 expects to "fall out of 2B".

`traceBack` (`steps.ts:1075-1081`) and `correspondencePairs` (`:1400-1414`) are domain-independent and move to `src/framework/ir/correspondence.ts`, re-exported from the backend barrel so callers do not change. This adds two framework names (section 11).

### 5.2 Files

Owned: `src/typed/backend/steps.ts`, `src/typed/backend/chain.ts`, `src/typed/backend/index.ts`; `src/framework/ir/correspondence.ts` (two additions only). Not needed, although the design lists them: `compile.ts` and `run.ts`. Neither lowering is defined there; `loweringContract` and `imageLowering` are used, not changed (finding 10).

### 5.3 Tests

Pinning tests that must pass with only call shapes changed: `tests/typed/backend-steps.test.mjs` (every corpus project at r0 and a sample after O2 against `compileImage`; stores; plants named by step and traced; `validate: false`; `lowerImageValidated` plants by step), `select-symbolic.test.mjs`, `backend-chain.test.mjs`, `c1-typed-evidence.test.mjs:220-240`, and the Typed law test in `c0-laws.test.mjs:171-207`. Two of `backend-chain.test.mjs`'s comparisons (stepwise against `lowerImageStepped`, fused against `lowerImageValidated`) become comparisons of a thing with itself once the lowerings are the term; the lane should keep them against `lowerToImage`'s image and pairs instead. New `todo` tests: the coalescing plant rejected in both modes (it is skipped today, `backend-chain.test.mjs:161`, "regalloc-lab does not coalesce"); `StepRejected` from both modes names the same step and traces to the same statements; the certificate of `lowerImageValidated` after J1 lists the range-fact premises.

### 5.4 Baseline exposure

None: `lowerToImage` is `typed.lower-rv32`, which 2B does not touch, and the four step functions are the backend's own (`stepFunctions`, `:116`). The lane still runs the baselines.

## 6. Lane 2C: the Tix chain, in two parts

The design's 2C has five items, and three of them do not need 2A at all. Splitting them lets those three run in wave 1.

### 6.1 2C-1 (wave 1): the lowering's parameter and the fusion policy

**The split lowering as a parameter.** `CudaLoweringParams` gains `split?: boolean` (`cuda-contract.ts:109-112`); `lowerTix` calls `scheduleSplitFunction` when it is set (`strategy.ts:276`, which exists); `lowerSplitCuda` (`split-lowering.ts:18-29`) becomes a call of `lowerTixCuda(program, fn, { fuse, split: true })`, and the unit's correspondence comes from the composed schedule chain, not the manifest (design 7.5, T10 row). `LoweringOptions` in `index.ts:123-126` gains the field (two lines; this is the only `index.ts` edit of 2C-1). The contract's ports include `fuse` (`:405-408`); a `split` port or not is a decision (2C-1a): adding it changes the contract's inputs, and its version should then change.

**The fused-sum staging refusal into `fusion.ts`.** `emitGroup` filters fused sums out of the staged terms (`cuda-source.ts:533-536`, whose comment says the refusal belongs in `fusion.ts`). `fusionPlan`'s term staging (`fusion.ts:318-337`) already records refusals with a reason (`termRefusals`); the move is one more `refuse(...)` before `terms.push`, for `r.fused`, with the reason the comment states (a fused sum's terms are exact products, not binary32 values), and the filter in `emitGroup` goes.

**`split-k` on a fused sum.** `split-k` after `contract` splits every fused sum and drops its mark (pinned as "today's behaviour" at `tests/tensor/split-k.test.mjs:200-226`, decision 4A-1 of phase 1). The choice is 2C's: leave fused sums alone (use the shared `exprSig`, delete `splitSig`, `split-k.ts:39-50`), or split them and keep the mark on the inner sum. Leaving them alone is the smaller change and keeps `contract`'s one-rounding-per-term claim; it changes the pinned test's expectations, which is a semantic change the brief must name (decision 2C-1b).

Files: `src/tensor/cuda-contract.ts`, `split-lowering.ts`, `split-k.ts`, `fusion.ts`, `cuda-source.ts`; `index.ts` (`LoweringOptions`, `lowerTixCuda` only). Tests: `tests/tensor/lowering.test.mjs`, `fusion.test.mjs`, `split-k.test.mjs`, `split-width.test.mjs`, the GPU files `split-k-gpu`, `fma-gpu`, `fusion-gpu` (the coordinator runs them). Baseline exposure: **CUDA source hashes** — the staging move changes no source on the corpus if the plan's `terms` then lack exactly the entries `emitGroup` filtered, and the corpus has no fused sum before `contract`, which no baseline runs; `split` absent leaves `cudaSource` unchanged. Run the baselines after each of the three items.

### 6.2 2C-2 (wave 2): `optimizeTix` on the chain, a certificate on `CudaRun`

```ts
// tensor/index.ts (proposal)
interface TixProgram { origin; current; certificate?: Certificate }    // how current was reached from origin
function tixTerm(passes: string[], { rule = 'fixed' } = {}): SeqTerm {
  return seq(...passes.map(p => attemptStep(stepOf(p, rule), { tolerate: ['rejected', 'undecided'] })));
}
function optimizeTix(program, passes) {                                // still synchronous
  const o = runSync(tixTerm(passes), program.current, { origin: program.origin });
  const certificate = program.certificate ? composeCertificate(program.certificate, o.certificate) : o.certificate;
  return { program: { origin, current: o.result.artifact, certificate }, steps: stepsOf(o), certificate };
}
// runCudaUnit: run(seq(lowerStep), program.current, { origin, params: { fn, fuse } }) for the check, then
// CudaRun.certificate = composeCertificate(program.certificate, lowering certificate); CudaRun.lowering kept
```

`stepsOf` rebuilds `TixStep` from the step reports: `accepted` for `accepted` or `unchanged`, `changed` for `accepted`, the reason from the refusing check's first counterexample as today (`index.ts:103-108`). The chain's equality with `optimizeTix` on every corpus program, in both modes and drivers, is already a passing test (`tests/tensor/chain.test.mjs:25-46`).

**Relations with their bound.** `inline` and `split-max` are `exact(TIX_OBSERVATION, 'input')`; `split-sum`, `split-k` and `contract` are `within(TIX_OBSERVATION, bound)`. The bound is chosen by the application's tolerance rule (section 2.7), so a pass cannot declare it statically (finding 12). The proposal: `tixTerm` builds its steps for one rule, naming `tix.fixed/binary32` or `tix.running/binary32`, and passes `inputs.toleranceRule` accordingly; a pass declared on its own keeps the spelling `'tolerance'`, normalized with the placeholder bound. `tensor/chain.ts`'s three constants move into `passes.ts` or `index.ts`.

**Origin as a field.** `tixMeaning` reads `ctx.origin` (2A (e)) with `inputs.origin` as fallback for one phase, so the bridge's `contractInputs` (`index.ts:120`) keeps working for `tixAlgorithm`, which a test pins as public API (`tests/tensor/r3-tix-in-plans.test.mjs:27-33`).

Files: `src/tensor/index.ts`, `passes.ts`, `chain.ts`. Tests: `tests/tensor/passes.test.mjs`, `tolerance.test.mjs` (`:140-162` pins the running rule's `undecided` application; `optimizeTix` runs the fixed rule and never meets one, but its plan tolerates it today, so the chain's attempt must too), `corpus.test.mjs`, `chain.test.mjs`, `evidence.test.mjs`, `tests/framework/one-runner.test.mjs:270-330` (`optimizeTix` under the synchronous driver; the thrown `Unknown pass`), `r3-defects.test.mjs:111`, and `run-checked-gpu.test.mjs:25-41`, which deep-equals `CudaRun.lowering`, so the certificate is a new field beside it. New `todo` tests: `optimizeTix(...).certificate` names the origin and `within` at the origin; `optimizeTix` applied twice composes certificates; `runTixCuda`'s `certificate` on the GPU file. Baseline exposure: **`optimizeTix`'s two revisions**.

## 7. Lane 2D: Typed's pipelines on `seq`

### 7.1 Current state and target

Four loops (section 2.8), each 20 to 50 lines, each with its own refusal test, each producing a different step record. The target: one function that builds the term, one that runs it on an artifact, and each of the four as a caller:

```ts
// typed/project.ts (proposal)
function pipelineTerm(names: readonly string[], o: { contract?: TransformationDefinition; resolve: (n) => TypedPass }): SeqTerm {
  return seq(...names.map(n => attemptStep(
    step(o.resolve(n), { also: o.contract ? [o.contract] : [] }),
    { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })));   // ineligible and preserves: thrown, as today
}
// runPipeline:     run(pipelineTerm(names, { contract, resolve: n => PASSES[n] }), start ?? origin, { manager, origin, onStep })
// Program.pipeline: the same on this.head, with onStep pushing this.revisions exactly as applyWithOutcome does
// runPasses:       program.pipeline(list, { resolve: passNamed })      // its own loop goes
// workbench:       s.pipeline(names, { check: checkEach, enabled })    // its own loop goes
```

This needs from 2A: preservation in the chain (finding 5), per-run obligations (`also`, finding 6), tolerance by status and by refusing phase (finding 4), and a per-step hook or report from which `Program` records its revisions in order, with each pass's `ms`, `report.edits`, `report.fns`, `correspondence`, `derivation` and `assumptions` (`program.ts:324-334`). `onStep(report)` in `RunContext` is the smallest form; the alternative is to replay `certificate.steps` after the run, which loses per-step timing. The four `lyingAboutPreservation` copies go (with `Outcome.refused`), and `program.ts:335-340` reads the meaning check's count from the step's evidence (`counts`) instead of the contract's execution record.

`typed/strategy.ts` has no caller in `src/`; 2D deletes it and ports or deletes `tests/typed/passes.test.mjs:104-118`, which tests that the plan form gives `runPipeline`'s revisions (decision 2D-1: delete the test with the module, or move it to `typed/strategies.ts`'s tests, which cover the workbench's plan form).

### 7.2 Files

Owned: `src/typed/project.ts`, `program.ts`, `sccp.ts`, `strategy.ts` (deleted), `src/workbench/programs.ts` (the `pipeline` method only, `:694-748`). Tests: `tests/typed/outcome-consumers.test.mjs`, `passes.test.mjs`, `ssa.test.mjs`, `program.test.mjs`, `tests/workbench/outcome-consumers.test.mjs`, and every test that calls `runPipeline` (`audit`, `analyses-by-part`, `meaning-memo`, `parallel`, `regex-nfa`, `project-meta`, `candela`, `f32`). Tools that call `runPipeline` (`candela-o2.mjs`, `audit-preservation.mjs`, `parity.mjs`) keep its signature.

### 7.3 Baseline exposure

The largest of the phase, as the design says: **the census** is read from `p.revisions` after `Program.pipeline`, and the image hashes and instruction counts are of the artifact it ends at. Order matters: a pass whose fact is cached on the input is checked for preservation, and a transferred fact changes what later passes find cached; the chain must call the analysis manager exactly as the loop does. The brief should require the baselines after each loop is moved, in this order: `runPipeline`, then `Program.pipeline`, then `runPasses`, then the workbench's.

### 7.4 Decision points

| # | Question | Recommendation |
|---|---|---|
| 2D-1 | `typed/strategy.ts`'s test | delete with the module; the workbench's plan form is tested in `tests/typed/strategies.test.mjs` |
| 2D-2 | `onStep` or replay | `onStep`, for `ms` |
| 2D-3 | Does `Program` keep a certificate of its timeline | yes, `composeCertificate` per pipeline run; nothing reads it yet, so it may wait |

## 8. Lane 2E: `decision` in the framework

### 8.1 Design (proposal)

`planPass` (`schedule.ts:365-392`) has nothing tensor-specific except its parameters, so it moves with them:

```ts
// src/framework/passes/decision.ts (proposal; a new file, not transformation.ts, see section 9)
export function decision<S, P>(spec: {
  id: string; version?: string; description: string;
  ir: IRType<S>; adapter: IRAdapter<S>; writes: { entities: readonly string[]; relations: readonly string[] };
  eligible(s: S, plan: P): CheckResult;
  prepare(s: S, plan: P): NativeResult<S>;
  conforms(candidate: S, plan: P, before: S): CheckResult;
  conformsId?: string;                                   // default `${id}.conforms`; Tix passes 'tensor.schedule.conforms'
}): Transformation<S, {}, P>;
```

`fusePass`, `loopsPass` and `warpPass` are then `decision({ id: 'tensor.schedule.fuse', ir: ScheduleIR, adapter: scheduleAdapter, writes, … })`, with the same ids, the same ensures id and the same `eligible(ctx)` and `prepare(ctx)` shapes, which tests call directly (`tests/tensor/split-k.test.mjs:191`, `schedule.test.mjs:99-166`, `plans.test.mjs:83-265`). The `relation` stays `exact` and the default `observe` is the schedule IR's id; `decision` returns an ordinary transformation, so it needs nothing from 2A.

Typed's `variants.ts` choice is not a candidate (finding 20): it is made inside a cross-IR lowering, among variants that are all correct, by an estimate the checks never see. A `decision` there would validate nothing a check does not already validate. The design's real later client is T7's measured choice (design 7.4), a round 7 lane.

### 8.2 Files, tests, exposure

Owned: `src/framework/passes/decision.ts` (new), `src/framework/passes/index.ts` (one export line), `src/tensor/schedule.ts`. `tensor/strategy.ts` keeps its local helper named `decision` (`:186`); it does not import the framework's, so there is no clash unless a later lane imports both. Tests: `tests/tensor/schedule.test.mjs`, `plans.test.mjs`, `split-k.test.mjs`, `staged-choice.test.mjs`, `schedule-gpu.test.mjs`; a new framework test of `decision` on a toy IR (eligible refuses, conforms rejects a rogue `prepare`). Baseline exposure: **CUDA source hashes**, through `scheduleFunction`; none if the three passes are byte-identical in behaviour, which their unchanged ids and checks make likely.

## 9. File ownership and waves

| Lane | Wave | Owns (edits) | Creates | Deletes |
|---|---|---|---|---|
| 2A | 1 | `framework/strategy/chain.ts`, `strategy/index.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (prepare/publish helpers), `passes/outcome.ts`, `check/application.ts`, `relation.ts` | `tests/framework/c2-chain.test.mjs` | the chain's copies of the runner, three unused check constructors |
| 2E | 1 | `framework/passes/index.ts` (one line), `tensor/schedule.ts` | `framework/passes/decision.ts`, a framework test | `planPass` |
| 2C-1 | 1 | `tensor/cuda-contract.ts`, `split-lowering.ts`, `split-k.ts`, `fusion.ts`, `cuda-source.ts`; `tensor/index.ts` (`LoweringOptions`, `lowerTixCuda` only) | — | `emitGroup`'s filter, `splitSig` (by 2C-1b) |
| 2B | 2 | `typed/backend/steps.ts`, `typed/backend/chain.ts`, `typed/backend/index.ts`; `framework/ir/correspondence.ts` (two additions) | — | the two hand compositions, `selectedWith` |
| 2C-2 | 2 | `tensor/index.ts` (the rest), `tensor/passes.ts`, `tensor/chain.ts` | — | the plan in `optimizeTix` |
| 2D | 2 | `typed/project.ts`, `typed/program.ts`, `typed/sccp.ts`, `typed/strategy.ts`, `workbench/programs.ts` (`pipeline` only) | — | three loops, `typed/strategy.ts`, four refusal tests |
| cleanup | 3 | `framework/strategy/builders.ts` | — | `passSequence` (its two callers, `typed/strategy.ts` and `optimizeTix`, are gone after 2C-2 and 2D) |

**Where two lanes would collide, and how the waves avoid it:**

- **2A and 2E** would collide in `passes/transformation.ts` if `decision` were written there, as the design's table says. Written in its own file, they share only the barrel `passes/index.ts`, which 2A need not edit (its new names flow through `export *`).
- **2C-1 and 2C-2** share `tensor/index.ts`; 2C-1 changes only `LoweringOptions` and `lowerTixCuda`, and 2C-2 starts from its merge.
- **2C-1 and 2E** are disjoint in source (`schedule.ts` is 2E's, `strategy.ts` is nobody's), and share no test file that either edits: 2E must leave `split-k.test.mjs:191` as it is.
- **2B and 2D** both edit Typed, in disjoint files; neither touches `compile.ts`, `run.ts` or `passes.ts`.
- **2B, 2C-2 and 2D against 2A**: all three call 2A's API (the phases, `attempt`'s tolerance, `also`, `pending`, `onStep`, `refused`, `composeCertificate`, `Certificate.chain`). They start from 2A's merge. A brief for any of them written before 2A merges would name an API that may still change.
- **Tests**: `tests/typed/backend-chain.test.mjs` and `tests/tensor/chain.test.mjs` are edited by 2A (call shapes) and then by 2B and 2C-2; sequential by the waves.

**Cells** (the matrix of 2026-11-28: Opus and Codex Sol or Astra medium for design-bearing work; Pi GLM 5.3 high or DeepSeek Flash xhigh for specified moves; Codex Terra low for small fixes; fewer Fable cells):

| Lane | Size | Cells | Why |
|---|---|---|---|
| 2A | L | Opus; Codex Sol medium | the runner split is copied by every lane after it; two strong cells, chosen by review |
| 2E | S | Codex Terra low | a move with unchanged ids and tests |
| 2C-1 | S–M | Codex Astra medium | one semantic choice (2C-1b) and a contract version |
| 2B | L | Opus | the design's choice; plants, traces and two error paths |
| 2C-2 | M | Codex Sol medium | specified by section 6.2 once 2A exists |
| 2D | M | Codex Astra medium; Pi GLM 5.3 high | the largest baseline exposure; the design's GLM and DeepSeek pairing was for a specified move, and 2D is no longer one (findings 4–6) |
| cleanup | S | coordinator or Terra low | one deletion and the numbers |

## 10. Findings

**Blocking** marks a finding that must be settled in a brief before its lane launches.

1. **Most of 2A exists** (section 3): `Relation`, `composeRelation`, `seq` in two modes, `Certificate`, `Application.origin` and `Application.correspondence` are phase 0's prototype and pass their law tests. The lane's premise "add these" no longer holds; "make the chain the runner's" does. *Changes 2A's scope.*
2. **No `todo` law test is left in `c0-laws.test.mjs` for phase 2.** Ten of eleven pass; the one `todo` is the round's surface target, which phase 2 cannot reach. Phase 2's `todo` tests must be written new (sections 4.5, 5.3, 6.2, 7). *Blocking for every lane: the coordinator writes them first.*
3. **The design's 2A files are wrong.** `seq` is in `strategy/chain.ts`, not in `builders.ts` or `interpreter.ts`; 2A needs `chain.ts`, `check/application.ts`, `passes/outcome.ts` and `passes/define-pass.ts`, and should not touch the plan interpreter.
4. **The chain's attempt has a fixed tolerance that matches none of its three clients** (`chain.ts:357`, `:375`): Typed's loops tolerate `rejected` and `undecided` and throw on `ineligible` and on preservation; `optimizeTix` tolerates `undecided`; the backend's coalescing tolerates only `ineligible`. **Blocking for 2B, 2C-2 and 2D.**
5. **The chain drops preservation claims** (no code in `chain.ts` runs `preserves`; `make` uses the owed mode, which skips them; probe 02). `tests/typed/outcome-consumers.test.mjs` pins the preservation error. **Blocking for 2D.**
6. **The chain drops per-application obligations.** Typed passes have no `ensures`; the meaning contract is `options.ensures` (`program.ts:309-314`), which `step()` cannot express (`chain.ts:87`). On the chain, O2 checks nothing (probe 02). **Blocking for 2D.**
7. **The mode law fails on a planted coalescing bug** (probe 05): today's stepped lowering throws, the chain's stepwise mode accepts an image without coalescing, fused rejects. `backend-chain.test.mjs:161` skips that plant. Finding 4's default tolerance fixes it. **Blocking for 2B.**
8. **The cost claims hold at `p2-base`** (probe 01, CPU, 50 projects, 3 rounds): fused/validated 1.271 by sum, 1.201 geometric mean, 41 projects over 5%; stepwise/stepped 0.945 by sum, 0.994 geometric mean, 19 projects over 5%. The design's 5% gate was never met per project by either mode. The coordinator must say whether the gate is per project or aggregate before 2A's brief. *Blocking for 2A.*
9. **`lowerImageStepped` and `lowerImageValidated` have no caller outside tests.** The production lowering is `typed.lower-rv32` (`compile.ts:543`). 2B is a cleanup of research API with zero baseline exposure; its value is the deleted lines and the certificate, not a changed path.
10. **2B does not need `compile.ts` or `run.ts`**, which the design lists; it needs `typed/backend/chain.ts`, `index.ts` and `ir/correspondence.ts`.
11. **`lowerImageStepped({ validate: false })` needs an "owe everything" mode**; `owed` reaches only `external` steps (`chain.ts:341`). 2A adds `RunContext.pending`.
12. **T10's and T11's passes cannot declare their bound**: the bound is chosen by the application's `toleranceRule` (`contract.ts:200-203`), not by the pass. The spike's `tix.fixed/binary32` is right only for `optimizeTix`'s default. 2C-2 builds its steps per rule (section 6.2).
13. **A `TixProgram` carries no record of how `current` was reached** (`index.ts:35-38`), so a certificate on `CudaRun` needs the program to carry one and a way to compose two certificates. 2A adds `composeCertificate`; 2C-2 adds `TixProgram.certificate`.
14. **T10's and T11's passes are not in `optimizeTix`** (`index.ts:79`) and have no caller in `src/`. "Declare `within`" changes their declarations only; no compilation path uses them.
15. **2C has three items that need nothing from 2A** (the split parameter, the staging refusal, `split-k` on fused sums); splitting the lane lets them run in wave 1 (section 6).
16. **The `split-k`-on-fused-sum choice changes a pinned test** (`split-k.test.mjs:200-226`). The brief must state which answer it wants. *Blocking for 2C-1.*
17. **`fromCheckResult` drops premises** (verified, `application.ts:134`, probe 04). It belongs to 2A; the fix that leaves fact ids alone lets an `ensures` answer `Evidence` (section 4.2 (h)).
18. **`EnsuresContext` has no `facts`, `origin` or `correspondence`** (verified, `transformation.ts:104-110`); 2A adds them, 2B deletes `selectedWith`.
19. **The differential's `stopAt` and exported `tally` are not phase 2's**: `differential.ts` is 3B's, and the only client is `mutate.ts`'s `compareOn`.
20. **Typed's `variants.ts` choice does not fit `decision`**: it is made inside a cross-IR lowering among variants that are all correct, by an estimate no check sees (section 2.9). *Changes 2E's scope: drop it.*
21. **`planPass` has three users, not two**: T10 added `warpPass` (`schedule.ts:720`).
22. **Names that must not change in phase 2**: the string type `Relation` (re-exported by `tensor/contract.ts:10-16`), `transformation.relation` as the spelling (`isTransformation`, `:240-243`; tests assert `splitMaxPass.relation === 'exact'`), `tixAlgorithm` (pinned by `r3-tix-in-plans.test.mjs`), the ids `tensor.schedule.*`.
23. **Duplicates 2A can delete**: the chain's `RevisionRef` (`chain.ts:123-126` equals `ir/types.ts:8-11`), its `Outcome` and `Status`, and `functionCheck`, `differentialCheck`, `fromEnsures`, which no domain or test imports.
24. **`Program.applyWithOutcome` still digs a contract's execution record** for the meaning check's count (`program.ts:335-340`), which phase 1's lane 1D did not convert; 2D can read the step's evidence `counts`.

## 11. The measures

At `p2-base`: **384 exported names** in `src/framework` (`node --test tests/framework/c0-laws.test.mjs` prints `exported names in src/framework: 384`; probe 03 reproduces it), and **42,220 lines** in `src/framework` + `src/typed` + `src/tensor` (12,199 + 24,666 + 5,355; probe 03, and `find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l`).

The design's rule (section 8): *if after phase 2 the two numbers have not gone down, stop and review before phases 3 and 5.* The estimates below come from the cited line ranges, not from a diff; they are this guide's, and each lane reports its own.

| Lane | Framework names | Lines (framework + Typed + Tix) | Where |
|---|---:|---:|---|
| 2A | −6 to −4 | −100 to −40 | deletes `make`, `checkAll`, `publish`, the faked record, `Outcome`/`Status`/`RevisionRef` of the chain, three check constructors (about 150 lines, 6 names); adds the runner's phases, `attempt` options, `pending`, `onStep`, `refused`, `composeCertificate`, lazy correspondence (about 80 lines, 1–2 names) |
| 2E | +1 | +5 | `decision` (+35) against `planPass` (−28) |
| 2C-1 | 0 | −40 to −25 | `split-lowering.ts` mostly gone (46 lines), `splitSig`, `emitGroup`'s filter |
| 2B | +2 | −220 to −160 | the two lowerings and their helpers (`steps.ts:1094-1398`, about 300 lines) and `chain.ts` (105) against one term and two wrappers (about 150) |
| 2C-2 | 0 | −40 to −20 | `optimizeTix`'s plan and record digging (63 lines) against the chain (about 35); `tensor/chain.ts` (21) folded in |
| 2D | 0 | −190 to −140 | three loops (about 110 lines), `typed/strategy.ts` (61), four refusal tests, the execution dig |
| cleanup | −1 | −15 | `passSequence` |
| **Phase 2** | **−4 to −2** (384 → about 381) | **−600 to −400** (42,220 → about 41,700) | |

Both numbers would go down, so the rule would not stop the round; but read the margin. The names fall by about 1%, against a round target of 269 (−30%). Phase 2 is not where the names go: its deletions of framework surface are the prototypes' own duplicates, and the names that remain (the bridge, `CheckResult`, `Assurance`, the plan's domain registries) are removed by 5B and 5D, which phase 2 makes possible. If 2A leaves the duplicates of finding 23 in place, 2B's two moved functions and 2E's `decision` make the name count rise by 3, and the rule then says stop. The brief for 2A should therefore make finding 23 an acceptance item, not an option.

## 12. What was not verified

- **No proposal was built.** The pseudocode in sections 4 to 8 is a design; in particular the split of `runApplication` into phases was not tried, and the `finally` cleanup across fused steps is its riskiest part.
- **The suites and the baselines were not run** for this guide; only `c0-laws.test.mjs` (10 pass, 1 todo) and the five probes, against `dist/` built from `p2-base`.
- **Cost** (probe 01): three rounds per project, CPU time on an 8-core machine at load average 1–2. Projects under about 100 ms vary by more than 5% between rounds; that noise is the likely cause of stepwise's 19 projects over the gate, but it was not shown.
- **The GPU paths** (`runCudaUnit`, `checkSplitLowering`, the GPU test files) were read, not run. 2C's claims about CUDA source hashes rest on reading `fusion.ts` and `cuda-source.ts`, not on emitting the corpus with the change.
- **That `group`'s fatal-over-rejection branch is unreachable** is report 19's claim; this guide did not re-derive it.
- **Line estimates** in section 11 are from the cited ranges.
- **Name usage** (finding 23, section 4.3) is by `grep -w` over `src/`, `tests/` and `tools/`, which can miss a computed use; the compiler confirms each deletion in the lane.

## 13. References

**Design and records.** IRWB-079 design: sections 4.4–4.7, 7.2, 7.5, 8, 9, 12, 13.1–13.2. Phase 1 guide (IRWB-083): sections 2, 4, 8, 9. Cleanup design (IRWB-093). IRWB-081-A: `reference/02-report.md` sections 5, 6, 8, 9. Report 18 (phase 1): sections 2.3–2.5, 9, 10, 12. Report 19 (cleanup): sections 6, 8, 10. `BACKLOG.md` F47–F51.

**Probes** (this ticket's `scripts/`, run from anywhere after `npm run build`): `01-mode-cost.mjs [rounds] [project…]` (run with `node --expose-gc`), `02-chain-drops-obligations.mjs [project]`, `03-surface-by-file.mjs [--names] [filter…]`, `04-trace-two-compilations.mjs [typed] [tix]`, `05-coalesce-plant.mjs`; each with its `.out.txt`.

**Where to start reading, per lane.** 2A: `src/framework/strategy/chain.ts:183-444`, then `src/framework/passes/transformation.ts:303-654`. 2B: `src/typed/backend/steps.ts:1042-1398`, then `src/typed/backend/chain.ts`. 2C-1: `src/tensor/cuda-contract.ts:109-175`, `src/tensor/split-lowering.ts`, `src/tensor/fusion.ts:296-340`. 2C-2: `src/tensor/index.ts:51-121`, `src/tensor/chain.ts`, `tests/tensor/chain.test.mjs`. 2D: `src/typed/program.ts:278-441`, `src/typed/project.ts:90-169`. 2E: `src/tensor/schedule.ts:354-392`.

**Acceptance, common to every lane** (as phase 1, under `bash`):

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check      # must print: no differences
for d in framework stdlib workbench tensor typed labs; do
  for f in tests/$d/*.test.mjs; do case $f in *-gpu.test.mjs) continue;; esac
    node --test "$f" || echo "FAIL $f"; done; done
npm run check
node tools/build-site.mjs
node --test tests/framework/c0-laws.test.mjs                         # reports the exported names
```

**Literature.** E. Visser, Z. Benaissa, A. Tolmach, *Building Program Optimizers with Rewriting Strategies*, ICFP 1998 (`seq`, left choice, `try`). X. Leroy, *Formal verification of a realistic compiler*, CACM 52(7), 2009 (composing one simulation per pass). A. Pnueli, M. Siegel, E. Singerman, *Translation Validation*, TACAS 1998, and G. C. Necula, *Translation Validation for an Optimizing Compiler*, PLDI 2000 (an untrusted producer, a trusted checker: `decision`). N. J. Higham, *Accuracy and Stability of Numerical Algorithms*, 2nd ed., SIAM 2002 (why `within` is anchored at the origin).
