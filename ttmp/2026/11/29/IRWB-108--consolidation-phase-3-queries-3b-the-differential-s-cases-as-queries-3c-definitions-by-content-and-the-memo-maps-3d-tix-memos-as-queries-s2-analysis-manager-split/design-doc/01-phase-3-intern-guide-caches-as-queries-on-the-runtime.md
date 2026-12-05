---
Title: 'Phase 3 intern guide: caches as queries on the runtime'
Ticket: IRWB-108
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
Summary: "Intern guide to phase 3 of the IRWB-079 consolidation round, written against research/r5 at 2a3c25d (p2-done plus the checkLowering fix). It explains the query runtime (definition, key, evaluation, cache, replay, records, in-flight scope), the analysis manager after K2 with its line ranges, the differential contract with J2's keys and digests, the registry and its identity rule, and every memo map and side table in the framework, Typed and Tix; it traces a chess-search O2 compilation, one E1 edit and a Tix lowering through them with five probes. Its main findings: the runtime can store only canonical JSON, which the differential's cases, the Tix samples and the schedules are not, so a runtime lane (3R) must come first; J2 already removed the per-hit regeneration on Typed's path, and J2's absolute E1 numbers cannot serve as the gate; 3B needs neither the manager's separable path nor the manager's runtime; the nine memo maps are eight, and deleting the five paired v6 contracts is an obligation-model change for phase 5; the proposed structuredClone fix breaks canonical and immutable. It proposes three waves (3R, S2, 3C-1, 3E; then 3B, 3C-2, 3D, F1; then the census and cleanup), recommends a minimal S2 because a full split adds about thirty exported names, lists 28 findings (8 blocking), and estimates that phase 3 moves the names by -9 to +4 and the lines by -105 to +185, so only a deliberate cleanup moves both down."
LastUpdated: 2026-11-29T21:30:00-05:00
WhatFor: "Writing and reviewing the briefs of phase 3's lanes (3R, S2, 3B, 3C-1, 3C-2, 3D, 3E, F1, the census and cleanup), choosing their waves and cells, writing their todo tests, and measuring E1 against a paired base."
WhenToUse: "Before writing any phase 3 brief or todo test; when a cell asks what a cache, a query, a part or a fingerprint means here, which files it owns, or what a baseline records; when merging phase 3 lanes and applying the stop-and-review rule after the phase."
---

# Phase 3 intern guide: caches as queries on the runtime

This guide was written against branch `research/r5` at commit `2a3c25d`: tag `p2-done` plus one fix (`checkLowering` forwards `split`). Every line reference was read there. Three labels are used. **Exists** marks what the code does today. **Proposal** marks a design for a lane to build, test or reject. **Not verified** marks a claim resting on a document, a word search or a measurement under load (section 13). "The design" is IRWB-079's design document (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md`); "the phase 2 guide" is `ttmp/2026/11/29/IRWB-099--*/design-doc/01-*.md`; "report 18", "report 19" and "report 20" are the vault reports on phase 1, the cleanup and phase 2 (`go-go-parc/Projects/2026/11/29/`); "J2" is round 6's lane IRWB-076 (`ttmp/2026/11/28/IRWB-076--cache-meaning-check-cases/`).

Five probes in this ticket's `scripts/` were run against a fresh `npm run build` of `2a3c25d`, at a load average of about 1.3 on an 8-core machine. Each has its `.out.txt` beside it.

| Probe | What it shows |
|---|---|
| `01-memo-census.mjs [project] [tix]` | every module-level `Map` and `WeakMap` of `dist/`, counted while three workloads run (a chess-search O2 compilation and its image, one E1 edit, a Tix lowering); then the cost of a hit and a miss of each definition memo |
| `02-e1-one-arm.mjs [--profile] …` | E1 at this checkout with J2's method (controlled chess sizes 29, 40, 50 and Candela), one arm only, with a CPU profile of the warm edits |
| `03-open-items.mjs` | the coordinator's open items: the fused stage under nine operations, and the proposed replacement; the elimination certificate; whether the values phase 3 would store are canonical data |
| `04-surface-of-phase-3-files.mjs` | exported names by the `c0-laws` rule, the three line counts, and the names of every framework file phase 3 touches with their users outside the framework |
| `05-manager-growth.mjs [project]` | what `manager.snapshot()` costs and holds after one, two and three pipeline runs on one `Program` |

## 1. What phase 3 is for

The IR Workbench is a compiler framework in TypeScript with two compilers built on it. **Typed** is a small statically typed language compiled to 32-bit RISC-V; **Tix** is an index-notation tensor language compiled to CUDA. Every compilation step is a *transformation*: versioned code that makes a candidate from an input artifact, which the framework's runner checks and then publishes. Checking is expensive. Typed's meaning check, for example, runs the original program and the candidate on 40 generated inputs per function and compares results, traps and memory. So the system caches. It caches analyses, the meaning check's inputs ("cases"), the original program's outcomes on them, and the verdicts on each case; it caches definitions of checks, the schedules of Tix functions, and the kernel lists of emitted CUDA sources.

The framework has one general mechanism for caching: the *query runtime* (`src/framework/core/runtime.ts`). A query is a registered function whose reads are recorded, and whose result is reused while what it read is unchanged. The runtime says why it reused a result, bounds how many it keeps, and stops recomputation early when a recomputed result equals the old one. In the framework and the two domains, only one subsystem uses it (labs and the conformance examples are the other users): the analysis manager answers Typed's six analyses through it, one query per function (F44, IRWB-069). Every other cache is a hand-written map with its own key, its own bound and no record. The design's position (4.2) is that such a cache is a defect: a cache is a function of tracked inputs, and the runtime is where such functions live.

Phase 3 moves the caches onto the runtime. Its lanes, from the design's table (7.2) and file-structure track (12.3):

- **3A** (done in phase 1, IRWB-091): a query body written as steps, one evaluation in flight per key, the renames `Pass` → `QueryDefinition` and `Compiler` → `QueryRuntime`.
- **3B**: the differential's cases, baseline outcomes and verdicts as queries keyed by tracked reads; `REUSE`, `IN_FLIGHT` and `caseDigest` deleted; E1 measured against J2.
- **3C**: definitions identified by content; the memo maps and the five paired v6 contracts deleted.
- **3D**: Tix's memos as queries: `scheduleFunction`, the manifest side table, the meaning gate's origin references.
- **S2**: `analysis-manager.ts` split by responsibility into modules that share an explicit state object.

**The headline of this guide is that the runtime cannot yet hold what phase 3 wants to put in it.** A query's result becomes an artifact, and an artifact's value must be canonical JSON: plain records and arrays, finite numbers, no accessors (`core/data.ts:133-179`). The meaning check's cases carry `Uint8Array` memories, its outcomes `Uint8Array` bytes, a Tix gate's samples `Float64Array` data, and a schedule result has accessors (probe 03). So before 3B or 3D can delete a hand-written cache, the runtime needs values identified by a declared fingerprint, and in-flight sharing across runs (3A left it per run). This guide proposes that work as its own lane, **3R**, in wave 1. Three further results change the plan: J2 already removed the per-hit regeneration on Typed's path, so 3B's gate must be restated (finding 3); 3B needs neither the manager's separable path nor its runtime (findings 6–7); and deleting the paired v6 contracts changes what the runner records, which is phase 5's obligation-model work, not a cache (finding 13).

```mermaid
flowchart LR
  subgraph W1["Wave 1"]
    R["3R: values with a fingerprint,<br/>in-flight across runs<br/>core/runtime.ts, types.ts, data.ts"]
    S["S2: analysis-manager.ts split<br/>contracts/manager/*.ts"]
    C1["3C-1: definitions by content<br/>contracts/registry.ts"]
    E["3E: two checks of one claim<br/>check/evidence.ts, strategy/chain.ts,<br/>typed/backend/chain.ts"]
  end
  subgraph W2["Wave 2"]
    B["3B: the differential on queries<br/>contracts/differential.ts, typed/evaluate.ts,<br/>tensor/cuda-contract.ts, manager/verification.ts"]
    C2["3C-2: the memo maps deleted<br/>typed passes, cases-strong,<br/>backend run, steps, compile"]
    D["3D: Tix memos<br/>tensor strategy, contract,<br/>cuda-source, cuda-runtime, index"]
    F["F1: the fused stage clonable<br/>passes/define-pass.ts, core/data.ts"]
  end
  subgraph W3["Wave 3"]
    Z["census and cleanup<br/>(coordinator; a fixed last step)"]
  end
  R --> B
  R --> D
  R --> F
  S --> B
  C1 --> C2
  B --> Z
  C2 --> Z
  D --> Z
  E --> Z
  F --> Z
```

3R, 3C-1, 3E, F1 and the fixed wave 3 are this guide's proposals; they are not in the design's table.

## 2. The system at `2a3c25d`

This section explains every part phase 3 changes, in the order they depend on each other, and then traces one compilation through them.

### 2.1 Two kinds of memo, and the rule this guide uses

A search for `new Map(`, `new WeakMap(` and `new Set(` at module level over `src/framework`, `src/typed` and `src/tensor` finds about a hundred tables. Most of them are not what phase 3 is about, and an intern who treats them all alike will delete the wrong ones. Two kinds must be told apart.

An **attribute memo** is a `WeakMap` keyed by an immutable object, holding something computed from that object alone: the canonical text of a frozen record (`TEXT`, `core/data.ts:16`), the hash of a function part (`HASHES`, `typed/parts.ts:118`), the store built over a program value (`storeCache`, `typed/ir.ts:520`). It is a lazily computed field of its key. It cannot go stale, because its key cannot change; it cannot grow past its keys, because they are weakly held; and it needs no record, because it can only ever answer one value. Attribute memos stay.

A **content-keyed table** is a `Map` keyed by a string the author computed from some inputs: `meaningChecks` keys by the JSON of the check's parameters (`typed/evaluate.ts:582`), `REUSE` by the check's id, version, seed, count and a "baseline key" (`differential.ts:167`, `:234`), `scheduleWith`'s memo by `JSON.stringify([fn, fuse])` (`tensor/strategy.ts:280`). Its correctness rests on the author's promise that the key covers everything the value depends on. Its size is bounded only if the author bounded it. It records nothing, so a reused value cannot be explained. These are the caches the design calls defects, and the ones phase 3 moves or deletes.

Two further kinds are neither: **registries** (`leafSchemas`, `strategy/validation.ts:30`; `USER_PASSES`, `typed/builder.ts:108`), which hold what callers registered, and **transport state** of the worker pool (`typed/parallel/node-pool.ts:83`, `meaning-worker.ts:17-21`), which remembers what a worker thread has already been sent. Section 2.7 lists the tables phase 3 must know about, with their kinds.

### 2.2 The query runtime (exists)

**A query is defined** by a `QueryDefinition` (`core/types.ts:91-101`) and registered on a `QueryRuntime` (`core/runtime.ts:101-441`). Its result has an *IR kind*, a named validator for the values it produces (`IRKind`, `types.ts:32-39`), registered first:

```ts
// core/types.ts:91-101
export type QueryDefinition<P = unknown, T = unknown> = {
  readonly id: string; readonly version: string; readonly kind: string; readonly description: string;
  readonly role?: 'transform' | 'analysis' | 'strategy'; readonly cache?: boolean;
} & (
  | { run(context: PassContext, params: P): T | Promise<T>; steps?: never }
  | { steps(context: PassContext, params: P): Steps<T>; run?: never }      // 3A: a body as a generator
);
// core/runtime.ts
registerKind<T>(kind: IRKind<T>): void;                           // :141
register<P, T>(pass: QueryDefinition<P, T>): void;                 // :148, refuses a second id
replacePass<P, T>(pass: QueryDefinition<P, T>): void;              // :156, needs a new version
setInputs(inputs: Record<string, unknown>): this;                  // :218
run<T>(label, action: (run: CompilationRun) => Promise<T>, options?): Promise<{ value: T; run }>;   // :258
runSync<T>(label, action: (run: CompilationRun) => T, options?): { value: T; run };               // :276
static *querySteps<T>(runtime, label, root: (runId) => Task, options?): Steps<{ value: T; run }>;  // :668
```

**A query is keyed** in two layers. A *task* (`Task { id, pass, params }`, `types.ts:6-10`) names one logical evaluation: its `id` is a name the caller chooses, `pass` the query's id, and `params` canonical JSON. Within one run, a task id may stand for only one `(pass, params)` (`admit`, `runtime.ts:720-740`). Across runs, the cache keeps any number of *entries* per task id (`byTask`, `:113`), each stored under `fingerprint({ task, passVersion, schemaVersion, dependencies })` (`storeResult`, `:1221-1226`). An entry is reused when its recorded dependencies still hold, not when a precomputed key matches.

**A query is evaluated** inside a *run*. `beginRun` (`:236-256`) snapshots the runtime's inputs (`inputs: this.inputSnapshot ??= immutable(this.inputs)`, `:242`) and the registry, so a run sees one consistent world. The body reads through its context: `ctx.read(key)` reads an input and records `{ type: 'input', key, value, fingerprint }`; `ctx.require(task)`, `requireNow(task)` and `requireSteps(task)` resolve a child query and record `{ type: 'task', task, fingerprint: artifact.revision }` (`dependencyContext`, `:862-933`). `executeSteps` (`:810-854`) is the lifecycle 3A and S4 left: begin the invocation record, run a policy's `before`, try replay, run the body, canonicalize, accept, store.

