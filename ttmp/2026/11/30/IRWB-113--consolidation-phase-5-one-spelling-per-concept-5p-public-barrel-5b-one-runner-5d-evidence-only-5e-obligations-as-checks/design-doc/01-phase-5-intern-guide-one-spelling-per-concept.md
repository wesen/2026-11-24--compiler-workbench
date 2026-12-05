---
Title: 'Phase 5 intern guide: one spelling per concept'
Ticket: IRWB-113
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
Summary: "Intern guide to phase 5 of the IRWB-079 consolidation round as revised in design section 14 (one spelling per concept, measured by a public barrel and by duplicate paths), written against research/r5 at c6fa016 (p3-done plus documents). It explains how a domain reaches the framework today (seven directory barrels, no top-level one; 74 non-test files importing through 37 paths), the runner's phases and its two loops behind four entry points per driver, the chain, the plan interpreter and the bridge, the three forms of an obligation, the result shapes and phase 1's compatibility views, and the five paired v6 contracts with the five things each does beyond its differential. It inventories every framework name the domains import (186, each with the paths it is imported through; 34 more only tests import, 11 of them by domain tests), drafts the barrel (164 formatted lines; a copy of src with it type-checks), lists every spelling of the three concepts of section 14.2 with callers and baseline exposure, and adds six concepts section 14.2 missed (the relation, the origin, the result type, composition, the refusal, name collisions). Five probes: the census copy, the import inventory, a runner-equivalence probe (a one-step chain gives the drivers' artifacts, statuses, errors and manager records, and differs in the evidence claim, an unchanged result, the sync error label and the origin in inputs), the barrel draft and the per-name table. It proposes 5B as one loop with a unit law, throwing aliases, and the bridge moved into strategy/ with the plan interpreter kept; 5E as a differential Check and a coverage Check beside the invariant form; 5D as CheckResult kept only as the input shape of a hand-written check, converted at one place; 5P split into a barrel first and the import rewrite last. 32 findings (8 blocking), four waves with cells per lane, and estimates: barrel 186 now and about 183 after the lanes (191 if domain tests import it); framework declarations 373 to about 371; runner loops 2 to 1; lines about -85 to +140, because the barrel itself is about 164 lines."
LastUpdated: 2026-11-30T21:00:00-05:00
WhatFor: "Writing and reviewing the briefs of phase 5's lanes (5P, 5B, 5D, 5E, split into 5P-1/5P-2, 5B-1/5B-2/5B-3, 5E-1/5E-2 and 5D), choosing their waves and cells, writing their todo tests, and measuring the barrel, the duplicate paths and the lines after the phase."
WhenToUse: "Before writing any phase 5 brief or todo test; when a cell asks which spelling of a concept stays, which files it owns, what a v6 contract adds beyond its differential, or what the baselines record; when merging phase 5 lanes and running the census and cleanup at the end."
---

# Phase 5 intern guide: one spelling per concept

This guide was written against branch `research/r5` at commit `c6fa016`, which is tag `p3-done` (`590f0e5`) plus documents only (`git diff p3-done c6fa016 -- src` is empty); the ticket's own first commit, `7e048d2`, adds only this ticket's files. Every line reference was read there. Three labels are used. **Exists** marks what the code does today. **Proposal** marks a design for a lane to build, test or reject. **Not verified** marks a claim that rests on a document, a word search or a reading that was not run (section 12). "The design" is IRWB-079's design document (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md`); "§14" is its section 14, which is this phase's brief. "The phase 1, 2 and 3 guides" are `IRWB-083`, `IRWB-099` and `IRWB-108`'s design documents. "Report 18" to "report 21" are the vault reports on phase 1, the cleanup, phase 2 and phase 3 (`go-go-parc/Projects/2026/11/29/` and `.../11/30/`).

Five probes in this ticket's `scripts/` were run against a fresh `npm run build` of `c6fa016`. Each writes its output beside it or into this ticket's `various/`.

| Probe | What it shows |
|---|---|
| `01-census.mjs` | a copy of phase 3's census (`IRWB-108/scripts/06-census.mjs`) that writes into this ticket's `various/02-census.json` and `03-census-report.md`: every framework and library symbol, classified by who imports it (499 symbols, 373 of them framework) |
| `02-barrel-inventory.mjs` | every import of a framework module from outside `src/framework` (src, tools, tests, site-src): the name, the symbol it resolves to, the path it was imported through, whether it is type-only; `various/04-barrel-inventory.json`, `05-barrel-inventory.md` |
| `03-runner-equivalence.mjs` | the same nine applications through the runner's drivers and through a one-step chain, field by field: what a "thin alias of a one-step chain" would change |
| `04-barrel-draft.mjs` | a draft of `src/framework/index.ts` from probe 02 (written to `various/06-barrel-draft.ts`, not to `src/`), formatted by the repository's prettier; the import lines each domain file would have with it |
| `05-barrel-table.mjs` | the per-name table of section 3.2 (`various/08-barrel-table.md`) |

The baselines (`node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`) printed `no differences` at `c6fa016`, and the six CPU suites passed file by file: 834 tests, 0 failures, 1 `todo` (the dropped 269 target).

## 1. What phase 5 is for

The IR Workbench is a compiler framework in TypeScript with two compilers built on it. **Typed** is a small statically typed language compiled to 32-bit RISC-V; **Tix** is an index-notation tensor language compiled to CUDA. Every compilation step is a *transformation*: versioned code that turns an input artifact into a candidate, which the framework's *runner* checks against the step's *obligations* and then publishes. A whole compilation is a composition of such steps, and its record says what was checked and how strongly.

Four phases of the consolidation round have added the vocabulary the design asked for: `Evidence` with a three-valued verdict and a strength (phase 1), relations with an anchor and the *chain*, which composes steps and returns a certificate (phase 2), content-identified definitions and `either` (phase 3), and library moves (phase 4). Each phase added the new form beside the old one, so that the baselines would stay byte-identical, and planned to delete the old one once nothing called it. Phase 5 is where the old forms go. Section 14 of the design names three concepts that still have two *spellings* — two ways to write the same thing, each with callers:

- **running a transformation**: the chain's `run`/`runSync`, and the runner's older entry points plus the *bridge* that lets the plan interpreter run a transformation;
- **a check's result**: `Evidence`, and `CheckResult` with the manager's `Assurance` and phase 1's compatibility views;
- **an obligation**: a `Check`, and a v6 contract that wraps one differential test.

The round's earlier measure, at most 269 exported names, was dropped (design §14.2). Two measures replace it: the size of a **public barrel**, `src/framework/index.ts`, which exports exactly what the domains import and is the only path they may import through; and the number of **duplicate paths**, the spellings per concept. Lines of `src/framework` + `src/typed` + `src/tensor` (42,142 at `p3-done`) remain the second number.

**The headline of this guide is that the three concepts are not symmetric.** Running a transformation has two *runner loops* (`runApplication` and `runChain`) behind four entry points per driver, and a one-step chain already gives the same artifacts, statuses, errors and manager records as the runner's drivers (probe 03); the differences are three record fields and where the origin is kept, which a small change to the chain removes. So "one runner" is cheap. The bridge is not, because the plan interpreter it serves has node kinds the chain lacks (`fork`, `chooseBest`, `repeatUntilStable`, `require`/`binding`), and Typed's workbench strategies and Tix's scheduling rule are plans; the plan interpreter stays, and the bridge can only move. An obligation's paired contract does five things beyond running its differential (port validation, a correspondence requirement, a manager execution record, the evidence shape four readers depend on, and the error type a Tix consumer branches on), each of which needs a replacement or a decision. And `CheckResult` cannot be deleted outright: it is the answer type of seven callback kinds, including the baselines oracle's own timing gate, so the realistic 5D keeps it as the input shape of a hand-written check, converted at one place. Section 4 lists six further concepts with two spellings that §14.2 does not name, among them the relation (a string on every transformation, a record on every step) and the origin (a named field, and a key in the `inputs` bag).

```mermaid
flowchart LR
  subgraph W1["Wave 1: framework additions"]
    B1["5B-1: a one-step chain is its step<br/>strategy/chain.ts"]
    E1["5E-1: differentialCheck, coverage, tallyOf<br/>contracts/differential.ts, check/application.ts,<br/>ir/correspondence.ts"]
    P1["5P-1: the barrel and its tests<br/>framework/index.ts (new), c0-laws counting"]
  end
  subgraph W2["Wave 2: adoption"]
    E2["5E-2: the five paired contracts deleted<br/>Typed and Tix definition sites, readers, tests"]
    B2["5B-2: one runner loop; drivers as aliases<br/>passes/transformation.ts"]
  end
  subgraph W3["Wave 3"]
    B3["5B-3: the bridge into strategy/<br/>bridge.ts deleted; registries' leaves"]
    D["5D: CheckResult as input only;<br/>compatibility views deleted"]
  end
  subgraph W4["Wave 4"]
    P2["5P-2: every domain imports the barrel;<br/>the import test on"]
    Z["census and cleanup<br/>(coordinator)"]
  end
  B1 --> B2
  E1 --> E2
  E2 --> D
  B2 --> D
  B2 --> B3
  E2 --> B3
  P1 --> P2
  B3 --> P2
  D --> P2
  P2 --> Z
```

The split of each lane into parts, and the order of the waves, are this guide's proposals; §14.3 lists 5P first and as one lane (finding 4).

## 2. The system at `c6fa016`

This section explains every part phase 5 changes, in the order they depend on each other: how a domain reaches the framework, how one application runs, the entry points that start it, the chain, the plan interpreter, obligations, results, and the five paired contracts. Section 2.9 traces one Typed pipeline step and one CUDA check through them.

### 2.1 How a domain reaches the framework (exists)

`src/framework` has 49 TypeScript files in seven directories (`check`, `contracts`, `core`, `dataflow`, `ir`, `passes`, `strategy`, and `relation.ts` at the top), 12,443 lines. Each directory has a *barrel*, an `index.ts` that re-exports its modules:

| Barrel | Content |
|---|---|
| `check/index.ts` | `export *` from `evidence.js`, `application.js` |
| `contracts/index.ts` | `export *` from `types`, `definitions`, `registry`, `analysis-manager`, `differential` |
| `core/index.ts` | `export *` from `types`, `records`, `data`, `runtime`, `query` (not `steps`, not `sha256`) |
| `dataflow/index.ts` | `export *` from `analysis`, `scoped` |
| `ir/index.ts` | `export *` from nine modules, and `export { IRStore } from './store.js'` (`:4`) |
| `passes/index.ts` | `export *` from `define-pass`, `bridge`, `transformation`, `outcome`, `decision` |
| `strategy/index.ts` | `export *` from seven modules, and `export { assertValid, PlanValidationError, validate } from './validation.js'` (`:4`) |

There is no top-level barrel: `src/framework/index.ts` does not exist. A domain imports a name from whichever path its author chose, a module or a directory barrel. Probe 02 counts 1,335 import bindings of framework symbols from 161 files outside `src/framework`; 74 of the files are not tests, and between them they import from 37 different framework paths (modules and barrels), in 241 distinct pairs of a file and a path. The same name often arrives by two paths: `AnalysisManager` through `contracts/analysis-manager` and `contracts/index`, `createIRArtifact` through `ir/adapters` and `ir/index`, `run` through `strategy/chain` and `strategy/index` (table in section 3.2, column "Imported through today"). Tests import the compiled `dist/framework/...` paths, mostly the directory barrels (`strategy/index` 312 bindings, most of them property accesses on namespace imports such as `import * as S`; `contracts/index` 199; `passes/index` 81; `ir/index` 74).

Two existing tests constrain the barrel. `tests/framework/layering.test.mjs` checks that framework sources import nothing outside `src/framework` and `src/stdlib`, and that `strategy`, `contracts` and `ir` import from `core` only `data`, `types` and `steps` (plus `runtime` for the manager). It scans only `from '...'` with a relative path, so it does not see dynamic imports. `tests/framework/c0-laws.test.mjs:209-245` counts the framework's *exported names*: per file, every `export const|function|class|interface|type|enum` and every name in an `export { … }` or `export type { … }` list, summed over files. That rule counts a re-exported name again in the file that re-exports it: phase 3's finding 23. Today it counts five names twice, which is why it prints 378 while the census finds 373 framework symbols: `IRStore` (`ir/index.ts:4`), `assertValid`, `PlanValidationError` and `validate` (`strategy/index.ts:4`), and `sha256Parts`, which `core/data.ts:1-2` imports and re-exports with `export { sha256Parts }`. A barrel written as `export { … } from` lists would add every one of its names to that count again (section 5.3).

### 2.2 One application: the runner's phases (exists)

