---
Title: Report
Ticket: IRWB-095
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Lane K2 report: what moved, what was deleted, the measurements and the acceptance results'
LastUpdated: 2026-11-29T10:58:38.369421601-05:00
WhatFor: ""
WhenToUse: ""
---
# Report: lane K2 (IRWB-095)

Effects, objectives and the v6 transaction path are no longer in `src/framework`. The transaction path was folded into `verifyTransformationSteps`, which the runner calls. Effects and objectives moved to `src/labs/`, and labs now use `verifyTransformation`. The decision point did not trigger: every labs use of the transaction path could be written on the current API.

## The brief's claim, checked

The runner calls `manager.verifyTransformationSteps(..., { deferCommit: true, invocationId })` (`check/application.ts:294`). The claim that it works "not through the transaction path" is **half right**. On the base, `verifyTransformationSteps` was `yield* this.beginFrom(...)` followed by `yield* transaction.verifySteps(...)`, so `beginFrom` and `verifySteps` were the runner's own contract check. Those two functions are folded into one generator, with the same steps in the same order. What the runner did not use was deleted: the transaction handed to a caller (`beginTransformation`, `TransformationTransaction`, the body `context`, `settle`, `importBodyDependencies`) and `execute`.

## Measurements

| | before (5d0b369) | after (9878ee4) |
|---|---:|---:|
| exported names in `src/framework` (`c0-laws.test.mjs`) | 459 | 438 |
| lines of `src/framework/**/*.ts` | 13181 | 12604 |
| `contracts/analysis-manager.ts` lines | 2143 | 1722 |
| census "nobody", this lane's files (`contracts/{analysis-manager,definitions,types,effects,registry,index}.ts`) | 13 | 3 |

For this lane's files the census groups before and after were: nobody 13 → 3; framework only 27 → 14; labs and tests only 15 → 17 (labs now import `ContractError`, `PreparedTransformation` and others); tests only 1 → 1; a domain 15 → 15. The data is in `various/02-census-before.json` and `various/02-census-after.json`, summarised by `scripts/02-file-census.mjs`. The 3 remaining "nobody" names are `analysis-manager.ts`'s `Separation`, `SeparableAnalysis` and `PartsReport`, which are the types of the exported `separable`. I left them exported: the brief's tidy-up names `types.ts` and `definitions.ts`.

`src/labs` grew by 369 lines (`effects.ts` 318, `objectives.ts` 51). The design note estimated about 120 for the effect runner. Most of the difference is `MemoryResources`, moved verbatim, plus Prettier's line breaking. Net change in `src`: about −210 lines.

## What changed, file by file