```mermaid
stateDiagram-v2
  [*] --> Admitted: resolve(task) / admit (line 720)
  Admitted --> Done: completed in this run (line 745)
  Admitted --> Waiting: pending in this run (line 748)
  Waiting --> Done
  Admitted --> Replay: executeSteps (line 810)
  Replay --> Hit: some entry's inputs and children unchanged (lines 1028-1172)
  Replay --> Body: no entry matches (record.cache.changes says why)
  Body --> Canonical: immutable(result), kind.validate, fingerprint (lines 538-559)
  Canonical --> Stored: storeResult, LRU (lines 1199 and 420-440)
  Hit --> Done: publishReplay (line 1174)
  Stored --> Done
```

**A result is cached** as a `CacheEntry` (`:43-59`): the artifact, the dependencies the body recorded, and its decisions, diagnostics, metrics and derivations, which a hit replays into its own record. The cache is a least-recently-used map bounded by `maxCacheEntries` (default 2,048, `:132`); `maxRuns` bounds how many finished runs' records are kept (default all, `:133`).

**A result is invalidated** by nothing explicit. `checkReplay` (`:1028-1080`) walks the task's entries, most recent first, and `replayChanges` (`:1082-1172`) compares each: same query id, version, output schema and parameters; then every recorded input (by `Object.is`, else by fingerprint, `:1133-1136`); then every recorded child, resolved again and compared by revision (`:1145-1167`). This is a *verifying trace* in the terms of Mokhov, Mitchell and Peyton Jones (*Build Systems à la Carte*, ICFP 2018). Because an artifact's revision is a hash of its content (`revisionOf`, `data.ts:205-225`), a child that is recomputed and gives the value it gave before leaves its parent's entry valid: *early cutoff*.

**Every evaluation is recorded.** An `InvocationRecord` (`core/records.ts`) says whether the task was `executed`, `cached` or `failed`, with `cache.reason`, `cache.changes` and `originInvocation`. `Queries` (`core/query.ts:17`) is a read-only view over those records (`why`, `explainCache`, `lineage`, `compare`). Note the name: in this code base `Queries` is the record view, not a set of query definitions.

Two limits of the runtime matter to phase 3.

- **Values must be canonical JSON.** `canonicalize` (`:538-559`) calls `immutable(result)`, which rejects typed arrays, `Map`, non-finite numbers and accessors, and turns `-0` into `0` (`data.ts:133-179`). The module's own header says it: "All persisted values must be finite, acyclic JSON data" (`types.ts:3`). The analysis manager's kind `contracts.analysis.value` has a validator that accepts anything (`analysis-manager.ts:222-227`), but `immutable` still runs.
- **In-flight sharing is per run.** `CompilationRun.pending` (`:563`) holds a promise per task id, and `resolve` (`:742-766`) joins it. Two runs that ask for the same task at the same time evaluate it twice. 3A measured this (report 18, section 6.4: "Two overlapping runs with the same key and inputs, result caching off, made two evaluations"). The differential's `IN_FLIGHT` is process-wide.

What 3A left otherwise: the renames are done (`QueryDefinition`, `types.ts:91`; `QueryRuntime`, `runtime.ts:101`), and S4's phase functions are in place (`executeSteps` is 45 lines). The older vocabulary remains in names nobody asked 3A to change: `PassContext`, `PassPolicy`, `register(pass)`, `replacePass`, the `passes` map, the record fields `passId` and `passVersion`, `CompilationRun`, `CompileError`, `CompilerOptions` and the field `compiler`. None blocks phase 3.

### 2.3 The analysis manager after K2 (exists)

