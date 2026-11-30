---
Title: 'Design: consolidating around a core composable framework'
Ticket: IRWB-079
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - performance
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "A proposed core of six concepts (artifact, query, check with a three-valued verdict and a strength, relation with an anchor, transformation with an outcome, strategy) that expresses what Typed and Tix do today; the inventory behind it, the laws, an API sketch, what is deleted, what moves into the standard library, and a five-phase migration split into agent lanes, with the points that wait for round 6."
LastUpdated: 2026-11-28T17:30:00-05:00
WhatFor: "Deciding the scope of the consolidation round, and briefing its lanes."
WhenToUse: "Before launching any IRWB-079 lane; when reviewing a lane's interface choices; when round 6 results arrive and the plan's decision points have to be settled."
---

# Design: consolidating around a core composable framework

This guide was written against branch `research/r5` at commit `d931a3e`. Every file reference was read at that commit unless the text says otherwise. Three labels are used throughout. **Exists** means the code does this today. **Proposal** means a design for a lane to build, test or reject. **Not verified** means a claim that rests on a document or on a text search, not on reading or running the code; section 10 collects these.

Round 6 (J1, J2, T10, T11) was running in other worktrees while this was written. Those worktrees were not read. What the guide says about round 6 comes from its own guide (`ttmp/2026/11/28/IRWB-074--*/design-doc/01-*.md`).

## 1. What the round is for

The IR Workbench is a compiler framework in TypeScript on which two compilers are built. **Typed** is a small statically typed language compiled to 32-bit RISC-V. **Tix** is an index-notation tensor language compiled to CUDA. The framework's promise is that every compilation step is *checked*: a step produces a candidate, a check compares the candidate with what the step consumed, and the candidate is published only if the check holds. A whole compilation is then a chain of steps, each with a record of what was checked.

Seven rounds of work have added concepts faster than they have been merged. The framework now exports 404 names; the two domains together mention 142 of them, and only 58 are mentioned by both (probe `scripts/01-export-usage.mjs`; the figures are upper bounds on use, section 3.4). At the same time the domains contain machinery that is not about Typed or tensors at all: an e-graph, polynomial normal forms, a rounding-error bound, four call-graph walks, three hand-written pass loops.

The user asked for "a proper pass on consolidation around a core composable elegant framework". This guide reads *elegant* in one way only: **fewer concepts, each used by both domains, that compose under stated laws**. A proposal that adds an abstraction without deleting two things is out of scope. Each proposed concept is justified by at least two existing uses, in different domains or in different lanes, and each is tied to the standard theory it comes from.

The guide has four parts. Sections 2 and 3 show what exists: one compilation traced through its records, then the inventory. Section 4 proposes the core, its laws and its interface; section 5 says why simpler alternatives fall short; section 6 gives the dividing rule for the standard library. Section 7 is the migration plan as phases and agent lanes. Sections 8 to 10 give the risks, the decisions that belong to the user, and what was not verified.

## 2. One compilation, and what its records cannot say

The argument of this guide starts from one concrete chain. Take the corpus program `mlp` (`corpus/tensor/mlp/main.tix`), and compile it for the GPU with `inline` and `split-sum`:

```text
origin (b9c0b911)
   │  tensor.inline        relation 'exact'      checked against the revision before it, f32 words
   ▼
r1 (a5ab646c)
   │  tensor.split-sum     relation 'tolerance'  checked against the ORIGIN's f64 result, within a bound
   ▼
r2
   │  tensor.lower-cuda    relation 'exact'      checked against r2's f32 result, on the GPU, bit for bit
   ▼
CUDA unit
```

`split-sum` regroups a sum into blocks of four, which changes f32 rounding, so it cannot be exact; it is judged against the origin's result in higher precision. The lowering is exact: the kernel must produce the split program's f32 words. The claim a user cares about is the composition: *the kernel's output is within the derived bound of what the source program means*. The round 6 guide draws this chain twice (its sections 7.4 and 8.5) because T10 and T11 both depend on it.

Probe `scripts/02-chain-claim.mjs mlp` runs these three steps and prints what each returns. Four observations follow, and each one becomes a part of the proposed core.

**The relation is a bare word, and its reference is not recorded.** The result of `split-sum` has `relation: 'tolerance'`. Nothing in the result names the origin revision `b9c0b911` (the probe searches the whole record). The reference exists only as a closure argument: `meaningGate` picks it from the relation's name, `const baseline = relation === 'exact' ? before : origin` (`src/tensor/contract.ts:172`), and the origin reaches the check through an untyped bag, `inputs.origin` (`src/tensor/passes.ts:196`, and in Typed `src/typed/program.ts:291`). A reader of the record cannot tell what the result is within tolerance *of*.

**Nothing composes the relations.** `composeCorrespondence(split, lower)` succeeds and gives eight entries: the framework composes *which entity came from which*. No function composes *what was established*. The end-to-end claim above exists only in prose; `CudaRun.lowering.relation` (`src/tensor/index.ts:115`) reports `'exact'`, which is true of the last step and false of the chain.

**The evidence is dropped or dug out.** `optimizeTix` returns `steps: [{ pass, accepted, changed }]`: no relation, no evidence, no strength (`src/tensor/index.ts:58-71`). Where a consumer wants the evidence, it reconstructs it. A rejection is a thrown `PassError('contractRejected')`, and three consumers then search records for the verdict: `manager.snapshot().executions.filter(...).at(-1)?.checks.find(c => c.phase === 'ensures')` in `src/workbench/checked.ts:73-79`, the same in `src/tensor/cuda-contract.ts:393-397`, and `r.contract.execution.checks` in `src/typed/program.ts:305-313`.

**"How strong" has many spellings.** The evidence of `split-sum` says `method: 'sampled'`, from which `assuranceOf` derives `'checked-sampled'`. The lowering's check is "pending". Typed's register-allocation validator is a proof per function, and says so in a comment and a free-text field (`src/typed/backend/steps.ts:381-385`). Probe `scripts/03-verdict-vocabularies.mjs` finds 22 distinct declared vocabularies for verdicts, strengths and outcomes in `src/`.

The Typed side shows the same four gaps with a longer chain. Its backend is four checked steps (select, coalesce, allocate, encode), and `src/typed/backend/steps.ts` contains two hand-written compositions of them: `lowerImageStepped` (lines 937–1014) applies each step through the runner and folds the correspondences with `reduce`; `lowerImageValidated` (1030–1113) builds one transformation whose `prepare` calls the four step functions and whose `ensures` lists their validators. Both are the same chain under two execution disciplines, written out by hand, each with its own error translation.

## 3. Inventory

### 3.1 Framework concepts, modules and entry points (exists)

The framework is `src/framework/` (11,639 lines) in six directories. The table lists every concept with its defining file. "Users" counts the two domains only.

| Concept | Where | What it is | Users |
|---|---|---|---|
| Artifact | `core/types.ts:10-17` | An immutable revision of a value of one IR kind, with a content hash | both |
| IR type, adapter, view, edit | `contracts/types.ts:14`, `ir/types.ts:64`, `ir/view.ts:182`, `ir/transactions.ts:26` | How a domain value is presented as entities and relations, read, and edited with a change set | both |
| IR store | `ir/store.ts:12` | Published revisions of an artifact, with a head | Typed |
| Correspondence | `ir/correspondence.ts` (`makeCorrespondence` :125, `composeCorrespondence` :172, `checkCoverage` :16) | Which entities of the output stand for which of the input; relational composition; coverage policy | both |
| Derivation | `ir/derivation.ts:39-60` | The producer's steps: rule or decision, site, premises; the correspondence is computed from them | both |
| Attribution | `ir/attribution.ts:74`, `:163` | Credit and provenance as queries over a chain of records | Typed |
| Steps and drivers | `core/steps.ts` | A job written once as a generator; `driveAsync`, `driveSync`, `drive` | both (through the runner) |
| Transformation | `passes/transformation.ts:123` (same IR), `:164` (cross IR) | `relation`, `eligible`, `prepare`, `obligations` | both |
| The runner | `passes/transformation.ts:312-604` | needs, requires, eligible, prepare, writes, ensures, preserves, publish | both |
| Earlier pass spelling | `passes/define-pass.ts:101` `PassSpec`; `transformation.ts:231-265` `PassLike`, `asTransformation`, `definePass`; `:669` `applyPass`; `:686` `applyNativePassSync`; `:649` `gatedBy` | The v6 spelling, kept as adapters | neither (tests only) |
| Contract definitions (v6) | `contracts/types.ts:67-151`, `definitions.ts` | `AnalysisDefinition`, `PropertyDefinition`, `InvariantDefinition`, `ObjectiveDefinition`, `EffectDefinition`, `TransformationDefinition` over typed ports | both use analysis, invariant, transformation; Typed uses property; neither uses effect or objective |
| Contract registry | `contracts/registry.ts:3` | Definitions by id and version; a second object with the same key is refused (:9-10) | both |
| Analysis manager | `contracts/analysis-manager.ts:219` (2,130 lines) | Analysis records with dependencies, property facts, resource effects, transactional verification of a `TransformationDefinition` | both |
| Separable analysis | `analysis-manager.ts:114-152` | An analysis answered part by part through the query runtime, with early cutoff | Typed |
| Query runtime | `core/runtime.ts:99` `Compiler`, `core/types.ts:85` `Pass`, `core/query.ts:17` `Queries` | Tasks with tracked inputs, a dependency-checked cache, run records | only through the manager's separable path |
| Differential check | `contracts/differential.ts:105` | Cases, a baseline side, a subject side, a comparison; three-valued per case; reuse by `baselineKey` and `subjectKey` | both |
| Assurance | `contracts/types.ts:169`, `differential.ts:412` `assuranceOf` | `'declared' \| 'checked' \| 'checked-sampled' \| 'checked-exact' \| 'transferred' \| 'proof'` | workbench only reads it |
| Dataflow | `dataflow/analysis.ts:109` `dataflow`, `dataflow/scoped.ts` | A fixpoint analysis as an `AnalysisDefinition`; scoped maps over a dominator tree | Typed |
| Strategy plan | `strategy/ir.ts:120` (13 node kinds), `builders.ts`, `interpreter.ts:135-161`, `validation.ts`, `editing.ts`, `serialization.ts` | A serializable tree of `apply`, `sequence`, `attempt`, `fork`, `chooseBest`, `repeat`, `require`, …, interpreted under either driver | both |
| Bridge | `passes/bridge.ts:42`, `:81`, `:99` | Wraps a transformation, an analysis or a metric as a `StrategyAlgorithm` | both |

Two things in the brief's description of the framework are not in it. **Staged choice** (a launch-time `select` among variants with guards) is defined in the tensor domain, `LaunchSelect` at `src/tensor/schedule.ts:96`, with its own validators (`selectionViolation` :533, `validateGate` :200). And the **decision constructor** that v7's handoff asked to move into the framework, `planPass`, is still at `src/tensor/schedule.ts:317-344`.

**Entry points.** A domain reaches a checked application through nine doors:

| Entry point | Defined | Called from the domains |
|---|---|---|
| `applyTransformation` | `passes/transformation.ts:607` | `typed/program.ts:287`, `:333`; `typed/project.ts:137`; `typed/backend/compile.ts:620`; `typed/backend/steps.ts:966`, `:991`, `:1094`; `tensor/cuda-contract.ts:384` |
| `applyTransformationSync` | `:626` | `typed/backend/compile.ts:597`; `tensor/index.ts:90` |
| `passAlgorithm` + `execute` | `passes/bridge.ts:42`, `strategy/interpreter.ts:135` | `typed/strategy.ts:53`, `typed/strategies.ts:137`, `:271` |
| `passAlgorithm` + `executeSync` | `interpreter.ts:149` | `tensor/index.ts:52`, `:77`; `tensor/strategy.ts:176-178`, `:215` |
| `meaningGate` (a check built per call) | `tensor/contract.ts:166` | `tensor/passes.ts:199` |
| `runDifferential` (a check run without the runner) | `contracts/differential.ts:339` | `tensor/contract.ts:202` |
| `manager.checkInvariant` | `analysis-manager.ts` | `typed/program.ts` (`Program.verify`) |
| `applyPass`, `applyNativePassSync` | `transformation.ts:669`, `:686` | none in `src/`; 59 and 29 mentions in `tests/` |
| a hand loop over `apply` | — | `typed/program.ts:362-398`, `typed/project.ts:131-162`, `typed/sccp.ts:234-250`, `workbench/programs.ts:721-739` |

### 3.2 Typed → RV32: every mechanism (exists)

"Uses" names the framework or library concept. "Bypasses or duplicates" is the finding.

