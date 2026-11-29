---
Title: 'Design note: moving effects, objectives and the transaction path out of the framework'
Ticket: IRWB-095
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
Summary: What K2 deletes from src/framework/contracts, what moves to src/labs, and why the runner's verifyTransformationSteps stays
LastUpdated: 2026-11-29T10:42:44.234286855-05:00
WhatFor: ""
WhenToUse: ""
---
# Design note: moving effects, objectives and the transaction path out of the framework

Lane K2 of the cleanup (IRWB-093 §4, decision D7). This note is written before any code change.

## 1. What the brief assumes, checked

The brief says the runner discharges contracts through `verifyTransformationSteps` and the publication handle, "not through the transaction path". Checked in the code (`src/framework/check/application.ts:294`, `src/framework/contracts/analysis-manager.ts:2052-2066`):

- The runner calls `manager.verifyTransformationSteps(before, after, def, required, { deferCommit: true, invocationId })` and holds the returned `PreparedTransformation` in the publication.
- **But `verifyTransformationSteps` is itself written on the transaction path:** it is `yield* this.beginFrom(...)` followed by `yield* transaction.verifySteps(...)` and `commit()`. `beginFrom` (362 lines) and `verifySteps` (inside it, 162 lines) are therefore the runner's contract check, not dead code.