`AnalysisManager` (`src/framework/contracts/analysis-manager.ts`, 1,722 lines, not the design's 2,130: K2 folded the transaction path, report 19 section 5) is the v6 contract layer's one object. It owns all shared state:

| Field | Line | What it holds | Bound |
|---|---:|---|---|
| `registry: ContractRegistry` | 189 | definitions by id and version (section 2.5) | none |
| `store` | 190-195 | `analyses` and `facts` by key, and `analysisHistory`, `factHistory` by record id | none |
| `executions`, `events` | 196-197 | every contract execution and event | none |
| `epochs` | 198 | explicit invalidation counters by definition and subject | none |
| `runtime` | 199 | the `QueryRuntime` for separable analyses, made on first use (`:217-219`): 16,384 entries, 64 runs (`:145-146`) | LRU |
| `partsByRun` | 201-204 | per request, the parts by input name and what ran (a side channel to the part queries) | deleted per request |
| `partQueries` | 205-208 | the task objects per analysis and artifact, kept between requests | none |
| `serial` | 209 | the id counter | — |

Its responsibilities, in source order:

| Responsibility | Lines | Main members |
|---|---|---|
| imports, `ContractError`, `Store`, `Frame` | 1-63 | |
| separable analyses: types, `separable`, part-query constants | 65-186 | `SubjectPart`, `Partition`, `Separation`, `separable` (:107), `PartsReport` |
| the query runtime and answering by parts | 213-359 | `queries`, `makeQueries` (:220-276), `answerByParts` (:281-359) |
| frames, events, epochs, keys, dependency validity, the contract context | 360-610 | `snapshotArtifact`, `event`, `freshFrame`, `epochKey`, `analysisKey`, `validDependencies` (:483), `context` (:522-585), `reusable` |
| analyses | 611-815 | `analyse`, `analyseSync`, `analyseSteps`, `analyseFrom` (:646-759), `hasAnalysis`, `invalidate` |
| properties, facts, proofs | 816-1062 | `check`, `checkFrom` (:826-930), `properties`, `explainProperty`, `declare`, `recordProof` |
| preservation | 1063-1227 | `preserve*`, `preserveFrom` (:1105-1227) |
| port and correspondence validation | 1228-1329 | `validatePorts`, `validateCorrespondence` |
| invariants | 1330-1435 | `checkInvariant`, `invariantFrom` (:1343-1405), `condition` |
| contract verification (the folded transaction path) | 1436-1699 | `verifyTransformation`, `…Sync`, `verifyTransformationSteps` (:1475-1699) |
| the snapshot | 1700-1721 | `snapshot` |

**How the manager uses the runtime.** A separable analysis is answered by `answerByParts` (`:281-359`). For each part of the subject (for Typed, a function), it makes one task of the query `contracts.analysis.part` whose input is named `part:<partition>/<kind>/<artifact>/<part>` and set to the part's fingerprint, and one task of `contracts.analysis.whole` that requires them all and combines. The part query's body reads its input, then takes the part's *content* from `manager.partsByRun.get(ctx.runId)` (`:238-239`): the tracked read is the fingerprint, the content travels beside it. The correctness of that arrangement is the partition's law, that a part's fingerprint is equal exactly when its content is (`:66-80`). Phase 3's differential queries need the same arrangement (section 6.2).

**How a contract is verified.** `verifyTransformationSteps` (`:1475-1699`) creates an overlay store and a frame, pushes an execution record, checks input ports and `requires`, output ports, correspondences, preservations, `ensures` and `establishes`, and returns a `PreparedTransformation` whose `commit` re-validates the frame's dependencies and applies the overlay (`:1676-1693`). On a rejection it calls `fail(error)` and rethrows the error (`:1663-1665`); the execution record is in `this.executions` but not in what the caller receives. That is why the runner's `contractSteps` numbers its calls per manager (`invocations`, `check/application.ts:174`) and, on a rejection, finds the execution with `manager.snapshot().executions.find(x => x.invocationId === invocationId)` (`:240`), a deep copy of the manager's whole history. Probe 05 times that copy on chess-search: 6.5 ms after one O2 run, 1.5–2.3 ms after further runs, with 10, 31 and 39 executions and 47, 138 and 185 events. It is cheap at this scale; the defect is the lookup by id in a copy, not its cost.

**Report 20's open item for this file.** A fused chain whose two steps each hold a contract execution can commit the first and then refuse the second at publication, because the manager commits one prepared execution at a time (report 20 section 2.9, 11.4). The proposed fix is a batch commit with one dependency preflight, in the verification code. No lane of the design holds it; section 10 places it.

### 2.4 The differential contract and its cache (exists)

A *differential* is a check that runs a baseline artifact and a subject artifact on the same generated cases and compares their outcomes. `differential(spec)` (`contracts/differential.ts:116-143`) packages a `DifferentialSpec` as a v6 invariant whose `check` returns `CheckResult` with a `DifferentialEvidence` (verdict, strength `sampled`, counts per case, counterexamples). The spec, abridged (`:41-91`):

```ts
interface DifferentialSpec<P extends Ports, Case, Outcome> {
  id; version; description; inputs: P;
  baseline: keyof P;  subject: keyof P;  count: number;  seed?: number;  random?: (seed) => () => number;
  cases(inputs: PortValues<P>, random: () => number, count: number): readonly Case[];
  run(side: 'baseline' | 'subject', value, kase: Case, inputs: PortValues<P>): Outcome;
  compare(baseline: Outcome, subject: Outcome, kase: Case): CaseComparison | boolean;
  inconclusive?(outcome: Outcome): boolean;   describeCase?(kase): unknown;   maxCounterexamples?: number;
  baselineKey?(inputs): string | undefined;        // the cases and baseline outcomes are a function of the spec and this key
  caseInputsKey?(inputs): string;                  // J2: a complete fingerprint of the generator's inputs
  subjectKey?(subject, kase, inputs): string | undefined;   // a case's subject outcome is a function of the case and this key
  decide?(inputs, cases, todo: readonly number[]): Promise<readonly Decided[]> | undefined;   // e.g. worker threads
}
```

**The cache.** With a `baselineKey`, `prepare` (`:226-256`) keeps one `Reuse` per key in the module-level `REUSE` map (`:160-170`):

```text
key      = JSON.stringify([spec.id, spec.version, seed, spec.count, baselineKey(inputs), caseInputsKey(inputs)])   (:234)
Reuse    = { key, cases, caseDigest, outcomes: unknown[] /* baseline outcome by case index */,
             verdicts: Map<`${index}\0${subjectKey}`, Decided> }
bound    = REUSE_MAX = 4 keys, least recently used out (:170, :254)
on a hit = if caseInputsKey is undefined: generate the cases again and compare caseDigest, else throw  (:237-241)
on a miss= generate the cases and compute caseDigest (:244-251), even when caseInputsKey is defined
```

`caseDigest` (`:189-224`) is a tagged encoding that keeps what canonical JSON loses: typed-array bytes, `-0`, `NaN`, `bigint`, `Map`, `Set`, `Date`; it hashes each case and then the list (J2's fix for Candela's `RangeError`, F46). `memoKeys` (`:339-351`) computes one verdict key per case from `subjectKey`. `differentialSteps` (`:390-428`) replays known verdicts, collects the rest as `todo`, hands them to `spec.decide` when one is installed, joins an identical batch already in flight through the module-level `IN_FLIGHT` map (`:169`, `:407-424`), and otherwise decides each case with `decideCase` (`:265-284`), which runs the baseline once per case index (keeping it in `reuse.outcomes`) and the subject every time. `tally` (`:287-336`, private) counts in case order. `STATS` (`:181`) counts sides run and verdicts replayed; `setDifferentialReuse` (`:173`) turns the whole cache off for tests and measurements.

**J2's keys.** Only two specs declare a `baselineKey` (grep of `src/`):

| Spec | `baselineKey` | `caseInputsKey` | `subjectKey` | Per-hit regeneration |
|---|---|---|---|---|
| `typed.meaning-kept` (`typed/evaluate.ts:604-657`) | origin kind, schema and revision (`:647`) | the configuration's SHA-256 and the origin revision (`:648`) | `closureKey(candidate, c.fn)` (`:649`) | no (J2) |
| `tensor.cuda-meaning` (`tensor/cuda-contract.ts:318-384`) | `[baseline.revision, fn, modes(subject.kernels)]` (`:349`) | none | `[subject.revision, profile]` (`:351`) | **yes**: every hit regenerates and digests |

J2 (IRWB-076) made three changes: the case digest by parts, the optional `caseInputsKey` in the key (so a declared check skips regeneration on a hit), and a configuration key in `meaningKept` that distinguishes `-0` and non-finite f32 inputs (`configurationKey`, `evaluate.ts:585-597`). `closureKey` (`typed/parts.ts:325-340`) hashes the part hashes of every function reachable from `f` and the frame-array flag; its law, that it is equal exactly when the code a case can reach is equal, is tested by `tests/typed/meaning-memo.test.mjs:45`. The other specs (`rv32.image-agrees`, `rv32.mach-agrees`, `typed.meaning-kept` version 2, the Tix meaning gate, tests' own) declare no key, so every check generates its cases and runs both sides.

### 2.5 Definitions, the registry, and why the memo maps exist (exists)

`ContractRegistry` (`contracts/registry.ts`, 67 lines) keys definitions by `JSON.stringify([id, version])` (`:42-44`) and refuses a second *object* under a key it holds (`:9-10`: "Definition … cannot be redefined"). Every manager call registers what it is given (`analyseFrom` `:653`, `invariantFrom` `:1349`, `verifyTransformationSteps` `:1487`), and a transformation definition registers its conditions' invariants (`dependencies`, `:45-66`). So a factory that builds a new check object for equal parameters breaks the second time a manager sees it. That rule is the only reason for the definition memo maps. Probe 01 measured them: each is consulted about once per pipeline run, and a hit costs nearly what a miss costs, because the key is computed either way.

| Factory (memo) | File:line of the map | Key | Hit / miss ms (chess-search inputs) |
|---|---|---|---|
| `meaningKept` (`meaningChecks`) | `typed/evaluate.ts:582` | `configurationKey({count, seed, inputs, limit, roots})` | 1.03 / 1.43 |
| `optimizationContract` (`contracts`) | `typed/passes.ts:277` | the check's version | 0.90 / 0.92 |
| `meaningKeptStrong` (`strongChecks`) | `typed/cases-strong.ts:361` | `canonicalJson` of its parameters | not measured |
| `strongOptimizationContract` (`contracts`) | `typed/cases-strong.ts:466` | the check's version | not measured |
| `imageAgrees` (`imageChecks`) | `typed/backend/run.ts:350` | `canonical({count, seed, inputs, limit, imageLimit})` | 1.70 / 1.90 |
| `loweringContract` (`loweringContracts`) | `typed/backend/run.ts:418` | the check's version | 1.70 / 1.76 |
| `selectionContract` (`machContracts`) | `typed/backend/steps.ts:576` | `canonical({…})` | 1.74 / 1.99 |
| `imageLowering` (`lowerings`) | `typed/backend/compile.ts:535` | `` `${facts} ${contract.version}` `` | 1.80 / 1.84 |

The design counted nine; the ninth, `endToEnds` (`steps.ts:853` at the design's revision), went with 2B. `caseCache` (`cases-strong.ts:363`) sits at a memo site but is a result cache: version 2's cases by origin revision and parameters, cleared when it passes 64 entries (`:416`), because that check declares no `baselineKey`.

A definition is described by `describeDefinition` (`definitions.ts:228-237`), whose `shape` replaces every function by `'[implementation]'` (`:220`). Two definitions with equal id, version and description therefore look alike even if their closures captured different values. The factories make that safe by putting a hash of every captured parameter into the version (`meaningKept`: `1+${hash(key)}`, `evaluate.ts:620`; `imageAgrees`: `run.ts:378`; `selectionContract`: `steps.ts:592`). One factory does not: `createCudaLowering(profile, executeBatch)` (`cuda-contract.ts:315`) builds `tensor.cuda-meaning@2` and `tensor.lower-cuda@4` for every call, and neither the profile nor the batch function is in the version. It avoids the registry rule because each check uses a fresh manager (`:451`).

**The five paired v6 contracts.** Five `defineTransformation` blocks in the domains exist only to wrap one differential as a transformation's obligation: `typed.optimization` (`passes.ts:283`), its version 2 (`cases-strong.ts:472`), `typed.lower-rv32` (`run.ts:428`), `rv32.select` (`steps.ts:626`) and `tensor.lower-cuda` (`cuda-contract.ts:386`). The runner verifies such an obligation through `contractSteps` (`check/application.ts:200-258`), which binds ports, builds the required correspondences, calls `verifyTransformationSteps` with a deferred commit and holds the prepared execution for the publication. Besides the invariant, the wrapper carries a correspondence requirement (`covers`, coverage `nonempty`, on the two Typed lowerings; `kernels`, coverage `partial`, on the CUDA lowering) and leaves an execution record in the manager that tests read (`tests/typed/lowering.test.mjs`, `backend-chain.test.mjs`, `tests/tensor/lowering.test.mjs`, `fusion.test.mjs`) and that two consumers dig into for the differential's tally (`tallyOf`, `workbench/checked.ts:41`, `tensor/cuda-contract.ts:287`).

### 2.6 Tix's memos and side tables (exists)

- **The schedule memo** (`tensor/strategy.ts:267`). `scheduleFunction(fn, fuse)` and `scheduleSplitFunction` call `scheduleWith` (`:279-296`), which keys `memo` by `JSON.stringify([fn, fuse])` or `[fn, fuse, 'split']`, unbounded. The value is a `Scheduled { initial, schedule, results, execution }`: the plan interpreter's run of fuse and loops decisions over the schedule IR. Its reader is `lowerTix` (`cuda-contract.ts:122-175`), through every `cudaSource`, `lowerTixCuda` and checked lowering. Probe 01: on `mlp`, four lookups, two hits; the key is 3,204 characters of JSON per lookup. The first `cudaSource` pair took 27.4 ms and the second, with the memo hit, 8.0 ms; the difference includes warm-up, so about 19 ms bounds a miss from above. `tests/tensor/lowering.test.mjs:200` pins its identity: `scheduleFunction(structuredClone(fn), true) === fused`.
- **The manifest side table** (`tensor/cuda-source.ts:186`). Every emitted source records its kernel list under `sha256(source)` (`:906`); `emittedKernels(source)` reads it (`:188`). Its one reader in `src/` is the fallback in `runCudaBatch` when the caller passes no `kernels` (`cuda-runtime.ts:125-126`), and every caller in `src/` passes them (`tensor/index.ts:173`, `:195`; `cuda-contract.ts`'s `decide`). The remaining users are tests: `terms-gpu.test.mjs:87` (relies on the fallback), `plans.test.mjs:297`, `:318`, `:321` and `fusion.test.mjs:322`, `:334`.
- **The checker per host** (`tensor/index.ts:165-176`). `checkerFor(host)` keeps one `createCudaLowering('cuda-remote:sm_121:-O3', …)` per host. All of them share the profile string, and the CUDA spec's `subjectKey` is `[subject.revision, profile]` (`cuda-contract.ts:351`), so a verdict decided on one host is replayed for another. The design lists this memo (3.4, "index.ts:134") but assigns it to no lane.
- **The meaning gate's references** (`tensor/contract.ts:200-292`). `meaningGate(origin, relation, options)` returns a check that, on every application, generates its samples and their reference outcomes from the baseline (`cases(fn, baseline…)`, `:208-209`; the baseline is the origin for a tolerance pass, the input for an exact one), builds a fresh differential and runs it without keys. Nothing is reused between two applications against the same origin. The samples hold `Float64Array` references (probe 03).

### 2.7 The inventory

The module-level tables of the three directories that phase 3 must know about: every content-keyed cache and side table, and the attribute memos it touches. "Hits" are from probe 01's three workloads (A: chess-search O2 and image; B: one E1 edit; C: Tix `mlp`). Registries, constant sets and the worker pool's transport state are omitted, except where noted.

| Name | File:line | Kind | Key → value | Invalidated by | Read by | Probe 01 (gets / hits) | Phase 3 |
|---|---|---|---|---|---|---|---|
| `REUSE` | `differential.ts:167` | content table | id, version, seed, count, baseline key, case-inputs key → cases, digest, baseline outcomes, verdicts | LRU of 4 keys; `setDifferentialReuse(false)` | `prepare` | A 10/9; B 2/1 | 3B: queries |
| `IN_FLIGHT` | `differential.ts:169` | content table | the batch's reuse key and verdict keys → the batch's promise | settles | `differentialSteps` | A 10/0 | 3B: the runtime (3R) |
| `STATS`, `reuseEnabled` | `differential.ts:181`, `:171` | module state | — | reset by callers | tests | — | 3B |
| `SPECS` | `differential.ts:145` | attribute memo | invariant object → its spec | weak | `differentialSpec` (workers, J1, Tix) | C 4/4 | keep |
| `invocations` | `check/application.ts:174` | attribute memo | manager → call counter | weak | `contractSteps`, to find a rejected execution | A 11/10 | 3B: deleted when the execution is returned |
| `PARTITION_REFS` | `analysis-manager.ts:147` | attribute memo | partition → canonical ref | weak | `answerByParts` | A 15/14 | keep (S2 moves it) |
| manager `store`, `executions`, `events` | `analysis-manager.ts:190-197` | instance state | see 2.3 | epochs, validity flags | the manager | probe 05: 39 executions, 185 events after three runs | S2 makes it explicit; no lane bounds it |
| `SIGNATURES` | `core/runtime.ts:65` | attribute memo | task → canonical signature | weak | `admit` | A 812/506 | keep |
| `TEXT`, `HASH`, `REVISION`, `VALIDATED` | `core/data.ts:16`, `:195`, `:205`, `:229` | attribute memos | canonical value → text, hash, revision, validators that accepted it | weak | everything | A 834,315/160,237 (TEXT) | keep |
| `meaningChecks` | `typed/evaluate.ts:582` | content table (definition) | parameter JSON → `DifferentialInvariant` | never | `meaningKept` | A 1/0; B 1/0 | 3B (owns the file) |
| `contracts` | `typed/passes.ts:277` | content table (definition) | check version → v6 contract | never | `optimizationContract` | A 1/0 | 3C-2 |
| `strongChecks`, `contracts` | `typed/cases-strong.ts:361`, `:466` | content tables (definition) | parameters, version → definitions | never | version 2 factories | — | 3C-2 |
| `caseCache` | `typed/cases-strong.ts:363` | content table (result) | revision and parameters → cases | cleared past 64 | version 2's `cases` | — | keep (section 7.3) |
| `imageChecks`, `loweringContracts` | `typed/backend/run.ts:350`, `:418` | content tables (definition) | parameters, version → definitions | never | `imageAgrees`, `loweringContract` | A 2/0 each | 3C-2 |
| `machContracts` | `typed/backend/steps.ts:576` | content table (definition) | parameters → v6 contract | never | `selectionContract`, `machAgrees` | — | 3C-2 |
| `lowerings` | `typed/backend/compile.ts:535` | content table (definition) | facts mode and version → transformation | never | `imageLowering`, `lowerToImage` | A 2/0 | 3C-2 |
| `PARTS`, `PROGRAMS`, `CASES`, `OUTCOMES` | `typed/parallel/meaning-worker.ts:17-21` | transport state and result caches in a worker realm | part hash, revision, case set, case set and origin → records, programs, cases, baseline outcomes | FIFO bounds (`PROGRAMS_MAX` 4, `CASE_SETS_MAX` 8) | the worker | — | out of scope; `OUTCOMES` duplicates the baseline outcomes |
| `caseSets` | `typed/parallel/node-pool.ts:83` | attribute memo | cases array → case-set id | weak | the pool | — | keep; 3B must keep the cases array's identity on a hit |
| `PARTS` … `KEYS` | `typed/parts.ts:37-320` | attribute memos | value or part → parts, texts, hashes, call graph, closure keys | weak | analyses, `closureKey` | B KEYS 4,000/3,998 | keep |
| `memo` | `tensor/strategy.ts:267` | content table (result) | `JSON.stringify([fn, fuse(, 'split')])` → `Scheduled` | never | `lowerTix`, `lowerSchedule` | C 4/2 | 3D: a query |
| `manifests` | `tensor/cuda-source.ts:186` | side table | `sha256(source)` → kernels | never | `runCudaBatch`'s fallback, tests | C 0 gets, 4 sets | 3D: delete |
| `checkers` | `tensor/index.ts:165` | content table (definition) | host → checked lowering | never | `runCudaUnit` | — | 3D (no lane in the design) |
| `index` | `tensor/schedule.ts:326` | attribute memo | schedule → entity index | weak | the schedule adapter | C 92/88 | keep |

### 2.8 One compilation traced

Probe 01 runs three workloads with every module-level map counting. What follows is its output, abridged, with what to notice.

**(A) chess-search at O2 with the meaning check, then its image.**

```text
(A) chess-search: O2 16 steps, 10 changed, 6227.2 ms; stats { baselineRuns: 80, subjectRuns: 760, replayed: 40, delegated: 0 }
(A) lowerToImage insns=3269 528.6 ms
(A) lowerImageChecked 790.9 ms
site                                         gets     hits  misses   sets
differential.ts:167 REUSE (Map)                10        9       1     10
differential.ts:169 IN_FLIGHT (Map)            10        0      10      0
typed/evaluate.ts:582 meaningChecks (Map)       1        0       1      1
typed/passes.ts:277 contracts (Map)             1        0       1      1
typed/backend/compile.ts:535 lowerings (Map)    2        0       2      2
typed/backend/run.ts:350 imageChecks (Map)      2        0       2      2
typed/backend/run.ts:418 loweringContracts      2        0       2      2
check/application.ts:174 invocations           11       10       1     11
```

`Program.pipeline('O2')` builds the optimization contract once (`meaningContract`, `program.ts:315-324`, passed to `pipelineTerm` at `:416`), and the chain runs it as an added obligation on every pass that changed something. `contractSteps` verifies it in the manager, which runs the contract's `ensures` invariant, the meaning check. Chess-search's `Program` checks only its two entry functions (`options.entries` → `roots`), so a check has 80 cases: the first check runs all 80 baseline outcomes (one `REUSE` miss), and the nine others hit `REUSE` and replay 40 verdicts between them; 760 subject runs remain, because most passes change code that both entries reach. `IN_FLIGHT` is consulted ten times and never joins anything: no executor is installed. The definition memos are each built once. `lowerToImage` is a pending application of `imageLowering()` (no check); `lowerImageChecked` builds the checked lowering with the program's inputs (a second key, so a second miss) and runs `rv32.image-agrees`, which has no `baselineKey` and so no reuse.

**(B) One E1 edit.** E1 is the cost of checking one edit: the three analyses J2 measures (cfg, dominators, loops) plus the meaning check, on a candidate that differs from the origin in one swapped addition.

```text
(B) cold: three analyses on the origin 30.5 ms
(B) cold: meaning check of the origin 772.0 ms
(B) cold stats { baselineRuns: 2000, subjectRuns: 2000, replayed: 0 } cases 2000
(B) edit in fn:chessAcceptScore: three analyses 21.0 ms
(B) parts recomputed typed.cfg:1/50 typed.dominators:1/50 typed.loops:1/50
(B) edit: meaning check 113.6 ms
(B) warm stats { baselineRuns: 0, subjectRuns: 200, replayed: 1800 } cases 2000 ok true
```

Notice the two caches working together. The analyses go through the runtime: one part of 50 recomputed per analysis, the rest replayed. The meaning check goes through `REUSE`: no baseline run, the cases not regenerated (J2's `caseInputsKey`), 1,800 verdicts replayed by `closureKey`, and 200 subject runs for the five functions whose closure contains the edited one. The first check costs 772 ms; the edit costs 114. Generating the 2,000 cases alone takes 14.8 ms (probe 01's last line), so the cold cost is the 4,000 evaluations, not generation.

**(C) Tix `mlp`.** Two rounds of `optimizeTix(['inline', 'split-sum'])` took 39.2 and 24.9 ms; two rounds of `cudaSource` fused and unfused took 27.4 and 8.0 ms. The schedule memo hit twice of four lookups (the second round), and `manifests` was written four times and read never.

### 2.9 E1: J2's numbers, today's, and how to reproduce them

J2's harness (`ttmp/2026/11/28/IRWB-076--*/scripts/01-e1-real-path.mjs`, itself IRWB-069's) loads two builds into one process (`out/base/dist` and `dist`), gives each arm its own manager and lineage, and alternates which arm runs first per edit. It measures E1 as the wall time of the three analyses plus `manager.checkInvariant(meaningKept({ inputs, seed }), { origin, candidate })`, on the three controlled chess sizes and on Candela, and asserts that both arms give equal facts and verdicts.

| Program | J2 base (ms/edit) | J2 final | F44's runtime prototype (IRWB-069) | Today, one arm (probe 02, seed 7) |
|---|---:|---:|---:|---:|
| chess, 29 functions | 670.8 | **257.5** | 138 | 60.0 |
| chess, 40 functions | 949.1 | **296.0** | 201 | 68.5 |
| chess, 50 functions | 1,128.5 | **320.2** | 223 | 80.1 |
| Candela, 332 functions | 45,834.3 | **1,257.7** | 684 | 429.2 |

Today's numbers are three to four times below J2's final row with the same code path (J2's change plus phases 1 and 2). The difference is measurement conditions: J2 ran two builds in one process on a shared, loaded host (its report says so); probe 02 runs one build at a load of about 1.3. **So J2's absolute numbers cannot be the gate** (finding 4). The gate must be a paired run of J2's harness with `out/base/dist` built from the phase's base:

```sh
git worktree add .claude/worktrees/p3-base-ref p3-base          # once; build it as phase 2 built p2-base-ref
(cd .claude/worktrees/p3-base-ref && npm run build)
mkdir -p out/base && cp -r .claude/worktrees/p3-base-ref/dist out/base/dist   # out/ is git-ignored
npm run build
node ttmp/2026/11/28/IRWB-076--cache-meaning-check-cases/scripts/01-e1-real-path.mjs \
  --seeds=7,1103,1907 chess-controlled candela > e1.jsonl
# per program: mean over edits of (a3Ms + meaningMs), new / base
```

Probe 02's profile of the warm edits shows what the meaning check spends today: the evaluator (`ev`, `call` in `typed/evaluate.js`) on the 40 subject cases, store reads (`get`, `view` in `model.js`), `partsOf`, `callGraph` and `hasFrameArrays` behind `closureKey`, and the validator of the new candidate value (`validateBlocks`, `checkTypes`, `typeOf`). `differentialSteps` itself is 0.7% of the samples. No case generation and no `caseDigest` appear. The largest line, `post node:inspector`, is the profiler's own session.

### 2.10 What the baselines see

`ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs` records, per corpus project and pipeline (`r0`, `O2`, `speed`), the SHA-256 of `lowerToImage(p.artifact()).image`, its size, RV32 instruction counts at two seeds, and the census of edit records per pass after `p.pipeline(pipe)` (`:33-49`); per Tix program and function, the hash of `cudaSource` fused and unfused and the revisions of `optimizeTix` with `['inline']` and `['inline', 'split-sum']` (`:51-61`). It records no evidence. A cache change moves a baseline only if it changes a verdict (a pass accepted where it was rejected changes the census) or a produced artifact.

| Entry point | Baseline | Phase 3 lanes on its path |
|---|---|---|
| `Program.pipeline` → the chain → `optimizationContract` → the meaning check | census, image, instructions | **3B** (the check), **3C-2** (the memo), **3R** (the analyses' runtime), **S2** (the manager), **3C-1** (registration) |
| `lowerToImage` → `imageLowering()` | image hash, bytes | **3C-2** (`lowerings`) |
| `optimizeTix` → `tixMeaning` → `meaningGate` | its two revisions | **3D** (references) |
| `cudaSource` → `tensor.lower-cuda` → `scheduleFunction` | CUDA source hashes | **3D** (the schedule memo) |

## 3. The coordinator's open items, verified

**Item 1: `structuredClone` fails on a fused-mode stage.** Verified. In fused mode, `prepareCross` (`passes/define-pass.ts:228-280`) returns the intermediate stage as `deferredRecord(...)` (`:318-342`), a `Proxy` that answers `id`, `kind`, `schemaVersion` and `value` from the stage and materializes the artifact on any other read. Probe 03 (1a) runs nine operations on it inside a check: `freeze`, `JSON.stringify`, `Object.keys`, spread, `canonical`, `immutable`, `hasOwn` and reading `revision` work; `structuredClone` throws `DOMException: #<Object> could not be cloned`. No check in `src/` clones its candidate.

The proposed fix, a real frozen object whose expensive fields are getters, was tried in the same probe (1b) on a stand-in record. `structuredClone` then works, and so do freeze, JSON, keys, spread and `hasOwn`; **but `canonical` and `immutable` throw "IR data cannot contain accessors"**, because both reject accessors by design (`data.ts:108`, `:171`). They are not exotic operations: the analysis manager calls `immutable` on every subject it is given (`snapshotArtifact`, `analysis-manager.ts:361`) and on every contract's ports (`:1483-1484`), so a v6 contract or an analysis on a fused intermediate stage would break. A second difference: the getter record's keys are in definition order, the Proxy's in the materialized artifact's sorted order, which changes `JSON.stringify`'s text. The fix as stated is therefore **blocking**; section 9.2 gives a variant that works and the case for not doing it.

**Item 2: elimination certifies `declared`.** Verified (probe 03, part 2), on `first-steps`:

```text
validated selection=elimination: holds/declared parts=[rv32.select:holds/declared, rv32.allocate:holds/proved,
                                  rv32.encode:holds/proved, spanning:holds/sampled]
validated selection=symbolic:    holds/sampled  parts=[rv32.select:holds/proved, …, spanning:holds/sampled]
```

The chain's evidence is `all('chain', ...parts)` over the kept steps and, last, the spanning checks' `all('spanning', …)` (`strategy/chain.ts:289`, `:420`, `:430`). Under elimination the select step has no obligation (`typed/backend/chain.ts:83`), so it contributes `holds/declared`, and `all` takes the weakest holding part (`check/evidence.ts:91-110`). The spanning check, `rv32.image-agrees` through `loweringContract` (`backend/chain.ts:88-100`), checks exactly the chain's relation (exact on `typed.run`, from the chain's input to its result) and holds at `sampled`. The coordinator's rule, two pieces of evidence for one claim combined as alternatives, is placed in lane 3E (section 9.1), with one consequence the brief must accept: under selection by the symbolic check on `first-steps` every step is proved, so the alternatives rule raises that certificate from `sampled` to `proved`.

**Item 3: the census and cleanup as a fixed last step.** Verified as a process fact: after phase 2's wave 2 the names stood at 386, above `p2-base`'s 384, and the stop rule passed only because the coordinator ran the census (`IRWB-099/scripts/06-census.mjs`) and deleted or unexported nine names (IRWB-099 diary step 6, report 20 section 9.6). Phase 3 is worse placed: section 12 estimates that its lanes alone leave the names between −3 and +5. Section 10 makes the census and cleanup wave 3 of this phase, and proposes it as the last wave of every phase.

## 4. Lane 3R: what the runtime needs first

### 4.1 Current state and target

The runtime stores canonical JSON only and shares in-flight evaluations only within a run (section 2.2). 3B needs to store the meaning check's cases (`Uint8Array` memories) and baseline outcomes (`Uint8Array` bytes); 3D needs to store a Tix gate's samples (`Float64Array`) and a `Scheduled` (accessors). 3B also needs two concurrent checks of one candidate to share one batch, which `IN_FLIGHT` does today and `tests/tensor/cuda.test.mjs:67` pins (two concurrent CUDA checks, each with its own manager, send one batch). Neither need is specific to a domain: build systems store values that are not text, identified by a hash (Shake's `Binary` and `Hashable` values; Salsa's `Eq` values), and a build system shares a running build of a key between requesters.

### 4.2 Design (proposal)

**(a) Values identified by a declared fingerprint.** An IR kind may declare how to fingerprint its values; for such a kind the runtime stores the value as given and never copies it:

```ts
// core/types.ts (proposal)
export interface IRKind<T = unknown> {
  readonly id: string; readonly version: string; readonly description: string;
  validate(value: unknown): asserts value is T;
  /** A content hash: equal for equal values, different otherwise (up to SHA-256). With it, results of this kind
   *  are stored as given: not copied, not canonicalized, frozen only where freezing is possible (typed arrays with
   *  elements cannot be frozen), and listed in `snapshot()` by reference without their value. */
  fingerprint?(value: T): string;
  describe?; structure?;
}
// core/data.ts (proposal): caseDigest's tagged encoding (differential.ts:189-224), moved and exported
export function taggedFingerprint(value: unknown): string;   // typed arrays by bytes, -0, NaN, ±Infinity, bigint, Map, Set, Date
// core/runtime.ts canonicalize (:538-559), proposal
if (kind.fingerprint) {
  kind.validate(result); assertNoError(record);
  const contentHash = kind.fingerprint(result);
  return Object.freeze({ id: task.id, kind: pass.kind, schemaVersion: kind.version, contentHash,
    revision: sha256Parts([pass.kind, '\u0000', kind.version, '\u0000', contentHash]), value: result });
}
// … today's path unchanged for every other kind
```

Early cutoff still works: a recomputed value with the same fingerprint has the same revision. `snapshot()` (`runtime.ts:327-347`) must not pass such a value to `immutable`; it lists the artifact with `value: null` and a flag. The honesty of a stored value is a contract on the producer (it must not mutate the value later), which is what `REUSE` assumes today and what `caseDigest`'s per-hit check was written to catch. A test can check it in a debug mode (fingerprint again on replay), not on every hit.

**(b) In-flight sharing across runs.** A run that is about to evaluate a task first checks whether another run of the same runtime is evaluating the same task with the same inputs and registry; if so it waits for that evaluation and then replays normally, which finds the fresh entry:

```ts
// QueryRuntime (proposal)
private inputsVersion = 0;        // +1 when setInputs changes a value (:226)
private registryVersion = 0;      // +1 on register, replacePass, setPassPolicy, removePassPolicy
private readonly evaluating = new Map<string, Promise<unknown>>();
// key: task id \0 canonical signature (SIGNATURES) \0 the run's inputsVersion \0 the run's registryVersion
// CompilationRun.resolve (:742), before `Promise.resolve().then(() => this.execute(task))`:
const shared = this.cacheEnabled ? this.compiler._evaluating(key) : undefined;
if (shared) await shared.catch(() => {});      // then execute as usual: checkReplay finds the entry and hits
// while this run executes the task, it registers its promise under the key and removes it when it settles
```

Waiting and then replaying keeps every record honest: the joining run records a `cached` invocation with `originInvocation` set, as any hit does. A failure is not shared (the joiner evaluates again, as `IN_FLIGHT` does not cache failures either, F19). The synchronous driver cannot wait, so it does not share; two synchronous evaluations cannot overlap in one thread anyway.

### 4.3 Files, tests, exposure

Owned: `src/framework/core/runtime.ts`, `core/types.ts` (`IRKind` only), `core/data.ts` (`taggedFingerprint` only); a new `tests/framework/query-values.test.mjs`. Not owned: `analysis-manager.ts` (S2's), `differential.ts` (3B's, which deletes `caseDigest` once it uses `taggedFingerprint`).

Existing tests that pin the behaviour 3R must keep: `tests/framework/runtime.test.mjs`, `runtime-sync.test.mjs`, `runtime-review.test.mjs`, `query-steps.test.mjs` (in particular "overlapping revisions keep asynchronous parts and their replay reports with the owning run", `:113`, which shows why the key must include the inputs version), `separable-analysis.test.mjs`, `analyses-by-part.test.mjs`, `pass-policy.test.mjs`, `identity-caches.test.mjs`.

New `todo` tests for the coordinator to write, each stated as the behaviour that must hold:

1. A kind with `fingerprint` stores a value holding a `Uint8Array`, `-0` and `NaN`; a hit returns the same object; `snapshot()` lists it without its value.
2. Early cutoff on such a kind: a recomputed child with an equal fingerprint leaves its parent `cached`.
3. Two overlapping asynchronous runs with the same inputs evaluate a cacheable task once (report 18's probe inverted); the second records `cached` with the first's invocation as origin.
4. Two overlapping runs with different inputs evaluate twice; a failure in one is not reused by the other.
5. `taggedFingerprint` distinguishes `0` from `-0`, `NaN` from `null`, a `Float32Array` from a `Uint8Array` of the same bytes.

Baseline exposure: every Typed analysis goes through the runtime (`answerByParts`), so 3R can move a census or an image only by changing an analysis result. It must print `no differences`, and it must run E1 paired (section 2.9), because the analyses are half of E1 on Candela (probe 02: 157 and 192 ms of 429).

### 4.4 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 3R-1 | Where a non-JSON value's identity comes from | (i) a kind-level `fingerprint`; (ii) a per-query `fingerprint`; (iii) keep JSON only and store handles | (i): the kind is where validation already lives, and one kind serves all of a lane's queries |
| 3R-2 | The scope of in-flight sharing | per runtime keyed by inputs and registry version; or "share a run" (callers join one `CompilationRun`) | per runtime: the CUDA checks make one manager per check (`cuda-contract.ts:451`) and could not share a run |
| 3R-3 | Cells | one Opus cell; or Opus and Codex Sol medium chosen by review | two cells: 3B and 3D both copy this choice, as every wave 2 lane copied 2A's |

## 5. Lane S2: `analysis-manager.ts` split by responsibility

### 5.1 Current state and target

The file is one class over one set of fields (section 2.3), so any change reads 1,722 lines. The design's rule (12.2) is to split a large file only where the split removes an ordering between lanes, and after deletions. K2's deletion is done, and the ordering S2 was meant to remove has mostly dissolved: 3C needs `registry.ts`, not this file, and 3B's queries need the runtime, not the manager (section 6). What still waits on this file is 3B's one change to contract verification (return the rejected execution) and report 20's batch commit. S2 is still worth doing in wave 1: it is a move, the state object makes the manager's unbounded stores visible, and it leaves the verification code in a module of its own for 3B and phase 5. How much of the class it moves is the one decision (section 5.2).

### 5.2 Design (proposal)

```ts
// contracts/manager/state.ts
export interface ManagerState {
  readonly registry: ContractRegistry;
  readonly store: Store;                          // analyses, facts, analysisHistory, factHistory
  readonly executions: MutableExecution[];
  readonly events: ContractEvent[];
  readonly epochs: Map<string, number>;
  readonly parts: { runtime?: QueryRuntime; byRun: Map<string, PartsNow>; queries: Map<string, KnownQueries> };
  serial: number;
}
// the internal operations a module may call on another, passed in to avoid an import cycle
export interface ManagerOps {
  analyseFrom(...): Steps<AnalysisRecord>;  checkFrom(...): Steps<PropertyFact>;
  invariantFrom(...): Steps<CheckEvidence>;  preserveFrom(...): Steps<AnalysisRecord>;
}
```

| New module | Moves from (lines) |
|---|---|
| `manager/errors.ts` | `ContractError` (35-43); breaks the `differential.ts` ↔ `analysis-manager.ts` import cycle (`differential.ts:18`, `analysis-manager.ts:7`) |
| `manager/state.ts` | `Store`, `Frame`, `MutableExecution`, `ManagerState`, `ManagerOps` (44-64) |
| `manager/frames.ts` | `id`, `event`, `freshFrame`, epochs, keys, lookups, `validDependencies`, `isActive`, `checkActive`, `drainSteps`, `reusable`, `snapshotArtifact` (360-610 without `context`) |
| `manager/context.ts` | `context(frame)` (522-585), taking `ManagerOps` |
| `manager/parts.ts` | the separable types, `separable`, the part-query constants, `makeQueries`, `answerByParts` (65-186, 213-359) |
| `manager/analyses.ts` | `analyseFrom`, `hasAnalysis`, `invalidate` (646-815) |
| `manager/facts.ts` | `checkFrom`, `propertiesInternal`, `explainInternal`, `declare`, `recordProof` (826-1062) |
| `manager/preservation.ts` | `preserveFrom` (1105-1227) |
| `manager/correspondence.ts` | `validatePorts`, `validateCorrespondence` (1228-1329) |
| `manager/invariants.ts` | `invariantFrom`, `condition` (1343-1435) |
| `manager/verification.ts` | `verifyTransformationSteps` (1475-1699) |
| `analysis-manager.ts` | the class: its public methods, one line each, over `ManagerState`; `snapshot` (1700-1721) |

Two practical rules for any move. **Export moved names with `export *`, not `export { … } from`.** The surface count (`c0-laws.test.mjs:211-241`) matches `export { … }` lists in each file and sums per-file sets, so a re-export list in `analysis-manager.ts` would count every moved name twice; `export * from` is not matched. **Unexport what no file imports.** `Separation`, `SeparableAnalysis` and `PartsReport` have no importer outside the file (probe 04; report 19 section 10.3), and K2 showed that a type an exported signature of the same file names can lose its `export` (report 19 section 5.2). In the module beside `separable` they can: −3 names.

**The full split costs about thirty names.** Everything in the table above except the class is private to the file today: `Store`, `Frame`, `MutableExecution` and every `…From` method. A module boundary turns each into an export, because the surface count counts every `export` under `src/framework`, public or not. By the table, the full split adds about 34 exported names (5 types in `state.ts`, about 12 functions in `frames.ts`, 2 in `parts.ts`, 3 in `analyses.ts`, 5 in `facts.ts`, 2 each in `correspondence.ts` and `invariants.ts`, 1 each in `context.ts`, `preservation.ts` and `verification.ts`), against a round whose measure is to remove 108 more. That is a decision for the coordinator before the brief (finding 28):

| Option | What moves | Names | Serves |
|---|---|---:|---|
| (i) the full split, one function per export | the table above | about +31 (after the three unexported types) | the design's S2 as written |
| (ii) the full split, one exported object per module (`export const facts = { checkFrom, declare, … }`) | the table above | about +8 | the same, with a namespace call style |
| (iii) **the minimal split** | `manager/state.ts` (`ManagerState`), `manager/parts.ts` (the separable types, `separable`, `makeQueries`, `answerByParts`), `manager/verification.ts` (`verifyTransformationSteps` over the state); the rest stays in the class | about 0 (+3 new, −3 unexported) | what phase 3 needs: 3B's edit to verification, report 20's batch commit, an explicit state; the file shrinks by about 470 lines |
| (iv) count only the public surface | any | — | changes the round's measure to the names the barrels export; the coordinator's call, not a lane's |

This guide recommends (iii): it is the split that removes an ordering (design 12.2), and it leaves the rest of the class to phase 5, which deletes the v6 surface it would otherwise move.

### 5.3 Files, tests, exposure, cell

Owned: `src/framework/contracts/analysis-manager.ts`, the new `src/framework/contracts/manager/*.ts` (three files under option (iii)), `contracts/index.ts` (one `export *` line per module that holds exported names), and the import lines of the eleven files that import from `analysis-manager.js` (grep: `check/application.ts`, `contracts/differential.ts`, `contracts/index.ts`, `passes/bridge.ts`, `passes/transformation.ts`, `strategy/chain.ts`, `typed/analyses.ts`, `typed/backend/chain.ts`, `typed/backend/compile.ts`, `typed/program.ts`, `typed/project.ts`) only if a name leaves the barrel. No test changes. Acceptance beyond the common one: every framework test unchanged; the manager-call parity probe of 2D (`ttmp/2026/11/28/IRWB-107-A--typed-pipelines-on-the-chain/scripts/02-manager-order.mjs`) prints the same order; the labs comparison of K2 (`ttmp/2026/11/28/IRWB-095--*/scripts/03-compare-labs.mjs`) unchanged. Baseline exposure: every Typed path, by a move; the baselines must print `no differences`. Size M; cell Codex Astra medium (the design's Sol or Astra; Astra wrote smaller code in phase 2).

## 6. Lane 3B: the differential's cases, outcomes and verdicts as queries

### 6.1 Current state and target

Section 2.4 described the cache. Measured against the design's problem statement (4.2), the situation at `2a3c25d` is:

- **The per-hit regeneration is gone on Typed's path** (J2). Probe 02's warm edits run no baseline, generate no case and compute no digest. It remains on `tensor.cuda-meaning`, which declares no `caseInputsKey` (`cuda-contract.ts:349`), and every `REUSE` miss still digests its cases (`differential.ts:248`) although a declared check never reads the digest.
- **The keys are promises.** `baselineKey` and `caseInputsKey` say what the cases depend on; nothing checks it on a declared check. `subjectKey` says what a case's subject outcome depends on; `closureKey`'s law is tested.
- **The cache is process-wide, outside any manager**, bounded at four keys, with no record of why it reused anything. Its in-flight table is process-wide too.

The target is that the cases, the baseline outcomes and the verdicts are query results, that what a cases query depends on is what it read, and that `REUSE`, `IN_FLIGHT`, `prepare`, `memoKeys` and the per-hit digest are deleted.

What a tracked read can and cannot make honest must be clear before the design. The baseline side can be honest by construction: a query that reads the baseline artifact as an input and calls the generator with only what it read cannot depend on anything else. The subject side cannot, at an affordable cost: the subject is a new artifact on every edit, so a verdict query that read it would rerun for every function on every edit and lose all locality. The verdict query must read a *part* of the subject (the function's call closure) by its fingerprint, with the content passed beside it, exactly as the manager's part queries do (section 2.3). Its honesty is the partition's law, `closureKey`'s, which a test checks. The design's sentence "a tracked read is honesty by construction, which is why the per-hit verification can go" (4.2) holds for the cases, not for the verdicts (finding 5).

### 6.2 Design (proposal)

**(a) The spec declares reads and parts instead of keys.**

```ts
// contracts/differential.ts (proposal)
interface DifferentialSpec<P, Case, Outcome> {
  // … id, version, inputs, baseline, subject, count, seed, random, cases, run, compare, inconclusive,
  //    describeCase, maxCounterexamples, decide: unchanged
  /** What the generator and the baseline read, as named canonical values (Typed: { origin }; CUDA: { baseline,
   *  fn, modes }). With `parts`, `cases` and `run('baseline', …)` receive only these. */
  readonly caseInputs?: (inputs: PortValues<P>) => Record<string, unknown>;
  /** The parts of the subject a case can reach, content-addressed (Typed: one per function, fingerprint
   *  closureKey; CUDA: one, fingerprint [revision, profile, host]), and the part a case belongs to. */
  readonly parts?: (subject: PortValue<P[keyof P]>, inputs: PortValues<P>) => readonly SubjectPart<unknown>[];
  readonly partOf?: (kase: Case) => string;
  /** Stop deciding at the first disagreement (mutation scoring; never with reuse). */
  readonly stopAt?: 'first-fails';
  // baselineKey, caseInputsKey, subjectKey: deleted
}
export function tally(spec, seed, cases, verdicts, maxCounterexamples): DifferentialEvidence;   // :287, exported
```

**(b) Three queries on one runtime the differential module owns.**

```mermaid
flowchart LR
  I1["input case:SPEC/origin<br/>(the baseline artifact)"] --> Q1
  Q1["differential.cases<br/>params {spec, seed, count}<br/>kind: fingerprinted (taggedFingerprint)"] --> Q2
  Q2["differential.baseline<br/>params {spec, seed, count, part}<br/>the part's baseline outcomes, fingerprinted"] --> Q3
  I2["input part:SPEC/f<br/>(closureKey of f in the subject)"] --> Q3
  Q3["differential.verdicts<br/>params {spec, seed, count, part}<br/>Decided[] (canonical JSON)"] --> T
  T["differential.check (the run's root)<br/>every part's verdicts in case order;<br/>tally after the run, outside any query"]
```

```ts
// pseudocode; one run per check. The spec and the subject parts travel beside the run, keyed by run id, as the
// manager's part content does (analysis-manager.ts:238); the tracked reads are the inputs.
function* checkSteps(spec, ports, seed, maxCx) {
  if (!spec.parts) return today's direct path without reuse;                // image-agrees, mach-agrees, the Tix gate
  const read = spec.caseInputs!(ports), parts = spec.parts(ports[spec.subject], ports);
  runtime.setInputs({ ...named(`case:${ref(spec)}`, read), ...Object.fromEntries(parts.map(p => [`part:${ref(spec)}/${p.name}`, p.fingerprint])) });
  return yield* CompilationRun.querySteps(runtime, spec.id, runId => {
    beside.set(runId, { spec, parts, ports });
    return task(`${ref(spec)}/check`, 'differential.check', { spec: ref(spec), seed, count: spec.count, parts: parts.map(p => p.name) });
  });
}
'differential.cases'    steps(ctx, q): const read = readAll(ctx, `case:${q.spec}`);            // tracked
                                       return indexByPart(spec.cases(read, random(q.seed), q.count));
'differential.baseline' steps(ctx, q): const cases = yield* ctx.requireSteps(casesTask(q));
                                       return cases.of(q.part).map(c => spec.run('baseline', read[spec.baseline], c, read));
'differential.verdicts' steps(ctx, q): ctx.read(`part:${q.spec}/${q.part}`);                // tracked: the fingerprint
                                       const [cases, outs] = [yield* …casesTask, yield* …baselineTask(q.part)];
                                       return yield* decidePart(spec, beside.ports, cases.of(q.part), outs);  // inline, or batched decide
'differential.check'    steps(ctx, q): verdicts of every part, in parallel under the asynchronous driver (one batch
                                       for `decide`, by a microtask batcher), in order under the synchronous one;
                                       return verdictsInCaseOrder;                                   // Decided[], canonical
// after the run: tally(spec, seed, cases, verdicts, maxCx) — outside any query, because a counterexample holds the
// case's own values (-0, NaN, typed arrays), which a canonical result could not
```

The batcher deserves a sentence: under the asynchronous driver the check requires all verdict queries at once (`ctx.require`), so their bodies start in one turn; each asks a per-check batcher for its cases' verdicts, and the batcher calls `spec.decide` once with every index it collected. This keeps today's one-batch-per-check behaviour for the worker pool and the GPU. Under the synchronous driver no executor is used, and parts are decided in order.

**(c) What each declaration becomes.**

| Spec | `caseInputs` | `parts` | Notes |
|---|---|---|---|
| `typed.meaning-kept` (`evaluate.ts`) | `({ origin }) => ({ origin })` | one per function of the candidate (or per root), fingerprint `closureKey(candidate.value, fn)`, content the candidate | `partOf: c => c.fn`; `meaningChecks` deleted here (finding 14) |
| `tensor.cuda-meaning` (`cuda-contract.ts`) | `({ baseline, fn, subject }) => ({ baseline, fn, modes: modesOf(subject.value.kernels) })` | one, fingerprint `[subject.revision, profile, host]` | `cases` rewritten to read `modes` instead of `subject`; ends its per-hit regeneration; puts the host in the key (finding 18) |
| the rest | none | none | unchanged, no reuse |

**(d) Deleted.** `REUSE`, `IN_FLIGHT`, `REUSE_MAX`, `prepare`, `memoKeys`, the batch-key logic, the per-hit digest, the duplicate loop of `runDifferential` (it becomes `drive` of the steps), and `caseDigest` (moved to `core/data.ts` by 3R as `taggedFingerprint`). `setDifferentialReuse` and `differentialStats` are test hooks (probe 04: tests only); they become a check option `{ cache: false }` and the runtime's own records (`explainCache`), or stay one phase (decision 3B-5).

**(e) The three items the coordinator added.**

- **`stopAt` and an exported `tally`.** `compareOn` (`typed/mutate.ts:592-660`) counts the differential's verdicts itself because the differential cannot stop at the first witness and its tally is private (`:588-589`). Both are cheap to add. They do not let `compareOn` delete its loop: it also marks a *divergence* (the subject hit the step limit where the baseline finished in fewer steps, `:651-658`), which needs both outcomes of a case, and the differential gives `compare` both outcomes only when neither is inconclusive (`decideCase`, `:280`). A spec hook `inconclusive(baseline, subject)` with both outcomes would let it; that is a third addition, and its only client is mutation scoring (decision 3B-6). The two local `tallyOf` copies (`workbench/checked.ts:41`, `cuda-contract.ts:287`) dig the tally out of a contract's evidence; an exported `tallyOf(evidence)` beside `tally` replaces both.
- **`verifyTransformationSteps` returning the rejected execution.** In `manager/verification.ts` after S2: the rejection throws a `ContractError` that carries the immutable execution (`error.execution`), and `contractSteps` reads it instead of searching a snapshot (`check/application.ts:240`), which deletes the `invocations` counter (`:174`). Tests that read `manager.snapshot().executions` keep working: the execution is still recorded.
- **Report 20's batch commit** is not 3B's: it changes publication, not caching. Section 10 leaves it to phase 5 with the obligation model, or to a small lane after 3B on `manager/verification.ts` if the coordinator wants it now.

### 6.3 The measure: E1, and the gate

The gate is the design's, restated so that it can be measured: on each of chess 29, 40 and 50 and Candela, the paired E1 ratio new / base is at most 1.00 (decision 3B-4 on 1.00 against 1.05), with `p3-base` as the base arm, seeds 7, 1103 and 1907, two edits each (section 2.9). "The per-hit regeneration gone from the profile" is already true on Typed's path (probe 02); the lane shows it for `tensor.cuda-meaning` with a CPU test of two successive checks of one unit with a fake engine (as `cuda.test.mjs:67` does), counting generator calls.

What to expect, from probe 02: today's warm check on Candela costs 253–256 ms, of which the differential's own code is a few percent; the rest is 40 subject evaluations, `closureKey` over 13,280 cases (cached per case's function, but looked up per case), and validating the new candidate. The proposal replaces per-case lookups (13,280 verdict keys) by per-part replays (332 verdict queries, each replaying two children), so it should not be slower; but 332 replays are not free (the three analyses' 999 part replays cost 157–192 ms of E1 on Candela, a number that also includes the edited parts and validation). That is the lane's main risk, and the reason the gate is measured, not argued. If it fails, the fallback is coarser parts (one verdict query per strongly connected component of the call graph, `stdlib/graph/scc.ts`), not a return to keys.

### 6.4 Files

Owned: `src/framework/contracts/differential.ts`; `src/typed/evaluate.ts` (the spec and `meaningChecks`); `src/tensor/cuda-contract.ts` (the spec, `tallyOf`); `src/framework/check/application.ts` (`contractSteps`'s rejection path, `invocations`); `src/framework/contracts/manager/verification.ts` (after S2); `src/typed/mutate.ts` (`compareOn`); `src/workbench/checked.ts` (`tallyOf` only). Tests: `tests/framework/ext-e5.test.mjs`, `tests/typed/meaning-memo.test.mjs`, `tests/typed/parallel.test.mjs`, `tests/tensor/cuda.test.mjs`, a new `tests/framework/c3-differential.test.mjs`. Not owned: `core/*` (3R's), `typed/cases-strong.ts` and the backend files (3C-2's), `tensor/contract.ts` (3D's).

### 6.5 Tests

Existing tests that pin behaviour 3B must keep: `tests/typed/meaning-memo.test.mjs` (D1, `:79`: reuse gives the evidence of evaluating every case; F4, `:118`: a decide hook gets exactly the undecided cases, in case order; `:149`: a callee edit decides exactly its own and its callers' cases); `tests/typed/parallel.test.mjs` (workers decide the same verdicts); `tests/tensor/cuda.test.mjs:67` (concurrent checks share a batch, retry, replay); `tests/framework/c1-evidence.test.mjs` (the differential's evidence and counts); `tests/framework/transformation-drivers.test.mjs`; `tests/typed/analyses-by-part.test.mjs`; the gated `IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`.

Tests 3B changes on purpose: `ext-e5.test.mjs:87`, `:102` and `:119` test the per-hit honesty check and the `caseInputsKey` partition, which the lane deletes; they become tests that a change of a read input changes the cases, and that an unread change does not (stated as the documented limit). `meaning-memo.test.mjs:190` asserts that `meaningKept` returns the same object for equal parameters, which deleting `meaningChecks` ends; it becomes a test on versions.

New `todo` tests:

1. Agreement with a clean run: for O2's revisions of `blend` and `across-calls`, evidence with the queries equals evidence with `{ cache: false }`, and the second round replays every case (D1 restated on the runtime).
2. A cases query reads only `caseInputs`: a generator that reads a port not declared there fails (the ports it receives are only the read ones).
3. `tensor.cuda-meaning` generates its cases once for two checks of one unit (the per-hit regeneration gone).
4. Two concurrent checks of one candidate with a fake `decide` make one batch, with two managers (`cuda.test.mjs:67` restated; needs 3R).
5. `explainCache` on a verdict query of an untouched function says `cached` with the origin invocation of the first check.
6. A rejected contract's `ContractError` carries the execution; `contractSteps` makes no snapshot (spy on `snapshot`).
7. `stopAt: 'first-fails'` stops at the first disagreement and its evidence equals `tally` over the decided prefix.

### 6.6 Baseline exposure

The meaning check decides which of Typed's passes are accepted, so a changed verdict changes the census and every image after it. The lane must print `no differences` after each of three commits: the spec declarations, the queries, the deletions.

### 6.7 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 3B-1 | Whose runtime holds the queries | (i) one owned by the differential module; (ii) the manager's, through `ContractContext` | (i): CUDA checks make a manager per check and the meaning-memo tests call `check(null, …)`; (ii) would lose reuse in both (finding 6) |
| 3B-2 | Granularity | per part (function closure); per case (today); one per check | per part |
| 3B-3 | `decide` batching | one batch per check by a microtask batcher; one batch per part | per check: the worker pool and the GPU pay per batch |
| 3B-4 | The E1 gate | ratio ≤ 1.00; ≤ 1.05 | ≤ 1.00 on the mean of 3 seeds × 2 edits, every program reported |
| 3B-5 | The test hooks | keep `setDifferentialReuse` and `differentialStats` one phase; replace them | replace: −2 names, and the runtime's records say more |
| 3B-6 | `compareOn` | `stopAt` and `tally` only; also a two-sided `inconclusive` | `stopAt` and `tally`; the two-sided hook waits for a second client |

## 7. Lane 3C: definitions identified by content, and the memo maps

### 7.1 Current state and target

The registry refuses a second object for one id and version (section 2.5), and eight domain maps exist to give it one object. The target is that equal definitions are accepted, so the maps can go. The design also puts "the five paired v6 contracts deleted" in 3C; section 7.4 explains why that is a different change.

### 7.2 3C-1: what "equal content" means (proposal)

A definition's behaviour is in closures the registry cannot compare. What it can compare is the descriptor: id, version, description, category and the data of the definition with functions erased (`describeDefinition`, `definitions.ts:228-237`). The rule: **a second definition is accepted when its descriptor's canonical text equals the first's; the registry keeps the first.** It is sound exactly when a definition's version names every value its closures captured, which the factories already do (section 2.5) and which `tensor.cuda-meaning` does not (it is never registered twice in one manager today; 3B puts the host in its part fingerprint, and the version should carry the profile).

```ts
// contracts/registry.ts register (:5-21), proposal
const existing = this.definitions.get(key);
if (existing) {
  if (existing === definition) return definition;
  if (canonical(describeDefinition(existing)) !== canonical(describeDefinition(definition)))
    throw new Error(`Definition ${definition.id}@${definition.version} cannot be redefined`);
  for (const dependency of this.dependencies(definition)) this.register(dependency);   // equal ports and conditions
  return existing;
}
```

`tests/framework/contracts.test.mjs:18` asserts that `registry.register({ ...positive })` throws "redefined". Under the rule, `{ ...positive }` has the same descriptor and is accepted; the test changes to a definition with a different description or schema, which must still throw. Cell: Codex Terra low; size S; file `contracts/registry.ts` and that one test line. Baseline exposure: none (no baselined path registers a second, different object under one id and version today; the rule only accepts more).

### 7.3 3C-2: the memo maps deleted (proposal)

With 3C-1 merged, each factory builds its definition on every call. Delete `contracts` (`passes.ts:277`), `strongChecks` and `contracts` (`cases-strong.ts:361`, `:466`), `imageChecks` and `loweringContracts` (`run.ts:350`, `:418`), `machContracts` (`steps.ts:576`) and `lowerings` (`compile.ts:535`): seven maps, about 35 lines. `meaningChecks` goes with 3B, which owns `evaluate.ts` (finding 14). `caseCache` stays: it is version 2's only reuse, and that check declares no parts; giving it `caseInputs` and `parts` is a later client of 3B's queries.

Two side effects to check. A factory call now costs a construction (probe 01: 0.0–0.4 ms more than a hit); the call sites are once per pipeline run or lowering, so it does not show in any measured path. And two calls now return different objects: anything that keys a `WeakMap` by the definition object loses its entry between calls. `SPECS` (`differential.ts:145`) is filled per object by `differential()` and read with the object the caller holds, so it keeps working; the worker's `differentialSpec(meaningKept(job.params))` (`meaning-worker.ts:54`) builds a spec per job.

Files: `typed/passes.ts`, `typed/cases-strong.ts`, `typed/backend/run.ts`, `typed/backend/steps.ts`, `typed/backend/compile.ts` (the memo lines only). Tests: none should change; `tests/typed/lowering.test.mjs`, `backend-chain.test.mjs`, `backend-steps.test.mjs`, `program.test.mjs`, `outcome-consumers.test.mjs` pin the behaviour. New `todo` test: calling `optimizationContract(p)` twice on one `Program`'s manager, and `lowerImageChecked` twice with equal parameters, both succeed (today they succeed only because of the maps). Baseline exposure: `lowerToImage` and `Program.pipeline` build these definitions; a construction that differs from the memoized one would change an image or the census. Size M (five files, mechanical); cells Pi GLM 5.3 high and DeepSeek Flash xhigh, chosen by review, as the design's 2D pairing was meant for a specified move.

### 7.4 The five paired v6 contracts are not a memo change

Deleting `typed.optimization`, its version 2, `typed.lower-rv32`, `rv32.select` and `tensor.lower-cuda` as v6 definitions means an obligation becomes the differential itself, run as a `Check` (design 4.5). That changes what the runner records: no manager execution (tests read them, section 2.5), no correspondence requirement (the `covers` and `kernels` coverage checks must move into the transformation or into a coverage `Check`), and a different evidence shape for `tallyOf`. It also leaves `verifyTransformation` with labs and framework tests as its only callers, which is D7's remainder and phase 5's (5C) question. This guide recommends that the deletion of the paired contracts move to phase 5 with 5B and 5D, and that 3C stop at content identity and the maps (finding 13). If the coordinator keeps it in phase 3, it is its own lane in wave 3, design-bearing (Opus or Sol medium), owning `check/application.ts` after 3B, the five definition sites, and the four test files.

## 8. Lane 3D: Tix's memos

### 8.1 Current state and target

Section 2.6 described the four items. The target: the schedule memo and the gate's references are queries; the manifest side table and the per-host checkers are deleted, because nothing in `src/` needs them.

### 8.2 Design (proposal)

**The schedule as a query.** The key today is the whole function as JSON; a query whose parameters are the function is honest by construction, because the body sees only its parameters:

```ts
// tensor/strategy.ts (proposal)
const schedules = new QueryRuntime({ maxCacheEntries: 512, maxRuns: 8 });
schedules.registerKind({ id: 'tix.scheduled', version: '1', description: 'A scheduled function',
  validate: v => assert(v && typeof v === 'object' && 'schedule' in v, 'a Scheduled'),
  fingerprint: (s: Scheduled) => sha256Parts([s.initial.revision, s.schedule.revision]) });   // 3R
schedules.register({ id: 'tix.schedule', version: '1', kind: 'tix.scheduled', role: 'strategy',
  description: 'fuse and tile one function', run: (_ctx, { fn, fuse, split }) => scheduleNow(fn, fuse, split) });
function scheduleWith(fn: Fn, fuse: boolean, split: boolean): Scheduled {
  return schedules.runSync('schedule', r =>
    r.requireSync(task(`schedule/${fn.name}`, 'tix.schedule', { fn, fuse, split }))).value.value as Scheduled;
}
```

A hit compares parameters canonically (`replayChanges`, `runtime.ts:1114`); for a canonical `fn` (a Tix artifact's value) the text is cached per record, so a hit should cost less than today's `JSON.stringify` of 3,204 characters; this is a measurement for the lane, not a result. The value is fingerprinted (3R), because a `Scheduled` has accessors (probe 03). The returned object is the stored one, so `lowering.test.mjs:200`'s identity holds.

**The gate's references as a query.** `meaningGate` (`contract.ts:200-292`) builds samples and references per application. A query `tix.references` with parameters `{ baselineFn, relation, rule, seed }` (the function value is canonical) and a fingerprinted kind (`taggedFingerprint`, for `Float64Array` data) makes them once per baseline function and rule. The per-call `WeakMap`s `byReference` and `subjects` (`:227`, `:229`) key by the reference objects, which stay stable on a hit.

**The manifest table deleted.** `runCudaBatch`'s `kernels` becomes required (`cuda-runtime.ts:120-126`), `manifests` and `emittedKernels` go (`cuda-source.ts:184-188`, `:906`), and the tests that call `runCudaBatch` without kernels (`terms-gpu.test.mjs:87`) or test the table (`plans.test.mjs:297`, `:318`, `:321`; `fusion.test.mjs:322`, `:334`) pass the manifest `emitScheduleProgram` returns.

**The per-host checkers deleted.** `createCudaLowering`'s batch function takes the host from the options it is already given (`{ ...mode, kernels }` gains `host`), the default checker serves every host, and the host enters the CUDA part's fingerprint (3B's file). `checkerFor` and `checkers` go (`index.ts:164-176`).

### 8.3 Files, tests, exposure, cell

Owned: `tensor/strategy.ts`, `tensor/contract.ts`, `tensor/cuda-source.ts`, `tensor/cuda-runtime.ts`, `tensor/index.ts` (`checkers` only); tests `tests/tensor/plans.test.mjs`, `fusion.test.mjs`, `lowering.test.mjs`, `terms-gpu.test.mjs`. Not owned: `tensor/cuda-contract.ts` (3B's). Existing tests that pin behaviour: `lowering.test.mjs` (schedules, the corpus, identity at `:200`), `staged-choice.test.mjs`, `passes.test.mjs` and `chain.test.mjs` (the gate's verdicts and `optimizeTix`'s revisions), the GPU suites. New `todo` tests: a second `cudaSource` of one function runs no plan (the query is `cached`, its record says why); a second application of `split-sum` against one origin generates no references; `runCudaBatch` without `kernels` throws a clear error. Baseline exposure: **the CUDA source hashes and `optimizeTix`'s revisions**; the lane must print `no differences` after the schedule change and after the references change, and run the GPU suites. Size M; cell DeepSeek Flash xhigh (the design's), or Pi GLM 5.3 high; it starts after 3R.

## 9. Lanes 3E and F1: the two open framework items

### 9.1 3E: two checks of one claim (proposal)

A spanning check that checks the chain's own relation is evidence for the same claim as the composed steps. The coordinator's rule combines such evidence as alternatives:

```ts
// check/evidence.ts (proposal)
/** Evidence for one claim from independent checks: fails if any part fails (at the strongest failing strength);
 *  else holds at the strongest holding strength; else unknown. Sound only when every part checks this claim.
 *  Laws to state as tests: commutative, associative, idempotent, with an `unknown` part as unit. Whether it is
 *  monotone in firstDecided's graded order (evidence.ts:121-131) is for the lane to show or refute. */
export function either(claim: string, ...parts: readonly Evidence[]): Evidence;
// strategy/chain.ts (proposal): a spanning check may say what it establishes
spanning(term, { check, establishes?: Relation })   // or a field on the Check; the chain compares it with the composed relation
// finish (:286-326): when every spanning check establishes the composed relation (same kind, observation, anchor
// at the chain's input, and bound for `within`):
evidence = either('chain', all('steps', ...stepParts), all('spanning', ...spanParts));
// otherwise, today's all('chain', ...parts)
```

Under elimination this gives `holds/sampled`, which is what the chain established. Under the symbolic check on `first-steps` it gives `holds/proved`, from today's `holds/sampled`: every step was proved (a program with a block J1 cannot decide falls back to a sampled select, and stays sampled), and exact relations compose. That is correct within the caveat the design already records for Typed's `exact` (traps agree with any trap, a step limit is undecided; design section 8), and it is a visible change that `tests/typed/backend-chain.test.mjs` does not pin (its strength assertion, `:64`, is on the default term without a spanning check). The theory is Belnap's four-valued logic and Ginsberg's bilattices, where independent sources for one proposition are joined in the knowledge order; the rule here resolves a conflict between sources to `fails`, which is the conservative choice for a checker (cited from memory, not re-checked).

Files: `check/evidence.ts`, `strategy/chain.ts`, `typed/backend/chain.ts` (the spanning check declares `establishes`). Tests: `c0-laws.test.mjs` (a law test for `either`), `c2-chain.test.mjs`, `backend-chain.test.mjs`. New `todo` tests: `either`'s laws; the elimination certificate is `holds/sampled`; a spanning check that does not declare `establishes` leaves today's `all`. Exposure: none (no baselined path reads a certificate). Size S; Codex Sol medium; wave 1 (no other lane touches these files).

### 9.2 F1: a fused stage that `structuredClone` accepts

Section 3 showed that a record with getters breaks `canonical` and `immutable`. A variant that keeps every operation working: the stage is a frozen record whose expensive fields are getters, and `core/data.ts` keeps a `WeakMap` of such records to their materializing function, which `canonical`, `immutable` and `fingerprint` consult before they inspect descriptors (so they see the materialized artifact, as they do through the Proxy today). Its cost is one map lookup on the slow path of those functions; its risk is that it touches the most-called functions of the framework. It also needs the record's keys defined in the materialized artifact's sorted order, so `JSON.stringify` gives today's text.

The case against doing it: no check in `src/` clones a candidate, and the Proxy already satisfies every other operation probe 03 tried. This guide recommends a test that pins today's eight working operations and documents `structuredClone` as unsupported on a fused stage, and builds the variant only when a client needs it (decision F1-1, the coordinator's). If built: owned files `passes/define-pass.ts` (`deferredRecord`) and `core/data.ts` (after 3R merges); size S; Codex Terra low; exposure none (fused mode is not on a baselined path).

## 10. File ownership, waves and cells

| Lane | Wave | Owns (edits) | Creates | Deletes |
|---|---|---|---|---|
| 3R | 1 | `framework/core/runtime.ts`, `core/types.ts` (`IRKind`), `core/data.ts` (`taggedFingerprint`) | `tests/framework/query-values.test.mjs` | — |
| S2 | 1 | `framework/contracts/analysis-manager.ts`, `contracts/index.ts` (barrel lines), importers' import lines | `contracts/manager/{state,parts,verification}.ts` (option (iii)) | three exports |
| 3C-1 | 1 | `framework/contracts/registry.ts`; `tests/framework/contracts.test.mjs:18` | — | — |
| 3E | 1 | `framework/check/evidence.ts`, `strategy/chain.ts`, `typed/backend/chain.ts` | — | — |
| 3B | 2 | `contracts/differential.ts`, `contracts/manager/verification.ts`, `check/application.ts`, `typed/evaluate.ts`, `typed/mutate.ts`, `tensor/cuda-contract.ts`, `workbench/checked.ts` (`tallyOf`); tests `ext-e5`, `meaning-memo`, `parallel`, `tensor/cuda` | `tests/framework/c3-differential.test.mjs` | `REUSE`, `IN_FLIGHT`, `prepare`, `memoKeys`, `caseDigest`, `meaningChecks`, `invocations`, two `tallyOf` |
| 3C-2 | 2 | `typed/passes.ts`, `typed/cases-strong.ts`, `typed/backend/run.ts`, `typed/backend/steps.ts`, `typed/backend/compile.ts` (memo lines) | — | seven maps |
| 3D | 2 | `tensor/strategy.ts`, `tensor/contract.ts`, `tensor/cuda-source.ts`, `tensor/cuda-runtime.ts`, `tensor/index.ts` (`checkers`); tests `plans`, `fusion`, `lowering`, `terms-gpu` | — | `memo`, `manifests`, `emittedKernels`, `checkers` |
| F1 | 2 | `passes/define-pass.ts`, `core/data.ts` | — | — |
| census and cleanup | 3 | by the census | — | by the census |

**Where two lanes would collide, and how the waves avoid it:**

- **`analysis-manager.ts`**: S2, 3B and 3C were the design's three users. After this guide's reading, 3C never edits it (the registry is `registry.ts`), and 3B's queries do not need it (section 6.1); 3B edits only `manager/verification.ts`, which exists after S2. Without S2, 3B would edit lines 1475-1699 of the one file, and S2 could not run beside it.
- **`typed/evaluate.ts`**: 3B (the spec) and 3C (the `meaningChecks` memo) both edit `meaningKept`. Given to 3B.
- **`core/data.ts`**: 3R adds `taggedFingerprint`; F1 adds deferred records. Sequential by waves.
- **`core/runtime.ts`** and the manager: 3R changes the runtime that S2's `manager/parts.ts` calls. Disjoint files; 3R keeps every existing signature.
- **`tensor/cuda-contract.ts`**: 3B only. 3D's checker change needs the host in the CUDA part's fingerprint, which is 3B's edit; 3D deletes `checkers` only after 3B merges, or both lanes state the host convention in their briefs.
- **`tests/typed/meaning-memo.test.mjs`**: 3B (D1, F4, the identity line `:190`).
- **3B and 3D against 3R**: both call 3R's API. Their briefs are written after 3R merges, as phase 2's wave 2 briefs were written after 2A's.

**Cells** (the matrix since 2026-11-28: Opus and Codex Sol or Astra medium for design-bearing work; Pi GLM 5.3 high or DeepSeek Flash xhigh for specified moves; Codex Terra low for small fixes; fewer Fable cells):

| Lane | Size | Cells | Why |
|---|---|---|---|
| 3R | M | Opus; Codex Sol medium; chosen by blind review | the runtime choice is copied by 3B and 3D |
| S2 | S–M (option (iii)) | Codex Astra medium | a move with one design element (the state object) and one decision taken in the brief |
| 3C-1 | S | Codex Terra low | one rule, specified in section 7.2 |
| 3E | S | Codex Sol medium | one combinator, its laws and one call site |
| 3B | L | Opus | the design's choice; the largest design and the E1 gate |
| 3C-2 | M | Pi GLM 5.3 high; DeepSeek Flash xhigh; chosen by review | specified deletions across five files |
| 3D | M | DeepSeek Flash xhigh | the design's; specified once 3R exists |
| F1 | S | Codex Terra low (only if the coordinator wants it) | a fix with a probe as its acceptance |
| census and cleanup | S | coordinator | the fixed last step |

**The fixed last step (item 3), as a procedure.** After the last lane of a phase merges: run the census (`IRWB-099/scripts/06-census.mjs`, copied into the phase's ticket); delete values and unexport types with no importer outside their file, in one commit per reason; recount names (`node --test tests/framework/c0-laws.test.mjs`) and lines; run the baselines, the six CPU suites, the GPU suites and the site build; compare both numbers with the phase's base, and apply the stop-and-review rule (design section 8) on that result, not on the lanes' sum. Phase 3's candidates are listed in section 12.

## 11. Findings

**Blocking** marks a finding that must be settled in a brief before its lane launches.

1. **3A is done; it left in-flight sharing per run.** `pending` is a field of `CompilationRun` (`runtime.ts:563`), and `resolve` consults only it (`:748`). `IN_FLIGHT`'s process scope cannot be replaced without sharing across runs. *Adds lane 3R.*
2. **The runtime can store only canonical JSON** (`canonicalize`, `runtime.ts:538-559`; `immutable`, `data.ts:133-179`). The meaning check's cases and outcomes (`Uint8Array`), a Tix gate's samples (`Float64Array`) and a `Scheduled` (accessors) are rejected (probe 03). **Blocking for 3B and 3D**; 3R first.
3. **The per-hit regeneration is already gone on Typed's path** (J2's `caseInputsKey`; probe 02: no baseline run, no generation, no digest on warm edits). It remains on `tensor.cuda-meaning` (`cuda-contract.ts:349`), and a `REUSE` miss digests cases nobody reads (`differential.ts:248`). *Changes 3B's gate.*
4. **J2's absolute E1 numbers cannot be the gate.** They were measured with two builds in one process on a loaded host (257.5, 296.0, 320.2, 1,257.7 ms); one arm at `2a3c25d` gives 60.0, 68.5, 80.1 and 429.2 (probe 02). The gate must be a paired run of J2's harness against `p3-base` (section 2.9). **Blocking for 3B** (the brief must state the base).
5. **A tracked read makes the cases honest, not the verdicts.** The verdict query must read the subject's part by fingerprint, with content passed beside it (as `analysis-manager.ts:238`); its honesty is `closureKey`'s law (`meaning-memo.test.mjs:45`). The design's claim (4.2) holds for one side.
6. **3B's queries cannot live in the manager's runtime without losing reuse.** CUDA checks make a manager per check (`cuda-contract.ts:451`), and `meaning-memo.test.mjs` calls `check.check(null, …)`. *Changes 3B's scope: a runtime owned by the differential.* **Blocking for 3B** (decision 3B-1).
7. **3B does not need the manager's separable path**, which the design lists. It needs `differential.ts`, 3R's runtime, `evaluate.ts`, `cuda-contract.ts`, `check/application.ts` and the verification module.
8. **`stopAt` and an exported `tally` do not remove `compareOn`'s loop**, which also needs both outcomes for divergence (`mutate.ts:651-658`). The two `tallyOf` copies (`workbench/checked.ts:41`, `cuda-contract.ts:287`) are the other clients of an exported tally.
9. **The rejected execution is found in a snapshot copy** (`check/application.ts:240`), with a per-manager counter (`:174`). It costs 1.5–6.5 ms per refusal on chess-search (probe 05); the defect is the lookup, not the cost.
10. **The "nine memo maps" are eight** (`endToEnds` went with 2B), plus `caseCache`, a result cache. Each is consulted about once per pipeline run, and a hit costs nearly a miss (probe 01: 1.03 against 1.43 ms for `meaningKept`). They exist only for the registry's identity rule (`registry.ts:9`).
11. **3C's file list misses Tix**: the fifth paired contract is `tensor.lower-cuda` (`cuda-contract.ts:386`), and `checkers` (`tensor/index.ts:165`) has no lane. *Placed in 3D (checkers) and phase 5 (the contract).*
12. **Content identity must be defined.** The descriptor erases functions (`definitions.ts:220`), so equality is sound only when versions carry captured parameters; `tensor.cuda-meaning@2` does not carry its profile or batch function. Two tests pin identity (`contracts.test.mjs:18`, `meaning-memo.test.mjs:190`). **Blocking for 3C-1** (the brief states the rule of section 7.2).
13. **Deleting the five paired v6 contracts is an obligation-model change, not a memo change**: it removes manager executions that four test files read, the `covers` and `kernels` coverage requirements, and the evidence shape `tallyOf` reads. *Changes 3C's scope: recommended for phase 5.* **Blocking for 3C** until the coordinator decides.
14. **3B and 3C collide in `typed/evaluate.ts`** (`meaningKept`'s spec and `meaningChecks`). Give the file to 3B. **Blocking for 3B and 3C-2** (their file sets).
15. **The manifest side table has no reader in `src/`**: every caller passes `kernels` (`index.ts:173`, `:195`; the CUDA `decide`); the fallback (`cuda-runtime.ts:125`) serves tests. *Changes 3D's scope: delete, not a query.*
16. **The schedule memo keys on the whole function's JSON** (3,204 characters for `mlp`, `strategy.ts:280`), unbounded, and a test pins its identity (`lowering.test.mjs:200`). It needs 3R (accessors).
17. **The meaning gate regenerates its references on every application** (`contract.ts:208-209`); they hold `Float64Array` data and need 3R.
18. **CUDA verdicts are shared across hosts**: `checkerFor` gives every host the same profile string (`index.ts:171`), and the verdict key is `[subject.revision, profile]` (`cuda-contract.ts:351`). Small; 3B puts the host into the part's fingerprint.
19. **The proposed `structuredClone` fix breaks `canonical` and `immutable`** on the stage (probe 03, 1b), which the manager calls on subjects and ports (`analysis-manager.ts:361`, `:1483-1484`). **Blocking for F1 as specified**; section 9.2 gives a working variant and recommends not building it yet.
20. **Elimination certifies `declared`** (probe 03, part 2). The alternatives rule fixes it, and raises symbolic mode's certificate from `sampled` to `proved` (section 9.1). *Adds lane 3E.*
21. **The stop rule depends on a step no lane owns.** Phase 2 passed it only through the coordinator's census. *Adds the fixed wave 3.*
22. **`analysis-manager.ts` is 1,722 lines, not 2,130** (design sections 8 and 12.1), and after this guide's reading only 3B edits it in phase 3. S2's value is the verification module and the explicit state, not unblocking three lanes.
23. **A moved name re-exported with `export { … } from` counts twice** in the surface count (`c0-laws.test.mjs:229-238` sums per-file sets). S2 and every later move must use `export *`.
24. **The manager's stores and records grow without bound** (`store`, `executions`, `events`; probe 05: 39 executions and 185 events after three runs on one `Program`), and `Program` keeps one manager for its life. No lane bounds them; S2 makes them one object.
25. **Phase 3 as designed does not reduce names by itself.** Section 12: −3 to +5 without the cleanup, −9 to +4 with it. The round's 269 needs −108 more; phase 3 cannot be where the names fall (report 20 section 11.6 says it is). *Changes every brief: each lane lists what it deletes.*
26. **Today's line count is 42,109, not 42,108.** `p2-done` counts 42,106 in the git tree; `2a3c25d` added three lines to `tensor/index.ts` (`git show` over both trees, probe 04).
27. **Two names called "query".** `core/query.ts`'s `Queries` is a read-only view over invocation records; a query *definition* is a `QueryDefinition`. Briefs should not abbreviate either.
28. **S2 as the design writes it adds about thirty names.** Every private member of the class that moves into its own module becomes an export, and the surface count counts every `export` under `src/framework` (section 5.2). **Blocking for S2**: the coordinator chooses among the four options of section 5.2; this guide recommends the minimal split.

## 12. The measures

At `2a3c25d`: **377 exported names** in `src/framework` (`node --test tests/framework/c0-laws.test.mjs` prints `exported names in src/framework: 377`; probe 04 reproduces it) and **42,109 lines** in `src/framework` + `src/typed` + `src/tensor` (12,389 + 24,396 + 5,324). The round's target is at most 269 names.

The estimates below come from the cited line ranges and from probe 04's name list, not from a diff; each lane reports its own. Phase 2's guide missed by estimating only deletions (report 20, open questions); these include the replacement code.

| Lane | Framework names | Lines | Where |
|---|---:|---:|---|
| 3R | +1 | +60 to +100 | `taggedFingerprint` (+1; the encoder moves from `differential.ts`, +40); `IRKind.fingerprint` (a field); `canonicalize`'s branch, `snapshot`'s listing, cross-run sharing (+20 to +60) |
| S2 | −3 to +1 (option (iii); about +31 under option (i)) | +20 to +60 | three module headers, imports and delegations; `Separation`, `SeparableAnalysis`, `PartsReport` unexported; `ManagerState`, `answerByParts`, `verifyTransformationSteps` exported |
| 3C-1 | 0 | +5 to +10 | one comparison |
| 3E | +1 | +20 to +40 | `either`; the spanning option |
| 3B | −2 to +1 | −130 to −40 | `REUSE`, `IN_FLIGHT`, `prepare`, `memoKeys`, the batch key, `caseDigest` (moved), the duplicate loop (about −150), `meaningChecks`, `invocations`, two `tallyOf` (−25) against three queries, the batcher, `caseInputs`, `parts`, `stopAt`, `tallyOf` (+80 to +130); `tally` and `tallyOf` exported (+2), `setDifferentialReuse` and `differentialStats` replaced (−2 to −4 with one new accessor) |
| 3C-2 | 0 | −40 to −30 | seven maps |
| 3D | 0 | −10 to +20 | `manifests`, `emittedKernels`, `checkers` (−25) against two queries (+15 to +45); its names are Tix's, not the framework's |
| F1 | 0 to +1 | 0 to +30 | only if built |
| census and cleanup | −6 to −1 | −30 to −5 | rows the census finds with no importer at all (at `p2-done` it found 16 types and 9 values, and the cleanup removed or unexported 9); from probe 04, `runDifferentialAsync` (tests only) can merge into `runDifferential`. Names used only inside the framework (`CompileError`, `Queries`, the record types, `ContractRegistry`) must stay exported while another framework file imports them |
| **Phase 3** | **−9 to +4** (377 → 368 to 381) | **−105 to +185** (42,109 → about 42,005 to 42,295) | |

Read the margin. Without the cleanup the names change by −3 to +5, falling only if S2 unexports its three types and 3B replaces its test hooks; and the lines most likely rise, because 3R, 3E and S2 add code and the only large deletion (3B's) is partly offset by its queries. Under S2's full split (option (i)) the names would rise by about thirty more. Phase 3 moves both numbers down only if the cleanup finds its candidates and S2 unexports the three types, and the lines fall only in the low half of the estimates. The design's stop-and-review rule was written for the end of phase 2; this guide recommends applying it at the end of phase 3 too, after the fixed wave 3, and putting the deletions of the table into each lane's acceptance rather than leaving them to the census. Deferring the paired contracts (finding 13) costs phase 3 about 125 domain lines that phase 5 then deletes.

## 13. What was not verified

- **No proposal was built.** The pseudocode of sections 4 to 9 is a design. In particular, the E1 cost of 332 verdict queries per Candela edit (section 6.3) is an estimate, and the cross-run sharing of section 4.2 was not tried against `query-steps.test.mjs:113`.
- **The suites and the baselines were not run** for this guide; only `c0-laws.test.mjs` (the surface count) and the five probes, against `dist/` built from `2a3c25d`.
- **E1 is one arm, one seed, two edits** (probe 02), at a load of about 1.3. It is not comparable to J2's paired numbers, which is the point of finding 4, and it is not a gate.
- **Probe 01's hit and miss costs** are medians of 50 calls after warm-up, on chess-search's inputs; the version-2 factories were not measured.
- **The profile** (probe 02) samples at 200 µs and attributes about 40% to the profiler's own session; read it for what is absent (generation, digest), not for proportions.
- **The getter record of probe 03 (1b)** is a stand-in with the same property shape as an artifact, not a patched `prepareCross`.
- **The GPU paths** (`runCudaUnit`, the GPU suites, the per-host verdict sharing of finding 18) were read, not run.
- **Name usage** (probe 04, finding 25's candidates) is a word match over `src/`, `tools/` and `tests/`; common words (`all`, `run`, `step`, `ref`) overcount. The census decides.
- **The literature** (Mokhov, Mitchell and Peyton Jones; Shake; Salsa; Belnap; Ginsberg) is cited from memory.

## 14. References

**Design and records.** IRWB-079 design: sections 4.1–4.2, 4.5, 4.8, 7.1–7.2, 8, 12.1–12.3, 13.1–13.2. Phase 2 guide (IRWB-099): sections 2, 9–12, finding 19; its diary, steps 1–7. Phase 1 guide (IRWB-083). J2 (IRWB-076): `reference/02-report.md` (E1 method and tables), `design-doc/01-case-preparation.md`, `scripts/01-e1-real-path.mjs`, `reference/e1-final.jsonl`. Report 18 (phase 1): sections 6 (3A) and 10. Report 19 (cleanup): sections 5 (K2) and 10. Report 20 (phase 2): sections 2.9, 4.6, 11. `BACKLOG.md` F44, F45, F46, F50.

**Probes** (this ticket's `scripts/`, run after `npm run build`): `01-memo-census.mjs [project] [tix]`, `02-e1-one-arm.mjs [--seeds=…] [--profile] [chess-controlled] [candela]`, `03-open-items.mjs`, `04-surface-of-phase-3-files.mjs`, `05-manager-growth.mjs [project]`; each with its `.out.txt`.

**Where to start reading, per lane.** 3R: `src/framework/core/runtime.ts:538-559`, `:742-801`, `:1028-1246`; `core/data.ts:133-225`. S2: `src/framework/contracts/analysis-manager.ts:188-360`, then the table of section 2.3. 3B: `src/framework/contracts/differential.ts:155-428`, `src/typed/evaluate.ts:604-657`, `src/framework/contracts/analysis-manager.ts:220-359` (the pattern to copy). 3C: `src/framework/contracts/registry.ts`, `definitions.ts:215-237`, then the table of section 2.5. 3D: `src/tensor/strategy.ts:262-301`, `contract.ts:200-292`, `cuda-source.ts:184-188`, `cuda-runtime.ts:107-126`, `index.ts:164-176`. 3E: `src/framework/strategy/chain.ts:286-326`, `:395-432`; `check/evidence.ts:84-131`. F1: `src/framework/passes/define-pass.ts:228-342`.

**Acceptance, common to every lane** (under `bash`):

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check      # must print: no differences
for d in framework stdlib workbench tensor typed labs; do
  for f in tests/$d/*.test.mjs; do case $f in *-gpu.test.mjs) continue;; esac
    node --test "$f" || echo "FAIL $f"; done; done
npm run check
node tools/build-site.mjs
node --test tests/framework/c0-laws.test.mjs                         # reports the exported names
find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l
```

3B and 3R add the paired E1 run of section 2.9; 3B, 3D and F1's touching of the CUDA path add the GPU suites on the GB10.

**Literature.** A. Mokhov, N. Mitchell, S. Peyton Jones, *Build Systems à la Carte*, ICFP 2018 (verifying traces, early cutoff, the correctness of a build). N. Mitchell, *Shake Before Building*, ICFP 2012 (stored values with a binary encoding). The Salsa incremental-computation framework (queries, revisions, durability). N. D. Belnap, *A Useful Four-Valued Logic*, 1977, and M. L. Ginsberg, *Multivalued Logics: A Uniform Approach to Reasoning in AI*, Computational Intelligence 4, 1988 (combining sources for one proposition in the knowledge order).