| Mechanism | Where | Uses | Bypasses or duplicates |
|---|---|---|---|
| 19 optimization passes (`fold`, `simplify`, `constprop`, `dce`, `cfg`, `licm`, `lvn`, `strength`, `bce`, `bcm`, `subst`, `thread`, `guards`, `copies`, `identities`, `subst-mem`, `rotate`, `promote`, `webs`) | `typed/passes.ts:215-274` (`typedPass`), `:319-1217` | `transformation`, `makeDerivation`, `needs`, `preserves` | — |
| `dfe`, `inline` | `passes.ts:959`, `inline.ts:412` | `transformation` | hand-built correspondence instead of a derivation |
| `sccp`, `pe`, `specialize`, `eqsat` | `sccp.ts:187`, `pe.ts:184`, `specialize.ts:177`, `eqsat.ts:410` | `typedPass`; `sccp` uses `solveFor`, `flatLattice` | `sccp` ignores `solution.status` (`sccp.ts:152`); `pe.ts:101` is a hand fixpoint |
| Pipelines | `project.ts:104-162`, `program.ts:362-398`, `sccp.ts:234-250` | `applyTransformation` | three hand loops, each matching `e.code !== 'contractRejected'`; the same pipeline also exists as a plan in `typed/strategy.ts:19-34`, which only one test imports |
| Strategies | `strategies.ts:118-393` | `passAlgorithm`, `fork`, `chooseBest`, `repeatUntilStable`, `execute` | `runStrategy` publishes the winner by pushing onto `p.revisions` itself (:300-311) |
| Meaning check | `evaluate.ts:594-643` `meaningKept` | `differential`, `baselineKey`, `subjectKey`, `decide`, `inconclusive` | definition memoized per parameter set (`meaningChecks`, :581) |
| Optimization contract | `passes.ts:278-301` | `defineTransformation` wrapping `meaningKept` | a second memo (`contracts`, :276); three layers for one check |
| Strong meaning check | `cases-strong.ts:369-491` | `differential` | own case cache (:363), own divergence rule (:443) |
| `Program.check` | `program.ts:617-678` | `evaluate`, `agrees` | a hand tally with its own status (:667), duplicating `differential`'s |
| Mutant comparison | `mutate.ts:586-646` | `evaluate`, `agrees` | a third tally, own `Comparison` type |
| Range-fact check | `facts-check.ts:39-107` | `evaluate` | a run that hits the limit is counted as checked (:79) |
| Six analyses (`cfg`, `dominators`, `loops`, `liveness`, `reaching`, `ranges`) | `analyses.ts:253-614` | `defineAnalysis`, `separable`, `dataflow`, stdlib `graph`, `lattice` | — |
| SSA | `ssa.ts:219` | `defineAnalysis` | not separable; dominance frontiers by hand (:83, :105) |
| Block frequencies | `backend/frequency.ts:53-170` | — | own Tarjan SCC, own reverse postorder, own sweep to `1e-9` |
| Physical liveness | `backend/regalloc.ts:172-185` | — | a hand bit-vector fixpoint in the file that also calls stdlib `liveness` (:99) |
| Call graphs | `inline.ts:91`, `passes.ts:978`, `mutate.ts:416`, `parts.ts:123` | — | four copies |
| Facts for the backend | `backend/compile.ts:377-380` | `solveArtifact` | computed outside the manager when the caller gives none |
| Lowering, one step | `backend/compile.ts:545-627` `typed.lower-rv32` | `CrossTransformation`; `loweringContract` → `rv32.image-agrees` (sampled) | memos `lowerings` :535, `loweringContracts`, `imageChecks` (`run.ts:350`, `:418`) |
| Lowering, four steps | `backend/steps.ts:691-776` | four `CrossTransformation`s; `rv32.mach-agrees` (sampled), `rv32.equations` (proof), `rv32.decodes` (exhaustive) | chain composed by hand twice (:937, :1030); `traceBack` (:813); `correspondencePairs` (:1118); memos `machContracts` :518, `endToEnds` :853 |
| Locating a rejected selection | `steps.ts:597-674`, `:911-930` | `evaluate`, `runMach` | re-runs the cases in its own loop |
| Equation validator | `backend/equations.ts:99-498` | stdlib `solve`, `setLattice` | one client; stays |
| Rule tables and visitor | `rules/compile.ts:151-187` | stdlib `term` (`firstMatch`, `indexRules`, `instantiate`) | — |
| Rule verifier | `rules/verify.ts:177-478` | stdlib `term/verify` campaigns | own `MethodResult` (`'pass' \| 'fail' \| 'n/a'`), own `Strength` (five values); does not use stdlib's `verifyRule` |
| Normal forms | `rules/decide.ts:50-136` | — | general theory (polynomials over Z/2³², congruence of shift amounts) over Typed's rule form only |
| E-graph | `egraph.ts` (487 lines) | stdlib `term` types | imports nothing of Typed; own e-matching and own extraction fixpoint (:401) |
| Worker pool | `parallel/*.ts` | `decideCase`, `differentialSpec`, `Decided` | own bounded caches on both sides |

### 3.3 Tix → CUDA: every mechanism (exists)

| Mechanism | Where | Uses | Bypasses or duplicates |
|---|---|---|---|
| `inline`, `split-sum` | `tensor/passes.ts:202-263` | `transformation`, `makeDerivation`, stdlib `term` | — |
| Meaning gate | `passes.ts:193-201` `tixMeaning` → `contract.ts:166-205` `meaningGate` | `differential`, `runDifferential` | builds a differential invariant on every call, then takes its spec back out through `differentialSpec` (:185-202); no `baselineKey`, so the origin's f64 references are recomputed per gate; own `Verdict` (:32) |
| Tolerance rules | `contract.ts:37-49`, `:136-162` | — | under `running`, an inconclusive element counts as agreeing (:144); "no conclusive case" becomes a rejection (:180); `fixedVerdict` (:37) has no caller, its formula is repeated at :152 |
| Running error bound | `error-bound.ts` (78 lines); the tree walk in `evaluate.ts:80-135` | — | general theory (Higham's model) whose only import is the type `Op` |
| `optimizeTix` | `index.ts:43-73` | `passSequence`, `executeSync`, `passAlgorithm` | rebuilds a per-pass report from execution records by label (:58-71); drops evidence |
| Fusion and loop decisions | `strategy.ts:162-172`, `fusion.ts:169-273`, `schedule.ts:432-591` | stdlib `affine` | decisions are hand-built `StrategyAlgorithm`s; facts are plain functions, not analyses |
| `fuse`, `loops` | `schedule.ts:402`, `:594` via `planPass` :317 | `transformation` with `eligible` and a `conforms` check | `planPass` is the domain-local decision constructor |
| Schedule plan | `strategy.ts:182-192`, `:207-221` | `plan`, `sequence`, `require`, `apply`, `executeSync` | result memoized in a module map keyed by `JSON.stringify([fn, fuse])` (:201), unbounded |
| Tix → schedule, schedule → CUDA source | `schedule.ts:365`, `cuda-source.ts:702-829` | — | plain functions inside the lowering's `prepare`; the manifest goes into a process-global map (`cuda-source.ts:184`, `:820`) |
| Lowering | `cuda-contract.ts:350-363` `tensor.lower-cuda` | `CrossTransformation`; `defineTransformation` of the same id (:318); `differential` with `decide` on the GPU | a check that cannot run is reported as a rejection (:402) |
| Staged choice | `schedule.ts:96-116`, `:200`, `:533`; `strategy.ts:66`; `cuda-contract.ts:230` `modesOf` | — | domain-local |
| GPU run | `index.ts:124-179`, `cuda-runtime.ts` | — | `checkers` map per host (:134) |

`src/labs/` holds the experimental engines (a graph pattern matcher, a rewrite engine with its own statuses, demonstration IRs and contracts). Neither domain imports it. It is the only direct user of the query runtime's `Compiler` besides the manager (`labs/lab.ts:340`), and the only user of `defineEffect`, `defineObjective`, `setPassPolicy` and `recordExtension`. `src/workbench/` runs passes through Typed's own `Program`, repeats the pass loop once more (`programs.ts:721-739`), and keeps five caches keyed by artifact identity.

### 3.4 What the inventory shows

The coordinator's six leads were checked against this table. Each is confirmed, overturned or refined here, and the findings that were not among them follow.

**Lead 1, general machinery inside domains: confirmed, with one challenge.** `egraph.ts` imports only `stdlib/term` types. `decide.ts` computes normal forms in a ring, a subject that has nothing to do with Typed, but reads Typed's `Pat | Tpl`. `error-bound.ts` imports one type. The challenge: the library's admission rule (`src/stdlib/index.ts:4-5`) asks for two clients, and the e-graph has one. Section 6 treats each case. The inventory also adds to the list: Tarjan SCC and a sweep solver in `frequency.ts`, dominance frontiers in `ssa.ts`, a liveness fixpoint in `regalloc.ts`, and four call graphs.

**Lead 2, ad hoc "inconclusive" and no strength: half overturned.** The framework has a three-valued case verdict (`Decided`, `differential.ts:84`) and an `Assurance` scale. Every step-limit case in Typed goes through the framework's `inconclusive` hook (`evaluate.ts:621`, `steps.ts:557`, `run.ts:402`, `cases-strong.ts:445`). What is missing is narrower and more structural:

- The third value is lost at the boundary of a check. `CheckResult` is `{ ok: boolean }` (`contracts/types.ts:26`). A differential whose cases were all inconclusive returns `ok: false` (`differential.ts:114-123`), and a GPU check that could not run returns `accepted: false` (`cuda-contract.ts:402`). "Could not decide" and "refuted" are the same answer.
- An obligation written as a function records no strength. `rv32.equations` is a proof, and its record is `ObligationEvidence { phase, id, evidence: unknown }` (`transformation.ts:294`).
- Nothing combines two checks. `verifyAlgebraRule` (`decide.ts:142-154`) is a hand-written "first method that decides, and raise the strength", for rules only.
- Three more tallies duplicate the differential's (`program.ts:637`, `mutate.ts:607`, `steps.ts:911`).

**Lead 3, no relation composition: confirmed, and sharpened.** Section 2 showed it. The missing piece is the *anchor*: against which revision a relation holds.

**Lead 4, caches outside the runtime: confirmed, and wider.** Beyond `REUSE`, `IN_FLIGHT` and `SPECS` there are nine module-level maps in Typed that exist to keep one definition object per parameter set (`passes.ts:276`, `evaluate.ts:581`, `cases-strong.ts:361`, `:466`, `run.ts:350`, `:418`, `steps.ts:518`, `:853`, `compile.ts:535`), because the registry compares definitions by object identity; and three in tensor that memoize results by content (`strategy.ts:201`, `cuda-source.ts:184`, `index.ts:134`).

**Lead 5, duplicates: one part overturned, one refined.** The two `Solution` types are not duplicates. `Solution<V>` (`stdlib/flow/solve.ts:47`) is facts at block entry and exit; `Solution<K, V>` (`solve-for.ts:16`) is values per unknown with a status. The inconsistency is in how they report a run that did not converge: `solve` throws `DataflowError('noFixpoint')`, `solveFor` returns `status: 'exhausted'`, which its one client ignores. On `optimizeTix`: v7's F27 made it run a plan on purpose, and `passSequence` has two clients (`typed/strategy.ts:33`, `tensor/index.ts:53`). The duplication is on the other side: Typed's real pipelines are three hand loops, and its plan form is test-only.

**Lead 6, overlapping concepts: confirmed.** Section 4.6 argues that there are two concepts, a transformation and a strategy, and that the bridge between them is an artifact of the interpreter's interface.

**Findings that were not among the leads.**

1. **Two transformation definitions, used in pairs.** Every checked lowering defines a v6 `TransformationDefinition` and a v7 transformation with the same id, the first among the second's `ensures` (`tensor/cuda-contract.ts:318` and `:350`; `typed/backend/run.ts:424` and `compile.ts:553`; `steps.ts:523` and `:694`). The v6 object exists to carry one differential invariant into the manager's records.
2. **Expected outcomes are exceptions.** `illegal`, `contractRejected`, `preserveViolated` are `PassError` codes. The code is matched as a string at 13 sites in the domains and the workbench, eight of them in Typed.
3. **Name clashes inside the framework.** `Pass` (`core/types.ts:85` and `passes/transformation.ts:131`), `Derivation` (`core/types.ts:52` and `ir/derivation.ts:54`), `Dependency`, `VersionRef` and `TransformationResult` are each declared twice with different meanings.
4. **Most of the surface has no domain user.** Of the framework's 404 exported names, 262 are mentioned by neither domain; 75 by no other file. A stricter count by import statement, from the inventory agent, gives 204 of 384 names imported by nobody outside the framework. `contracts/types.ts` exports 45 names, of which 40 have no domain user; `strategy/ir.ts` 46, of which 36.
5. **The input specification of a check is not data.** Tix's streams (`signed`, `positive`, `half-ulp`, `zero`; `contract.ts:82-87`) and Typed's `inputs` are arguments of case generators. Round 5's report (§9) names this as the common cause of two defects.

## 4. The core (proposal)

### 4.1 Six concepts

The proposal is that six concepts express everything in section 3. Four exist and are kept; two (a verdict with a strength, and a relation with an anchor) exist in fragments and are made whole; the composition of transformations, which exists three times by hand, becomes one operator.

```mermaid
flowchart LR
  A["Artifact<br/>a revision of an IR value"] --> T
  Q["Query<br/>a cached function of tracked inputs"] --> C
  Q --> T
  C["Check<br/>claim → Evidence<br/>(verdict, strength, premises)"] --> T
  R["Relation<br/>anchor + comparison"] --> C
  R --> T
  T["Transformation<br/>eligible, prepare, obligations<br/>→ Outcome"] --> S
  S["Strategy<br/>seq, orElse, repeat, choose<br/>→ Outcome with a certificate"]
```

| Concept | One sentence | Status | Theory |
|---|---|---|---|
| **Artifact** | An immutable revision of a value of one IR, with enumerable entities | exists, unchanged | — |
| **Query** | A function of tracked inputs whose result is cached and reused while those inputs are unchanged | exists as the runtime; proposal: every cache is one | incremental computation: Salsa, Adapton, *Build Systems à la Carte* |
| **Check** | A procedure that, for a claim about artifacts, returns evidence: a three-valued verdict, a strength, premises and counts | fragments exist; proposal | Kleene's strong three-valued logic; translation validation |
| **Relation** | What a transformation claims about its output: a comparison of observations, anchored at the step's input or at the chain's origin | a string today; proposal | relational composition; simulation relations (CompCert); forward error bounds (Higham) |
| **Transformation** | Versioned code from one IR to another with `eligible`, `prepare` and obligations, applied by one runner that returns an outcome | exists; proposal: outcome as a value, one spelling | translation validation: an untrusted producer and a trusted validator |
| **Strategy** | A term that composes transformations: sequence, left choice, repetition, choice by cost | exists as plans; proposal: built from transformations directly, with laws | strategic rewriting (Stratego, ELEVATE) |

Correspondence, derivation and attribution are not separate concepts in this count: they are the *provenance* part of an outcome, they already compose (`composeCorrespondence`), and the proposal leaves them alone except to carry them along a strategy.

The remaining subsections take the concepts in dependency order. Each states the problem it solves, its laws, and its two uses.

### 4.2 Query: every cache is a function of tracked inputs

**What exists.** The runtime (`core/runtime.ts`) runs *tasks*. A task names a registered function and parameters; the function reads named inputs through its context, and may require other tasks. The runtime records what each task read, and reuses a result when the fingerprints of those inputs are unchanged. Because a result's revision is a content hash, a recomputed task that gives the value it gave before does not invalidate its dependents: this is *early cutoff*. F44 put Typed's six analyses on it, one query per function part (`analysis-manager.ts:264-310`), and measured 8 to 146 times less analysis work per edit.

**The problem.** Everything else that is cached is cached by hand: the differential's cases, baseline outcomes and verdicts (`differential.ts:158-168`), with a hand-written honesty check that regenerates and digests every case on every hit (:233-236; this is F45, 56% of the meaning check); the schedule of a Tix function; the CUDA manifest; nine definition memos. Each has its own key, its own bound and no record of why it was reused.

**Proposal.** A cache outside the runtime is a defect to report, like machinery inside a domain. Three additions make the runtime able to hold them:

- **A query may be written as steps.** `separable` refuses an asynchronous part (`analysis-manager.ts:288-294`), and the meaning check's cases are decided on worker threads. A query body written as a `Steps` generator runs under both drivers, as the runner already does.
- **One evaluation in flight per key.** This is what `IN_FLIGHT` does by hand. A second request for a key being computed waits for the first. (Not verified: `runtime.ts:601` has a `pending` map that may already do this for tasks; the lane reads it first.)
- **Definitions are identified by content.** The registry accepts a second definition object whose id, version and canonical parameters equal the first's. The nine memo maps then have no reason to exist.

**Laws.** These are the correctness conditions of *Build Systems à la Carte* (Mokhov, Mitchell, Peyton Jones, ICFP 2018), stated for this runtime:

- *Agreement with a clean run.* For any sequence of input changes, a query's result equals what it would compute with an empty cache. This is the law a test checks: answer with reuse on and off, compare.
- *Early cutoff.* If a recomputed query returns a value with the hash it had, no dependent is recomputed.
- *Key honesty.* A query's result depends on nothing it did not read through its context. The differential's `baselineKey` is an honesty *promise* by the author; a tracked read is honesty *by construction*, which is why the per-hit verification can go.

**Two uses.** Typed's analyses by function part (exists). The meaning check's cases, baseline outcomes and verdicts by call closure (J2 is building a first version; section 7.3). A third in the other domain: `scheduleFunction`'s memo (`tensor/strategy.ts:201`), and round 7's autotuning measurements.

### 4.3 Check: a three-valued verdict, a strength, premises

**The problem, by example.** J1 (round 6) checks instruction selection per block. For a block whose terms normalize, the check is a proof. For a block with a division by a constant, it may be unable to decide, and the sampled check runs for that function instead. For a block where a range fact lets the selector drop a division test, the proof holds *given that fact*. The evidence the lane has to report is therefore: which blocks were proved, which were sampled, under which premises. No type in the framework can hold that sentence. The same shape appears in Tix's `running` rule (an element with no finite bound is inconclusive, `contract.ts:43`) and in the rule verifier (`'n/a'`, then a stronger method).

**Verdict.** A check answers one of three values:

```ts
type Verdict = 'holds' | 'fails' | 'unknown';
```

`unknown` means the check did not decide: a step limit, an expression outside a decision procedure, a bound that is infinite, a GPU that is unreachable, an obligation left owed. This is Kleene's strong three-valued logic (Kleene, *Introduction to Metamathematics*, 1952, §64), where the third value is read as "not yet computed". Its order of information is `unknown ⊑ holds` and `unknown ⊑ fails`: a better check may turn `unknown` into either, and never turns `holds` into `fails`.

**Strength.** A verdict of `holds` says nothing about how it was reached. Strength is a totally ordered scale:

```ts
type Strength = 'proved' | 'sampled' | 'declared';      // proved > sampled > declared
```

- `proved`: the claim holds for every input in the stated domain. A decision procedure, an exhaustive enumeration and a translation validator all give this. A validator proves the claim for *this* input and output pair, which is all a transformation application claims (Pnueli, Siegel, Singerman, *Translation Validation*, TACAS 1998; Necula, PLDI 2000).
- `sampled`: the claim held on every generated case that was decided.
- `declared`: nobody checked; the producer says so.

The method (`'symbolic-polynomial'`, `'exhaustive-32'`, `'equations'`, `'differential'`) stays as a free string next to the strength, for reports. Today's `Assurance` maps onto the scale: `proof` and `checked-exact` to `proved`, `checked-sampled` to `sampled`, `declared` to `declared`; `transferred` takes the strength of the record it was transferred from; bare `checked` (unknown method) maps to `sampled`, the weakest checked value, which is F34's rule that unknown evidence never counts as exact. Typed's rule `Strength` maps the same way, with `reduced-width+argument` as `proved` *under a premise* (the stated width argument).

A `fails` verdict has its own asymmetry, which the scale respects: a counterexample is a proof of failure. A sampled check that finds a disagreeing case has `verdict: 'fails', strength: 'proved'`, with the case as witness. This holds only where the comparison itself is sound. Tix's `fixed` tolerance rule can reject a correct pass on an ill-conditioned case (BACKLOG F15), so a `fails` under `fixed` is `sampled`; under `running`, whose bound holds for every evaluation order, it is `proved`.

**Premises.** A proof may assume facts: a range fact, the validator's stated assumptions, a width argument, "the scene buffer is this one" (round 7's B2). Derivation steps already record premises as strings (`ir/derivation.ts:47`). Evidence carries them the same way, so that a chain's certificate lists what it rests on.