- `src/framework/contracts/analysis-manager.ts`: `beginTransformation`, `beginFrom`, `verifySteps`, `execute`, `evaluateObjective`, `canReuseDependencies` and all effect machinery are gone, along with the transform cache, the write-only `activeFrames` and the body token. `verifyTransformationSteps` is now the one contract check.
- `src/framework/contracts/types.ts`: removed the effect, resource, objective and transaction types, the `effects` fields, `TransformationDefinition.run`, `ContractExecution.effects/bodyDependencies/bodyCacheable` and `ContractContext.readResource/writeResource`. Eight names no file imports are no longer exported.
- `src/framework/contracts/definitions.ts`: removed `defineEffect`, `defineObjective`, the `effects` handling and the `run` check.
- `src/framework/contracts/registry.ts` (not in the brief's list; it has to follow the definition union): removed the `effect` and `objective` cases and the effect dependencies.
- `src/framework/contracts/index.ts`: removed the `effects.js` re-export. `src/framework/contracts/effects.ts`: deleted.
- `src/framework/contracts/README.md` (docs): the removed API's sections are replaced by a "Verifying a transformation" section.
- `src/labs/objectives.ts` (new): `defineObjective`, `evaluateObjective(manager, objective, subject)`.
- `src/labs/effects.ts` (new): `ResourcePort`, `MemoryResources`, `defineEffect`, `defineEffectfulTransformation` and `EffectRunner.execute`. The body runs in its own context, the outputs go through `verifyTransformation({ deferCommit: true, cached })`, and commit runs the port's commit and then `prepared.commit()`.
- `src/labs/lab.ts`: the pass policies verify in `after` with `verifyTransformation(..., { deferCommit: true })`, and the objective goes through `evaluateObjective`.
- `src/labs/contracts.ts`: imports `defineObjective` from `./objectives.js`.
- `src/labs/conformance/03-strategy-contracts.ts`: `acceptEdit` goes through `verifyTransformation`, and the resource demo goes through `EffectRunner`.
- Ticket scripts: `01-census.mjs` (a copy of IRWB-093's census with its output path changed), `02-file-census.mjs` (census groups per file), `03-compare-labs.mjs` (lab contract records, base build against this build).

## Observable differences (labs only)

`scripts/03-compare-labs.mjs` compares every lab domain's default and warm runs, base build against this build (`various/04-labs-*.json`). Each run records the same executions (ids, statuses, number of checks, number of facts) and the same numbers of facts, analyses and events. Two things differ:

1. A pass-level execution (`.../pass`, `.../source`) is now recorded after its edit-level executions instead of before them, because the precondition is checked after the pass body.
2. `ir-lab.mesh.minimize-triangles` is no longer listed in `snapshot().definitions`, because the framework registry does not take objectives.

The tutorial's printed summary is byte-identical to the base build's.

## Tests

Changed: names, imports and call shapes only, except where noted.

- `tests/framework/contracts.test.mjs`
  - Ported:
    - "declared claims cannot satisfy preconditions…": `manager.execute(t,{data})` → `manager.verifyTransformation({data},{data},t)`. The `run` body and its `called === false` assertion are removed: they tested `execute` skipping the body.
    - "parallel transactions…": five `beginTransformation` plus `verify` → five `verifyTransformation(…,{deferCommit:true})`.
    - "typed input and output failures…": `beginTransformation(t,{data:5})` → `verifyTransformation({data:5},{data:a},t)`.
    - "verification is single flight, snapshots values…": renamed "verification snapshots values before waiting, and committed history cannot be failed retroactively". It now uses `verifyTransformation(…,{deferCommit:true})`. The transaction object's second-`verify` rejection and `tx.fail` assertion are removed (that object no longer exists). The `prepared.fail` assertion is kept.
    - "standalone invariant queries … and enforce effects in nested queries": renamed "standalone invariant queries return evidence for true and false results". Its resource-reading half is removed.
  - Removed, because they tested removed behaviour:
    - "effect declarations enforce transitive reads…"
    - "a caught missing resource read…"
    - "preconditions read the original resource and postconditions read the staged revision…" (analysis- and property-level effects)
    - "a throwing transformation drains already-started semantic work…"
    - "manual rollback immediately closes every descendant…" (the body context)
  - Moved to `tests/labs/effects-objectives.test.mjs`: "resource writes require cache never…", "objectives execute their declared analysis…" and "asynchronous resource commits cannot publish…".
- `tests/labs/effects-objectives.test.mjs` (new): the three moved tests.
  - `manager.evaluateObjective(o,a)` → `evaluateObjective(manager,o,a)`.
  - `manager.execute` → `new EffectRunner(manager,resources).execute`.
  - Definitions with effects and a body → `defineEffectfulTransformation`. The cache-rule definition gained `run:()=>({outputs:{}})`, because the labs factory requires a body.
  - `result.execution.effects` → `result.effects`.
  - A begun transaction whose body context staged a write → `execute(t,i,{deferCommit:true})` with the write in the body.
  - `new AnalysisManager(undefined,port)` → `new EffectRunner(new AnalysisManager(),port)`, and `snapshot()` is read from that `AnalysisManager`.
- `tests/framework/separable-analysis.test.mjs`: removed the `defineEffect` import and the "declares effects" refusal. The test is renamed without "declared effects", and its `plain` helper lost its `effects` parameter.

## Acceptance (on 9878ee4)

- `npm run check`: clean. `node tools/build-site.mjs`: builds.
- Baselines (`02-baselines.mjs check`, after `npm run build`): `no differences`. This held on the build before the tidy-up and again on 9878ee4.
- Suites, 0 failures in each:

  | Suite | Pass | Not run |
  |---|---:|---|
  | `tests/typed` | 263 | 2 skipped (`IRWB_FULL`, `IRWB_CANDELA`) |
  | `tests/framework` | 238 | 1 todo (the round's target of a third fewer exports) |
  | `tests/workbench` | 34 | 1 skipped (`IRWB_CANDELA`) |
  | `tests/stdlib` | 93 | — |
  | `tests/labs` | 70 | — |
  | `tests/tensor` (without `*-gpu`) | 101 | — |

  These ran on the build before the tidy-up (the `export` removals). The tidy-up changed types only: all 196 emitted `.js` files under `dist/` are byte-identical before and after it.
- `npm run format:check` reports six files this lane did not touch (`core/data.ts`, `ir/store.ts`, four in `src/typed`). Every file this lane changed is formatted.

## Machinery built in labs that duplicates a framework concept

`EffectRunner` reuses a body while the revisions of the resources it read are unchanged. That duplicates the core runtime's tracked inputs (`QueryRuntime` inputs and revisions). It lives in labs because its one user is a labs tutorial and this lane is a move, not a redesign.

## Left out, and what may be wrong in the brief

- The brief's line counts for `beginFrom` (362) and `verifySteps` (162) treat them as separable from the runner. They are not: they were the body of `verifyTransformationSteps` (see above).
- Analysis-, invariant- and property-level resource effects were deleted, not moved. They had no labs user, and the manager would need a framework extension point to host them from outside.
- The labs effect runner commits the resources before the contract, while the framework did both inside one `commit` after re-checking its evidence. If evidence goes stale between the two, the resources stay written. No labs path reaches that case.
- `Separation`, `SeparableAnalysis` and `PartsReport` are still exported (above).
- `registry.ts` and the contracts `README.md` changed although the brief does not list them.

## Later

- Split S2 of `analysis-manager.ts` (IRWB-079 §12).