An *application* is one transformation applied to one input artifact with options (a manager, a store, parameters, an origin, added obligations). Its code is written once as a generator of *steps* (`core/steps.ts`): where an `async` function would `await x`, the generator yields `x`. Two *drivers* run a generator: `driveAsync` awaits each yielded value; `driveSync` sends values straight back and, at the first yielded promise, closes the generator with `return()` (running its `finally` blocks) and throws `Error('<what>: a step answered asynchronously; use the asynchronous driver')` (`core/steps.ts:63-76`). So the same runner serves synchronous callers (Tix's `optimizeTix`, `lowerToImage`) and asynchronous ones (anything that runs the meaning check on worker threads or a GPU check).

Since phase 2 the runner is split into phases that both the runner's own loop and the chain call (`passes/transformation.ts`):

```ts
// passes/transformation.ts:358-371 (exists; abridged)
function* prepareApplication(t, before, options, phase?): Steps<Outcome | PreparedApplication>
// :350-356
interface PreparedApplication<S> {
  readonly app: Application<S, any>;          // what every obligation is checked on (check/application.ts:59-84)
  discharge(): Steps<Outcome<S, any>>;         // ensures, then preservation claims (:637-699)
  publish(publication?): Artifact;             // the one publication point (:703-716)
  rejected(error: unknown): void;
  close(publishedWithChain?: boolean): void;   // roll back held records unless published (:720-731)
}
```

`prepareApplication` computes the declared `needs` through the analysis manager (`:418-422`), runs the `requires` checks and `eligible` (`:444-457`), runs `prepare` (`:472-528`), refuses an undeclared write (`:534`), and either returns an `Outcome` (unchanged, ineligible, or owed when `options.pending` is set, `:549-579`) or a `PreparedApplication` whose `app` is the `Application` record of `check/application.ts:59-84`: `step`, `before`, `candidate`, `origin`, `relation` (the record), `spelling` (the string), `correspondence` (lazy), `params`, `inputs`, `facts`, `manager`, `cross`, `ports`, `publication`. `discharge` runs `dischargeChecks` (`:735-797`) over the ensures and then the preservation claims, and returns `accepted`, `rejected` or `undecided`.

The *outcome* is a value (`passes/outcome.ts:35-49`): `accepted` or `unchanged` with a `result`; `ineligible` with a `reason` and an `error`; `rejected` or `undecided` with the `candidate` and an `error`; or owed `undecided` with a `result`. Every outcome carries `evidence` (the `all` over what was checked) and `obligations` (one `ObligationEvidence` per obligation that ran). `orThrow(o)` (`:52-55`) returns the result or throws the outcome's `PassError`, which is exactly what the runner threw before phase 1.

```mermaid
sequenceDiagram
  participant C as caller
  participant R as runner loop (runApplication or runChain)
  participant P as prepareApplication
  participant M as AnalysisManager
  participant O as obligations (dischargeChecks)
  C->>R: transformation, input, options
  R->>P: prepare
  P->>M: analyseSteps(needs)
  P->>P: requires, eligible, prepare, writes
  P-->>R: PreparedApplication { app, discharge, publish, close }
  R->>O: discharge(): ensures on app, then preserves
  O->>M: a v6 contract: verifyTransformationSteps (commit deferred)
  O-->>R: Outcome accepted | rejected | undecided
  R->>R: publish() when accepted (store, held contract records)
  R->>R: close() in finally: roll back what was not published
  R-->>C: Outcome (driver) or result / PassError (orThrow)
```

### 2.3 Four entry points per driver, and two loops (exists)

There are two *loops* that call these phases, and several public names around them.

| Spelling | File:line | Loop | Returns | Driver |
|---|---|---|---|---|
| `runApplication` (not exported) | `passes/transformation.ts:320-347` | its own: prepare, discharge, publish, close | `Steps<Outcome>` | — |
| `runTransformation` (exported) | `:822-838` | `orThrow` over `runApplication` | `Steps<TransformationResult>` | — |
| `applyOutcome` / `applyOutcomeSync` | `:841-857` / `:860-876` | `runApplication` | `Outcome` | async / sync, label `Pass <id>` |
| `applyTransformation` / `applyTransformationSync` | `:879-895` / `:898-914` | `runTransformation` | result, or throws `PassError` | async / sync, label `Pass <id>` |
| `run` / `runSync` | `strategy/chain.ts:471-477` / `:480-482` | `runChain` (`:226-468`): per step `prepareApplication`, then check, publish | `Outcome & { certificate }` | async / sync, label `run` |
| `passAlgorithm(t, options)` under `execute` / `executeSync` | `passes/bridge.ts:36-75`; `strategy/interpreter.ts:395-418` | `runTransformation`, inside a plan's `apply` node | the next artifact, into the plan | the interpreter's |

So for one transformation on one input there are four ways to run it under each driver, and two loops that sequence the same phases. Probe 03 applies the same transformation through `applyOutcome*` and through `run*` of a one-step chain on fresh managers, in nine cases (a Typed pass accepted and unchanged, the deliberately wrong `div-to-shift` rejected, the pending and the checked `typed.lower-rv32`, Tix `inline`, an ineligible application, a promise met by the synchronous driver, and the baselines' own timing gate). The artifacts' revisions, the statuses, the refusals' errors (code and message) and the manager's execution records are equal in every case. Three things differ:

| Field | Runner's driver | One-step chain | Why (`strategy/chain.ts`) |
|---|---|---|---|
| `evidence.claim` (every status) | the transformation's id, e.g. `typed.cfg` | `chain`, with the step's evidence as its one part | `finish` builds `all('chain', …)` (`:310`) |
| an unchanged application | `result.pass` `typed.cfg@1`; evidence `holds/declared`, method `declared` | `result.pass` `chain@1`; evidence `holds/proved`, method `all`; `result` gains a `correspondence` key | `finish` makes its own result when nothing was kept (`:325-346`) |
| the synchronous driver meets a promise | `Pass tensor.inline: a step answered asynchronously…` | `run: a step answered asynchronously…` | `driveSync(…, 'run')` (`:481`) |

A fourth difference is not in probe 03's summary but in the code: the chain always puts `origin` into the application's `inputs` (`:228`, `:376` `originInInputs: true`), the drivers only when the caller does. `tests/framework/c2-chain.test.mjs` test 6 pins `seen.inputs` as `{}` through `applyOutcome`.

### 2.4 The chain (exists)

The chain (`strategy/chain.ts`, 482 lines) is phase 2's composition operator. A *term* is a `step` (a transformation with its relation, optional replacement `obligations`, added `also` obligations, its own `params`, `external`, `outputId`; `:54-66`, built by `step(t, options)` at `:94-103`), a `seq` of terms with optional `spanning` checks on the chain's input and result (`:67-72`, `:106-124`), or an `attemptStep` that tolerates chosen refusal statuses (`:73-78`, `:110-120`). `run(term, input, ctx)` runs the term in one of two *modes*: `stepwise` prepares, discharges and publishes one step at a time; `fused` prepares every step on the previous candidate, discharges them all, and publishes once. The outcome is the runner's `Outcome` plus a `Certificate` (`:151-163`): the origin, the input, the result, the composed relation, the evidence (`all` over the kept steps, or `either` over the steps and a spanning check, `:295-310`), each step's report and the composed correspondence.

The chain has no choice operator, no repetition and no binding of an analysis's result to a later step's parameter. The design's `choose`, `repeat` and `bind` (§4.6) were never built; phase 2's guide recommended leaving the plan interpreter alone and called unifying the two "5B's question" (phase 2 guide, decision 2A-1).

### 2.5 The plan interpreter and the bridge (exists)

A *plan* (`strategy/ir.ts`, `builders.ts`) is serializable JSON. Its nodes are `apply` (call an algorithm on the current value), `sequence`, `fork` and `chooseBest` (run branches and keep the best by a metric), `repeatUntilStable`, `require` (call an analysis and bind its value under a name) and `attempt` (a body and a fallback, tolerating chosen rejection codes). Its leaves name *algorithms* by id and version, resolved in an `AlgorithmRegistry` (`strategy/registry.ts:4-55`), which refuses a second registration of one id and version. `execute(plan, registry, input, options)` (`interpreter.ts:395-402`) validates the plan, snapshots the registry, runs the nodes as steps and returns a `StrategyExecution`: status, value, and one record per node with its evidence, links and errors (`ir.ts:161-177`); `executeSync` (`:409-418`) runs the same generator with `maxConcurrency` 1; `executeOrThrow` (`:790-799`) throws `StrategyExecutionError` when the status is not `succeeded`. An algorithm with `steps` is run through them under whichever driver runs the plan (`:653-655`).

Plans are data on purpose. The workbench lists, shows, edits and runs them (`src/workbench/workbench.ts:655-834`), a project may carry its own in `strategies/<name>.json` (`typed/strategies.ts:437-448`), and of the presets (`:397-426`), `fastest`, `smallest` and `fastest-all` are `fork`/`chooseBest` plans and `cleanup` is a `repeatUntilStable` plan. Tix's scheduling rule is a plan of `require` and `apply` nodes: each decision is an analysis algorithm whose serializable result is bound and passed to the transformation that checks it (`tensor/strategy.ts:228-260`), and `tests/tensor/plans.test.mjs:199-213` serializes the plan, deserializes it against `scheduleRegistry` and runs it under `executeSync`.

The **bridge** (`passes/bridge.ts`, 102 lines) turns a transformation into a plan leaf:

```ts
// passes/bridge.ts:22-75 (exists; abridged)
interface BridgeOptions {
  manager?; store?;
  contractInputs?: (input: Artifact) => ApplicationInputs;   // the application's inputs, e.g. { origin }
  contract?: TransformationDefinition;                       // replaces the pass's ensures (:40-42)
  onResult?: (result: PassResult) => void;                   // the host keeps every result
}
function passAlgorithm(pass, options): StrategyAlgorithm {   // kind 'transform', with steps
  function* steps(ctx, input, args) {
    if (!isArtifact(input)) ctx.reject('not-an-artifact', …);
    try {
      const result = yield* runTransformation(t, input, { manager, store, params: args, inputs: contractInputs?.(input) });
      onResult?.(result);
      ctx.record('pass', { pass: t.id, changed, edits, revision });           // into the node's record
      return result.artifact;
    } catch (e) {
      if (e instanceof PassError && e.code === 'contractRejected')
        ctx.reject('contract-rejected', e.message, e.evidence);             // a rejected candidate, not a fault
      throw e;                                                              // anything else fails the plan
    }
  }
}
```

It also exports `analysisAlgorithm(def, { manager })` (`:77-93`, used by one test) and holds `metricsAlgorithm` (`:95-102`), which is neither exported nor called. What the bridge does that `run` does not: it registers a transformation under its id and version so a plan, which is data, can name it; it writes a `pass` record into the plan's execution; it maps a refusal by an obligation (`rejected` and `undecided` both, since both throw `contractRejected`) to a plan rejection that `fork`, `chooseBest` and `attempt` treat as a failed candidate, while an `ineligible` application (`PassError('illegal')`) fails the whole plan; it lets a host replace the pass's obligations (`contract`); and it hands each result to the host (`onResult`), which is how `runStrategy` rebuilds the winning chain of revisions (`typed/strategies.ts:291-312`) and `scheduleWith` keeps the schedule's results (`tensor/strategy.ts:286`). What `run` does that the bridge does not: a certificate, relation composition, the fused mode, spanning checks, and an outcome instead of a throw.

The *domain registries* that use the bridge are three: Typed's `strategyRegistry(p, opts)` (`typed/strategies.ts:99-154`: every built-in and user pass, each also restricted to one function, gated by `optimizationContract` through the bridge's `contract` option, plus the identity and `typed.metrics`); Tix's `makeScheduleRegistry` (`tensor/strategy.ts:216-226`: three decisions and `fusePass`, `loopsPass`, `warpPass`); and `tixAlgorithm` (`tensor/index.ts:98-103`), which a test pins as public API (`tests/tensor/r3-tix-in-plans.test.mjs:27-33`). A registry cannot be deleted: a plan names its leaves by id and version, and something must map those names to code. What can go is the wrapping in domain code.

### 2.6 Obligations: three forms (exists)

An `ensures` obligation reaches `dischargeChecks` (`transformation.ts:735-797`) in one of three forms:

1. **A function check**, `EnsuresCheck` (`:123-126`): `{ id, check(ctx: EnsuresContext) }` answering `CheckResult | Evidence`. `EnsuresContext` (`:112-122`) is the `Application` with `relation` holding the string and `claimed` the record (`ensuresContext`, `check/application.ts:130-144`). `functionSteps` (`:146-154`) converts a `CheckResult` with `fromCheckResult`. Tix's `tixMeaning` (`tensor/passes.ts:205-212`), Typed's equation and decoding validators, J1's symbolic selection (`typed/backend/steps.ts:936-946`) and `decision`'s `conforms` (`passes/decision.ts:29-37`) are of this form.
2. **A `Check<Application>`** (`check/evidence.ts:53-57`): `{ id, version, run(app): Evidence }`. It reaches the runner through a chain step's `obligations` or a spanning check (`'run' in e`, `transformation.ts:775-777`).
3. **A v6 contract**, a `TransformationDefinition` (`contracts/types.ts:110-121`) with ports, conditions and correspondence requirements. `contractSteps` (`check/application.ts:200-268`) binds ports, builds one semantic correspondence record per requirement, numbers an invocation, calls the manager's `verifyTransformationSteps` with the commit deferred, holds the prepared execution in the application's `Publication` and turns the execution's checks into evidence; on a rejection it finds the rejected execution again in a snapshot copy (`:240`). One application takes at most one contract (`transformation.ts:384-386`).

Beside `ensures`, three more callbacks answer `CheckResult`: `Requires.check` (`:105-110`), `eligible` (`:145`), and `decision`'s `eligible` and `conforms` (`decision.ts:14`, `:16`). The v6 layer has three of its own: `InvariantDefinition.check` (`contracts/types.ts:73-77`), `PropertyDefinition.check` (an analysis whose output is a `CheckResult`, `:67-72`) and an analysis's `transfer.verify` (`:56-64`).

### 2.7 Results: `Evidence`, `CheckResult`, and the compatibility views (exists)

`Evidence` (`check/evidence.ts:33-52`) is the one record every check can return: `claim`, `verdict` (`holds | fails | unknown`), `strength` (`proved > sampled > declared`), `method`, `premises`, optional `counts`, `witness`, `parts`, `reason`, and `detail` (the producing check's own record). Its combinators are `all` (`:93-113`), `either` (`:123-142`), `firstDecided` (`:164-191`) and `byParts` (`:197-222`).

`CheckResult` (`contracts/types.ts:27-34`) is the older shape: `{ ok, verdict?, reason?, evidence? }`. Phase 1 added `verdict` and kept everything else so that no reader changed; those additions and keepings are the *compatibility views* §14.3 means:

| View | File:line | What it keeps | Readers outside the framework |
|---|---|---|---|
| `CheckResult.verdict` | `contracts/types.ts:31` | three values inside the two-valued shape | `tensor/contract.ts:215-229` (the meaning gate answers `verdict: 'unknown'`) |
| `toCheckResult(e)` | `check/evidence.ts:228-235` | evidence as a `CheckResult` | `typed/backend/steps.ts` (`checkEncoding`, `checkSelectionSymbolic`, the equations view); `differential.ts:122`; `tests/framework/c1-evidence.test.mjs` |
| `verdictOf(r)` | `:242-246` | today's inference: `ok` holds, an inconclusive tally is unknown | `check/application.ts:96`; one test |
| `fromCheckResult(claim, r)` | `check/application.ts:92-109` | a `CheckResult` as evidence, strength from the method string | the runner (`transformation.ts:450`), `functionSteps` |
| `strengthOfMethod(m)` | `check/evidence.ts:68-82` | F34's rule: an unknown method is `sampled` | the runner's preservation evidence, `fromCheckResult`, `fromCheckEvidence` |
| `Assurance` | `contracts/types.ts:133-139` | the manager's strength vocabulary (`declared`, `checked`, `checked-sampled`, `checked-exact`, `transferred`, `proof`) | none imports the type; it is in every manager record (`CheckEvidence.assurance`, `PropertyFact.assurance`) |
| `assuranceOf(evidence)` | `contracts/differential.ts:431-436` | a method string as an `Assurance` | `workbench/checked.ts:101` (`ImageVerdict.assurance`, shown as `checked-sampled`); the manager (`analysis-manager.ts:1384`); five test files |
| `DifferentialEvidence`'s own fields | `differential.ts:100-111` | `status`, `agree`, `disagree`, `inconclusive`, `total` beside `verdict` and `counts` | the workbench, Tix, Typed, four tools |
| `ObligationEvidence.evidence`, `.status: 'pending'` | `transformation.ts:292-301` | the pre-phase-1 record beside `check` | tests only (`backend-steps`, `lowering`, `c2-chain`) |
| `TransformationResult.contract` | `transformation.ts:691` (`contract ?? verdict`) | the prepared v6 execution, or the last function check's `CheckResult` | `tools/candela-o2.mjs:55`; tests `regex-nfa:51`, `passes:26` |
| `Check` (a value) | `contracts/definitions.ts:267-277` | `ValueType<CheckResult>`, the output type of a property checker | labs, two framework tests; its name collides with the `Check` interface |

`CheckResult` is also used as data that identifies things: a property fact's id is a fingerprint of its checker's `CheckResult` (`analysis-manager.ts:880-886`), so a change to what a property checker answers changes fact ids. No property is defined in Typed, Tix or the workbench (only `src/labs/contracts.ts:40` and tests), no test pins a fact id, and the baselines record none, so the exposure is labs' records only. Report 18 measured it when phase 1 added `verdict`: no fact id changed.

### 2.8 The five paired contracts (exists)

Five `defineTransformation` blocks in the domains exist only to wrap one differential as a transformation's obligation:

| Contract | Factory, file:line | Wrapped differential | Correspondence requirement | Used by |
|---|---|---|---|---|
| `typed.optimization` | `optimizationContract`, `typed/passes.ts:281-298` | `typed.meaning-kept` (`meaningKept`, `typed/evaluate.ts:604`) on ports `origin`, `candidate` | none | `runPipeline` (`project.ts:139`), `Program.pipeline` and `applyWithOutcome` (`program.ts:306-321`), the workbench strategies through the bridge (`strategies.ts:120`) |
| `typed.optimization` version 2 | `strongOptimizationContract`, `typed/cases-strong.ts:461-477` | `meaningKeptStrong` (`:370`) | none | tests only (`mutate.test.mjs`) |
| `typed.lower-rv32` | `loweringContract`, `typed/backend/run.ts:417-437` | `rv32.image-agrees` (`imageAgrees`, `:366`) | `covers`, program → image, `covered-by`, coverage `nonempty` | `imageLowering` (`compile.ts:550`, `:569`); the backend's spanning check (`backend/chain.ts:88-106`) |
| `rv32.select` | `selectionContract`, `typed/backend/steps.ts:581-640` | `rv32.mach-agrees` (built inside, `:588-622`) | `covers`, program → mach, `nonempty` | selection's sampled mode (`steps.ts:947`); `machAgrees` digs the spec out of it (`:751-753`) |
| `tensor.lower-cuda` | inside `createCudaLowering`, `tensor/cuda-contract.ts:402-427` | `tensor.cuda-meaning` (`:334-399`) | `kernels`, baseline → subject, `statements-to-kernels`, coverage `partial` | the lowering's own ensures (`:453`) |

What a paired contract adds beyond running its differential, read from `contractSteps` and `verifyTransformationSteps` (`analysis-manager.ts:1475-1699`):

- **Port validation.** Every port value is validated against its type: an IR port by `validateArtifact` (`definitions.ts:255-266`: kind, schema version, the IR type's validator, and that the content hash and revision match the value), a value port by its `ValueType` and `canonical` (`analysis-manager.ts:1228-1243`). On the runner's path the artifacts were made by the framework, so this re-checks what construction guarantees.
- **The correspondence requirement.** `validateCorrespondence` (`:1244-1329`) checks that the record names the exact input and output revisions, that its entity lists equal the IR types' `entities` of the two values, that every entry names known entities, the coverage (`checkCoverage`, `ir/correspondence.ts:16-36`), and the relation name. On the runner's path `contractSteps` builds the record *from* the requirement (`semanticCorrespondence(c, req.id, req.relation, universe)`, `check/application.ts:212-226`), so the id and relation always match and the lists are restricted to the declared entities. What remains substantive: the type's entities must all be in the adapter's projection, and, for `nonempty`, the mapping must not be empty. For `tensor.lower-cuda`'s `partial` only the first remains.
- **A manager execution record.** A `ContractExecution` (`contracts/types.ts:209-230`) with its inputs, outputs, checks (each with an `Assurance`), correspondences and events, `prepared` until the runner publishes and then `accepted`, or `rejected`. Tests read it: `tests/typed/backend-chain.test.mjs:37-44`, `:102-115`, `:189-193`; `lowering.test.mjs:158-168`, `:194-206`, `:233-237`; `backend-steps.test.mjs:107-109`; `regex-nfa.test.mjs:51`; `passes.test.mjs:26`; `tests/tensor/lowering.test.mjs:135-150`, `:170`, `:194`; `fusion.test.mjs:163-175`.
- **Contract-shaped evidence.** The obligation's evidence has the contract's id as its claim, method `contract`, and the execution's checks as parts, each with the tally as `detail` (`check/application.ts:258-266`). Readers depend on that shape: `Program`'s step record finds the part with claim `typed.optimization` for its `40/40` (`program.ts:340`; pinned by four Typed tests); `tallyOf` digs the tally out of the parts (`workbench/checked.ts:41-46`, `tensor/cuda-contract.ts:302-308`); the backend's `rejection` names the failing part's claim when the method is `contract` (`backend/chain.ts:159-162`).
- **The error type.** A rejection's `PassError` has the manager's `ContractError` as its cause (`transformation.ts:741-753`). `tensor/cuda-contract.ts:314-328` (`byCause`) calls an application *rejected* when the cause is a `ContractError` and *undecided* otherwise, which is how an unavailable GPU becomes `CudaCheckResult.status: 'undecided'` while the application's own outcome says `rejected` (report 18, section 12, an open item). Tests match `e.cause.code === 'postcondition'` (`lowering.test.mjs:191`, `tests/tensor/lowering.test.mjs:191`).
- **Registration.** The contract and its invariant enter the manager's registry, under phase 3's content-identity rule.
- **`cache: 'never'`** on `tensor.lower-cuda` (`cuda-contract.ts:408`), which forbids accepting a cached output. The runner never passes `cached`, so on this path it has no effect.

Two of the five have a second spelling already. In symbolic mode, `rv32.select`'s obligation is a function check with no correspondence requirement (`steps.ts:936-946`), so the `covers` requirement is enforced in sampled mode and not in symbolic mode. And the CUDA check's verdict is keyed by host only because phase 3 made the host an input port (report 21, section 5.5): a v6 contract has no other channel for a check's environment.

### 2.9 Two applications traced (exists)

**A Typed pipeline step.** `Program.pipeline('O2')` (`typed/program.ts:390-441`) builds `pipelineTerm(names, { contract: optimizationContract(…) })` (`project.ts:100-112`): a `seq` of `attemptStep(step(pass, { also: [contract] }), { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })`, run by the chain under the program's manager with `origin` r0. For one pass, `runChain` calls `prepareApplication`; the pass's `prepare` edits a store; `discharge` reaches the paired contract in `dischargeChecks`, which calls `contractSteps`, which calls `manager.verifyTransformationSteps(ports, outputs, contract, [semantic correspondence], { deferCommit, invocationId })`; the manager validates the ports, runs `typed.meaning-kept` through `checkInvariant` (40 generated cases per function against r0, reusing cases and verdicts through `REUSE` with J2's keys), records an execution `prepared`; `contractSteps` holds it in the application's publication and returns contract-shaped evidence; the chain publishes the revision, which commits the execution to `accepted`; the `onStep` observer records the revision with `check: '40/40'` from the evidence part named `typed.optimization`. The baselines' census counts the edit records of each pass (`02-baselines.mjs:41-42`); the image is `lowerToImage`'s.

**A CUDA check.** `checkLowering` → `verify` (`tensor/cuda-contract.ts:465-490`) runs `run(cudaLoweringStep(lowering), baseline, { manager: new AnalysisManager(), params: { fn, fuse, split, host } })`: a one-step chain. `prepare` lowers the function to a CUDA unit; the ensures is the paired `tensor.lower-cuda` contract; its `bind` names the ports `baseline`, `fn`, `fuse`, `split`, `host`, `subject` (`:443-453`); the manager validates the `kernels` correspondence and runs `tensor.cuda-meaning`, whose `decide` sends the cases to the GPU host. If the host is unreachable, `decide` throws, the manager records a failed execution, `contractSteps` turns it into `fails/sampled` with the error, the outcome is `rejected`, and `byCause` sees a cause that is not a `ContractError` and answers `undecided` with "CUDA evidence unavailable: …" (pinned by `tests/tensor/evidence.test.mjs:166-169` and `cuda-outcome.test.mjs:38-40`).

### 2.10 What the baselines see (exists)

`02-baselines.mjs` records, per corpus project and pipeline (r0, O2, speed): the SHA-256 of the RV32 image from `lowerToImage`, its size, instructions at two seeds, and the census of edit records per pass from `Program.pipeline`; per Tix program and function, the SHA-256 of the fused and unfused CUDA source from `cudaSource` (a pending `applyTransformationSync` of `cudaLowering`, `tensor/index.ts:118-123`), and the revision of `optimizeTix` with `['inline']` and `['inline', 'split-sum']`. It records no evidence, no manager record, no fact id, no plan execution and no import path. A phase 5 lane moves a baseline only if it changes an artifact a pass or lowering produces, or flips an accept/reject decision of a pipeline step (the census) or of `optimizeTix` (its revision).

The script is also a *client* of the framework, and it is an oracle the lanes may not edit. It imports `applyTransformationSync` from `dist/framework/passes/index.js` (`:68`), `measure` from `dist/typed/strategies.js` (`:29`), and times 50 applications of Tix `inline` with an `ensures` that answers `{ ok: true }`, a `CheckResult` (`:72-76`). The timing is informational and never compared, but the import is executed: if `passes/index.js` or `applyTransformationSync` disappears, or a function check may no longer answer a `CheckResult`, the script throws before it prints anything (finding 2).

## 3. The public barrel inventory

### 3.1 Method and counts

Probe 02 resolves every import with the TypeScript checker, the way the census does, but records two things the census does not: the *path* an import names (a module such as `contracts/differential`, or a barrel such as `contracts/index`), and whether the binding is type-only. It covers static `import` and `export … from` declarations, `import * as X` with the property accesses on `X`, and both forms of dynamic import the tools and tests use (`const { a } = await import(…)` and `const X = await import(…)` followed by `X.a`). Its areas are `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/` and `tests/`.

| Count | Value |
|---|---:|
| framework symbols imported by a *domain area* (`src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `tools/`) | **186** |
| of these, values / type-only everywhere | 108 / 78 |
| imported by `src/typed`, `src/tensor`, `src/workbench` or `tools/` | 125 |
| imported only by `src/labs` (and `src/conformance`) | 61 |
| imported only by `src/typed` / `src/tensor` / `src/workbench` / `tools/` (tests aside) | 46 / 12 / 1 / 0 |
| added by `src/conformance` or `site-src/` beyond the domain areas | 0 |
| framework symbols only tests import | 34 |
| framework symbols in the census (`01-census.mjs`) | 373 |
| exported names by `c0-laws.test.mjs` | 378 |

By defining directory the 186 are: `check` 10, `contracts` 42, `core` 15, `dataflow` 6, `ir` 48, `passes` 16, `relation.ts` 2, `strategy` 47. The census's own tabulation (report 21, section 9.3) gives 124 symbols "used by at least one of `src/typed`, `src/tensor`, `src/workbench` or `tools`"; probe 02 gives 125. The difference is `correspondencePairs`, which reaches Typed only through `typed/backend/index.ts`'s `export { … } from` re-export, a form the census does not count as a use.

`src/conformance/` (two files) and `site-src/engine-worker.js` also import the framework, through `core/types`, `core/runtime`, `ir/index` and `ir/adapters`. §14 does not list them; the import test must (finding 5). `site-src/engine-worker.js` imports a TypeScript path (`'../src/framework/ir/adapters.ts'`, `:26`), which `tools/build-site.mjs:113-114` bundles with esbuild; its barrel import would be `'../src/framework/index.ts'`.

### 3.2 Every name the domains import, with its path today

The table lists the 186 names by defining module. *V/T* says whether the symbol is a value (a function, constant or class) or only a type; under `verbatimModuleSyntax` (`tsconfig.json`) the barrel must re-export a type with `export type`, or the compiler refuses (TS1205; checked on a scratch project). *Imported through today* lists every path a domain or tool names for it; two paths for one name are the import-path duplicates 5P removes. *Importing files* counts files per area; *Tests* counts test files. *Phase 5* gives this guide's proposal where a lane changes the name; an empty cell means the name stays in the barrel as it is.

| Module | Name | V/T | Imported through today | Importing files | Tests | Phase 5 |
|---|---|---|---|---|---:|---|
| `check/application` | `contractCheck` | V | `check/application` | typed 1 |  | 5E: leaves the domains (labs and tests only) |
|  | `fromDifferential` | V | `check/application` | typed 1 |  |  |
| `check/evidence` | `all` | V | `check/evidence` | typed 1 | 1 |  |
|  | `byParts` | V | `check/evidence` | typed 1 |  |  |
|  | `Check` | T | `check/evidence` | typed 2 |  |  |
|  | `Counts` | T | `check/evidence` | typed 1 |  |  |
|  | `Evidence` | T | `check/evidence` | typed 5, tensor 3, workbench 1 |  |  |
|  | `firstDecided` | V | `check/evidence` | typed 2 | 1 |  |
|  | `toCheckResult` | V | `check/evidence` | typed 1 | 1 | 5D: removed |
|  | `Verdict` | T | `check/evidence` | typed 1 |  |  |
| `contracts/analysis-manager` | `AnalysisManager` | V | `contracts/analysis-manager`, `contracts/index` | typed 4, tensor 1, workbench 1, labs 4, tools 5 | 43 |  |
|  | `ContractError` | V | `contracts/index` | tensor 1, labs 2 | 1 | 5E: leaves Tix (byCause deleted); labs keeps it |
|  | `Partition` | T | `contracts/analysis-manager` | typed 1 |  |  |
|  | `separable` | V | `contracts/analysis-manager`, `contracts/index` | typed 1 | 2 |  |
|  | `SubjectPart` | T | `contracts/analysis-manager` | typed 1 |  |  |
| `contracts/definitions` | `Check` | V | `contracts/index` | labs 1 | 3 | 5D: renamed or removed (collides with check/evidence Check) |
|  | `createArtifact` | V | `contracts/index` | tensor 1, labs 1 | 20 |  |
|  | `defineAnalysis` | V | `contracts/definitions`, `contracts/index` | typed 2, labs 2 | 10 |  |
|  | `defineInvariant` | V | `contracts/index` | labs 2 | 7 |  |
|  | `defineIR` | V | `contracts/definitions`, `contracts/index` | typed 4, tensor 3, labs 4 | 10 |  |
|  | `defineProperty` | V | `contracts/index` | labs 1 | 3 |  |
|  | `defineTransformation` | V | `contracts/definitions`, `contracts/index` | typed 4, tensor 1, labs 3 | 9 | 5E: leaves Typed and Tix (labs keeps it) |
|  | `defineType` | V | `contracts/definitions`, `contracts/index` | typed 2, tensor 1 | 7 |  |
|  | `describeDefinition` | V | `contracts/index` | labs 1 | 1 |  |
|  | `FiniteNumber` | V | `contracts/index` | labs 2 | 3 |  |
|  | `Integer` | V | `contracts/index` | labs 1 | 3 |  |
|  | `JsonValue` | V | `contracts/index` | labs 1 | 1 |  |
|  | `validateArtifact` | V | `contracts/index` | labs 1 | 1 |  |
| `contracts/differential` | `assuranceOf` | V | `contracts/differential`, `contracts/index` | workbench 1 | 5 | 5D: removed (the workbench reads strength) |
|  | `decideCase` | V | `contracts/differential` | typed 2 |  |  |
|  | `Decided` | T | `contracts/differential`, `contracts/index` | typed 4, tensor 1 |  |  |
|  | `differential` | V | `contracts/differential`, `contracts/index` | typed 4, tensor 2 | 3 |  |
|  | `DifferentialEvidence` | T | `contracts/differential`, `contracts/index` | typed 1, tensor 2, workbench 1 |  |  |
|  | `DifferentialInvariant` | T | `contracts/differential` | typed 4 |  |  |
|  | `differentialSpec` | V | `contracts/differential`, `contracts/index` | typed 2, tensor 1 | 3 |  |
|  | `DifferentialSpec` | T | `contracts/differential` | typed 2 |  |  |
|  | `runDifferential` | V | `contracts/differential`, `contracts/index` | typed 2, tensor 1 | 4 |  |
|  | `seededRandom` | V | `contracts/index` | tensor 1 | 6 |  |
| `contracts/types` | `AnalysisDefinition` | T | `contracts/index`, `contracts/types` | typed 1, labs 1 |  |  |
|  | `AnalysisRecord` | T | `contracts/index` | labs 1 |  |  |
|  | `CheckResult` | T | `contracts/index`, `contracts/types` | typed 1, tensor 2, labs 1 |  | 5D: input shape only, or removed (D 5D-1) |
|  | `ContractExecution` | T | `contracts/index` | labs 1 |  |  |
|  | `ContractSnapshot` | T | `contracts/index` | labs 1 |  |  |
|  | `Correspondence` | T | `contracts/index` | tensor 1, labs 3 |  |  |
|  | `ExecutionOptions` | T | `contracts/index` | labs 1 |  |  |
|  | `IRType` | T | `contracts/index` | labs 2 |  |  |
|  | `Ports` | T | `contracts/index` | labs 1 |  |  |
|  | `PortValues` | T | `contracts/index`, `contracts/types` | typed 1, labs 1 |  |  |
|  | `PreparedTransformation` | T | `contracts/index` | labs 2 |  |  |
|  | `PropertyDefinition` | T | `contracts/index` | labs 1 |  |  |
|  | `TransformationDefinition` | T | `contracts/index`, `contracts/types` | typed 4, labs 2 |  | 5E: leaves Typed (labs keeps it) |
|  | `ValueType` | T | `contracts/index` | labs 1 |  |  |
| `core/data` | `canonical` | V | `core/data`, `core/index` | typed 5, tensor 1, labs 6 | 10 |  |
|  | `deepFreeze` | V | `core/data` | labs 2 |  |  |
|  | `fingerprint` | V | `core/data`, `core/index` | typed 1, labs 2 | 3 |  |
|  | `immutable` | V | `core/data` | typed 2, labs 5 | 4 |  |
|  | `isCanonical` | V | `core/data` | typed 3 |  |  |
|  | `sha256` | V | `core/data`, `core/index` | typed 1 | 3 |  |
| `core/records` | `DatabaseSnapshot` | T | `core/records` | labs 1 |  |  |
| `core/runtime` | `CompilationRun` | V | `core/runtime` | labs 1 | 1 |  |
|  | `QueryRuntime` | V | `core/runtime` | labs 1, conformance 1 | 6 |  |
| `core/sha256` | `sha256Parts` | V | `core/sha256` | typed 1 | 1 |  |
| `core/types` | `Artifact` | T | `core/types` | typed 17, tensor 7, workbench 3, labs 5 |  |  |
|  | `assert` | V | `core/types` | labs 6, conformance 2 |  |  |
|  | `PassContext` | T | `core/types` | labs 1 |  |  |
|  | `task` | V | `core/types` | labs 1, conformance 1 | 5 |  |
|  | `Task` | T | `core/types` | labs 1, conformance 1 |  |  |
| `dataflow/analysis` | `dataflow` | V | `dataflow/analysis`, `dataflow/index` | typed 1, workbench 1 | 1 |  |
|  | `DataflowAnalysis` | T | `dataflow/analysis` | typed 1 |  |  |
|  | `DataflowResult` | T | `dataflow/analysis`, `dataflow/index` | typed 6, workbench 1 |  |  |
|  | `FlowRegion` | T | `dataflow/analysis` | typed 1 |  |  |
| `dataflow/scoped` | `ScopedMap` | V | `dataflow/index`, `dataflow/scoped` | typed 1 | 1 |  |
|  | `walkDominatorTree` | V | `dataflow/index`, `dataflow/scoped` | typed 1 | 1 |  |
| `ir/adapters` | `createIRArtifact` | V | `ir/adapters`, `ir/index` | typed 2, tensor 3, workbench 1, labs 1, conformance 1, tools 4, site 1 | 22 |  |
|  | `defineAdapter` | V | `ir/adapters`, `ir/index` | typed 3, tensor 3, labs 4, conformance 1 | 8 |  |
| `ir/attribution` | `creditLink` | V | `ir/attribution` | typed 1 | 1 |  |
|  | `NamingRecord` | T | `ir/attribution` | typed 1 |  |  |
|  | `provenanceLabels` | V | `ir/attribution` | typed 1 | 1 |  |
|  | `ProvenanceLink` | T | `ir/attribution` | typed 1 |  |  |
| `ir/common` | `compareText` | V | `ir/common` | labs 2 |  |  |
|  | `syncFunction` | V | `ir/common` | labs 2 |  |  |
|  | `synchronous` | V | `ir/common` | labs 2 |  |  |
| `ir/correspondence` | `checkCoverage` | V | `ir/correspondence`, `ir/index` | typed 1 | 1 |  |
|  | `composeCorrespondence` | V | `ir/index` | tensor 1, labs 2 | 5 |  |
|  | `correspondencePairs` | V | `ir/index` | typed 1 |  |  |
|  | `invertCorrespondence` | V | `ir/index` | labs 1 | 1 |  |
|  | `makeCorrespondence` | V | `ir/correspondence`, `ir/index` | typed 2, tensor 1, labs 1 | 6 |  |
|  | `traceBack` | V | `ir/index` | typed 2 |  |  |
|  | `traceEntity` | V | `ir/index` | labs 1 | 4 |  |
|  | `whyEntity` | V | `ir/correspondence`, `ir/index` | typed 1 | 1 |  |
|  | `WhyNode` | T | `ir/correspondence` | typed 1 |  |  |
| `ir/derivation` | `Derivation` | T | `ir/derivation`, `ir/index` | typed 4, tensor 1 |  |  |
|  | `DerivationBy` | T | `ir/derivation` | typed 1 |  |  |
|  | `DerivationStep` | T | `ir/derivation`, `ir/index` | typed 4, tensor 1 |  |  |
|  | `inPlaceInput` | V | `ir/derivation` | typed 1 | 1 |  |
|  | `locality` | V | `ir/derivation` | typed 1 | 2 |  |
|  | `makeDerivation` | V | `ir/derivation`, `ir/index` | typed 2, tensor 1 | 1 |  |
| `ir/diff` | `affectedEntities` | V | `ir/index` | labs 1 | 1 |  |
|  | `diff` | V | `ir/index` | labs 2 | 2 |  |
| `ir/readers` | `IRReader` | T | `ir/readers` | labs 2 |  |  |
|  | `readIR` | V | `ir/readers` | labs 2 |  |  |
| `ir/store` | `IRStore` | V | `ir/index` | typed 2, labs 1 | 13 |  |
| `ir/types` | `AdapterDescriptor` | T | `ir/types` | labs 1 |  |  |
|  | `ChangeSet` | T | `ir/types` | labs 1 |  |  |
|  | `CorrespondenceEntry` | T | `ir/index`, `ir/types` | typed 4, tensor 2 |  |  |
|  | `EditAcceptance` | T | `ir/types` | labs 1 |  |  |
|  | `EditOptions` | T | `ir/index`, `ir/types` | labs 3 |  |  |
|  | `EditResult` | T | `ir/index`, `ir/types` | labs 5 |  |  |
|  | `EntityCorrespondence` | T | `ir/index`, `ir/types` | typed 5, labs 2 |  |  |
|  | `EntityTarget` | T | `ir/types` | labs 1 |  |  |
|  | `IRAdapter` | T | `ir/index` | labs 1 |  |  |
|  | `IREdit` | T | `ir/types` | labs 3 |  |  |
|  | `IREntity` | T | `ir/index`, `ir/types` | typed 3, tensor 3, labs 3, conformance 1 |  |  |
|  | `IRGraph` | T | `ir/types` | typed 1, labs 6 |  |  |
|  | `IRRef` | T | `ir/types` | labs 1 |  |  |
|  | `IRRelation` | T | `ir/index`, `ir/types` | typed 3, tensor 2, labs 1 |  |  |
|  | `IRVersionRef` | T | `ir/types` | labs 2 |  |  |
|  | `IRView` | T | `ir/index`, `ir/types` | labs 3 |  |  |
|  | `RelationCategory` | T | `ir/types` | labs 1 |  |  |
|  | `RevisionRef` | T | `ir/index`, `ir/types` | labs 3 |  |  |
| `ir/view` | `openIR` | V | `ir/index` | tensor 1, labs 3, conformance 1 | 8 |  |
| `passes/bridge` | `passAlgorithm` | V | `passes/bridge`, `passes/index` | typed 1, tensor 2 | 1 | 5B-3: moves to strategy/leaves.ts and runs on the chain (name kept) |
| `passes/decision` | `decision` | V | `passes/index` | tensor 1 | 1 |  |
| `passes/define-pass` | `CrossResult` | T | `passes/index` | tensor 1 |  |  |
|  | `PassResult` | T | `passes/define-pass`, `passes/index` | typed 2, tensor 2 |  | missed concept M3: one result type (TransformationResult) |
| `passes/outcome` | `orThrow` | V | `passes/index`, `passes/outcome` | typed 2, tensor 1 | 1 |  |
|  | `Outcome` | T | `passes/outcome` | typed 2, tensor 1, workbench 1 |  |  |
| `passes/transformation` | `applyOutcome` | V | `passes/index`, `passes/transformation` | typed 1, workbench 1, tools 1 | 4 | 5B: alias of a one-step chain (D 5B-2) |
|  | `applyTransformation` | V | `passes/index`, `passes/transformation` | typed 2, tools 2 | 19 | 5B: alias of a one-step chain (D 5B-2) |
|  | `applyTransformationSync` | V | `passes/index`, `passes/transformation` | typed 1, tensor 1 | 20 | 5B: alias of a one-step chain (D 5B-2) |
|  | `CrossTransformation` | T | `passes/transformation` | typed 2 |  |  |
|  | `EnsuresCheck` | T | `passes/index` | tensor 1 |  |  |
|  | `Pass` | T | `passes/transformation` | typed 1 |  | missed concept M3: alias of Transformation, removed |
|  | `Relation` | T | `passes/transformation` | tensor 1 |  | missed concept M1: the record Relation of relation.ts |
|  | `transformation` | V | `passes/index`, `passes/transformation` | typed 4, tensor 3 | 10 |  |
|  | `Transformation` | T | `passes/index` | tensor 3 |  |  |
|  | `TransformationResult` | T | `passes/transformation` | typed 3 |  |  |
| `relation` | `exact` | V | `relation` | typed 1 |  |  |
|  | `relationOf` | V | `relation` | tensor 1 |  |  |
| `strategy/builders` | `algorithm` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
|  | `apply` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
|  | `binding` | V | `strategy/index` | tensor 1, labs 1 | 2 |  |
|  | `chooseBest` | V | `strategy/builders`, `strategy/index` | typed 1, labs 1 | 3 |  |
|  | `fork` | V | `strategy/builders`, `strategy/index` | typed 1, labs 1 | 3 |  |
|  | `identityAlgorithm` | V | `strategy/builders` | typed 1 |  |  |
|  | `literal` | V | `strategy/builders`, `strategy/index` | typed 1 | 1 |  |
|  | `plan` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, workbench 1, labs 2 | 5 |  |
|  | `ref` | V | `strategy/index` | labs 2 | 1 |  |
|  | `repeatUntilStable` | V | `strategy/builders`, `strategy/index` | typed 1 | 2 |  |
|  | `require` | V | `strategy/index` | tensor 1, labs 1 | 2 |  |
|  | `sequence` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
| `strategy/chain` | `attemptStep` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 1 | 2 |  |
|  | `Certificate` | T | `strategy/chain` | typed 1, tensor 1 |  |  |
|  | `composeCertificate` | V | `strategy/chain`, `strategy/index` | tensor 2 | 1 |  |
|  | `run` | V | `strategy/chain`, `strategy/index` | typed 3, tensor 1 | 3 |  |
|  | `RunContext` | T | `strategy/chain` | tensor 1 |  |  |
|  | `runSync` | V | `strategy/chain`, `strategy/index` | tensor 1 | 2 |  |
|  | `seq` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 1 | 2 |  |
|  | `SeqTerm` | T | `strategy/chain` | typed 1 |  |  |
|  | `spanning` | V | `strategy/chain`, `strategy/index` | typed 1 | 1 |  |
|  | `step` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 2 | 1 |  |
| `strategy/editing` | `diff` | V | `strategy/index` | labs 1 | 1 | collision with ir/diff: renamed in the barrel |
|  | `find` | V | `strategy/index` | labs 1 | 1 |  |
|  | `insertAfter` | V | `strategy/index` | labs 1 | 1 |  |
|  | `walk` | V | `strategy/index` | labs 1 | 1 |  |
| `strategy/interpreter` | `execute` | V | `strategy/index`, `strategy/interpreter` | typed 1, labs 1 | 5 |  |
|  | `executeOrThrow` | V | `strategy/index` | labs 1 | 2 |  |
|  | `executeSync` | V | `strategy/index` | tensor 1 | 2 |  |
|  | `registerStrategyLeaf` | V | `strategy/index` | labs 1 |  |  |
|  | `StrategyExecutionError` | V | `strategy/index` | tensor 1 | 1 |  |
|  | `StrategyFault` | V | `strategy/index` | labs 1 |  |  |
|  | `StrategyRejected` | V | `strategy/index` | labs 1 |  |  |
| `strategy/ir` | `AlgorithmRef` | T | `strategy/index` | labs 1 |  |  |
|  | `CallOptions` | T | `strategy/index` | labs 1 |  |  |
|  | `NodeBase` | T | `strategy/index` | labs 1 |  |  |
|  | `NodeExecution` | T | `strategy/ir` | typed 1 |  |  |
|  | `StrategyAlgorithm` | T | `strategy/index`, `strategy/ir` | typed 1, tensor 1 |  |  |
|  | `StrategyExecution` | T | `strategy/index` | tensor 1, labs 2 |  |  |
|  | `StrategyNode` | T | `strategy/ir` | typed 1, workbench 1 |  |  |
|  | `StrategyPlan` | T | `strategy/index`, `strategy/ir` | typed 1, workbench 2, labs 2 |  |  |
|  | `Template` | T | `strategy/index` | labs 1 |  |  |
|  | `TraceEvent` | T | `strategy/ir` | typed 1 |  |  |
| `strategy/registry` | `AlgorithmRegistry` | V | `strategy/index`, `strategy/registry` | typed 1, tensor 1, labs 2 | 5 |  |
| `strategy/serialization` | `deserialize` | V | `strategy/index`, `strategy/serialization` | typed 1, labs 1 | 3 |  |
|  | `serialize` | V | `strategy/index` | labs 1 | 3 |  |
| `strategy/validation` | `assertValid` | V | `strategy/validation` | typed 1 |  |  |

What the table shows:

- **Every directory barrel and many modules are paths today.** 66 of the 186 names arrive through more than one path somewhere in the domains (probe 04, `various/07-barrel-names.json`). `Artifact` alone is imported from `core/types` by 32 files; `createIRArtifact` from `ir/adapters` and `ir/index`.
- **Labs is a third of the public surface.** 61 names are imported by `src/labs` (or the conformance examples) and by no compiler. They are mostly the v6 contract layer (`defineInvariant`, `defineProperty`, `ContractExecution`, `PreparedTransformation`, `Ports`), the IR edit types (`EditResult`, `IREdit`, `IRView`), and plan editing (`find`, `walk`, `insertAfter`, `diff`). §14.2 counts labs as a domain, so they belong in the barrel; a later round that moves the v6 layer into labs (design D7's remainder) would remove most of them from it.
- **The phase 5 lanes remove few public names.** The *Phase 5* column touches 16 rows, and most of them leave a domain but stay public because labs or a test still imports them (`defineTransformation`, `TransformationDefinition`, `ContractError`). Phase 5 is about spellings, not size.

### 3.3 The names only tests import, and how tests should import

Thirty-four framework symbols are imported by tests and by no domain area. Eleven of them are imported by a test outside `tests/framework/`:

| Name | Module | Test files outside `tests/framework` |
|---|---|---|
| `PassError` | `passes/define-pass` | 7: `tests/tensor/lowering`, `tests/typed/audit`, `f32`, `lowering`, `outcome-consumers`, `passes`, `tests/workbench/outcome-consumers` |
| `applyOutcomeSync` | `passes/transformation` | `tests/tensor/evidence`, `tolerance` |
| `isCross` | `passes/transformation` | `tests/tensor/lowering`, `tests/typed/backend-steps`, `lowering` |
| `attempt` | `strategy/builders` | `tests/labs/strategy-leaves`, `tests/tensor/r3-tix-in-plans` |
| `deserializeIR`, `project` | `ir/adapters` | `tests/typed/backend`; `tests/typed/ingest`, `tape` |
| `correspondenceFromDerivation`, `validateDerivation` | `ir/derivation` | `tests/typed/derivations` |
| `setDifferentialReuse`, `differentialStats`, `runDifferentialAsync` | `contracts/differential` | `tests/typed/meaning-memo`, `parallel`, `tests/tensor/cuda-host` |

The other 23 are imported only by `tests/framework/`: `verdictOf`, `ContractRegistry`, `revisionOf`, `validateOnce`, the runtime's `ref`, `sha256Implementation`, `sha256Portable`, `driveAsync`, `wait`, `flowGraphOf`, `AdapterRegistry`, `byText`, `flowPredecessors`, `flowSuccessors`, `analysisAlgorithm`, `semanticCorrespondence`, `isTransformation`, `within`, `insertBefore`, `remove`, `replace`, `PlanValidationError`, `validate`. 87 test files import the framework, 30 of them in `tests/framework/`.

Three rules are possible:

- **(R1) Tests are not checked.** The barrel is exactly the domains' API; tests import any path. Simple, but a domain test then reaches a name by a path no domain may use, and two paths per name survive in the test tree.
- **(R2) Domain tests import like domains; framework tests are white-box.** Every test outside `tests/framework/` and `tests/stdlib/` imports the framework only through `dist/framework/index.js`; `tests/framework/` and `tests/stdlib/` may import any module, because they test the framework's internals and its module boundaries (`layering.test.mjs` is one). The eight names in the table above that are a domain user's API (`PassError`, `isCross`, `attempt`, `deserializeIR`, `project`, `correspondenceFromDerivation`, `validateDerivation`, and `applyOutcomeSync` until 5B decides it) enter the barrel in a commented group "used by domain tests"; the three differential measurement hooks stay internal and are imported through an allow-list of one module path (`dist/framework/contracts/differential.js`), named in the test.
- **(R3) Every test imports the barrel.** The barrel then carries all 34 test-only names, including test hooks and internals (`sha256Portable`, `validateOnce`), and stops measuring the domains' API.

**Recommendation: R2.** It keeps the barrel's meaning (what a user of the framework may call), lets the framework's own tests stay white-box, and makes every remaining exception visible in one allow-list. Under R2 about 57 test files change their import lines (probe 02: 57 test files outside `tests/framework/` import the framework, through `contracts/index`, `ir/index`, `strategy/index`, `passes/index`, `core/data`, `ir/derivation`, `ir/correspondence` and `strategy/chain`).

### 3.4 Double counting and name collisions

**Double counting (phase 3's finding 23).** Three files re-export a name with `export { … }`, and the `c0-laws` rule counts the name in both files: `ir/index.ts:4` (`IRStore`), `strategy/index.ts:4` (`assertValid`, `PlanValidationError`, `validate`) and `core/data.ts:1-2` (`sha256Parts`, imported from `./sha256.js` and re-exported). That is why the rule prints 378 and the census 373. A barrel written as explicit lists would add its 186 names to the rule's count, giving 564. Section 5.3 proposes a counting rule for both numbers.

**Collisions.** Five names are exported by two framework modules: `Check` (`check/evidence.ts:53`, an interface; `contracts/definitions.ts:267`, a `ValueType<CheckResult>`), `diff` (`ir/diff.ts`; `strategy/editing.ts`), `walk` (`ir/traversal.ts`; `strategy/editing.ts`), `ref` (`core/runtime.ts`; `strategy/builders.ts:28`) and `Relation` (`passes/transformation.ts:94`, the string; `relation.ts:17`, the record). Two of the pairs are both imported by domains: `Check` (Typed imports the interface, labs the value) and `diff` (labs imports both). A barrel cannot `export *` both members of a pair: TypeScript refuses with TS2308 ("Module … has already exported a member named …"), checked on a scratch project. So the barrel must use explicit lists for at least those modules, and one member of each domain-visible pair needs a new public name (5D renames the `ValueType`; the barrel can export `strategy/editing`'s `diff` as `diffPlans`).

### 3.5 The proposed barrel

**Proposal.** `src/framework/index.ts` lists, module by module, every name a domain imports, values with `export { … } from` and types with `export type { … } from`, sorted, with the two collisions resolved. Probe 04 wrote a draft from the inventory (`various/06-barrel-draft.ts`, with the collisions aliased by a module suffix until a lane renames one member). Formatted by the repository's prettier (`printWidth` 110), it is **164 lines**, 37 module groups, 186 names. A copy of `src/` with the draft as `framework/index.ts` type-checks (`tsc --noEmit`, no errors), and its compiled barrel loads in Node with 108 runtime exports, after which `typed/program`, `tensor/index`, `workbench/index` and `labs/index` load as well. The copy was built in this session's scratch directory; `src/` was not changed.

Explicit lists, not `export *` from the directory barrels, for three reasons: `export *` would export all 373 symbols, so the barrel would not be the domains' API; it would fail on the two collisions; and an explicit list makes every change to the API a visible line in review, which is the point of §14.2's first measure.

**Its size against the 378.** Today 186 names against 378 by the `c0-laws` rule (373 symbols). After the lanes this guide proposes, about 183 (section 11): `applyOutcome`, `assuranceOf`, `toCheckResult`, `contractCheck`, `PassResult` and `Pass` leave the domains' imports (`passAlgorithm` moves but keeps its name; the string `Relation` stays, decision 5B-6; `DifferentialInvariant` stays, since `imageAgrees` and `meaningKept` still return invariants), and `differentialCheck`, `coverage` and `tallyOf` enter. Under rule R2 the eight domain-test names add eight more, about 191. The barrel never reaches the framework's size because 153 symbols are used only between framework modules (census) and 34 only by tests.

**What the directory barrels become.** After 5P, no domain imports them. `tests/framework/` and the oracle still do (`02-baselines.mjs:68` imports `dist/framework/passes/index.js`), so they stay in phase 5, documented as internal. Deleting them is a later cleanup that would rewrite about 100 test import lines and needs the oracle changed by the coordinator.

## 4. The duplicate-path inventory

For each concept of §14.2's table, every spelling, its callers by file, what it does that the others do not, and whether removing it can keep the baselines byte-identical. Section 4.4 adds the concepts §14.2 does not list.

### 4.1 Running a transformation

| # | Spelling | File:line | Callers in `src/` and `tools/` | Tests |
|---|---|---|---|---:|
| A1 | `runApplication` (the runner's own loop) | `passes/transformation.ts:320-347` | `applyOutcome*` (`:856`, `:875`), `runTransformation` (`:837`) | — |
| A2 | `runTransformation` | `:822-838` | `applyTransformation*` (`:894`, `:913`); the bridge (`bridge.ts:46`) | 0 |
| A3 | `applyOutcome` | `:841-857` | `typed/program.ts:306` (`applyWithOutcome`); `workbench/checked.ts:34` (`checkedLowering`); `tools/audit-preservation.mjs:22` | 4 |
| A4 | `applyOutcomeSync` | `:860-876` | none | 5 |
| A5 | `applyTransformation` | `:879-895` | `typed/program.ts:361` (`dryRun`); `typed/backend/compile.ts:614` (`lowerImageChecked`); `tools/mutation-score.mjs:91`; `tools/mutation-score-candela.mjs:61`, `:180` | 19 |
| A6 | `applyTransformationSync` | `:898-914` | `typed/backend/compile.ts:591` (`lowerToImage`, **baselined**); `tensor/index.ts:119` (`lowerTixCuda` → `cudaSource`, **baselined**); the oracle `02-baselines.mjs:68-76` | 20 |
| A7 | `run` (the chain's loop, `runChain`) | `strategy/chain.ts:226-468`, `:471-477` | `typed/project.ts:155` (`runPipeline`); `typed/program.ts:419` (`pipeline`, **baselined** census); `typed/backend/chain.ts:220`, `:274` (the two lowerings); `tensor/cuda-contract.ts:477` (`verify`) | 3 |
| A8 | `runSync` | `:480-482` | `tensor/index.ts:76` (`optimizeTix`, **baselined** revisions) | 2 |
| A9 | `passAlgorithm` under `execute` / `executeSync` | `passes/bridge.ts:36-75`; `strategy/interpreter.ts:395-418` | `typed/strategies.ts:137` (`strategyRegistry`, run by `runStrategy` `:271`, from `workbench/programs.ts:731` and `tools/search-experiment.mjs:25-28`); `tensor/strategy.ts:220-226` (`scheduleWith` → `executeSync` `:288` → every `cudaSource`, **baselined**); `tensor/index.ts:102` (`tixAlgorithm`, a test only) | 3 |

**What each does that the others do not.**

- A1 and A7 are the two loops. A7 adds the certificate, relation composition, the fused mode, spanning checks and timing per step; A1 has none of these, and gives the record fields of section 2.3's table that A7 does not (the step's own evidence claim, the unchanged result's `pass`, the `Pass <id>` label of the synchronous driver, no `origin` in `inputs`).
- A2, A5 and A6 throw where A3, A4, A7 and A8 return an outcome. A2 is a generator for the bridge; it has no caller outside the framework.
- A9 is a plan leaf: registration by id and version, a `pass` record in the plan's execution, the mapping of an obligation's refusal to `contract-rejected`, the replacement of the pass's obligations (`contract`), and `onResult` (section 2.5). Neither A1 nor A7 does any of these.

**Can the baselines stay byte-identical?** Yes for A1–A6 becoming aliases of a one-step chain, and the evidence is probe 03: in nine cases, including `lowerToImage`'s pending lowering and a checked `typed.lower-rv32`, the two give the same revision, status, error and manager records. The `cudaSource` path (A6 in `lowerTixCuda`) was not probed directly; it is the same mechanism (a pending cross-IR application), and the lane's acceptance runs the baselines. For A9, the bridge running the chain must give `scheduleWith` the same schedules, which the baselines check through every CUDA source hash.

### 4.2 A check's result

| # | Spelling | File:line | Producers and readers outside the framework |
|---|---|---|---|
| B1 | `Evidence` | `check/evidence.ts:33-52` | Typed (5 files), Tix (3), the workbench (1); every outcome and certificate |
| B2 | `CheckResult { ok, verdict?, reason?, evidence? }` | `contracts/types.ts:27-34` | the answer of `eligible`, `Requires`, an `EnsuresCheck`, `decision`'s two functions, a v6 invariant, a property checker, a transfer rule; imported by `typed/backend/steps.ts`, `tensor/contract.ts`, `tensor/passes.ts`, `labs/contracts.ts`; written as literals in `tensor/schedule.ts`, `fusion.ts`, `typed/backend/steps.ts` (`eligible`), and in 17 test files (52 literals) |
| B3 | the conversions `toCheckResult`, `verdictOf`, `fromCheckResult`, `strengthOfMethod` | `check/evidence.ts:228-246`, `:68-82`; `check/application.ts:92-109` | `typed/backend/steps.ts` (three views); `differential.ts:122`; the runner |
| B4 | the manager's records: `CheckEvidence { ok, assurance, reason, evidence }`, `PropertyFact.assurance`, `Assurance` | `contracts/types.ts:199-208`, `:174-191`, `:133-139` | labs; the paired contracts' executions (section 2.8); tests that read `c.assurance` (`backend-chain`, `contracts`, `ext-e4`, `ext-e5`, `r3-defects`, `transformation-drivers`) |
| B5 | `assuranceOf(evidence)` | `differential.ts:431-436` | `workbench/checked.ts:101`; the manager (`analysis-manager.ts:1384`); 5 test files |
| B6 | `DifferentialEvidence`'s own fields (`status`, `agree`, `disagree`, `inconclusive`, `total`, `counterexamples`) beside `verdict` and `counts` | `differential.ts:100-111` | `workbench/checked.ts:102-106`; `tensor/index.ts:84-89`, `cuda-contract.ts:317`; `typed/backend/steps.ts:762-770`; `tools/parity.mjs`, `reference-check.mjs`, `candela-image.mjs`, `candela-render.mjs`, `mutation-score.mjs` (matches reason text) |
| B7 | `ObligationEvidence.evidence` and `.status: 'pending'` | `transformation.ts:292-301` | tests only (`backend-steps:102-109`, `lowering:206`, `c2-chain` test 7) |
| B8 | `TransformationResult.contract` (`contract ?? verdict`) | `transformation.ts:691` | `tools/candela-o2.mjs:55` (reads its truthiness as "agree"); tests `regex-nfa:51`, `passes:26` |
| B9 | domain verdict records: `CudaCheckResult` (`accepted`, `status`), `ImageVerdict` (`status`, `assurance`) | `tensor/cuda-contract.ts:277-287`; `workbench/checked.ts:49-64` | Tix's `checkLowering`, the workbench's image view; tests |

**What each does that `Evidence` does not.** `CheckResult` is shorter to write by hand (`{ ok: true }`), which is why 52 test literals, the domain's `eligible` functions and the oracle's timing gate use it. It is the *value type* of a property checker, so it is part of a fact's id (section 2.7). `Assurance` distinguishes `proof` (a recorded external certificate, `recordProof`) and `transferred` (a fact carried by a transfer rule) from checked facts, and the manager gates `requires` on `assurance !== 'declared'` (`analysis-manager.ts:555`, `:1583`, `:1656`); `Strength` has no `transferred`. B6's fields are the differential's own record of its method: counts by name, the first counterexamples, and reason texts that a tool matches byte for byte. B9 are domain views made for a display or a caller that wants a boolean.

**Can the baselines stay byte-identical?** Yes: none of these is recorded by the baselines, and none decides an artifact. The one constraint is that a check rewritten to answer `Evidence` instead of a `CheckResult` must decide the same, because the decision moves the census (Typed's meaning check) and `optimizeTix`'s revisions (Tix's meaning gate).

### 4.3 An obligation

| # | Spelling | File:line | Declared in |
|---|---|---|---|
| C1 | `Check<Application>` | `check/evidence.ts:53-57` | chain steps' `obligations` (`typed/backend/chain.ts:83`), spanning checks (`:88-106`), J1's symbolic selection as `Check<SelectionContext>` (`steps.ts:792`) |
| C2 | `EnsuresCheck { id, check(ctx) }` answering `CheckResult \| Evidence` | `passes/transformation.ts:123-126` | `tensor/passes.ts:205` (`tixMeaning`, every Tix pass), `split-k.ts:132`; `typed/backend/steps.ts:936-946`, `:964`, `:986`, `:1008` (symbolic selection, equations, decoding); `passes/decision.ts:29-37` (`conforms`); the oracle's timing gate |
| C3 | a paired v6 contract (`TransformationDefinition` wrapping one differential) | section 2.8's table | `typed/passes.ts:283`, `cases-strong.ts:463`, `backend/run.ts:419`, `backend/steps.ts:624`, `tensor/cuda-contract.ts:402` |
| C4 | a v6 contract with its own conditions (not paired) | `contracts/types.ts:110-121` | `src/labs/contracts.ts:198` (`expressionContract`) and the labs' scene, mesh and constraint contracts; 9 framework test files |
| C5 | `Requires { id, check(ctx) }` and `eligible(ctx)`, answering `CheckResult` | `transformation.ts:105-110`, `:145` | `tensor/schedule.ts:429`, `:628`, `:707` (`eligible`); `typed/backend/steps.ts:957`, `:979`, `:1001` |

**What C3 does that C1 does not.** Section 2.8 lists it: port validation, the correspondence requirement (`covers` nonempty on two Typed lowerings, `kernels` partial on the CUDA one), a manager execution that four test files read, contract-shaped evidence that four readers depend on, a `ContractError` cause that `byCause` branches on, and registration. A differential run as a bare `Check` keeps the cases, the verdict and the tally; it loses the rest unless the replacement provides it.

**What C2 does that C1 does not.** It may answer a `CheckResult`; its context is `EnsuresContext`, whose `relation` is the string and whose `claimed` is the record (the `Application` has them the other way round, `relation` and `spelling`). It has no `version`. It is converted at one place (`functionSteps`, `check/application.ts:146-154`), so it is a shorthand at the boundary, not a second representation inside the runner.

**Can the baselines stay byte-identical?** Yes, if the replacement of each paired contract runs the same differential (same spec object, seed, count and keys, so the same cases, the same `REUSE` entries and the same verdicts) and refuses exactly when the contract refused. The census depends on `typed.optimization`'s decisions in `Program.pipeline`; the images do not depend on `typed.lower-rv32` (`lowerToImage` leaves it owed); the CUDA hashes do not depend on `tensor.lower-cuda` (`cudaSource` leaves it owed). The coverage requirement refuses only an empty mapping (Typed) or entities missing from the adapter's projection (all three); no baselined compilation has either.

### 4.4 Concepts with two spellings that §14.2 does not list

| # | Concept | Spellings | File:line | Readers | Proposal |
|---|---|---|---|---|---|
| M1 | the relation a step claims | the string `'exact' \| 'tolerance'`, declared on every transformation (34 declarations in Typed and Tix); the record `Relation { kind, observe, anchor, bound? }` on steps and certificates. A transformation carries both (`relation`, `claimed`); so do `Application` (`relation`, `spelling`) and `EnsuresContext` (with the names swapped) | `passes/transformation.ts:94`, `:150-158`, `:221-226`; `relation.ts:17-19`, `:49-55`; `check/application.ts:66-68`, `:134-139` | `tensor/contract.ts:200-203` (`meaningGate` takes the string); `chain.ts:334`; `TransformationResult.relation` | keep the string as a declaration shorthand normalized at one place (`transformation()`, `:221-226`, already); remove it from the runtime records in a later round (decision 5B-6) |
| M2 | the origin | a named field (`TransformationOptions.origin`, `RunContext.origin`, `Application.origin`); and `inputs.origin` | `transformation.ts:275`, `:374`, `:587`; `chain.ts:227-228`, `:376`; `bridge.ts:27`, `:50`; `tensor/passes.ts:210` | the bridge's `contractInputs` (`typed/strategies.ts:140`, `tensor/index.ts:102`); `tixMeaning`'s fallback | one spelling, the field: in 5B (it owns every site) |
| M3 | an application's result | `PassResult` and `TransformationResult extends PassResult`; and `Pass` as an alias of `Transformation` | `passes/define-pass.ts:100-113`; `transformation.ts:302-312`, `:160` | `PassResult`: `typed/project.ts:7`, `strategies.ts:14`, `tensor/strategy.ts:8`, `tensor/index.ts:10`, the bridge's `onResult`; `TransformationResult`: `typed/backend/chain.ts:26`, `compile.ts`, `program.ts`; `Pass`: one Typed file | one type, `TransformationResult`; `Pass` deleted (5B) |
| M4 | composition | the plan language (`sequence`, `attempt`, `apply`, `fork`, `chooseBest`, `repeatUntilStable`, `require`); the chain (`seq`, `attemptStep`, `step`, `spanning`). Two operators are both called *attempt* (`builders.ts:80-85`, `chain.ts:110-120`) with different semantics (a fallback node; a tolerated refusal) | `strategy/builders.ts`, `interpreter.ts`; `strategy/chain.ts` | Typed's strategies and Tix's schedule (plans); everything else (chain) | not in phase 5 (decision 5B-4): plans are data and hold operators the chain lacks |
| M5 | a refusal | `Outcome.status` (`ineligible`, `rejected`, `undecided`); `PassError.code` (`illegal`, `contractRejected`, `preserveViolated`); a plan's `StrategyRejected` code (`contract-rejected`); Tix's `CudaCheckResult.status` derived from the cause's *type* | `passes/outcome.ts:35-49`; `define-pass.ts:44-60`; `bridge.ts:62-63`; `tensor/cuda-contract.ts:314-328` | the bridge; `byCause`; tests that match codes | the bridge maps from `status` (5B-3); `byCause` reads `status` (5E-2) |
| M6 | a name | `Check` (an interface; a `ValueType`), `diff`, `walk`, `ref`, `Relation` (section 3.4); and `runSync`, which is both the chain's driver and `workbench/sync.ts:181`'s own unrelated function | as listed | the barrel | rename the domain-visible pairs (5D: the `ValueType`; 5P: `diff`) |

M2 is the smallest and the one that matters for 5B: the probe's fourth difference (section 2.3) is M2, and the `c2-chain` test 6 pins it.

## 5. Lane 5P: the public barrel

### 5.1 Current state and target

**Exists.** No top-level barrel; 74 non-test files import the framework through 37 different paths (section 2.1); the same name often by two. `c0-laws.test.mjs` counts exported names with a rule that counts a re-export twice; its `todo` test still asks for 269.

**Target** (§14.2, §14.3). `src/framework/index.ts` exports exactly the names the domains use; every file outside `src/framework` imports the framework only through it; a test enforces both; the barrel's size is reported as the API's measure.

### 5.2 Design (proposal): two parts, first and last

§14.3 calls 5P "mechanical, first". It is mechanical, but doing all of it first makes every later lane collide with it: the rewrite touches the import lines of 74 files, and 5B, 5D and 5E each change the imports of the files they edit, so either they wait for 5P or 5P waits for them. And a barrel written first lists names the later lanes remove. This guide splits it (finding 4):

**5P-1 (wave 1): the barrel and its tests, no domain file changed.**

1. Add `src/framework/index.ts`, generated from the inventory (probe 04's draft, `various/06-barrel-draft.ts`), with the two collisions resolved by name: `strategy/editing`'s `diff` exported as `diffPlans`; `contracts/definitions`' `Check` exported under its 5D name (`CheckResultType`, section 8) as an alias until 5D renames the declaration. Sections in the file follow the defining modules, values and types separately, sorted, so that a lane removing a name edits one line and two lanes rarely touch the same line.
2. Change the counting rule in `c0-laws.test.mjs` (section 5.3) and delete the 269 `todo` (§14.2 drops the target).
3. Add `tests/framework/public-api.test.mjs`:

```js
// tests/framework/public-api.test.mjs (proposal; sketch)
const API = await import('../../dist/framework/index.js');
const ALLOW = new Set(['dist/framework/contracts/differential.js']);   // R2's test hooks
const checked = ['src', 'tools', 'site-src', 'tests/typed', 'tests/tensor', 'tests/workbench', 'tests/labs'];
// every framework path named by a checked file, static or dynamic: from '…' and import('…')
const paths = file => [...read(file).matchAll(/(?:from\s+|import\()\s*'([^']*framework\/[^']*)'/g)].map(m => m[1]);

test('every value the barrel names exists', () => {
  for (const name of valuesOf('src/framework/index.ts')) assert.notEqual(API[name], undefined, name);
});
test('outside src/framework, the framework is imported only through its barrel', { todo: '5P-2' }, () => {
  for (const file of filesUnder(checked).filter(f => !f.startsWith('src/framework/')))
    for (const p of paths(file))
      assert.ok(/framework\/index\.(js|ts)$/.test(p) || ALLOW.has(normalize(file, p)), `${file} imports ${p}`);
});
test('the barrel exports exactly what the domains import', { todo: '5P-2' }, () => {
  // with one barrel import per file, the names are the import lists' names
  assert.deepEqual(sorted(namesOf('src/framework/index.ts')), sorted(namesImportedFromBarrel(checked)));
});
test('no framework module imports the barrel', () => {
  for (const f of filesUnder(['src/framework'])) assert.ok(!paths(f).some(p => /index\.js$/.test(p) && resolves(f, p) === 'src/framework/index.ts'), f);
});
```

The last test matters because a framework module that imported the barrel would create an evaluation cycle through every module.

**5P-2 (wave 4): the rewrite.** After every other lane has merged: regenerate the barrel from the final inventory (rerun probes 02 and 04 on the merged tree), rewrite each checked file's framework imports into one declaration (`import { a, b, type C } from '…/framework/index.js'`, or `import type { … }` when every name is a type; tools' dynamic imports to `await import('../dist/framework/index.js')`; `site-src/engine-worker.js:26` to `'../src/framework/index.ts'`), apply rule R2 to the domain tests, run prettier, and flip the two `todo` tests. Probe 04 measures the import lines this produces: 466 lines of framework imports in the non-test files today become 503 (Typed 186 → 203, Tix 89 → 96, labs 172 → 189, the workbench 13 → 12, conformance 5 → 2), because a merged list of many names wraps one name per line under prettier.

### 5.3 The counting rule

Two numbers, both printed by `c0-laws.test.mjs` as diagnostics:

- **Framework declarations**: every name declared with `export` in a file under `src/framework` (`export const|let|function|class|interface|type|enum`), counted once, and **not** the names of `export { … }`, `export type { … }` or `export *` re-exports, and not `index.ts` files. This removes phase 3's finding 23 for good: moving a declaration between modules and re-exporting it no longer changes the number. At `c6fa016` the rule gives 373, the census's count of framework symbols, as the five double-counted re-exports drop out (section 3.4). (Not verified: the regex was not run; 373 is the census's figure for the same set.)
- **The public barrel**: the number of names in `src/framework/index.ts`'s export lists. 186 at 5P-1 with today's imports.

The rule's regex today (`c0-laws.test.mjs:229-238`) already separates the two cases, so the change is to drop its second loop for every file and count the barrel's lists separately.

### 5.4 Files, tests, exposure

| Part | Owns | Creates |
|---|---|---|
| 5P-1 | `tests/framework/c0-laws.test.mjs` (the counting rule, the 269 `todo`) | `src/framework/index.ts`, `tests/framework/public-api.test.mjs` |
| 5P-2 | the import lines of every file in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/engine-worker.js`, and of the 57 domain test files; `src/framework/index.ts` (regenerated) | — |

Tests that pin behaviour: all suites (the rewrite changes no behaviour); `layering.test.mjs`. New: `public-api.test.mjs`. **Baseline exposure: none** (imports only), on one condition: the oracle imports `dist/framework/passes/index.js` and `dist/typed/strategies.js`, so neither the directory barrel nor `applyTransformationSync` may disappear (finding 2). The site bundle (`node tools/build-site.mjs`) should be built before and after 5P-2 and its sizes compared, since every domain module then imports the whole barrel; esbuild's tree shaking should keep the sizes, but it was not measured.

### 5.5 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 5P-1 | Order | (a) all of 5P first, as §14.3; (b) the barrel and tests first, the rewrite last | (b): 5P's rewrite touches 74 files that every other lane also edits |
| 5P-2 | How tests import | R1, R2, R3 (section 3.3) | R2 |
| 5P-3 | The counting rule | (a) as today; (b) declarations only, barrel separately | (b) |
| 5P-4 | The directory barrels | (a) kept, internal; (b) deleted | (a) in phase 5: the oracle and `tests/framework` import them |
| 5P-5 | `typed/backend/index.ts` re-exports `correspondencePairs` and `traceBack` from the framework (a domain module as a second path to a framework name) | (a) keep; (b) delete, tests import from the barrel | (b) in 5P-2; its only readers are tests (`backend-chain.test.mjs`) |

## 6. Lane 5B: one runner

### 6.1 Current state and target

**Exists.** Two loops over the runner's phases (`runApplication`, `runChain`), four public entry points per driver, and the bridge as a fifth path through the plan interpreter (section 2.3, 4.1). The origin has two spellings (M2) and an application's result two names (M3).

**Target.** One loop, `runChain`. Per driver one entry that returns the outcome, `run` and `runSync`, and one documented throwing alias, `applyTransformation` and `applyTransformationSync`. Plans keep `execute`/`executeSync` as the entry of the plan language, but a plan's transformation leaf runs on the chain; the bridge's file is deleted and its adapter lives in `strategy/`. §14.3's finish line, "the bridge deleted; one runner entry per driver", is met in that sense; section 6.5 explains why the plan interpreter's entry cannot be folded into `run` in this phase.

### 6.2 5B-1 (wave 1): a one-step chain is its step

The unit law of composition is that a sequence of one step is that step (`seq(s) = s`, design §4.6). The chain breaks it on three record fields (probe 03). The fix is local to `finish` (`strategy/chain.ts:291-347`): when the term is a bare `step` (not an `attemptStep`, not a `seq`, no spanning checks), return the step's own outcome, with the certificate added.

```ts
// strategy/chain.ts (proposal; sketch)
function* runChain(term: Term, input: Artifact, ctx: RunContext): Steps<ChainOutcome> {
  …
  const finish = (failure?: Outcome) => {
    …                                             // today's certificate, unchanged
    if (term.kind === 'step') {                   // the unit law: a step alone is its own outcome
      const own = failure ?? reports[0]!.outcome; //   status, result, evidence, obligations, refused, error
      return { ...own, certificate: cert };
    }
    …                                             // today's chain result for a seq
  };
}
export function* runSteps(term: Term | AnyTransformation, input: Artifact, ctx: RunContext = {}) {
  return yield* runChain(asTerm(term), input, ctx);           // exported: the bridge and the aliases delegate to it
}
export const run = (term, input, ctx = {}) => driveAsync(runSteps(term, input, ctx));
export const runSync = (term, input, ctx = {}) =>
  driveSync(runSteps(term, input, ctx), isStep(term) ? `Pass ${stepOf(term).id}` : 'run');
```

Three details. First, the unit law does not touch `seq(attemptStep(t))`, which is what `optimizeTix(p, ['inline'])` and a one-pass `pipelineTerm` build; their tolerated refusals still become `unchanged`. Second, an unchanged bare step then reports `pass: t@version` and its own `declared` evidence, as the drivers do. Third, the first half of M2: `runChain` stops adding `origin` to the application's `inputs` (`originInInputs: true`, `:376`; the merged bag at `:228` stays for the spanning application only). It keeps *reading* the old channel (`ctx.origin ?? ctx.inputs?.origin`, `:227`), and so does `prepareApplication` (`transformation.ts:587`), because about a dozen callers still pass the origin only as `inputs: { origin }`: `typed/program.ts:310`, the bridge's `contractInputs` users (`typed/strategies.ts:140`, `tensor/index.ts:102`) and ten test files (`passes`, `ssa`, `f32`, `mutate`, `rules`, `fusion`, `one-runner`, `c2-chain`). Removing the fallback before they move would make an application's origin its input, so the meaning check would compare a candidate with the head instead of r0 once 5E binds `app.origin` (finding 21). 5B-3 moves the callers to the `origin` field; the fallbacks (`chain.ts:227`, `transformation.ts:587`, `tensor/passes.ts:210`) go in the census and cleanup after it.

**The law as a test** (written first as `todo`): probe 03's nine cases as a table; for each, `run(step(t), a, ctx)` and `applyOutcome(t, a, options)` agree on `status`, every key of `result` (with `correspondence` compared by pairs), `evidence`, `obligations` (ids, phases, `check`), `refused`, and the error's code and message; under the synchronous driver too, including the error text when a step answers with a promise.

### 6.3 5B-2 (wave 2): the drivers as aliases of a one-step chain

With the law, the four drivers can be thin aliases, and `runApplication` and `runTransformation` go:

```ts
// strategy/chain.ts (proposal): the runner's entry points, next to the one loop
function* applySteps(t, before, o: TransformationOptions = {}): Steps<Outcome> {
  const s = step(t, { params: o.params, also: o.ensures, outputId: o.outputId });
  const { certificate, ...outcome } = yield* runSteps(s, before, {
    manager: o.manager, store: o.store, origin: o.origin, inputs: o.inputs,
    pending: o.pending, auditPreservation: o.auditPreservation,
  });
  return outcome;                                       // exactly today's Outcome
}
/** The runner's outcome for one transformation: `run(step(t))` without the certificate. */
export const applyOutcome = (t, before, o?) => driveAsync(applySteps(t, before, o));
export const applyOutcomeSync = (t, before, o?) => driveSync(applySteps(t, before, o), `Pass ${t.id}`);
/** Today's throwing form: the result, or the outcome's PassError (`orThrow`). */
export const applyTransformation = async (t, before, o?) => orThrow(await applyOutcome(t, before, o));
export const applyTransformationSync = (t, before, o?) => orThrow(applyOutcomeSync(t, before, o));
// passes/transformation.ts: runApplication (:320-347) and runTransformation (:822-838) deleted; the four drivers
// (:841-914) move to chain.ts; passes/index.ts re-exports them, so `dist/framework/passes/index.js` keeps them
```

The overloads (same-IR and cross-IR) keep their signatures. `TransformationOptions.ensures` maps to the step's `also`, which `prepareApplication` already appends after the transformation's own ensures, as `options.ensures` is today (`transformation.ts:379-382`). Putting the aliases in `chain.ts` keeps the import direction one way (`strategy/chain.ts` imports `passes/transformation.ts`, not back). One message changes: a pending application given a store throws `A pending chain publishes nothing; give it no store` (`chain.ts:231`) instead of `Pass <id>: a pending application publishes nothing…` (`transformation.ts:387-391`); the lane keeps the runner's text by checking it in `applySteps` first, or updates the one test that matches it (not searched).

### 6.4 5B-3 (wave 3): the bridge into `strategy/`, on the chain

The adapter a plan needs cannot be deleted while plans exist (section 2.5); it can stop being a second runner and stop living in `passes/`. Proposal: `src/framework/strategy/leaves.ts` holds `passAlgorithm` (the name kept: three domain files and one test file call it, and `tixAlgorithm` wraps it) and `analysisAlgorithm`; `passes/bridge.ts` is deleted, and `metricsAlgorithm` with it (dead, section 2.5).

```ts
// strategy/leaves.ts (proposal; sketch)
export interface TransformationLeafOptions {
  readonly manager?: AnalysisManager; readonly store?: IRStore;
  readonly origin?: Artifact;                                   // M2: replaces contractInputs
  readonly also?: readonly Ensures[];                           // replaces `contract`: added, not substituted
  readonly onResult?: (result: TransformationResult<any>) => void;   // M3: one result type
}
export function passAlgorithm(t, options: TransformationLeafOptions = {}): StrategyAlgorithm {
  function* steps(ctx, input, args) {
    if (!isArtifact(input)) ctx.reject('not-an-artifact', `${t.id} needs an artifact as its current value`);
    const o = yield* runSteps(step(t, { params: args, also: options.also }), input,
                              { manager: options.manager, store: options.store, origin: options.origin });
    if ('result' in o) {
      options.onResult?.(o.result);
      ctx.record('pass', { pass: t.id, changed: o.result.changed, edits: o.result.edits, revision: o.result.artifact.revision });
      return o.result.artifact;
    }
    if (o.status === 'rejected' || o.status === 'undecided')     // today: PassError('contractRejected')
      ctx.reject('contract-rejected', o.error.message, o.error.evidence);
    throw o.error;                                                // ineligible: a fault of the plan, as today
  }
  return { id: t.id, version: t.version, kind: 'transform', description: t.description, steps,
           run: (ctx, input, args) => driveAsync(steps(ctx, input, args)) };
}
```

`contract` becomes `also` because the bridge's substitution was only ever used to add the Typed meaning check to passes that have no ensures of their own (`typedPass` declares only `preserves`, `typed/passes.ts:235`); a Tix pass registered through `tixAlgorithm` keeps its own `tixMeaning`. The mapping reads `o.status` instead of `PassError.code` (M5); a `preserveViolated` refusal, which the bridge today lets through as a fault (its code is not `contractRejected`), becomes `rejected` and so a plan rejection; that is a behaviour change on purpose and needs one test. M3: the four importers of `PassResult` (`typed/project.ts:7`, `typed/strategies.ts:14`, `tensor/strategy.ts:8`, `tensor/index.ts:10`) name `TransformationResult`, which extends it, so the change type-checks on its own; the declaration is deleted after the wave (section 9). The one import of the `Pass` alias (`typed/passes.ts:14`) is 5E-2's file, so 5E-2 renames it and 5D deletes the alias (`transformation.ts:160`).

`applyOutcome` and `applyOutcomeSync` have three non-test callers (`typed/program.ts:306`, `workbench/checked.ts:34`, `tools/audit-preservation.mjs:22`) and nine test files. Decision 5B-2 recommends replacing them with `run`/`runSync` of the transformation, which after 5B-1 gives the same outcome plus a certificate; 5B-3 does that in `program.ts`, the tool and the tests, and 5D does it in `checked.ts`, which it owns in the same wave.

### 6.5 Why the plan interpreter stays

§14.3 asks for "`execute*` folded in" as well. That is possible only if a plan can be written as a chain term, and three of the plan language's operators have no chain counterpart: `fork`/`chooseBest` (the `fastest`, `smallest` and `fastest-all` presets, `searchPlan`), `repeatUntilStable` (`cleanup`), and `require`/`binding` (Tix's schedule, where a decision's result becomes the next transformation's parameter). The design's `choose`, `repeat` and `bind` (§4.6) would be those counterparts, and §14.4 assigns their first real client, T7's choice by measured cost, to round 7. Building them now would be adding concepts in a phase that measures deletion. Until then there are two term languages, plans (data, shown and edited in the workbench) and chain terms (code, with certificates), over one runner loop.

### 6.6 Files, tests, exposure

| Part | Owns | Creates | Deletes |
|---|---|---|---|
| 5B-1 | `framework/strategy/chain.ts`; `tests/framework/c2-chain.test.mjs` (new tests) | — | — |
| 5B-2 | `framework/passes/transformation.ts` (`:320-347`, `:822-914`), `strategy/chain.ts` (the aliases), `passes/index.ts` | — | `runApplication`, `runTransformation` |
| 5B-3 | `framework/passes/bridge.ts` (deleted), `strategy/index.ts`, `passes/index.ts`; `typed/strategies.ts` (the registry's options, `origin`), `typed/project.ts` (`PassResult` → `TransformationResult`), `typed/program.ts` (`applyOutcome` → `run`, `origin`), `tensor/strategy.ts`, `tensor/index.ts` (`tixAlgorithm`, `origin`, imports), `tools/audit-preservation.mjs`; tests `ext-e3-e6`, `r3-tix-in-plans`, `plans`, the `applyOutcome*` tests and the ten that pass `inputs: { origin }` | `strategy/leaves.ts` | `bridge.ts`, `metricsAlgorithm`, `BridgeOptions`, `applyOutcome*`; `PassResult` and `Pass` lose their importers (the declarations go in 5D and the cleanup) |

**Tests that pin behaviour.** `tests/framework/transformation-drivers.test.mjs`, `one-runner.test.mjs`, `c2-chain.test.mjs`, `cross-transformation.test.mjs`, `native-pass-sync.test.mjs` (the drivers); `ext-e3-e6.test.mjs:137-154` (the bridge's records and `contract-rejected`); `tests/typed/strategies.test.mjs` (the presets end to end); `tests/tensor/plans.test.mjs:199-213` and `r3-tix-in-plans.test.mjs:27-33` (the schedule plan and `tixAlgorithm`). **New** (`todo` first): the unit law (6.2); "a plan leaf whose obligation refuses is a rejected candidate, whose input is ineligible is a failed plan, whose preservation claim is false is a rejected candidate"; "no `origin` in an application's `inputs` unless the caller put it there".

**Baseline exposure.** 5B-1 changes the records of a bare step only; the baselined paths are `seq` terms (`optimizeTix`, `Program.pipeline`) or go through the drivers. 5B-2 moves `lowerToImage` (the images) and `cudaSource` (the CUDA hashes) onto the chain's loop; probe 03 shows the pending lowering's revision equal. 5B-3 moves `scheduleWith`'s transformation leaves onto the chain; every CUDA hash depends on the schedules. Run the baselines after each part.

### 6.7 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 5B-1 | A one-step chain's outcome | (a) the step's own outcome plus the certificate; (b) as today, `chain` evidence | (a): it is `seq`'s unit law, and it makes the aliases exact |
| 5B-2 | The four drivers | (a) all four kept as aliases; (b) `applyTransformation*` kept as throwing aliases, `applyOutcome*` replaced by `run`/`runSync`; (c) all four deleted | (b): `applyTransformation*` has 39 test files, six domain and tool sites and the oracle; `applyOutcome*` has three callers |
| 5B-3 | The bridge | (i) kept in `passes/`, running the chain; (ii) moved to `strategy/leaves.ts`, running the chain; (iii) the interpreter resolves transformations itself (a registry of transformations; `execute(plan, registry, input, { run })`) | (ii); (iii) changes the plan IR's leaf and the execution record format, which the workbench shows |
| 5B-4 | `execute*` | (a) kept as the plan language's entry; (b) `choose`, `repeat`, `bind` added to the chain and plans compiled to terms | (a) in phase 5; (b) with T7 in round 7 |
| 5B-5 | An ineligible plan leaf | (a) a fault, as today; (b) a rejection | (a): Tix's schedule relies on a refused decision failing the plan (`scheduleWith` throws `StrategyExecutionError`) |
| 5B-6 | M1, the relation's string | (a) kept as a declaration shorthand normalized in `transformation()`; (b) removed from `Application`, `EnsuresContext` and the result | (a) in phase 5; (b) when T12 changes the relation records anyway |

## 7. Lane 5E: obligations are `Check`s

### 7.1 Current state and target

**Exists.** Five paired contracts (section 2.8) wrap one differential each. A differential is a v6 invariant (`differential()` returns `DifferentialInvariant`, `contracts/differential.ts:112-143`), so the only way to make it a transformation's obligation is a contract, and the manager runs it. The design's §4.5 said `differential(spec)` would return a `Check` directly; it does not.

**Target** (§14.3). No `defineTransformation` in Typed or Tix that only wraps a differential. The coverage requirements and the records tests read are carried by the runner or by a coverage check.

### 7.2 5E-1 (wave 1): two `Check`s in the framework

**A differential as a check.** The invariant form stays: tools call `manager.checkInvariant(meaningKept(…), ports)` (`tools/parity.mjs:24`, `candela-o2.mjs:65`), tests call it, and the worker pool finds a spec from the invariant object (`differentialSpec`, `meaning-worker.ts:54`). Beside it:

```ts
// contracts/differential.ts (proposal; sketch)
export interface DifferentialCheck<A> extends Check<A> {
  readonly invariant: DifferentialInvariant<any>;            // the spec stays reachable (machAgrees, the workers)
}
export function differentialCheck<P extends Ports, A = Application<any, any>>(
  invariant: DifferentialInvariant<P>,
  bind: (app: A) => PortValues<P>,
  { claim = invariant.id }: { readonly claim?: string } = {},
): DifferentialCheck<A> {
  const spec = differentialSpec(invariant);
  return {
    id: claim, version: invariant.version, invariant,
    run(app) {
      // the steps the invariant runs: the same cases, REUSE keys, verdict memo and `decide` hook
      const tally = drive(differentialSteps(spec, bind(app), spec.seed ?? 1, spec.maxCounterexamples ?? 5, { onUnavailable: 'unknown' }));
      const evidence = (t: DifferentialEvidence) => fromDifferential(claim, t);   // claim, verdict, counts, detail = tally
      return tally instanceof Promise ? tally.then(evidence) : evidence(tally);
    },
  };
}
```

`onUnavailable: 'unknown'` is the one behaviour change: when `spec.decide`'s promise rejects (an executor that could not run: no GPU, a transport failure), the cases it held are undecided, nothing is memoized, and the tally's verdict is `unknown` with the error's message as its reason. Design §4.3 lists "a GPU that is unreachable" as `unknown`; today it is `fails/sampled` in the outcome and `undecided` only in `CudaCheckResult` (report 18, section 12). A fault in `cases`, `run` or `compare` still throws.

**A coverage check.** The requirement's substantive part (section 2.8) becomes a check on the application's correspondence, and the manager's validation moves to `ir/correspondence.ts` so the manager (for labs' contracts) and the check use one function:

```ts
// ir/correspondence.ts (proposal): moved from analysis-manager.ts:1244-1329, returning a reason instead of throwing
export function correspondenceFailure(record: Correspondence, from: Artifact, to: Artifact,
                                      types: { source: IRType<any>; target: IRType<any> }, coverage?: Coverage): string | undefined;
// check/application.ts (proposal)
export function coverage(req: { id: string; relation: string; coverage: Coverage; from: IRType<any>; to: IRType<any>;
                                correspondence?: (app: Application) => EntityCorrespondence }): Check<Application> {
  return { id: req.id, version: '1', run(app) {
    const c = req.correspondence?.(app) ?? app.correspondence;
    const record = semanticCorrespondence(c, req.id, req.relation, {
      source: req.from.entities?.(app.before.value), target: req.to.entities?.(app.candidate.value) });
    const failure = correspondenceFailure(record, app.before, app.candidate, { source: req.from, target: req.to }, req.coverage);
    return { claim: req.id, verdict: failure ? 'fails' : 'holds', strength: 'proved', method: 'coverage',
             premises: [], ...(failure ? { reason: failure } : {}), detail: record };
  } };
}
// check/application.ts (proposal): one place that finds a differential's tally in evidence
export function tallyOf(e: Evidence | undefined): DifferentialEvidence | undefined;   // e.detail, else its parts', depth first
```

`detail` is the same record the manager stored as the `correspondence` check's evidence, so the Tix lowering test's comparison with `kernelCorrespondence` (`tests/tensor/lowering.test.mjs:135-150`) can read it from the outcome instead. Strength `proved`: the check decides the claim for this pair of artifacts exactly.

**The obligation type.** `Ensures` (`transformation.ts:128`) widens to `EnsuresCheck | TransformationDefinition | Check<Application>`, which `dischargeChecks` already accepts (`ApplicationCheck`, `:314`, `'run' in e`, `:775`). This one line is 5E-1's in `transformation.ts`, before 5B-2 owns the file.

### 7.3 5E-2 (wave 2): the five definitions deleted

Each factory keeps its name and returns obligations instead of a contract, so that the call sites change little and the tests' identity checks (`optimizationContract(…).id`, `.version`, `mutate.test.mjs:37-43`) still hold.

```ts
// typed/passes.ts:281-298 (proposal)
export const optimizationContract = (params: MeaningParams = {}) =>
  differentialCheck(meaningKept(params), app => ({ origin: app.origin, candidate: app.candidate }),
                    { claim: 'typed.optimization' });
// typed/cases-strong.ts:461-477: the same over meaningKeptStrong(params)
// typed/backend/run.ts:417-437 (proposal): two obligations, coverage first (the manager checked it first)
export const loweringContract = (params: ImageCheckParams = {}) => [
  coverage({ id: 'covers', relation: 'covered-by', coverage: 'nonempty', from: BlocksIR, to: ImageIR }),
  differentialCheck(imageAgrees(params), app => ({ program: app.before, image: app.candidate }), { claim: 'typed.lower-rv32' }),
] as const;
// typed/backend/steps.ts:581-640: the same shape, rv32.mach-agrees and `covers` program → mach, claim 'rv32.select'
// tensor/cuda-contract.ts:402-427: coverage({ id: 'kernels', relation: 'statements-to-kernels', coverage: 'partial', … })
//   and differentialCheck(invariant, app => ({ baseline: app.before, fn: app.params.fn, host: app.params.host ?? '',
//                                             subject: app.candidate }), { claim: 'tensor.lower-cuda' })
```

The claim of each differential check is the paired contract's id (decision 5E-4), so the readers keyed by claim keep working: `Program`'s `40/40` finds the part `typed.optimization` with its `counts` (`program.ts:340`), and four Typed tests pin that string. The readers that change:

| Reader | File:line | Change |
|---|---|---|
| `tallyOf` (two copies) | `workbench/checked.ts:41-46`; `tensor/cuda-contract.ts:302-308` | the framework's `tallyOf` over the outcome's evidence |
| `byCause` | `tensor/cuda-contract.ts:314-328`, `:480-485` | read `o.status`: `undecided` → `cudaUndecided(reason)`, `rejected` → the first counterexample from `tallyOf`; no `instanceof ContractError` |
| the backend's `rejection` | `typed/backend/chain.ts:158-162` | the check's name from `tallyOf(evidence)?.invariant` (`rv32.mach-agrees`, `rv32.image-agrees`), else the refusing obligation's id; `backend-steps.test.mjs:272` pins `rv32.image-agrees` |
| the spanning check | `typed/backend/chain.ts:88-106` | `coverage` with the chain-ends correspondence option, and `differentialCheck(imageAgrees(o.check), …)`, in place of `contractCheck(loweringContract(…))` |
| `machAgrees`, `symbolicSelection` | `typed/backend/steps.ts:751-753`, `:795` | the spec and version from the check's `invariant` |
| the bridge's `contract` option | `typed/strategies.ts:120`, `:137-142` | passes the check (5B-3 renames the option to `also`) |
| `imageLowering`, `cudaLowering` | `compile.ts:569`; `cuda-contract.ts:453` | `ensures: loweringContract(check)` (the pair) |

**What the runner records instead of the manager.** No `ContractExecution` for these five, so the tests that read `manager.snapshot().executions` for them read the outcome: `obligations` (one entry per obligation, with `check: Evidence` whose `detail` is the tally or the correspondence record) and `evidence`. `TransformationResult.contract` is absent for them; 5D removes the field. `Publication`, `contractSteps`, `contractCheck` and the one-contract rule remain for labs' contracts (C4).

### 7.4 Files, tests, exposure

| Part | Owns | Creates |
|---|---|---|
| 5E-1 | `framework/contracts/differential.ts` (`differentialCheck`, the `onUnavailable` option in `differentialSteps`), `framework/check/application.ts` (`coverage`, `tallyOf`), `framework/ir/correspondence.ts` (`correspondenceFailure`), `framework/contracts/analysis-manager.ts:1244-1329` (calls the moved function), `framework/passes/transformation.ts:128` (`Ensures`) | `tests/framework/c5-obligations.test.mjs` |
| 5E-2 | `typed/passes.ts`, `typed/cases-strong.ts`, `typed/backend/run.ts`, `typed/backend/steps.ts`, `typed/backend/chain.ts`, `typed/backend/compile.ts` (the ensures line), `typed/strategies.ts:120`, `tensor/cuda-contract.ts`, `workbench/checked.ts` (`tallyOf`); the tests below | — |

**Tests that pin behaviour and change** (they read the manager's records or the contract's structure): `tests/typed/backend-chain.test.mjs:37-44`, `:102-115`, `:189-193`; `lowering.test.mjs:36-66`, `:158-168`, `:186-206`, `:215-238`; `backend-steps.test.mjs:55-66`, `:102-109`; `regex-nfa.test.mjs:51`; `passes.test.mjs:26` (whose `s.result.contract.status ?? 'ok'` is vacuous today: a prepared execution has no `status`, so it always reads `'ok'`); `tests/tensor/lowering.test.mjs:135-150`, `:170`, `:186-194`; `fusion.test.mjs:163-175`; `tests/workbench/checked-lowering.test.mjs` (the planted lowerings). **Tests that pin behaviour and must not change**: the `40/40` and `160/160` strings (`lz-roundtrip:135`, `speed:116`, `sha-chacha:100`, `bytecode-vm:138`); `tests/tensor/evidence.test.mjs:148-169` and `cuda-outcome.test.mjs:38-40` (the CUDA verdicts); `mutate.test.mjs:37-43`; `meaning-memo` and `parallel` (the invariant form and the workers). **New** (`todo` first, in `c5-obligations.test.mjs`): a differential check decides as its invariant on the same ports (same tally); a coverage check refuses an empty mapping under `nonempty` and accepts it under `partial`, and its record equals what the manager recorded; an executor that rejects makes the check `unknown`, the application `undecided`, and memoizes nothing.

**Baseline exposure.** The census (`typed.optimization` decides every pipeline step); not the images (`lowerToImage` leaves `typed.lower-rv32` owed), not the CUDA hashes (`cudaSource` leaves `tensor.lower-cuda` owed). The decision is equal if the differential runs the same spec on the same ports, which `differentialCheck` does by construction; the baselines check it. The GPU suites (on the GB10) are the acceptance of the CUDA part.

### 7.5 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 5E-1 | Where a differential's check form lives | (a) `contracts/differential.ts`, beside the spec; (b) `check/application.ts`; (c) `differential()` returns a check and the invariant form moves to labs | (a); (c) breaks the tools and the worker pool |
| 5E-2 | The coverage requirement | (a) a `coverage` check; (b) a transformation field checked by the runner; (c) dropped | (a): an obligation like any other, recorded like any other, and no new runner concept |
| 5E-3 | One obligation or two per lowering | (a) two, coverage first; (b) one, combined by a new check combinator | (a) |
| 5E-4 | The differential check's claim | (a) the paired contract's id; (b) the invariant's id | (a): `Program`'s step record and four tests key on `typed.optimization`; the invariant's id stays in the tally (`invariant`) |
| 5E-5 | An executor that cannot run | (a) `unknown`; (b) `fails`, as the contract path makes it today | (a): design §4.3; it also lets `byCause` go. The application's status changes from `rejected` to `undecided` for an unavailable GPU; `CudaCheckResult` does not change |
| 5E-6 | The runner's path for a v6 contract (labs, C4) | (a) kept as is; (b) routed through `contractCheck` so the runner discharges one type | (a) in phase 5; (b) with D7's remainder |
| 5E-7 | Port validation | (a) dropped; (b) a check that validates the candidate against its IR type | (a) if 5E-1's test shows a malformed candidate refused elsewhere (`createIRArtifact` runs the adapter's `validate`, `ir/adapters.ts:132-133`); else (b) |

## 8. Lane 5D: evidence is the only result shape

### 8.1 Current state and target

**Exists.** `Evidence` and `CheckResult` both cross the runner's boundary, the manager keeps `Assurance`, and phase 1 left the compatibility views of section 2.7's table.

**Target** (§14.3). `CheckResult`, `Assurance`, `assuranceOf` and the compatibility views deleted; or `CheckResult` kept only as the shape a check function may return, converted at one place.

### 8.2 The two options

**(a) Evidence only.** Every callback answers `Evidence`. The cost: `eligible`, `Requires`, `EnsuresCheck`, `decision`'s two functions, and the v6 layer's invariants, property checkers and transfer rules all change their answer type; 52 `CheckResult` literals in 17 test files change; a property fact's id changes, because it is a fingerprint of the checker's answer (labs only); and the oracle's timing gate (`02-baselines.mjs:72-76`, an `ensures` answering `{ ok: true }`) is refused, so the baselines script fails before it prints (finding 2). Under (a) the coordinator must change the oracle first.

**(b) `CheckResult` as the input shape, converted at one place.** A hand-written function check may answer `{ ok, reason?, evidence? }`; the runner converts it with one function at the boundary, and nothing inside the runner, the chain or a record holds a `CheckResult`. Everything that reads results reads `Evidence`. The v6 layer keeps its own records (labs).

**Recommendation: (b).** It reaches one spelling where results are *read*, which is what a second spelling costs (every reader must handle both), and keeps a two-field shorthand where checks are *written*. It changes no fact id and leaves the oracle valid.

### 8.3 Design of (b) (proposal)

```ts
// contracts/types.ts:27-34: the input shape, two-valued again (`verdict` removed)
export interface CheckResult { readonly ok: boolean; readonly reason?: string; readonly evidence?: unknown }
// check/application.ts: the one conversion (today's fromCheckResult and verdictOf, merged and renamed)
export function evidenceOf(claim: string, answer: CheckResult | Evidence | undefined): Evidence {
  if (answer && 'verdict' in answer && 'strength' in answer) return { ...answer, claim: answer.claim ?? claim };
  const r = answer ?? { ok: false };
  const status = (r.evidence as { status?: unknown } | undefined)?.status;   // a tally with no decided case
  const verdict = r.ok ? 'holds' : status === 'inconclusive' ? 'unknown' : 'fails';
  … // strength from the record's method (strengthOfMethod), counts, witness, reason, detail: as fromCheckResult today
}
// passes/transformation.ts: every callback answers CheckResult | Evidence, and is read through evidenceOf
//   requires (:444-453), eligible (:454-457), functionSteps (check/application.ts:146-154), decision (decision.ts:14, :16)
```

| Deleted or changed | Where | Readers to change |
|---|---|---|
| `CheckResult.verdict` | `contracts/types.ts:31` | `tensor/contract.ts:215-229` answers `Evidence` for its three-valued cases (`noComparableCase`, `noConclusiveCase` already build evidence records) |
| `toCheckResult`, `verdictOf` | `check/evidence.ts:228-246` | `differential.ts:122-126` (the invariant's answer, built inline); `transformation.ts:779` (`verdict` no longer computed); Typed's views `checkEquations`, `checkEncoding`, `checkSelectionSymbolic` (`steps.ts:440`, `:566`, `:884-892`) deleted, their callers (tests `backend-steps:394-396`, `backend-chain:141`) use the evidence functions |
| `fromCheckResult` | `check/application.ts:92-109` | renamed `evidenceOf`; called from the four places above only |
| `assuranceOf` | `differential.ts:431-436` | the manager keeps a private copy for its records (`analysis-manager.ts:1384`); `workbench/checked.ts:101`'s `ImageVerdict.assurance` becomes `strength: Strength` (tests `checked-lowering:67`, `:164`, `outcome-consumers:48`); five test files |
| `ObligationEvidence.evidence`, `.status` | `transformation.ts:292-301` | tests read `.check` (`backend-steps:102-109`, `lowering:206`, `c2-chain` test 7) |
| `TransformationResult.contract` (declared on `PassResult`, `define-pass.ts:111`) | `transformation.ts:691`; `chain.ts:329` | `tools/candela-o2.mjs:55` reads `evidence.verdict`; tests `regex-nfa:51`, `passes:26` (rewritten by 5E) |
| `Check` (the `ValueType`) | `contracts/definitions.ts:267-277` | renamed `CheckResultType`; `analysis-manager.ts:183-186`, labs, two framework tests |
| `applyOutcome` in `checked.ts:34` | (5B's decision 5B-2) | `run` of the transformation |
| the `Pass` alias (M3) | `transformation.ts:160` | none after 5E-2 renames `typed/passes.ts:14` |
| `PassResult` (M3) | `define-pass.ts:100-113` | none after 5B-3; merged into `TransformationResult` if 5B-3 has merged first, else left to the cleanup |

**What stays, and why.** `CheckResult` as the input shape. `Assurance` and `CheckEvidence` inside the manager's records: no domain imports `Assurance` (it is not in the barrel), and after 5E no compiler check produces a manager record; they are the v6 layer's vocabulary, which only labs and framework tests use, and their removal belongs with D7's remainder. `strengthOfMethod`, which `evidenceOf` and the preservation evidence need. `DifferentialEvidence`'s own fields (decision 5D-3).

### 8.4 Files, tests, exposure, decisions

**Owns.** `framework/contracts/types.ts` (`CheckResult`), `contracts/definitions.ts` (the `ValueType`'s name), `contracts/differential.ts` (`assuranceOf`, the invariant's answer), `contracts/analysis-manager.ts` (`:183-186`, `:1384`), `check/evidence.ts`, `check/application.ts`, `passes/transformation.ts` (the callbacks, `ObligationEvidence`, `TransformationResult`, `Pass`), `passes/define-pass.ts:100-113` (`PassResult`), `passes/decision.ts`, `strategy/chain.ts:329`; `tensor/contract.ts`, `tensor/schedule.ts` and `tensor/fusion.ts` (only if their `eligible` answers change type: they may keep `{ ok }`), `typed/backend/steps.ts` (the three views), `typed/backend/index.ts` (their exports), `workbench/checked.ts`; `tools/candela-o2.mjs`; the tests named above and `tests/framework/c1-evidence.test.mjs`.

**Tests that pin behaviour.** `c1-evidence.test.mjs` (the conversions, rewritten for `evidenceOf`), `c2-chain.test.mjs` test 7 (a function check's premises), `tests/tensor/evidence.test.mjs` and `tolerance.test.mjs` (the meaning gate's three values), `tests/typed/outcome-consumers.test.mjs`. **New**: "every runner callback answering `{ ok }` and answering the equivalent evidence gives the same outcome"; "no record the runner or the chain returns holds a `CheckResult`" (walk an outcome's values on the nine cases of probe 03).

**Baseline exposure.** None of the records is baselined. The decisions are: Tix's meaning gate must decide the same when it answers `Evidence` (`optimizeTix`'s revisions), and Typed's validators are only re-wrapped. Run the baselines.

| # | Question | Options | Recommendation |
|---|---|---|---|
| 5D-1 | Scope | (a) evidence only; (b) `CheckResult` as input shape | (b) |
| 5D-2 | The workbench's `ImageVerdict.assurance` | (a) replaced by `strength`; (b) kept with a value mapped from the strength | (a): a mapped value is a compatibility view again |
| 5D-3 | `DifferentialEvidence`'s `status`, `agree`, `disagree`, `inconclusive`, `total` | (a) kept as the differential's own record (its `detail`); (b) removed in favour of `verdict` and `counts` | (a): four tools and the workbench read them, one tool matches their reason texts, and they are the method's record, not a second verdict |
| 5D-4 | The runner's three ensures forms (C1, C2, C4) | (a) each converted to a `Check<Application>` at the boundary, one branch in `dischargeChecks`; (b) as today | (a) for C2 (it is `evidenceOf`'s caller already); C4 stays with 5E-6 |

## 9. File ownership, waves and cells

### 9.1 Who owns what

| Lane | Wave | Owns (edits) | Creates | Deletes |
|---|---|---|---|---|
| 5P-1 | 1 | `tests/framework/c0-laws.test.mjs` | `src/framework/index.ts`, `tests/framework/public-api.test.mjs` | the 269 `todo` |
| 5B-1 | 1 | `framework/strategy/chain.ts`; `tests/framework/c2-chain.test.mjs` (additions) | — | — |
| 5E-1 | 1 | `framework/contracts/differential.ts`, `check/application.ts`, `ir/correspondence.ts`, `contracts/analysis-manager.ts:1244-1329`, `passes/transformation.ts:128` | `tests/framework/c5-obligations.test.mjs` | — |
| 5E-2 | 2 | `typed/passes.ts`, `typed/cases-strong.ts`, `typed/backend/run.ts`, `steps.ts`, `chain.ts`, `compile.ts` (ensures line), `typed/strategies.ts:120`, `tensor/cuda-contract.ts`, `workbench/checked.ts` (`tallyOf`); tests of section 7.4 | — | five `defineTransformation` blocks, two `tallyOf`, `byCause` |
| 5B-2 | 2 | `framework/passes/transformation.ts` (`:320-347`, `:822-914`), `strategy/chain.ts` (aliases), `passes/index.ts` | — | `runApplication`, `runTransformation` |
| 5B-3 | 3 | `framework/passes/bridge.ts`, `strategy/index.ts`, `passes/index.ts`; `typed/strategies.ts`, `typed/project.ts`, `typed/program.ts`, `tensor/strategy.ts`, `tensor/index.ts`, `tools/audit-preservation.mjs`; tests of section 6.6 | `strategy/leaves.ts` | `bridge.ts`, `metricsAlgorithm`, `applyOutcome*` |
| 5D | 3 | `framework/contracts/types.ts`, `definitions.ts` (a name), `differential.ts`, `analysis-manager.ts:183-186`, `:1384`, `check/evidence.ts`, `check/application.ts`, `passes/transformation.ts`, `passes/define-pass.ts:100-113`, `passes/decision.ts`, `strategy/chain.ts:329`; `tensor/contract.ts`; `typed/backend/steps.ts`, `typed/backend/index.ts`; `workbench/checked.ts`; `tools/candela-o2.mjs`; tests of section 8.4 | — | `toCheckResult`, `verdictOf`, `assuranceOf` (public), `CheckResult.verdict`, `ObligationEvidence.evidence`/`.status`, `TransformationResult.contract`, `Pass`, three Typed views |
| 5P-2 | 4 | the framework import lines of every checked file (section 5.4); `src/framework/index.ts` | — | `typed/backend/index.ts`'s two re-exports |
| census and cleanup | 4 | by the census; the origin fallbacks (`chain.ts:227`, `transformation.ts:587`, `tensor/passes.ts:210`); `PassResult` | — | by the census |

**Where lanes would collide, and how the waves avoid it** (the brief asked for the collisions in `passes/` and `check/` in particular):

- **`passes/transformation.ts`** has four owners: 5E-1 (`:128`, the `Ensures` type, wave 1), 5B-2 (the loops and drivers, wave 2), 5D (the callbacks, records and `Pass`, wave 3), and the cleanup (`:587`). One per wave.
- **`strategy/chain.ts`**: 5B-1 (wave 1), 5B-2 (wave 2, the aliases), 5D (wave 3, `:329`). One per wave.
- **`check/application.ts`**: 5E-1 (wave 1: `coverage`, `tallyOf`) and 5D (wave 3: `fromCheckResult` → `evidenceOf`). 5E-1 must not rename `fromCheckResult`.
- **`contracts/differential.ts`**: 5E-1 (wave 1: `differentialCheck`, `onUnavailable`) and 5D (wave 3: `assuranceOf`, the invariant's answer).
- **`contracts/analysis-manager.ts`**: 5E-1 (`:1244-1329`) and 5D (`:183-186`, `:1384`), different waves and ranges.
- **`passes/index.ts`**: 5B-2 (re-exports the aliases from `chain.ts`) and 5B-3 (drops the bridge's line).
- **`typed/strategies.ts`**: 5E-2 (`:120`, the check passed as `contract`, wave 2) and 5B-3 (the options' names, wave 3).
- **`workbench/checked.ts`**: 5E-2 (`tallyOf`, wave 2) and 5D (`assurance`, `applyOutcome` → `run`, wave 3).
- **`typed/backend/steps.ts`**: 5E-2 (the contract, `machAgrees`, wave 2) and 5D (the three views, wave 3).
- **Tests**: `c2-chain` (5B-1, 5D), `backend-steps` and `lowering` (5E-2, 5D) are edited in different waves.
- **`src/framework/index.ts`** after 5P-1: a lane that deletes or renames a public name edits that name's line, or the barrel stops compiling. Several lanes may touch the file in one wave; the lines are one name each, so a merge conflict is a one-line resolution for the coordinator, and 5P-2 regenerates the file anyway.
- **`PassResult`**: 5B-3 removes its importers while 5D, in the same wave, would delete it; the declaration goes in the cleanup, or 5D deletes it if 5B-3 merged first.

**The order, and why.** Wave 1 adds framework forms beside the old ones and changes no domain file, so its three lanes are independent. Wave 2's 5E-2 needs 5E-1's checks; 5B-2 needs 5B-1's unit law. Wave 3's 5D needs 5E-2 (no domain check answers through a paired contract any more) and 5B-2 (it owns `transformation.ts` after it); 5B-3 needs 5B-2's `runSteps` and 5E-2's check in `strategies.ts`. Wave 4 rewrites imports once, against the final names.

### 9.2 Cells

The matrix since 2026-11-28: Opus and Codex Sol or Astra medium for design-bearing work; Pi DeepSeek Flash xhigh for specified moves (it finished phase 3's 3C-2 in 26 minutes; Pi GLM 5.3 high timed out after three hours on the same lane, report 21 section 7.2); Codex Terra low for small fixes; fewer Fable cells.

| Lane | Size | Cells | Why |
|---|---|---|---|
| 5P-1 | S | Codex Terra low | a generated file, a counting rule and one test file, all specified here |
| 5B-1 | S | Codex Sol medium | one law and its test; the probe is the acceptance |
| 5E-1 | M | Opus; Codex Astra medium; chosen by blind review | two new check forms and the `onUnavailable` behaviour are copied by every 5E-2 site |
| 5E-2 | L | Opus | five sites, eight readers, about twelve test files whose assertions move from manager records to outcomes; judgement on each test |
| 5B-2 | M | Codex Sol medium | specified by 6.3; the acceptance is the drivers' tests unchanged |
| 5B-3 | M | Pi DeepSeek Flash xhigh | a specified move (6.4) with a fixed list of call sites |
| 5D | M | Codex Astra medium | specified by 8.3, but every `CheckResult` reader is a small judgement |
| 5P-2 | M | Pi DeepSeek Flash xhigh | mechanical, scripted from probes 02 and 04 |
| census and cleanup | S | coordinator | the fixed last step |
| small fixes (findings 19, 20, 29) | S | Codex Terra low, or folded into the owning lane | — |

**The fixed last step.** After the last lane merges: copy `scripts/01-census.mjs` into the next ticket if the phase continues there, or rerun this copy (it writes into this ticket); rerun probes 02 and 04; delete what has no importer; report the barrel's size, the framework declarations (section 5.3's rule), the duplicate-path table of section 11.2, and the lines with and without `src/framework/index.ts`.

## 10. Findings

**Blocking** marks a finding a brief must settle before its lane launches.

1. **The domain registries cannot be deleted, and `execute*` cannot be folded into `run` in this phase** (§14.2's table, §14.3's 5B row). A plan names its leaves by id and version, so a registry must map names to code; and plans use `fork`/`chooseBest`, `repeatUntilStable` and `require`/`binding`, which the chain lacks (section 6.5). The workbench's presets and Tix's schedule are plans. *Changes 5B's target: one loop, the bridge moved onto it, the plan interpreter kept.* **Blocking for 5B.**
2. **The baselines oracle is a client of the framework.** `02-baselines.mjs` imports `applyTransformationSync` from `dist/framework/passes/index.js` and times an application whose `ensures` answers `{ ok: true }` (`:68-76`). Deleting that barrel, that function, or `CheckResult` as a function check's answer makes the acceptance script throw before it prints; lanes may not edit it. **Blocking for 5B, 5D and 5P**: each brief keeps all three, or the coordinator changes the oracle first.
3. **A one-step chain is not yet its step.** Probe 03: equal revisions, statuses, errors and manager records, but a different evidence claim (`chain`), a different result for an unchanged application (`chain@1`, `holds/proved`), a different synchronous error label (`run`), and the origin added to `inputs` (pinned by `c2-chain.test.mjs` test 6). "Thin aliases of a one-step chain" are exact only after the unit law. **Blocking for 5B-2** (5B-1 first).
4. **5P first collides with every other lane.** Its rewrite touches the import lines of 74 files that 5B, 5D and 5E also edit, and a barrel written first lists names they remove. *Changes 5P: a barrel and its tests first (5P-1), the rewrite last (5P-2).*
5. **§14.2's import test misses importers.** `src/conformance/` (two files) and `site-src/engine-worker.js` import the framework, the latter by a `.ts` path; tools and tests import `dist/` paths dynamically, which `layering.test.mjs`'s regex does not see. *Changes 5P's test.*
6. **Two names collide among the domains' imports**: `Check` (an interface; a `ValueType`) and `diff` (`ir/diff`; `strategy/editing`). A barrel cannot `export *` both members (TS2308). **Blocking for 5P-1**: explicit lists and one public name per member.
7. **78 of the 186 names are types**, which `verbatimModuleSyntax` requires the barrel to re-export with `export type` (TS1205). Mechanical; part of 5P.
8. **The counting rule double counts and would count the barrel again.** It gives 378 for 373 symbols (five re-exports) and would add the barrel's 186. **Blocking for 5P-1**: section 5.3's rule.
9. **The barrel costs lines.** Probe 04: 164 formatted lines in `src/framework`, and merged imports add 17 lines in Typed and 7 in Tix (466 → 503 import lines across all non-test files). 5P alone raises the lines measure by about 188. *Changes how the measure is read: report it with and without `index.ts`.*
10. **Tests need a rule.** 34 framework names are imported only by tests, 11 of them by domain tests (section 3.3). *Recommends R2.*
11. **A paired contract does five things besides running its differential** (section 2.8): port validation, the correspondence requirement, a manager execution, contract-shaped evidence, a `ContractError` cause; eight readers and about twelve test files depend on them. *Changes 5E: a coverage check, a tally helper, and the reader table of 7.3.*
12. **Tix's CUDA verdict branches on the error's type.** `byCause` calls a refusal *rejected* when its cause is a `ContractError` (`cuda-contract.ts:314-328`); without the contract every refusal would read *undecided*. **Blocking for 5E-2**: read `o.status`.
13. **The correspondence requirement is mostly tautological on the runner's path.** `contractSteps` builds the record from the requirement's own id and relation and restricts its lists to the declared entities (`check/application.ts:212-226`); what remains is `nonempty` and "every entity the IR type declares is in the adapter's projection". *Sets the coverage check's scope.*
14. **Symbolic selection already runs without the `covers` requirement** (`steps.ts:936-946`), so today the requirement depends on the selection mode. *5E-2 adds the coverage check to both modes.*
15. **An unreachable GPU is a failure in the outcome and undecided only in `CudaCheckResult`** (report 18's open item). *5E-5 makes it `unknown` in the differential check.*
16. **`differential()` still returns an invariant**; design §4.5's "returns a `Check` directly" did not happen, and tools, tests and the worker pool use the invariant form. *5E adds a check form beside it.*
17. **Two Typed functions dig into the paired contract**: `machAgrees` takes its spec from `selectionContract(check).ensures[0].invariant` (`steps.ts:751-753`), and `symbolicSelection`'s version embeds the contract's (`:795`). *In 5E-2's files.*
18. **The claim `typed.optimization` is a key.** `Program`'s step record finds the evidence part by that claim (`program.ts:340`), and four Typed tests pin its `40/40`. **Blocking for 5E-2**: the differential check keeps the contract's id as its claim (5E-4).
19. **`tests/typed/passes.test.mjs:26` asserts nothing**: `s.result.contract.status ?? 'ok'` reads a field a prepared execution does not have. *Fix in 5E-2.*
20. **`tools/candela-o2.mjs:55` reads `result.contract`'s truthiness as "agree"**; after 5E it would silently report nothing. *In 5D's files.*
21. **Removing the origin's old channel too early changes what the meaning check compares.** About a dozen callers pass the origin only as `inputs: { origin }`; the application's origin falls back to it (`transformation.ts:587`). Once 5E binds `app.origin`, removing the fallback before the callers move would check candidates against the head instead of r0. **Blocking for 5B-2 and 5E-2**: neither removes a fallback; 5B-3 moves the callers; the cleanup removes the fallbacks.
22. **`Ensures` does not admit a `Check<Application>`, though the runner discharges one** (`transformation.ts:128` against `:314`, `:775`). *One line in 5E-1.*
23. **`cache: 'never'` on `tensor.lower-cuda` has no effect** on the runner's path (the runner never passes `cached`). It goes with the contract.
24. **`CheckResult` cannot be deleted outright.** It is the answer of seven callback kinds (four in the runner, three in the v6 layer), 52 test literals, and the oracle's gate; property fact ids are fingerprints of it. *5D option (b): the input shape, converted at one place.*
25. **`Assurance` is not public API.** No domain imports it; it lives in the v6 manager's records, which after 5E no compiler check produces. Only `assuranceOf` is read by a domain (the workbench). *5D deletes `assuranceOf`; `Assurance` goes with D7's remainder.*
26. **The workbench shows an assurance string** (`ImageVerdict.assurance: 'checked-sampled'`). Replacing it with a strength is a visible change with three test lines. *Decision 5D-2.*
27. **Six concepts with two spellings are not in §14.2** (section 4.4, M1–M6). M2 belongs to 5B, M3 to 5B and 5D, M5 to 5B-3 and 5E-2, M6 to 5P and 5D; M1 and M4 are deferred with reasons.
28. **§14.2's list of runner entry points is incomplete**: it names `applyTransformation*` and `execute*` but not `applyOutcome`, `applyOutcomeSync` or `runTransformation`, nor the second loop (`runApplication`). *Section 4.1.*
29. **`metricsAlgorithm` is dead** (`bridge.ts:95-102`: neither exported nor called). *Deleted in 5B-3.*
30. **The bridge maps refusals by error code**, so a false preservation claim (`preserveViolated`) fails a plan while an undecided obligation rejects a candidate. On the chain it maps by status, and both become rejections. *A behaviour change in 5B-3, with a test.*
31. **`typed/backend/index.ts` re-exports two framework functions**, a domain module as a second path to framework names, read by tests only. *Deleted in 5P-2.*
32. **Phase 5 will probably not lower the lines measure** (section 11): about −85 to +140 lines, because the barrel adds about 164. *The phase's acceptance should be read on duplicate paths and the barrel, with lines reported both ways.*

## 11. The measures

### 11.1 At `c6fa016`

- **The barrel**: none exists. The domains import **186** framework names (section 3); the draft barrel lists them in 164 lines.
- **Framework names**: 378 by `c0-laws.test.mjs` (`exported names in src/framework: 378`), 373 symbols by the census.
- **Lines**: **42,142** in `src/framework` + `src/typed` + `src/tensor` (12,443 + 24,363 + 5,336), counted with `find … -name '*.ts' | xargs cat | wc -l`.

### 11.2 Duplicate paths, before and after

| Concept | At `c6fa016` | After phase 5 (proposed) |
|---|---|---|
| running a transformation: loops over the runner's phases | 2 (`runApplication`, `runChain`) | 1 |
| running a transformation: entries per driver | 4 (`applyTransformation*`, `applyOutcome*`, `run*`, `execute*` with the bridge) | `run*`, and `applyTransformation*` as a documented throwing alias; `execute*` is the plan language's entry, its leaves on the one loop |
| a check's result, as callers read it | `Evidence`, `CheckResult`, `assuranceOf`/`Assurance`, `ObligationEvidence.evidence`, `TransformationResult.contract` | `Evidence` (the v6 layer's records stay, labs only) |
| a check's result, as checks write it | `Evidence`, `CheckResult` with `verdict` | `Evidence`, or `CheckResult { ok }` converted by `evidenceOf` |
| an obligation in Typed and Tix | `Check`, `EnsuresCheck`, a paired v6 contract (5) | `Check`, and `EnsuresCheck` as the function shorthand |
| an import path per framework name | 1 to 2 (66 of 186 names have two) | 1, the barrel |
| M2 the origin | field and `inputs.origin` | field |
| M3 an application's result | `PassResult`, `TransformationResult`, `Pass` | `TransformationResult`, `Transformation` |
| M5 a refusal, as consumers read it | `status`, `PassError.code`, the cause's type | `status` (`PassError` for faults and the throwing alias) |
| M6 domain-visible name collisions | 2 (`Check`, `diff`) | 0 |
| M1 the relation; M4 composition | 2; 2 | unchanged (decisions 5B-6, 5B-4) |

### 11.3 What each lane adds and deletes (estimates)

The estimates come from the cited line ranges, probe 04's formatted barrel and import lines, and the sketches of sections 5 to 8, not from a diff; each lane reports its own. "Names" uses section 5.3's rule (declarations, 373 at `c6fa016`).

| Lane | Framework lines | Typed lines | Tix lines | Names | Barrel |
|---:|---:|---:|---:|---:|---:|
| 5P-1 | +164 (`index.ts`) | 0 | 0 | 378 → 373 (the rule) | 186 |
| 5B-1 | +10 to +25 | 0 | 0 | +1 (`runSteps`) | +1 if a domain uses it |
| 5E-1 | +70 to +110 (`differentialCheck` 25–40, `coverage` 25–40, `tallyOf` 10, `onUnavailable` 10–20; the moved validation ±0) | 0 | 0 | +5 (`differentialCheck`, `DifferentialCheck`, `coverage`, `tallyOf`, `correspondenceFailure`) | — |
| 5E-2 | 0 | −60 to −90 (four blocks of about 18–26 lines, `tallyOf`, the digs; replacements about +20) | −30 to −50 (the contract block 26, `tallyOf` 7, `byCause` 15; replacement about +10) | 0 | +3 (`differentialCheck`, `coverage`, `tallyOf`), −1 (`contractCheck`) |
| 5B-2 | −40 to −60 (`runApplication` 28, `runTransformation` 17, driver bodies) | 0 | 0 | −1 (`runTransformation`) | 0 |
| 5B-3 | −25 to −40 (`bridge.ts` 102 → `leaves.ts` about 65–75) | ±5 | ±5 | −2 (`applyOutcome*`) | −1 (`applyOutcome`) |
| 5D | −30 to −60 | −15 to −25 (three views) | −5 to +10 (the gate answers evidence) | −4 (`toCheckResult`, `verdictOf`, `assuranceOf`, `Pass`) | −4 (`toCheckResult`, `assuranceOf`, `Pass`, `PassResult` once unused) |
| 5P-2 | 0 (the barrel regenerated) | +17 | +7 | 0 | regenerated: about 183 |
| cleanup | −5 to −10 (the fallbacks, `PassResult`) | 0 | −1 | −1 (`PassResult`) | — |
| **Phase 5** | **about +75 to +200** | **about −105 to −50** | **about −55 to −10** | **373 → about 371** | **186 → about 183 (about 191 under R2)** |

**Read the margin.** Lines: about −85 to +140 net, 42,142 → about 42,060 to 42,280; without `index.ts`, about −250 to −25. The phase removes a runner loop, a bridge, five contract definitions, two tally digs and the compatibility views, and adds a barrel, two check forms and a unit law; its gain is in the duplicate-path table, not in lines. Framework names fall by about two, the barrel by about three. The design's stop rule (§8) was written for exported names and lines; §14.4 ends consolidation after this phase whatever the numbers, so this guide recommends that the phase's acceptance be the duplicate-path table of 11.2 reaching its right-hand column, with the two numbers reported.

## 12. What was not verified

- **No proposal was built.** The pseudocode of sections 5 to 8 is a design. In particular the unit law's change to `finish` was not tried against `c2-chain.test.mjs`, `differentialCheck`'s equality with the invariant path was not run, and `onUnavailable` does not exist.
- **The rewrite to the barrel was not run.** A copy of `src/` with the draft barrel type-checks, and its compiled barrel loads before the domains; no domain file was rewritten to import it, so evaluation-order effects of framework module cycles under the barrel were not tested beyond that load.
- **Section 5.3's counting rule was not run**; 373 is the census's count of the same set.
- **Probe 03 covers nine cases.** `cudaSource`'s pending lowering and the bridge on the chain were not probed; the baselines would show both.
- **The site bundle's size** under 5P-2 was not measured.
- **Whether each adapter's `validate` equals its IR type's validator** (decision 5E-7) was not checked.
- **The GPU paths** (the CUDA checks, `onUnavailable` on a real host) were read, not run. The six CPU suites (834 tests) and the baselines were run at `c6fa016`; the GPU suites were not.
- **Test counts per name** come from probe 02's static resolution; a test that reaches a name through a helper function returning a module (`c0-laws.test.mjs:17-19`, `check()`) is not attributed.
- **The line estimates** of section 11.3 are estimates from line ranges and sketches.

## 13. References

**Design and records.** IRWB-079 design: sections 4.3–4.8, 7.1–7.2, 8, 14. Phase 1 guide (IRWB-083): sections 2.2, 4.2–4.6. Phase 2 guide (IRWB-099): sections 2.5, 4, decision 2A-1, finding 3. Phase 3 guide (IRWB-108): sections 2.5, 7.4, 10–12, findings 13 and 23. Report 18 (phase 1): sections 4, 12 (the GPU undecided gap). Report 19 (cleanup): the phase 5 rows of section 1. Report 20 (phase 2): sections 2, 6–7. Report 21 (phase 3): sections 1.7, 5.5, 7.3, 9.

**Probes** (this ticket's `scripts/`, run from the repository root after `npm run build`): `01-census.mjs`; `02-barrel-inventory.mjs` (then) `04-barrel-draft.mjs` (then) `05-barrel-table.mjs > various/08-barrel-table.md`; `03-runner-equivalence.mjs`. Outputs: `various/02-census.json`, `03-census-report.md`, `04-barrel-inventory.json`, `05-barrel-inventory.md`, `06-barrel-draft.ts`, `07-barrel-names.json`, `08-barrel-table.md`; `scripts/02-barrel-inventory.out.txt`, `03-runner-equivalence.out.txt`, `04-barrel-draft.out.txt`.

**Where to start reading, per lane.** 5P: `tests/framework/c0-laws.test.mjs:209-255`, `layering.test.mjs`, `various/06-barrel-draft.ts`. 5B: `src/framework/strategy/chain.ts:226-482`, `passes/transformation.ts:320-347`, `:358-371`, `:822-914`, `passes/bridge.ts`, `strategy/interpreter.ts:395-418`, `:612-660`; `typed/strategies.ts:99-154`, `tensor/strategy.ts:216-301`. 5E: `check/application.ts:193-292`, `contracts/analysis-manager.ts:1228-1329`, `:1475-1699`, `contracts/differential.ts:100-158`, `:358-430`; the five sites of section 2.8; `tensor/cuda-contract.ts:296-330`, `:465-490`. 5D: `contracts/types.ts:27-34`, `:133-139`, `:199-208`; `check/evidence.ts:224-246`; `check/application.ts:86-154`; `passes/transformation.ts:292-312`, `:424-457`, `:735-797`; `workbench/checked.ts`.

**Acceptance, common to every lane** (under `bash`):

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check      # must print: no differences
for d in framework stdlib workbench tensor typed labs; do
  for f in tests/$d/*.test.mjs; do case $f in *-gpu.test.mjs) continue;; esac
    node --test "$f" || echo "FAIL $f"; done; done
npm run check
node tools/build-site.mjs
node --test tests/framework/c0-laws.test.mjs                         # names (and, after 5P-1, the barrel)
find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l
```

5B-2, 5B-3 and 5E-2 add `node <ticket>/scripts/03-runner-equivalence.mjs` (no differences after 5B-1); 5E-2 and 5D's Tix part add the GPU suites on the GB10 at merge; 5P-2 adds the site bundle's sizes before and after.