**Evidence.** One record for every check:

```ts
interface Evidence {
  readonly claim: string;                    // the check's id, e.g. 'rv32.equations'
  readonly verdict: Verdict;
  readonly strength: Strength;               // of the verdict that was reached
  readonly method: string;
  readonly premises: readonly string[];
  readonly counts?: { readonly unit: string; readonly holds: number; readonly fails: number; readonly unknown: number };
  readonly witness?: unknown;                // a counterexample when verdict is 'fails'
  readonly parts?: readonly Evidence[];      // what this was combined from
  readonly reason?: string;                  // why unknown, or how it failed, in one line
}
```

`counts` is the decided share: cases for a differential, blocks for J1, elements for the running bound, rules for a table. `DifferentialEvidence`'s `agree`, `disagree` and `inconclusive` are this field with `unit: 'case'`.

**Combinators and their laws.** Three functions combine evidence. They are the whole of "verdict strength" as an interface.

```text
all(e1, ..., en)        every claim must hold                 (a transformation's obligations; a chain's steps)
  verdict   = fails    if some ei fails
              holds    if every ei holds
              unknown  otherwise
  strength  = min of the strengths of the parts that decided the verdict
  premises  = union

firstDecided(c1, ..., cn)   run checks of ONE claim in order; stop at the first that is not unknown
  verdict, strength, premises = those of the check that decided; unknown if none did

byParts(parts, check)   one claim per part (function, block, case); all(...) over the parts, with counts
```

- `all` is Kleene conjunction. It is associative, commutative and idempotent, with unit `holds/proved` and absorbing element `fails`. Taking the minimum for strength is the weakest-link rule: a chain of three proofs and one sampled step is a sampled chain.
- `firstDecided` is associative with unit `unknown`, and it is not commutative: order is the author's statement of preference, strongest first. Its soundness condition is that every listed check is a check *of the same claim*. Then no two can decide differently except through a sampled `holds`, which a later proof of failure cannot contradict because it never runs. This is why the order is strongest first.
- Both are monotone in the order of information. Replacing a check by one that decides more can change `unknown` to a decision and nothing else.

**What the runner does with it.** A candidate is published when `all` of its obligations has verdict `holds`. `unknown` does not publish, as today, but it is reported as `unknown` with its reason. A caller may also demand a minimum strength. An obligation left owed (`options.pending`) is `unknown` with `reason: 'owed: …'`, which replaces the separate `status: 'pending'` field.

**What this replaces.** `Decided`, `DifferentialEvidence.status`, tensor's `Verdict`, `MethodResult.verdict`, `RuleEvidence.strength`, `ImageVerdict.status`, `CudaRun.lowering.status`, `assuranceOf`, the `Assurance` type, and the three hand tallies. `CheckResult { ok }` stays for one phase as a derived view (`ok = verdict === 'holds'`).

**Uses.** Typed: the meaning check, the backend validators, rule verification, J1's decide-or-fall-back, `Program.check`, mutants. Tix: the meaning gate under `fixed` and `running`, the GPU check that could not run, pending lowerings. Also outside checking: `solveFor`'s `'exhausted'` and `solve`'s thrown `noFixpoint` are the same `unknown`, and the proposal is that both solvers return a status (section 6).

### 4.4 Relation: a comparison with an anchor

**What a relation is.** Write ⟦a⟧ for the *observation* of an artifact: what a run of it shows. For Typed that is the result, the trap class and the memory bytes of each function on each input; for Tix, the f32 words of the returned tensor. A transformation `t : A → B` claims that its input and output are related: (⟦a⟧, ⟦t(a)⟧) ∈ R. Relations compose in the ordinary way, `R ; S = { (x, z) | there is y with x R y and y S z }`, which is associative and has the identity relation as unit. This is how CompCert assembles a correctness theorem for a whole compiler from one simulation per pass (Leroy, *Formal verification of a realistic compiler*, CACM 52(7), 2009; *A formally verified compiler back-end*, JAR 43, 2009).

**The two relations in use, and why one needs an anchor.**

- `exact`: the observations are equal. This is an equivalence, so `exact ; exact = exact`, and a chain of exact steps is exact end to end.
- `within(bound)`: the candidate's f32 result is within a derived bound of the *origin's* result in higher precision. This cannot be chained step to step: "within ε of the previous" composes only by adding bounds (the triangle inequality), and the bound would grow with every pass. Tix avoids that by judging every tolerance step against the origin directly. So `within` is a claim about two artifacts that are not adjacent in the chain.

That is the anchor. It is the piece of information section 2 found missing from every record.

```ts
type Relation =
  | { readonly kind: 'exact'; readonly observe: string; readonly anchor: 'input' | 'origin' }
  | { readonly kind: 'within'; readonly observe: string; readonly anchor: 'origin'; readonly bound: string };
```

`observe` names the observation (`'tix.f32-words'`, `'typed.run'`), and `bound` names the rule that derives the bound (`'higham-running/binary32'`). For an exact relation the anchor is a choice with no logical content, since equality is transitive: Typed checks every pass against the origin (`evaluate.ts:610`) because the origin's outcomes can then be computed once and reused, while Tix checks `inline` against its input (`contract.ts:172`). The record should say which was done.

**The composition law.** Let a chain start at origin `o`. Composing the relation established so far, `r`, with the next step's relation, `s`:

| `r` (so far, about `o` and the current revision) | `s` (the step) | `r ; s` | Why |
|---|---|---|---|
| `exact` | `exact` | `exact` | equality is transitive |
| `exact` | `within(b)` @origin | `within(b)` | the step's check is already about `o` |
| `within(b)` | `exact`, same `observe` | `within(b)` | the bound is a predicate on the observation; equal observations satisfy it equally |
| `within(b)` | `within(b′)` @origin | `within(b′)` | the later check is about `o` and the new revision; it does not need the earlier one |
| any | a relation on a different `observe` | undefined | the claim has to be checked end to end |