What the runner does not use is the transaction *as an object handed to a caller between the two halves*: `beginTransformation` (the async public entry), the `TransformationTransaction` interface, its body `context`, `settle`, `importBodyDependencies`, its second `verify`, and `execute` (which runs a definition's own `run` body inside that context and caches it). Those exist so that a body can run between the precondition checks and the postcondition checks with a contract context: read resources, stage writes, ask analyses. Only labs and tests do that.

So "delete the transaction path" means here: **fold `beginFrom` and `verifySteps` into the one generator `verifyTransformationSteps`** (precondition checks, then output checks, then the prepared handle), and delete everything that exists only to let a body run in between. The checks, their order, the records, events and failure handling stay as they are; that is what the baselines and the runner's tests observe.

## 2. Supported domain

The framework keeps: definitions of types, IRs, analyses, properties, invariants and transformation *contracts*; the analysis cache; facts and proofs; preservation by transfer; correspondence validation; `verifyTransformation` / `verifyTransformationSync` / `verifyTransformationSteps` with `deferCommit` and the `PreparedTransformation` handle (commit, rollback, fail); records and the snapshot. Analyses and invariants are functions of their inputs: they read no external resource.

## 3. Changes

### 3.1 The transaction path (framework, deleted)

- `beginTransformation`, `execute`, the private `transformCache` and `CacheEntry`, the `SteppedTransaction` interface, and the types `TransformationTransaction`, `TransformationBodyResult` and `TransformationDefinition.run` are deleted.
- `beginFrom` + `verifySteps` become the body of `verifyTransformationSteps`. The body frame, body token and body context go (there is no body). `ContractExecution.bodyDependencies` and `bodyCacheable` described the body's dependencies for `execute`'s cache and go with it.
- `canReuseDependencies` served `execute` and `importBodyDependencies`; it loses its callers and is deleted if `tsc` and the census agree.

### 3.2 Effects (framework, deleted; transformation-level effects moved to labs)

Effects are woven through the manager: a frame's allowed effects, `readResource`/`writeResource` on the contract context, resource dependencies in analysis records, `replayPermissions`, the staged resource view, and the resource commit inside `PreparedTransformation.commit`. Two uses exist:

1. **Analyses, invariants and property checkers that read a resource** (cache invalidation when a resource's revision changes). Used by tests only (`contracts.test.mjs` four tests, `separable-analysis.test.mjs` one refusal). No labs use. **Deleted** with their tests.
2. **A transformation body that reads and stages writes, committed atomically after its guarantees pass** (`execute`). Used by the v6 guide tutorial `src/labs/conformance/03-strategy-contracts.ts` (its "resource demo") and by two tests. **Moved to `src/labs/effects.ts`**, written over the framework's current API: the body runs in a labs context (`readResource`, `writeResource`, `record`), the outputs are checked by `manager.verifyTransformation(..., { deferCommit: true, cached })`, and commit is the resource port's atomic commit followed by `prepared.commit()`. The body is reused when every resource it read still has the revision it read (the tutorial's `unchangedFactorReusesBody` / `changedFactorRecomputesBody`).

Framework names removed: `defineEffect`, `EffectDefinition`, `MemoryResources` (and `effects.ts`), `ResourcePort`, `ResourceStamp`, `ResourceValue`, `ResourceWrite`, `ResourceDependency`, `EffectAccess`, `ContractExecution.effects`, the `effects` fields of analysis, invariant and transformation definitions, `ContractContext.readResource`/`writeResource`, `AnalysisManager.resources` and the constructor's second parameter.

### 3.3 Objectives (framework, deleted; moved to labs)

`defineObjective`, `ObjectiveDefinition` and `AnalysisManager.evaluateObjective` move to `src/labs/objectives.ts` as `defineObjective` and `evaluateObjective(manager, objective, subject)`: the objective's analysis through `manager.analyse`, and the same finite-number check. One observable difference: the framework registered the objective in the manager's registry, so it appeared in `snapshot().definitions`; the registry accepts only framework definition categories, so the labs objective is not registered (its analysis still is). No test reads it.

### 3.4 Labs ported to the current API

- `src/labs/lab.ts`: the source and transform pass policies began a transaction in `before` and verified it in `after`. They now call `manager.verifyTransformation(inputs(before), { output }, contract, [correspondence], { id, invocationId, runId, cached, deferCommit: true })` in `after`, commit in `committed`, and `failed` fails the prepared handle when there is one. This is how the runner checks a contract (after the body). Two differences: the precondition is checked after the pass body instead of before it (the pass's own edits are already gated by their own contract checks, and a precondition failure still rejects the pass), and a pass whose body throws leaves no `failed` execution record.
- The tutorial's `acceptEdit` becomes `manager.verifyTransformation(..., { deferCommit: true })`, which returns the same prepared handle the IR edit commits.
- `lab.ts`'s objective call becomes `evaluateObjective(manager, minimizeTriangles, a)`.

### 3.5 Tidy-up

`contracts/types.ts` and `definitions.ts` names that become unused lose their `export` (or are deleted), confirmed by `tsc` (`declaration: true` constrains this: a type used in an exported signature stays exported) and the census re-run into this ticket.

### 3.6 Tests

- Kept and ported (names and call shapes only): tests that use `beginTransformation` or `execute` to reach behaviour that stays (precondition rejection of a declared claim, parallel verifications, typed-port failures, snapshot-before-wait and no retroactive failure).
- Moved to `tests/labs/` with the labs API: the objective test, the two transformation-level effect tests.
- Deleted: tests of analysis/invariant-level resource effects, of the body context (`tx.context`, `settle`, rollback closing descendants of a body request, a throwing body draining its requests), and the single-flight of a transaction object's `verify`. Each is listed in the report.

## 4. Decisions and the simplest alternatives

- **Fold `beginFrom` into `verifyTransformationSteps` vs keep both and delete only the public entry.** Keeping `beginFrom` private and deleting `beginTransformation` alone would remove one public name and keep 120 lines of body plumbing (body frame, token, `settle`, `importBodyDependencies`) that nothing calls. Folding is chosen; it changes no check and no record.
- **Labs' pass policies: `verifyTransformation` vs porting labs' passes to the runner (`transformation` + `applyTransformation`).** The runner is the framework's target API, but porting the four lab passes changes how labs register passes with the compiler and their caching; that is a rewrite of labs, not a move. `verifyTransformation` with `deferCommit` is what the runner's `contractCheck` calls, so labs end up on the same contract path.
- **Effects: move the transformation-level part to labs vs delete the tutorial's resource demo.** Deleting is simpler (no new labs code) but loses a documented labs experiment, against rule 4 of IRWB-093 §3 ("labs keep working"). The move costs about 120 lines in labs and keeps the tutorial's printed results. Analysis-level effects have no labs user and are not moved.
- **The decision point.** Labs depend on the transaction path for (a) the pass policies, (b) `acceptEdit`, (c) the resource demo. (a) and (b) are expressible with `verifyTransformation`; (c) is expressible as labs code over `verifyTransformation`. So the path is deleted, not kept.

## 5. Known limits of the labs effect runner

- Commit is the resource port's atomic commit followed by `prepared.commit()`. The framework did both inside one `commit` and re-validated its evidence first; the labs runner cannot reach that private check, so a stale-evidence failure after a successful resource commit would leave the resources written. The tutorial and the moved tests do not reach that case.
- Labs bodies get no `analysis` / `check` in their context (the tutorial's bodies use none); the body cache is keyed on the contract's descriptor and the inputs, and validated by resource revisions only.
- The body cache duplicates the core runtime's tracked inputs (`QueryRuntime` inputs and revisions). It is built in labs because it is a labs-only demonstration and this lane is a move.

## Later

- Split S2 of `analysis-manager.ts` (IRWB-079 §12): not this lane's.