On one observation this is a monoid: `exact` is the unit, and a later `within` replaces an earlier one. Associativity follows from each row. The last row is the honest part: the law is partial. Typed's selection step is checked on the machine interpreter's observation and its end-to-end check on the emulator's; where two steps do not share an observation, the chain's claim is established only by a check that spans them, which is what `rv32.end-to-end` is (`steps.ts:867`).

**A caution about `exact`.** Typed's `agrees` treats any two traps as agreeing and a step limit as undecided (`evaluate.ts:561-567`; BACKLOG F8). On terminating, non-trapping runs it is equality. The observation's name should say what it compares, and section 8 lists this as a risk to the transitivity argument.

**Uses.** Tix: `inline` (exact, input), `split-sum` (within, origin), the lowering (exact, input); T10's `split-k` and T11's `contract` are two more `within` steps; round 7's tensor cores are a `within` with another format's bound. Typed: every pass (exact, origin), four backend steps (exact, input), and the end-to-end check.

### 4.5 Transformation: one spelling, and an outcome that is a value

A transformation stays what v7 made it: `from`, `to`, `needs`, `relation`, `eligible`, `prepare`, `obligations`, applied by one runner under two drivers. Three changes are proposed.

**One spelling.** `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync` and `gatedBy` have no caller in `src/` outside the framework. They are deleted, and their roughly 107 mentions in `tests/` are rewritten to `transformation` and `apply` (a mechanical lane). A same-IR transformation is the case `from = to`, which additionally may declare `writes` and `preserves`.

**An obligation is a check.** Today an `ensures` is either a function returning `CheckResult` or a v6 `TransformationDefinition` that wraps an invariant and is verified by the manager. The proposal is one type: an obligation is a `Check` on `(before, candidate, origin)`, returning `Evidence`. `differential(spec)` returns a `Check` directly. The paired v6 definition disappears from the three lowerings and from `optimizationContract`; what the manager recorded for it (the execution, its checks, the correspondence requirement) is recorded by the runner from the evidence. The check also receives the step's correspondence, which both round 5 backend cells asked for (round 5 report §4.6): the allocation validator's witness now travels inside the candidate and is published twice.

**The origin is part of an application.** `origin` moves from the `inputs` bag to a named field of the application context, because the relation's anchor refers to it.

**An outcome is a value.** The runner returns one of:

```ts
type Outcome<Out> =
  | { readonly status: 'accepted'; readonly artifact: Artifact<Out>; readonly evidence: Evidence; ... }
  | { readonly status: 'unchanged'; readonly artifact: Artifact<Out> }          // the identity
  | { readonly status: 'ineligible'; readonly reason: string }                  // eligible or requires said no
  | { readonly status: 'rejected'; readonly evidence: Evidence }                // verdict 'fails'
  | { readonly status: 'undecided'; readonly evidence: Evidence; readonly candidate?: Artifact<Out> };
                                                                                // verdict 'unknown', owed included
```

A thrown error then means a fault: a bug, a bad parameter, a stale head. `orThrow(outcome)` gives today's behaviour to callers that want it. This removes the thirteen `code === 'contractRejected'` matches and the three places that search the manager's snapshot for a verdict.

### 4.6 Strategy: transformations composed, with laws

**The question.** The brief asks whether passes, transformations, strategy algorithms, plans and staged choice are one or two concepts. The inventory's answer: a *pass* is a transformation (`transformation.ts:131` already says so). A *strategy algorithm* is a transformation, an analysis or a metric wrapped so that the interpreter can call it (`bridge.ts`). A *plan* is a term that composes them. So there are two concepts, the step and the term, and the wrapping exists because the interpreter's leaves are `StrategyAlgorithm`s and not transformations.

**The theory.** Composing rewrite steps with a small set of operators is *strategic rewriting* (Visser, Benaissa, Tolmach, *Building program optimizers with rewriting strategies*, ICFP 1998; Hagedorn et al., *Achieving high-performance the functional way*, ICFP 2020, for the same operators as a scheduling language). A strategy either succeeds with a result or fails, and four operators build every pipeline in this repository:

```text
id                      succeeds, unchanged
seq(s1, s2)             s1, then s2 on its result; fails if either fails
orElse(s1, s2)          s1; if it does not succeed, s2 on the same input        (Stratego's left choice, <+)
attempt(s)  = orElse(s, id)                                                     (Stratego's try)
repeat(s)   = attempt(seq(s, repeat(s)))                                        (until s no longer changes anything)
choose(s1..sn, cost)    run each on the same input; the accepted result of least cost
bind(name, analysis, s) compute a value (a decision), and give it to s as its parameter
```

"Succeeds" means outcome `accepted` or `unchanged`. `ineligible`, `rejected` and `undecided` are the ways not to succeed, and `orElse` may be told which of them it tolerates (today's `codes: ['contract-rejected']`).

**Laws.**

- `seq` is associative with unit `id`. Three things compose along it, each associatively: artifacts (function composition), relations (section 4.4), and correspondences (`composeCorrespondence` is relational composition). Evidence combines with `all`, which is associative.
- `orElse` is associative, with the always-failing strategy as unit. `seq` distributes over it on the right only: `seq(orElse(a, b), c)` equals `orElse(seq(a, c), seq(b, c))` exactly when `c` succeeds after `a`; the plan language keeps the left form, which is what `passSequence` builds.
- `repeat(s)` terminates when `s` strictly decreases a measure or reaches `unchanged`; the interpreter keeps its iteration bound, and reaching the bound is an `undecided` outcome, not silence.
- `choose` is deterministic given the cost and a tie-break by position.

**Two interpretations of `seq`, one law between them.** Section 2 found the backend chain written twice. They are two ways to run the same term:

- *stepwise*: each step goes through the runner; each accepted step is published; a failure names its step.
- *fused*: one application whose `prepare` runs the steps in memory and whose obligations are the steps' obligations; one publication.

The law is that both give the same output artifact, the same composed correspondence as a set of pairs, and the same evidence. A test already checks the first two for the backend (`correspondencePairs`, `steps.ts:1118`). With `seq` in the framework, `lowerImageStepped` and `lowerImageValidated` become `run(chain, blocks, { mode: 'stepwise' })` and `{ mode: 'fused' }`, and "selection is found by elimination" (`steps.ts:1105-1111`) is `all` over the chain's evidence: three steps proved, the end-to-end check failed, so the remaining step is blamed.

**The certificate.** The outcome of a strategy carries, besides the artifact:

```ts
interface Certificate {
  readonly origin: RevisionRef;
  readonly result: RevisionRef;
  readonly relation: Relation | undefined;     // composed; undefined where the law is partial
  readonly evidence: Evidence;                 // all(...) over the steps; parts are the steps'
  readonly correspondence: EntityCorrespondence;   // composed lazily, as today
  readonly steps: readonly { readonly id: string; readonly status: Outcome<unknown>['status'] }[];
}
```

For the chain of section 2 it would read: origin `b9c0b911`; relation `within('higham-running/binary32')` at the origin on `'tix.f32-words'`; evidence `holds`, strength `sampled` (three sampled steps), no premises. For the validated Typed backend after J1: relation `exact`; strength `sampled` or `proved` according to whether every block was decided; premises, the range facts selection used. That sentence is the end-to-end claim, and today no value in the system holds it.

**What happens to plans.** The plan IR, its validation, editing and serialization stay: a strategy term is data, and the workbench shows and edits it. What goes is the bridge and the domain-side registries. `apply` nodes name transformations; `bind` (today's `require`) names an analysis; `choose` names a metric. The interpreter's node kinds that no domain uses (`conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint`, by a text search; not verified by a census) move to `src/labs/` with the engine that uses them, or stay if the census finds a user.

**Decisions and staged choice.** A transformation that makes a choice takes the choice as its parameter, a *plan* computed by an untrusted function; `eligible` validates the plan and a `conforms` check confirms the candidate realizes it (`schedule.ts:308-344`). This is translation validation's division of labour, and the constructor `planPass` is 28 lines with nothing of tensors in it. It moves to the framework as `decision({ eligible, prepare, conforms })`. Its users: `fuse` and `loops` today; T10's chunk count, which the round 6 guide says "should be recorded in the schedule, not hidden in the emitter"; Typed's `variants.ts`, which chooses among compilations by a cost estimate; round 7's autotuning.

Staged choice (`LaunchSelect`) is a `choose` whose selection is deferred to launch time and compiled into the artifact as guarded arms. It has one domain. The proposal is to leave it in `src/tensor/` this round and decide after T7's design shows whether Typed or a second mechanism needs it (decision D6).

### 4.7 The API in one place (proposal, a sketch)

The whole interface a domain needs. Names are provisional; the spike of phase 0 settles them.

```ts
// --- checks: src/framework/check/ (new; replaces contracts/differential's result types and Assurance)
type Verdict = 'holds' | 'fails' | 'unknown';
type Strength = 'proved' | 'sampled' | 'declared';
interface Evidence { claim; verdict; strength; method; premises; counts?; witness?; parts?; reason? }
interface Check<Ctx> { readonly id: string; readonly version: string; run(ctx: Ctx): Evidence | Promise<Evidence> }
function all(claim: string, ...parts: Evidence[]): Evidence;
function firstDecided<Ctx>(id: string, ...checks: Check<Ctx>[]): Check<Ctx>;
function byParts<Ctx, P>(id: string, parts: (ctx: Ctx) => readonly P[], check: Check<[Ctx, P]>, unit: string): Check<Ctx>;
function differential<Case, Obs>(spec: DifferentialSpec<Case, Obs>): Check<Application>;   // cases are queries

// --- relations: src/framework/relation.ts (new)
type Relation = { kind: 'exact'; observe: string; anchor: 'input' | 'origin' }
              | { kind: 'within'; observe: string; anchor: 'origin'; bound: string };
function composeRelation(soFar: Relation, step: Relation): Relation | undefined;

// --- transformations: src/framework/passes/transformation.ts (exists; narrowed)
interface Application<In, Out> { before: Artifact<In>; candidate: Artifact<Out>; origin: Artifact<unknown>;
                                 relation: Relation; correspondence: EntityCorrespondence; params: unknown }
function transformation<In, Out>(spec: {
  id; version; description; from: IRSide<In>; to: IRSide<Out>; needs?; relation: Relation;
  eligible?(ctx): Evidence; prepare(ctx): Candidate<Out>;
  obligations?: readonly Check<Application<In, Out>>[];
  writes?; preserves?;                               // only when from = to
}): Transformation<In, Out>;
function decision<S, P>(spec: { id; eligible(s: S, plan: P): Evidence; prepare(s: S, plan: P): Candidate<S>;
                                conforms(candidate: S, plan: P, before: S): Evidence }): Transformation<S, S>;

// --- strategies: src/framework/strategy/ (exists; leaves become transformations)
const id: Strategy;
function seq(...steps: Strategy[]): Strategy;
function orElse(first: Strategy, second: Strategy, tolerate?: readonly Outcome['status'][]): Strategy;
function attempt(s: Strategy): Strategy;             // orElse(s, id)
function repeat(s: Strategy, options?: { maxIterations?: number }): Strategy;
function choose(alternatives: readonly Strategy[], cost: Metric): Strategy;
function bind(name: string, analysis: AnalysisDefinition, body: Strategy): Strategy;

// --- the two entry points
function run<In, Out>(s: Strategy | Transformation<In, Out>, input: Artifact<In>,
                      context: { origin?: Artifact; manager?: AnalysisManager; store?: IRStore;
                                 mode?: 'stepwise' | 'fused'; owed?: string; minStrength?: Strength }): Promise<Outcome<Out>>;
function runSync(...): Outcome<Out>;                 // the same steps under the synchronous driver
```

What a domain writes with it, for the chain of section 2:

```ts
// proposal: src/tensor/index.ts
const compile = (fn: string) => seq(attempt(inlinePass), attempt(splitPass), cudaLowering(fn));
const outcome = await run(compile('mlp'), program.origin, { origin: program.origin });
// outcome.certificate.relation  → { kind: 'within', anchor: 'origin', bound: 'higham-running/binary32', … }
// outcome.certificate.evidence  → { verdict: 'holds', strength: 'sampled', parts: [inline, split-sum, lower-cuda] }
```

and for Typed's backend:

```ts
// proposal: src/typed/backend/steps.ts
const backend = seq(steps.select, attempt(steps.coalesce), steps.allocate, steps.encode);
const stepped   = await run(backend, blocks, { manager, store, mode: 'stepwise' });
const validated = await run(backend, blocks, { manager, store, mode: 'fused' });
// J1: steps.select.obligations = [ byParts('rv32.select', blocksOf, firstDecided('block', symbolic, sampled), 'block') ]
```

### 4.8 Every current concept: expressed, or removed

| Today | In the core |
|---|---|
| `Artifact`, `IRType`, adapter, view, edit, store, diff, traversal | unchanged |
| `EntityCorrespondence`, `composeCorrespondence`, `checkCoverage` | unchanged; carried by `seq`; given to checks |
| `Derivation`, attribution | unchanged |
| `Steps`, `driveAsync`, `driveSync` | unchanged |
| `Transformation`, `CrossTransformation` | one `Transformation<In, Out>` |
| `Relation = 'exact' \| 'tolerance'` | `Relation` with `observe`, `anchor`, `bound` |
| `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync`, `gatedBy` | **removed** |
| `applyTransformation`, `applyTransformationSync`, `execute`, `executeSync`, `executeOrThrow` | `run`, `runSync` |
| `passAlgorithm`, `analysisAlgorithm`, `metricsAlgorithm`, `StrategyAlgorithm`, `AlgorithmRegistry` on the domain side | **removed** from domain code; the interpreter resolves leaves itself |
| `passSequence` | `seq(attempt(...), …)` |
| `fork` + `chooseBest` | `choose` |
| `repeatUntilStable` | `repeat` |
| `require` + `binding` | `bind` |
| `conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint` nodes | to `src/labs/` if the census finds no domain user |
| `CheckResult`, `CaseComparison`, `Decided`, `DifferentialEvidence`, `CheckEvidence`, `ObligationEvidence`, `PreservationOutcome` | `Evidence` |
| `Assurance`, `assuranceOf`, Typed's `Strength`, `MethodResult`, tensor's `Verdict`, `ImageVerdict`, `CudaRun.lowering` | `Verdict`, `Strength` |
| `PassError` codes `illegal`, `contractRejected`, `preserveViolated` | `Outcome.status`; `PassError` remains for faults |
| `EnsuresCheck`, `Requires`, `TransformationDefinition` as an `ensures`, `InvariantDefinition`, `Condition`, `PortSelector`, `bind` | `Check` |
| `TransformationDefinition.run`, `establishes`, `beginTransformation`, `TransformationTransaction` | to `src/labs/` with their one user (`labs/lab.ts`), or removed |
| `AnalysisDefinition`, `defineAnalysis`, `separable`, `dataflow`, analysis records, `preserves` and transfer | unchanged |
| `PropertyDefinition` and facts | kept (Typed uses them); a fact's `assurance` becomes a `Strength` |
| `EffectDefinition`, `ResourcePort`, `MemoryResources`, `ObjectiveDefinition` | to `src/labs/` (no domain user) |
| The runtime's `Compiler`, `Pass`, `Task`, `PassPolicy` | kept as the query runtime; `Pass` → `QueryDefinition`, `Compiler` → `QueryRuntime` to end the name clash; `PassPolicy` to labs if only labs uses it |
| `REUSE`, `IN_FLIGHT`, `SPECS`, nine definition memos, `tensor/strategy.ts` `memo`, `manifests` | queries, or gone with content-identified definitions |
| `framework/dataflow/lattices.ts`, `solver.ts` (re-export shims) | **removed**; import the library |
| Duplicate names `Derivation`, `Dependency`, `VersionRef`, `TransformationResult` | one declaration each |
| `LaunchSelect` | stays in `src/tensor/` (D6) |
| `planPass` | `decision` in the framework |

**What is deleted, counted.** The earlier spelling and its adapters (about 110 lines of `transformation.ts`, most of `define-pass.ts`'s 356); `bridge.ts` (106); the paired v6 contract definitions in the domains (five `defineTransformation` blocks of about 25 lines each, and nine memo maps); three hand tallies (about 120 lines); four pass loops (about 130 lines); two hand compositions of the backend chain, replaced by one term (about 180 lines of `steps.ts`); the verdict-digging in three consumers (about 40 lines); `REUSE`, `IN_FLIGHT`, `caseDigest` and `prepare` (about 100 lines of `differential.ts`). The target for the round is a net reduction of the framework's exported names by at least a third (from 404), and a net reduction of lines in `src/framework/` plus both domains. Each phase reports both numbers; a phase that raises them explains why.

## 5. Why not something else

Four alternatives were considered. Each is the simplest thing that might have served.

- **Keep the string relation and add a field `against`.** This records the anchor and nothing else. It does not give a composition law, and T10, T11 and tensor cores would each still state their end-to-end claim in prose. Rejected, but its first half is exactly lane 2A's first commit.
- **Add `inconclusive?: boolean` to `CheckResult`.** This is the smallest fix for lead 2. It leaves strength as a separate, unordered string and gives no combinators, so J1's "proved here, sampled there" would still be a private structure. Rejected.
- **Delete strategy plans; pipelines are loops.** Three of four pipelines are loops today, so this follows the majority. It was rejected because the loops are where the evidence is dropped and the error codes are matched, because `chooseBest` and the schedule's `require` are real uses of a term language, and because v7's F27 already decided the other way after a probe showed a loop losing a gate.
- **A general algebra of relations (arbitrary R, composition by search).** More than any use needs. Two relation kinds and a five-row table cover every chain in the backlog through round 7.

## 6. The standard library

### 6.1 The dividing rule

The existing admission rule is kept: *a named algorithm or law, two clients, an executable test* (`src/stdlib/index.ts:4-5`). What the round adds is a rule for where a thing goes once it is general:

- **Library** (`src/stdlib/`): a pure, synchronous function of plain data, read through a small shape interface (`Signature<T>`, `Digraph`, `Lattice<V>`). It knows no artifact, revision, record, manager or cache. It is named in the literature.
- **Framework** (`src/framework/`): anything that mentions artifacts, revisions, evidence, publication or caching, and is independent of any domain.
- **Domain**: semantics (evaluators and their observations), IR types, rule tables, cost models, case generators, emitters.

A test of the rule: *could the function be handed to another compiler project as a file with its tests?* If yes it is library. If it needs the framework's records it is framework.

The brief counts a second *lane* as a second use; the library has so far counted a second *client module*, and has accepted two clients in one compiler (liveness: `regalloc.ts` and `coalesce.ts`). The table below says which reading each move satisfies.

### 6.2 What moves, what stays

| Code | Today | Proposal | Clients | Waits for |
|---|---|---|---|---|
| Polynomial normal forms over Z/2ᵏ; congruence of shift amounts | `typed/rules/decide.ts:23-136`, over `Pat \| Tpl` | `stdlib/term/normal.ts`, over any term through a `Signature<T>`; `decide.ts` becomes a client | the rule verifier; J1's selection validator (two modules, two lanes, one domain) | **J1**: its term-generic version is the starting point |
| Running error bound | `tensor/error-bound.ts` | `stdlib/num/error-bound.ts`, taking a format `{ u, eta, max }` and library operator names; the tree walk stays in `tensor/evaluate.ts` | `tensor/evaluate.ts` today; T11's `fma` rule; round 7's tensor cores with a second format | **T11**; the second client is a round 7 lane (D4) |
| Correctly rounded `fma` for binary32 | T11 is writing it | `stdlib/num/binary32.ts` | Tix's evaluator; Typed's `f32.ts` and `mach-interp.ts` if F10's `fma` IR op is taken up | **T11** |
| E-graph (union-find, hashcons, congruence, saturation, extraction, explanations) | `typed/egraph.ts` | `stdlib/term/egraph.ts`, *only with a second client* | `eqsat.ts` only | **J1**: comparing terms "structurally after normalizing subterms" is congruence closure with a theory; if J1's cell built its own hashcons, that is the second client (D3) |
| Strongly connected components | `typed/backend/frequency.ts:53-103` | `stdlib/graph/scc.ts` | `frequency.ts`; the four call graphs' cycle and reachability walks (`inline.ts:91`, `mutate.ts:416`) | — |
| Call graph of a module | four copies in Typed | one function in `typed/parts.ts` (domain: it reads `call` values), over `stdlib/graph` | — | — |
| Dominance frontiers | `typed/ssa.ts:83-105` | stays until a second client; `stdlib/index.ts:29` already lists it as a later module | one | — |
| Bit-vector liveness | `typed/backend/regalloc.ts:172-185` | use `stdlib/flow/liveness` if images stay byte-identical and the cost gate holds; else stay, with the reason in a comment | — | — |
| Scoped maps over a dominator tree | `framework/dataflow/scoped.ts` | `stdlib/graph/` by the dividing rule (it mentions no artifact); one client (`guards.ts`), so it moves only with its file's next change | one | — |
| Solver statuses | `solve` throws, `solveFor` returns `'exhausted'` | both return a status; `sccp.ts:152` reads it | — | — |
| Equation validator | `typed/backend/equations.ts` | stays (one client; round 5's finding) | — | — |
| Seeded generators | `differential.ts:18`, `stdlib/term/verify.ts` `Rng`, Typed's `rng` | not touched: each seed defines recorded evidence | — | — |
| Three canonical-JSON helpers | `evaluate.ts:582`, `cases-strong.ts:355`, `node-pool.ts:66` | use `framework/core/data.ts` `canonical`, where keys stay byte-identical | — | J2 |

The `Signature<T>` reading of normal forms deserves one concrete line, because it is what makes the move honest. Today `polynomial` pattern-matches on Typed's rule form (`'var' in n`, `'constVar' in n`). The library version takes `(sig, term, ring)` and reads `sig.op(t)`, `sig.args(t)`, `sig.constant(t)`; which operators are ring operations (`add`, `sub`, `mul`, `shl` by a constant) is a parameter, because RV32's `slli` and Typed's `shl` are different names for the same one.

## 7. Migration plan

### 7.1 The discipline

Two words from the project's process are used below. A *lane* is one task with its own brief and its own set of files. A *cell* is one agent configuration (a model, a harness, an effort) working on a lane in its own git worktree; a lane may have several cells, and the coordinator merges one.

Every phase follows the same three moves, in this order, so that the baselines stay byte-identical throughout: **add** the new form beside the old (nothing calls it); **adopt** it in each domain, one disjoint file set per lane; **delete** the old form once no caller is left. The acceptance of every lane is the one v7 used:

- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints `no differences`. The baselines record image hashes, instruction counts, the number of edit records per pass, CUDA source hashes and `optimizeTix` revisions (the script's header, lines 6–12). They do not record evidence, so changing the shape of evidence cannot move them; each lane still runs the check.
- The five suites pass, one file at a time; `npm run check` is clean; `node tools/build-site.mjs` builds.
- The lane's own tests: written first by the coordinator as `todo` tests of the correct behaviour, which the lane must flip.
- Two numbers are reported: exported names of `src/framework` (probe 01) and lines of `src/framework` + `src/typed` + `src/tensor`.

Cells follow the matrix as it stands since 2026-11-28: Opus and Codex Sol or Astra for design-bearing work, Pi GLM 5.3 high or DeepSeek Flash xhigh for specified moves, Codex Terra low for small fixes. A lane's size is S (under an hour for an execution cell, one file set), M (one design-bearing file set) or L (a migration across a domain, one implementer).

```mermaid
flowchart TB
  R6["Round 6 merges<br/>J1, J2, T10, T11"] --> P0
  P0["Phase 0: census, law tests as todo,<br/>baselines re-recorded, spike on the types"] --> P1
  P1["Phase 1: evidence<br/>Verdict, Strength, Outcome"] --> P2
  P1 --> P3
  P2["Phase 2: relations and seq<br/>anchor, composeRelation, certificate"] --> P5
  P3["Phase 3: queries<br/>caches onto the runtime"] --> P5
  P4["Phase 4: library moves"] --> P5
  P0 --> P4
  P5["Phase 5: deletions<br/>earlier spelling, bridge, unused surface"]
```

Phases 2 and 3 run in parallel after phase 1: their file sets are disjoint, and only phase 3 edits `analysis-manager.ts`. Phase 4 depends on phase 0 and on round 6 only, so its lanes can run beside any other phase.

### 7.2 Phases and lanes

**Phase 0: preparation (the coordinator, and one spike).**

| Lane | What | Files owned | Size, cell | Acceptance |
|---|---|---|---|---|
| 0A | Probes as tests. Probe 01 becomes `tests/framework/surface.test.mjs` with an allow-list; probe 02 becomes a `todo` test "a chain's certificate names its origin, relation and strength"; `todo` tests for the laws of `all`, `firstDecided`, `composeRelation`, and "stepwise and fused give the same artifact, pairs and evidence" | `tests/framework/` | S, coordinator | tests exist; `todo` ones fail for the stated reason |
| 0B | Census of strategy node kinds, v6 definition categories and runtime features by actual use (imports, not word matches), per area | this ticket's `scripts/` | S, Terra low | a table; decides what phase 5 may move to labs |
| 0C | **Spike on the types.** Port two chains onto prototype `Evidence`, `Relation`, `Outcome` and `seq`: Tix `inline ; split-sum ; lower-cuda`, and Typed's four backend steps in both modes. No deletion. The question to settle with measurements: can a function check, a differential and a v6 contract be one `Check` without losing the manager's records, and what does `fused` cost against `lowerImageValidated` | prototype files under the cell's ticket; read-only on `src/` except additive files | M, three cells: Opus, Sol low, Astra low | 0A's `todo` tests pass on the prototype; baselines unchanged; cost within 5% of today's stepped and validated lowerings |

The spike is the one place where a choice is copied by everything after it, which is where the playbook puts strong cells. Its winner writes lanes 1A and 2A.

**Phase 1: evidence (F48).**

| Lane | What | Files owned | Size, cell | Depends on |
|---|---|---|---|---|
| 1A | `Verdict`, `Strength`, `Evidence`, `all`, `firstDecided`, `byParts`; `differential` returns `Evidence` with `counts`; `CheckResult.ok` derived; the runner records evidence for function obligations; `Outcome` returned, `orThrow` for existing callers | `framework/check/` (new), `contracts/differential.ts` (result types only), `passes/transformation.ts` | M, the spike's winner | 0C; **J2 merged** (it owns `differential.ts`) |
| 1B | Typed adopts: `rules/verify.ts` and `decide.ts` report `Evidence`; `rv32.equations` and `rv32.decodes` say `proved`; `Program.check`, `mutate.ts` `compareOn` and `firstDisagreement` use the differential's tally; J1's fallback becomes `firstDecided` under `byParts` | `typed/rules/verify.ts`, `decide.ts`, `typed/program.ts`, `mutate.ts`, `typed/backend/steps.ts` | M, Sol or Astra medium | 1A; **J1 merged** |
| 1C | Tix adopts: `contract.ts` returns `unknown` for inconclusive elements and for "no conclusive case"; the GPU check that cannot run is `undecided`, not rejected; `optimizeTix` returns each step's evidence | `tensor/contract.ts`, `cuda-contract.ts`, `index.ts` | S, GLM 5.3 high | 1A |
| 1D | Consumers stop digging: `workbench/checked.ts`, `typed/program.ts:305-320`, `cuda-contract.ts:388-403`, and the 13 string matches read `Outcome` | `workbench/checked.ts`, `workbench/programs.ts`, `typed/project.ts`, `typed/sccp.ts` | S, Terra low | 1A, 1B, 1C |

Two behaviours change on purpose in 1C and are tests to update, not regressions: `tests/tensor/passes.test.mjs` pins the rejection of an ill-conditioned and of an all-NaN program (round 5 report §9), which become `undecided`. The published revisions do not change, since `undecided` does not publish either.

**Phase 2: relations and composition (F49).**

| Lane | What | Files owned | Size, cell | Depends on |
|---|---|---|---|---|
| 2A | `Relation` with `observe`, `anchor`, `bound`; `composeRelation`; `origin` as a field of the application; the string spellings accepted and normalized; `seq` with `stepwise` and `fused`; `Certificate`; the correspondence in the check's context | `framework/relation.ts` (new), `passes/transformation.ts`, `strategy/builders.ts`, `strategy/interpreter.ts` | M, the spike's winner | 1A |
| 2B | Typed backend on `seq`: `lowerImageStepped` and `lowerImageValidated` are two modes of one term; `StepRejected` built from the certificate; `traceBack` and `correspondencePairs` move to `ir/correspondence.ts` (round 5's request) | `typed/backend/steps.ts`, `compile.ts`, `run.ts`; `ir/correspondence.ts` (additions) | L, Opus | 2A, 1B |
| 2C | Tix chain: `optimizeTix` and the lowering as one strategy; the certificate on `CudaRun`; T10's and T11's passes declare `within` with their bound | `tensor/index.ts`, `passes.ts`, `cuda-contract.ts`, T10's and T11's pass modules | M, Sol or Astra medium | 2A, 1C; **T10, T11 merged** |
| 2D | Typed pipelines on `seq` and `attempt`: `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's loop; `typed/strategy.ts` deleted or made the only form | `typed/project.ts`, `program.ts`, `sccp.ts`, `strategy.ts`, `workbench/programs.ts` | M, GLM 5.3 high and DeepSeek xhigh, choose by review | 2A, 1D |
| 2E | `decision` in the framework; `planPass` deleted; `fuse`, `loops` and Typed's `variants.ts` choice on it | `passes/transformation.ts` (addition), `tensor/schedule.ts`, `typed/backend/variants.ts` | S, Terra low | 2A |

2B and 2D both touch Typed but in disjoint files. 2D is the lane with the largest baseline exposure: the census and the revisions are produced by exactly the loops it replaces, so its brief names the three loops and requires the baselines check after each one.

**Phase 3: queries (F50).**

| Lane | What | Files owned | Size, cell | Depends on |
|---|---|---|---|---|
| 3A | Runtime: a query body as steps; one evaluation in flight per key; rename `Pass` → `QueryDefinition`, `Compiler` → `QueryRuntime` | `framework/core/runtime.ts`, `types.ts`, `records.ts`, `query.ts`; `labs/lab.ts`, `conformance/01-runtime.ts` (renames) | M, Astra medium | phase 0 |
| 3B | The differential's cases, baseline outcomes and verdicts as queries keyed by tracked reads; `REUSE`, `IN_FLIGHT`, `caseDigest` deleted | `contracts/differential.ts`, `analysis-manager.ts` (the separable path) | M, Opus | 3A, 1A; **J2 merged** |
| 3C | Definitions identified by content; the nine memo maps and the five paired v6 contracts deleted | `contracts/registry.ts`; Typed's `passes.ts`, `evaluate.ts`, `cases-strong.ts`, `backend/run.ts`, `steps.ts`, `compile.ts` (the memo sites only) | M, GLM 5.3 high | 1A, 2B |
| 3D | Tix memos as queries: `scheduleFunction`, the manifest side table; `meaningGate`'s origin references under a key | `tensor/strategy.ts`, `cuda-source.ts`, `contract.ts` | S, DeepSeek xhigh | 3A, 2C |

3B's measure is E1 (the cost of checking one edit) on chess and Candela, against J2's numbers. Its gate: no slower than J2's result on any of the four programs, and the per-hit regeneration gone from the profile.

**Phase 4: library moves (F47).** Each is a two-cell lane of cheap agents, chosen by review, as in v7 phase 2.

| Lane | What | Size | Waits for |
|---|---|---|---|
| 4A | Normal forms into `stdlib/term/normal.ts`; `decide.ts` and J1's validator as clients | S | J1 |
| 4B | SCC into `stdlib/graph/scc.ts`; `frequency.ts` and the call-graph walks on it; one call graph in `parts.ts` | S | — |
| 4C | Error bound into `stdlib/num/error-bound.ts` with a format parameter; `fma` into `stdlib/num/binary32.ts` | S | T11; D4 |
| 4D | Solver statuses: `solve` returns a status; `sccp.ts` reads `solveFor`'s | S | — |
| 4E | E-graph into `stdlib/term/` | S | D3 |

**Phase 5: deletions (F51).** One implementer per lane, after phases 1 to 3.

| Lane | What | Size, cell |
|---|---|---|
| 5A | The earlier spelling: `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync`, `gatedBy`; about 107 test mentions rewritten | M, GLM 5.3 high |
| 5B | The bridge and the domain registries; `applyTransformation*` and `execute*` become `run` and `runSync` | M, Sol medium |
| 5C | The unused surface, by 0B's census: effects, objectives, the transaction body path, unused node kinds, to `src/labs/` or deleted; the two dataflow shims; duplicate names | M, Astra medium |
| 5D | `CheckResult`, `Assurance`, `assuranceOf` and the compatibility views of phase 1 removed | S, Terra low |

### 7.3 What waits for round 6, and how each outcome changes the plan

| Round 6 lane | The plan assumes | If it turns out otherwise |
|---|---|---|
| **J1**: symbolic selection check | It delivers term-generic normal forms and a per-block verdict with a decided share and a sampled fallback | *If J1 kept normal forms in `decide.ts`:* 4A does the generalization itself, and grows from S to M. *If fewer than half the blocks are decided and the check stays off by default:* `firstDecided` keeps its other client (the rule verifier), but lane 1B's J1 part shrinks to reporting. *If J1 built its own hashcons or union-find:* D3 is answered, and 4E has its second client. *If J1 treats range facts as premises:* they go into `Evidence.premises` unchanged; if it left them unrecorded, 1B adds them |
| **J2**: meaning-check cases once | It caches per-closure cases inside `differential.ts` with keys of its own (the smaller of its two options) | *If J2 instead added a separable path for invariants to the manager:* 3B is mostly done, and 3A's steps-bodied query may already exist; 3B becomes a review and a deletion. *If J2 only verified the key once (its step 1):* 3B is the full design, sized M as planned. In both cases 1A waits for J2's merge, because both edit `differential.ts` |
| **T10**: split-K | A `split-k(C)` pass under `tolerance`, and a lowering exact against the split program | *If T10 added a tree-sum construct to the IR:* nothing changes in the core; the relation is still `within` at the origin. *If T10 could not make the lowering exact and checked the kernel under tolerance:* the lowering's relation becomes `within` at the origin too, and the chain is `within ; within`, which the table covers. That outcome would be the first chain with no exact step, and worth a line in the report |
| **T11**: FMA contraction | A `contract` pass under `tolerance`; an exact f32 `fma`; possibly a new bound rule | *If the existing bound already covers contracted programs (the round 6 guide's §8.3 argument):* 4C moves the bound as it is, and adds the `fma` rule only for programs that contain `fma`. *If T11 needed a new rule for checking against the origin:* the `bound` name in the relation distinguishes the two rules, which is what the field is for |

### 7.4 What round 7 needs from the core

- **T7, autotuning under noisy cost.** A choice among variants by a *measured* cost is `choose` with a metric whose value is itself sampled. The decision record should carry evidence of the same shape: a claim ("variant A is faster than B"), a verdict, strength `sampled`, counts. T7 needs measurements cached by source hash and device (queries, phase 3), `decision` in the framework (2E), and it is the lane that decides D6 on staged choice.
- **T12, tensor cores as a checked precision change.** This is a `within` relation at the origin with a bound for another format (binary16 or TF32), then an exact lowering. It needs `Relation.bound` as data (2A), the error bound with a format parameter (4C), and the certificate, because its claim is only meaningful end to end.
- **B2, specializing Candela on its scene buffers.** A specialized program is exact *given* that the static input equals the one it was specialized on. That is a premise (4.3). The meaning check must then draw cases that satisfy the premise, which is the "input specification as data" finding (3.4, item 5); B2 is its forcing client. Candela's size (332 functions) makes the per-closure queries of 3B a precondition for checking it at all.

### 7.5 What round 6 delivered (coordinator's addendum, after the merge at `88b3dee`)

Round 6 merged J1 Opus (IRWB-075-A), J2 Astra (IRWB-076), T10 Opus (IRWB-077-A) and T11 Opus (IRWB-078-A). The Opus cells received placement guidance mid-run (IRWB-074 diary step 3). Against the table in 7.3:

| Lane | What happened | Effect on the plan |
|---|---|---|
| **J1** | Term-generic polynomials over Z/2^w are in `src/stdlib/term/poly.ts`, and `decide.ts` is a thin client with unchanged behaviour. 99.85% of r0 blocks are decided. Range and liveness facts are recorded with `makeDerivation`; the decided share is a `checkCoverage` coverage. J1 built its own hash-consed `Terms` table and a counterexample search (`src/typed/backend/symbolic.ts`). | **4A shrinks to S:** the generalization is done. The hash-consing is a second client next to the e-graph, so D3 can be revisited: the shared piece is a hashcons table, not the whole e-graph. J1's symbolic-then-sampled fallback is `firstDecided`'s first real client (1B). |
| **J2** | It stayed inside `differential.ts`'s existing cache: an optional case-input fingerprint in the key, and digests by part. +35 source lines, 36× on Candela E1. The gated Candela 100-case check passes. | 3B is the full design (move the cache onto the runtime), starting from J2's keys. 1A still edits `differential.ts` after J2, as planned. |
| **T10** | `tensor.split-k` (tolerance) and `tensor.split-max` (exact) are term rules in `src/tensor/split-k.ts`. The lowering is exact against the split program. The lowering option lives in `split-lowering.ts`, not as a parameter of `tensor.lower-cuda`, so the correspondence comes from the unit's manifest, not from the composed schedule chain. | The chain `within ; exact` is the first test of 2A/2C. The lowering-as-parameter fix belongs in 2C. Nested *contiguous* splits need a non-affine extent (BACKLOG T16), which is outside the core; the unmerged Sol cell built a strided tree with explicit additions instead, the round's fastest row sum. |
| **T11** | The exact `fmaF32` is in `src/stdlib/num/fma.ts`. `contract` is three term rules with fused accumulation (`reduce.fused`). Today's bound admits contracted evaluations; `fmaBound` and `fusedSumBound` were added to `tensor/error-bound.ts` for programs that contain `fma`. | 4C moves the bound with its new rules, and **D4 is unblocked.** The chain `within ; exact` is the second 2C client (with `split ; contract ; lower` as a three-step chain). |

**New findings from the round 6 cells:**
- **A rewrite driver in `stdlib/term`.** The library has matching but no "rewrite everywhere, children first" driver, so `passes.ts` holds three copies of the loop and `split-k.ts` a fourth (T11, T10). Add it to 4A.
- **`exprSig` is private.** It lives in `passes.ts`, so `split-k.ts` copies it (T10). It should be exported with the Tix term signature, in 4A or 5D.
- **Checks need declared inputs.** An `ensures` check is not given the application's facts (only `prepare` is), so J1 passes them through a `WeakMap` keyed by the selected value. This is the concrete case for "a check's input specification is data" (3.4), and belongs in 1A's `Check` type.
- **A fallback that bypasses the contract.** J1's sampled fallback repeats `firstDisagreement`'s loop instead of going through the differential contract, so it gets no case reuse. `firstDecided` over two `Check`s removes it (1B).
- **Staging policy in the wrong place.** The refusal to stage a fused sum's terms sits in `emitGroup`, but belongs in `fusion.ts`'s policy with a recorded reason (T11, 2C).
- **A gap in the case streams, twice.** A phase-1 start from −0 escapes the check, because tile padding normalizes −0 (T10). And the merged fused GEMM turned a −0 result into +0 on tile-padded reductions, which the lowering check accepted, because no generated case makes products underflow (found by the round 6 report writer, reproduced on the GB10 at 300×200×77, fixed after the merge; IRWB-074 diary step 5). Both need signed-zero and underflow streams in `contract.ts`. That's not a core concept, but phase 0's law tests should include a case-stream coverage check: which value classes each stream reaches.
- **Width is a per-statement choice.** Splitting where the grid is already full loses time, so the split width should be chosen per statement. That is T7's `choose` with a measured cost (7.4).

## 8. Risks

- **`analysis-manager.ts` is 2,130 lines and three lanes need it** (J2, then 3B, then 3C through the registry). They are ordered, never parallel. If 0B's census shows the transaction path has no domain user, moving it out first (5C's part) would shrink the file before 3B; the coordinator can reorder.
- **Typed's `exact` is not quite an equivalence.** Any two traps agree, and a step limit is undecided. Composition by transitivity is sound for runs that terminate without trapping. A pass that turns one trap into another is "exact" twice over and never noticed. The proposal names the observation so that the weakness is visible; fixing it is F8, outside this round.
- **`fused` and `stepwise` may differ in ways the law does not mention**: which facts are computed when, what is published on failure, timing. The spike measures both against today's two functions before anything is deleted.
- **A sampled `holds` followed by nothing looks stronger than it is.** `firstDecided(symbolic, sampled)` reports `sampled` for a block the proof could not decide. If a report then prints only the chain's verdict, the strength is lost again at the last step. Every consumer in 1D prints verdict and strength together.
- **The plan interpreter is 907 lines and well tested**; 2A changes what its leaves are. The fallback, if the spike finds this costly, is to keep the interpreter and generate the registry inside `run`, which removes the domain-side boilerplate without touching the interpreter. The gain is then smaller: `bridge.ts` stays.
- **Over-abstraction.** The round's measure is deletion. If after phase 2 the two numbers of 7.1 have not gone down, stop and review before phases 3 and 5.
- **Agents editing oracles.** As in v7: every brief forbids touching the IRWB-039 baselines and this ticket, and the scorer checks it.

## 9. Decisions for the user

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Scope of the round | (a) all five phases; (b) phases 0–2 only (evidence, relations, `seq`), leaving caches and deletions | (a), with the stop-and-review after phase 2 |
| D2 | Three strengths or more | `proved > sampled > declared`, with the method as text; or keep distinctions such as exhaustive against symbolic, or "reduced width with an argument" | three; an argument is a premise |
| D3 | The e-graph and the two-client rule | (a) keep the rule: it stays in `src/typed/` until J1 or a Tix lane uses it; (b) move it now because it is domain-independent by construction | (a). Round 5's own conclusion was that saturation does not pay on this IR; moving it would be tidying, not reuse |
| D4 | The error bound and the two-client rule | (a) move after T11 with a format parameter, counting T12 as the second client in advance; (b) wait for T12 | (a): T11 edits the file anyway, and the format parameter is the generalization T12 needs |
| D5 | `unknown` instead of rejection in Tix's `running` rule | adopt in 1C, updating two pinned tests; or keep rejection | adopt; it is also round 5's open decision on `running` as the default rule, which this would make cleaner but does not force |
| D6 | Staged choice | leave `LaunchSelect` in `src/tensor/` this round; or move it into the framework now | leave; decide with T7's design |
| D7 | The v6 contract layer | (a) obligations become `Check`s and the paired v6 definitions go; properties and analyses stay; effects, objectives and the transaction body path go to labs; (b) keep v6 as it is and only add evidence to it | (a), subject to 0B's census and the spike |
| D8 | Renaming the runtime's `Pass` and `Compiler` | rename to `QueryDefinition` and `QueryRuntime`; or leave | rename; two different `Pass` types in one framework is a standing trap for agents |
| D9 | When to start | phase 0 can start now (it changes nothing in `src/`); phases 1–5 after round 6 merges | start 0A and 0B now, 0C on the merged base |

## 10. What was not verified

- **Round 6's code.** Nothing under `.claude/worktrees/` was read. Section 7.3 is written against the round 6 guide's proposals, not against what the cells built.
- **Use counts by text.** Probe 01 matches names as words, so it over-counts use; its "used by neither domain" figures are lower bounds on unused names, and it cannot see a type used only through inference. The node-kind counts in 4.6 are text searches. Lane 0B replaces both.
- **The runtime's in-flight behaviour and its rebuild rule.** `runtime.ts` was read in outline only (its exports, `:601`). Whether it already serializes concurrent requests for one task, and exactly how it validates a cached entry against its dependencies, are for lane 3A to read.
- **Associativity of `composeCorrespondence` as implemented.** It is relational composition by definition; whether the implementation's entry order, reason merging and `maxPairs` budget make `(a;b);c` and `a;(b;c)` equal as values, and not only as sets of pairs, was not tested. Lane 0A's law test should compare pairs.
- **Cost claims.** No timing was measured for this design. The 5% gate in 0C and the E1 gate in 3B are proposals.
- **The line counts of deletions** in 4.8 are estimates from the cited ranges, not from a diff.
- **Parts of the inventory** come from two read-only search agents. Their tables were spot-checked at fourteen sites (listed in the diary, step 4); the rest was not re-read. The Typed agent did not open `select.ts`, `encode.ts` or `regalloc.ts` beyond the lines cited.
- **The literature** is cited from memory of standard sources; no citation was re-checked against the publication for this document.

## 11. References

**Code** (branch `research/r5`, commit `d931a3e`): the tables of section 3. Starting points for a reader: the runner, `src/framework/passes/transformation.ts:312-604`; the differential, `src/framework/contracts/differential.ts`; the two chains, `src/tensor/index.ts` and `src/typed/backend/steps.ts:937-1113`.

**Probes** (this ticket's `scripts/`): `01-export-usage.mjs`, `02-chain-claim.mjs`, `03-verdict-vocabularies.mjs`, each with its `.out.txt`.

**Records:** the v7 plan and handoff (IRWB-039); the round 6 guide (IRWB-074); `BACKLOG.md` F45–F51; the vault reports of 2026-11-28 for v7 and round 5 (round 5 §4.6 and §9 for the concepts its cells asked for); the briefing playbook.

**Literature:**

- S. C. Kleene. *Introduction to Metamathematics*. North-Holland, 1952 (§64, the strong three-valued connectives).
- A. Pnueli, M. Siegel, E. Singerman. Translation Validation. TACAS 1998.
- G. C. Necula. Translation Validation for an Optimizing Compiler. PLDI 2000.
- X. Leroy. Formal verification of a realistic compiler. CACM 52(7), 2009; A formally verified compiler back-end. J. Automated Reasoning 43(4), 2009 (composition of simulations).
- S. Rideau, X. Leroy. Validating Register Allocation and Spilling. CC 2010.
- A. Mokhov, N. Mitchell, S. Peyton Jones. Build Systems à la Carte. ICFP 2018 (correctness, early cutoff, verifying traces).
- M. A. Hammer, K. Y. Phang, M. Hicks, J. S. Foster. Adapton: Composable, Demand-Driven Incremental Computation. PLDI 2014. The Salsa framework's documentation, for queries with tracked inputs.
- E. Visser, Z. Benaissa, A. Tolmach. Building Program Optimizers with Rewriting Strategies. ICFP 1998.
- B. Hagedorn, J. Lenfers, T. Koehler, X. Qin, S. Gorlatch, M. Steuwer. Achieving High-Performance the Functional Way. ICFP 2020.
- M. Willsey et al. egg: Fast and Extensible Equality Saturation. POPL 2021. G. Nelson, D. C. Oppen. Fast Decision Procedures Based on Congruence Closure. JACM 27(2), 1980.
- N. J. Higham. *Accuracy and Stability of Numerical Algorithms*, 2nd ed. SIAM, 2002 (§2.2, §3.3, §4.2).
- C. Fecht, H. Seidl. A Faster Solver for General Systems of Equations. Science of Computer Programming 35(2), 1999.

## 12. The file-structure track (coordinator's addition, after round 6)

The core of section 4 reduces the number of concepts. It does not by itself reduce the size of the files that hold them, and file size has costs of its own here: an agent that must change one method of `analysis-manager.ts` reads 2,130 lines, and two lanes that touch the same file cannot run in parallel. This section measures where the size is, explains why each large file is large, and gives the rule and the lanes for splitting the ones that should be split.

### 12.1 Where the size is

`src/` holds 56,514 lines in 184 files. The ten largest files hold 13,807 lines, a quarter of the total. Probe `scripts/04-function-lengths.mjs` walks every function, method and arrow body with the TypeScript parser and prints those above a threshold (`scripts/04-function-lengths.out.txt`, at 120 lines). The size has four causes, and the right response differs for each.

| Cause | Files (lines) | Needs to be that large? |
|---|---|---|
| **Generated data stored as source** | `typed/rules/evidence.ts` (2,086), `typed/rules/evidence-algebra.ts` (1,496) | As data, yes; as TypeScript, no |
| **One class that owns every responsibility of a layer** | `framework/contracts/analysis-manager.ts` (2,130; the class `AnalysisManager` is about 1,900) | No |
| **A subsystem written as one factory function** | `workbench/workbench.ts` `createWb` (1,082 lines, 32 inner functions), `labs/lab.ts` `runIRLab` (659), `workbench/projects.ts` `makeProjects` (571), `workbench/programs.ts` `makeProgramHandle` (474) | No |
| **An interpreter with one dispatch over a closed set of kinds** | `strategy/interpreter.ts` `executeSteps` (737 lines, 19 node kinds), `core/runtime.ts` `executeSteps` (446), `typed/backend/select.ts` `select` (728, 37 cases) | The first two no, the third mostly yes |

**Generated data.** The two evidence files are written by verifier scripts and say "do not edit by hand". Each record names a rule, its version and the fingerprint of its canonical data, and a test fails when a rule no longer matches its record. They are data. As TypeScript they count toward every measure of the source, appear in every search an agent makes over `src/`, and inflate the line count that this round uses to measure progress (section 7.1).

**One class per layer.** `AnalysisManager` holds, in order of its source: the analysis cache with epochs and the queries by function part (lines 219–990); properties, facts and proofs (990–1240); preservation (1242–1407); objectives (1407); correspondence validation (1441–1527); invariants (1527–1633); and the v6 transaction path, whose `beginFrom` alone is 362 lines and `verifySteps` 162 (1633–2108). The cause is structural: the v6 contract layer was one object that owned all shared state (frames, records, caches, epochs), so each new concept became another method on it. Section 8 already names the consequence: three lanes need this file and must be ordered.

**Factories.** `createWb` returns the workbench's API, and every helper it uses is an inner function that closes over the same mutable state (the focus, the snapshot, the pass registry). The pattern makes the state private, but it also makes the whole subsystem one function: no group of helpers can be tested alone, and the smallest change requires reading the factory.

**Interpreters.** A dispatch over a closed set of kinds is a reasonable form for an interpreter, and its size follows the number of kinds. The strategy interpreter dispatches over 19 plan node kinds, of which six have no domain user by section 4.6's text search (`conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint`). The runtime's `executeSteps` is one method that performs every phase of running a task: the replay check, policy, hooks, dependency validation, canonicalization, derivations and storage. `select` has one case per IR operation; that is the classical shape of instruction selection, and its size follows RV32's operations.

### 12.2 The rule: delete before splitting, and split where it unblocks lanes

Most of the oversize is code that phases 1 to 5 delete: the transaction path (D7), the unused node kinds (5C), the two hand-written backend compositions (2B), the pass loops (2D). Splitting that code first would move lines that are about to disappear, and every move is a merge conflict for the lanes running beside it. The track therefore follows two rules:

1. **Delete first.** A file whose oversize is scheduled for deletion is split, if at all, after that deletion.
2. **Split early only where a split removes an ordering between lanes,** or where the file is pure data. `analysis-manager.ts` is the case of the first kind: split after D7's removal and before phase 3, 3B and 3C can run in parallel. The tensor emitters are a second: T10 and T11 collided in `cuda-source.ts` and `cuda-contraction.ts` in round 6, and round 7's tensor-core lane will touch the same two files.

Every split is a move, not a rewrite: the baselines print `no differences`, the suites pass, the public exports are unchanged (re-exported where they moved), and the lane reports the line counts of the files before and after.

### 12.3 Lanes

| Lane | What | When | Size, cell |
|---|---|---|---|
| **S1** | The two evidence tables as JSON next to the rules, loaded through a typed loader; the verifier scripts write JSON; the fingerprint tests unchanged | now (phase 0) | S, Codex Terra low |
| **S2** | `analysis-manager.ts` split by responsibility into modules that share an explicit state object: the analysis cache with epochs and parts, facts and proofs, preservation, correspondence validation, records and snapshot | after D7's removal of the transaction path, before 3B | M, Sol or Astra medium |
| **S3** | The strategy interpreter as a table of handlers, one function per node kind; the kinds the census finds unused move to `src/labs/` with their handlers | with 5C, after 0B | S, GLM 5.3 high |
| **S4** | The runtime's `executeSteps` as named phase functions (replay, policy, hooks, dependencies, canonicalization, derivations, storage), each testable | with 3A | S, Terra low |
| **S5** | The workbench factories: the closed-over state as one explicit object; the groups of inner functions as modules taking it (builders, strategy API, snapshot and restore, help, API surface) | after 2D and 1D, which edit `programs.ts` | M, GLM 5.3 high and DeepSeek xhigh, chosen by review |
| **S6** | The tensor emitters: launch and host code, kernel bodies and reductions as separate modules | before round 7's tensor-core lane | S, Sol low |
| — | `typed/backend/steps.ts` and `typed/passes.ts` | fall out of 2B (one module per step and a chain) and 4A (the rewrite driver replaces the copied loops; passes by family) | — |
| — | `typed/backend/select.ts`, `typed/backend/equations.ts` | left as they are: one algorithm each, sized by what they implement | — |

## 13. Phase 0 as launched (coordinator, 2026-11-28)

The user asked to launch the round after this design. The decisions of section 9 are taken as the working defaults, which is what phase 0 needs: only D2 (three strengths) shapes the spike's types, and D9 says phase 0 starts now. Phases 1 to 5 begin after the spike reports and the user has seen its result.

| Lane | Ticket | Cells | What |
|---|---|---|---|
| 0A | this ticket | coordinator | the law tests as `todo` (`tests/framework/c0-laws.test.mjs`); the surface count as a reported number |
| 0B | IRWB-080 | Codex Terra low | the census of section 7.2, by imports |
| 0C | IRWB-081-A, -B, -C | Opus; Codex Sol low; Codex Astra low | the spike on the types, two chains, the 5% cost gate |
| S1 | IRWB-082 | Codex Terra low | the evidence tables as JSON |

The spike runs without the GPU: the Tix chain ends in the lowering left owed, so its certificate is `unknown` with an owed reason. That is a case the certificate must express, and it keeps the spike off the shared machine.

### 13.1 What phase 0 found (coordinator, after the merge)

Phase 0 merged the census (IRWB-080), S1 (IRWB-082) and spike cell A (IRWB-081-A, Opus). Spike cells B (Sol low) and C (Astra low) were not merged; their findings are recorded here. All five cells scored clean on their commits: baselines `no differences`, every suite passing, no oracle files touched.

**The spike: which cell, and why.** All three satisfied the nine law tests, changing only names and import paths (`attempt` is taken by `strategy/builders.ts`, so A calls it `attemptStep` and C `tryStep`). They differ on the question the spike existed to settle (item 3 of its brief): can a function check, a differential and a v6 contract all be one `Check`?

| | A (Opus, merged) | B (Sol low) | C (Astra low) |
|---|---|---|---|
| One `Check` for all three | **Yes**, with a publication handle in the check's context: a contract's deferred execution commits at the one publication point and rolls back on any other exit. A test shows the manager's records equal `lowerImageStepped`'s field by field, in both modes | Not without the v6 transaction: a bare evidence-returning check reports the same verdict but silently drops the correspondence requirement | Yes for running a check, no for an evidence-only publication protocol; records compared field by field |
| Stepwise cost against `lowerImageStepped` | 0.90× sum, 0.89× geometric mean (claims only "no slower") | +1.8% median per project | +3.8% median |
| Fused cost against `lowerImageValidated` | 1.42× sum, **1.25×** geometric mean, with the same checks on both sides | +55% median, default checks (the two sides run different checks) | +60% median, default checks |
| Lines added to `src/framework/` | +1,000 | +382 | +420 |

A was merged because it is the only cell that turned the hard question into a mechanism that keeps every record the manager makes today, and because its fused overhead has a profiled cause. Its size is the cost: the round's measure is deletion (section 7.1), and phases 1 to 5 now start 1,000 lines further from it.

**Corrections to section 4.**
1. **`firstDecided` is not monotone in the plain information order** (B and C independently). With an undecided proof followed by a sampled `holds`, the result is `holds/sampled`. Improve only the proof to `fails/proved`, and the result becomes `fails/proved`: a decided verdict changed. This is the intended behaviour, since a sampled `holds` is not knowledge. The claim in 4.3 must be restated over an order in which a verdict of lower strength lies below one of higher strength: `unknown ⊑ x/sampled ⊑ y/proved` for any verdicts x and y. Under that order the combinator is monotone.
2. **`all` on a failure takes the strength of the strongest failing part,** not the weakest (A). One proved counterexample refutes a conjunction, whatever the other parts' strengths. The weakest-link rule of 4.3 holds for `holds` only. Every 0A law still holds under this reading.
3. **The law that the two modes agree holds only when every step that runs is accepted** (A). If an attempted step's check fails, stepwise skips that step and continues; fused rejects the whole run, because its obligations are discharged together. Section 4.6 must state the precondition, or fused must discharge an attempted step's obligations separately.
4. **A differential run as a bare `Check` is recorded nowhere in the manager** (A). Nothing is lost on these chains, because J1's fallback had no record before either. Lane 1A decides whether the runner records every obligation's evidence, which is what the certificate needs.
5. **`owed` applies only to steps declared `external`** (A: `lowerStep` is `external: 'gpu'`). Tix's two meaning gates therefore still run without a GPU, and only the step that needs a device is left owed.

**The fused cost, and where its fix belongs.** A's profile attributes the excess to representation, not to checking: fused makes every machine stage an artifact with a completed correspondence, while `lowerImageValidated` keeps the stages as plain values, and the checks cost the same on both sides. Lane 2A should complete a step's correspondence only when it is read, and give fused-mode checks the stages as values. One cost is unattributed and is 2A's first profiling target: on chess-search, the end-to-end check costs 3.75 s of CPU inside the chain, against 2.5 s for the whole of `lowerImageValidated`.

**The census (IRWB-080, Terra low).** By imports, with the TypeScript checker: 348 of 516 defining symbols in `src/framework` and `src/stdlib` are imported by neither Typed nor Tix. The design's 262 of 404 was a word-match count at an earlier revision, in different units. The six node kinds of 4.6 (`parallel`, `conditional`, `forEach`, `verify`, `checkpoint`, `scope`) have no builder call in either domain; only labs and tests use them. `beginTransformation` and `verifyTransformation` are used by labs and tests only, which confirms D7's premise. The cell calls its census preliminary, not deletion-grade: computed and dynamic uses are listed in its JSON but not fully resolved, and member references are candidates whose receivers must be checked. Lane 5C must review its rows before deleting.

**S1 (IRWB-082, Terra low).** The evidence tables are JSON, loaded by typed loaders with the same exports, with `resolveJsonModule` in `tsconfig.json`. 67 rule records and 40 algebra records are identical to the originals. TypeScript under `src/` went from 56,514 to 52,952 lines (−3,562).

### 13.2 Corrections from the phase 0 report writer

The vault report for phase 0 (report 17) traced every number to the cells' own reports and found these errors in this document and in the coordinator's records:

1. **The cost gate, stepwise.** Section 13.1 says fused mode failed the gate in all three cells, which leaves stepwise reading as a pass everywhere. It was not. Under a per-project gate, B's stepwise exceeded 5% on 13 of 50 projects and C's met it on only 27 of 50 (C's report: "a gate applied to every project fails for both modes"). Only A's stepwise passes, and only by its aggregates: CPU 0.897 by sum, 0.893 by geometric mean.
2. **B's rename** of `attempt` is `attemptChain` (section 13.1 named only A's and C's).
3. **The earlier pass spelling has callers outside the framework.** Section 4.5 says `PassLike`, `applyPass` and the rest have no caller in `src/` outside the framework. `PassLike` is imported by `src/tensor/index.ts:76` (`tixAlgorithm`), and `applyPass` by `tools/mutation-score-candela.mjs:33`; both confirmed by grep. Lane 5A must port both.
4. **The certificate's bound.** Section 4.6's example names the bound `higham-running/binary32`. A's built certificate names `tix.fixed/binary32`, because it kept `optimizeTix`'s default rule (`fixed`), while B and C selected `running`. The bound that ran is the one recorded, which is correct; the example assumed D5's rule.
5. **BACKLOG F48 and F51** repeated the coordinator's first leads, which section 3.4 had already corrected:
   - Typed's step-limit inconclusive cases go through the framework's hook (lead 2).
   - The two `Solution` types are different shapes (lead 5).
   - The domains use nine entry points, not five (section 3.1).
   
   The BACKLOG is corrected.
6. **The project count.** IRWB-081-A's diary step 1 says its probe 01 ran on "all 40 projects". The corpus has 50 (`projectIds()`), and its cost tables list 50.

## 14. Phases 2–4 as run, and phase 5 revised (coordinator, 2026-11-30)

### 14.1 Where the round stands

| Phase | Ticket | Outcome | Exported names | Lines (framework + Typed + Tix) |
|---|---|---|---:|---:|
| cleanup before phase 2 | IRWB-093 | the old pass spelling, the labs-only contract surface, the interpreter as a handler table, dead exports and shims; 5A and 5C done early | 459 → 384 | — → 42,220 |
| 2, relations and composition | IRWB-099 | the chain on the runner's phases; certificates; Typed's backend, its pipelines and `optimizeTix` on the chain; `decision` | 384 → 377 | 42,220 → 42,106 |
| 3, queries (lean, the user's choice) | IRWB-108 | registry identity by content; `either` for two checks of one claim; Tix side tables deleted, CUDA verdicts keyed by host; the eight memo maps deleted. 3R, 3B, 3D's queries and S2 deferred | 377 → 378 | 42,109 → 42,142 |
| 4, library moves | IRWB-083 (in phase 1) | 4A, 4B, 4C done; 4D dropped (F51, its premise did not hold); 4E stays in Typed (D3) | — | — |

Phase 3 ended with both measures slightly up, so the stop rule of section 8 applied, and the user and the coordinator reviewed the round's target before phase 5.

### 14.2 The measure, revised

**The target of 269 exported names is dropped** (the user, 2026-11-30: "the 269 was whatever, just an arbitrary target from a while ago"). The count of exported names in `src/framework` was a proxy for the API's size, and phase 3 showed where it fails: unexporting fourteen public vocabulary types would have lowered it without narrowing the API, and 153 of the 378 names are used only between framework modules, which TypeScript requires to be exported. Two measures replace it:

1. **The public barrel.** `src/framework/index.ts` exports exactly the domain-facing API: what `src/typed`, `src/tensor`, `src/workbench`, `src/labs` and `tools/` use. Domains import only from it (a test checks that no file outside `src/framework` imports a framework module by any other path). The measure is the barrel's size, and a change to it is a change to the API, visible in review.
2. **Duplicate paths.** For each concept, the number of spellings that still exist. Three concepts have two each at `p3-done`:

| Concept | The spelling that stays | The spelling that goes |
|---|---|---|
| running a transformation | the chain's `run` / `runSync` over the runner's phases (§4.6, phase 2) | the bridge (`passes/bridge.ts`, the domain registries) and `applyTransformation*` / `execute*` as separate entry points |
| a check's result | `Evidence` (`check/evidence.ts`) | `CheckResult`, `Assurance`, `assuranceOf` and phase 1's compatibility views |
| an obligation | a `Check` | a paired v6 contract wrapping one differential (`typed.optimization` and its version 2, `typed.lower-rv32`, `rv32.select`, `tensor.lower-cuda`) |

Lines of `src/framework` + `src/typed` + `src/tensor` stay as the second number, as before.

### 14.3 Phase 5, revised: one spelling per concept

| Lane | What | Finish line | Character |
|---|---|---|---|
| 5P | the public barrel and the import test | every domain imports from `src/framework/index.ts` only; the barrel lists what they use | mechanical, first |
| 5B | one runner: the bridge and the domain registries onto `run` / `runSync`; `applyTransformation*` and `execute*` folded in or kept as thin, documented aliases of the chain with one step | the bridge deleted; one runner entry per driver | design-bearing |
| 5D | evidence is the only result shape | `CheckResult`, `Assurance`, `assuranceOf` and the compatibility views deleted, or `CheckResult` kept only as the input shape a check function may return, converted at one place | design-bearing |
| 5E | obligations are `Check`s: the five paired v6 contracts deleted | no `defineTransformation` in the domains that only wraps a differential; the coverage requirements (`covers`, `kernels`) and the execution records that tests read are carried by the runner or by a coverage check | design-bearing; moved here from phase 3 (IRWB-108 finding 13) |

Each lane's acceptance is the round's: the baselines show no differences, every suite passes, the GPU suites at merge. The phase ends when each concept in §14.2's table has one spelling, followed by the census and cleanup (now a fixed last step of every phase).

### 14.4 After phase 5: stop consolidating

The core was designed for three round 7 clients (§7.4): T7 (autotuning: `decision` with a measured cost), T12 (tensor cores: a `within` relation with another format's bound) and B2 (Candela specialization: premises and per-closure caches). Building them is the test of the core. The deferred work is pulled in by them, not pushed in ahead: 3R and 3B (caches as queries) with B2; fused tolerance when a fused caller tolerates a refusal; S2, S5 and S6 when a lane needs the split.
