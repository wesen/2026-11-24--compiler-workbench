---
Title: 'Design: shrinking the framework before phases 2-4'
Ticket: IRWB-093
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
Summary: "Why part of the framework can be shrunk before phases 2-4, the census that says what is unused, the rules for deleting, and four lanes with disjoint files: the old pass spelling, the labs-only contract surface, the unused strategy node kinds, and a sweep of dead exports and duplicate names."
LastUpdated: 2026-11-29T10:21:41.874572799-05:00
WhatFor: "Briefing and reviewing the cleanup lanes of IRWB-093."
WhenToUse: "Before changing what the framework exports, or deleting from it."
---
# Shrinking the framework before phases 2–4

The consolidation round (IRWB-079) measures itself by deletion: at least a third fewer exported names in `src/framework` than at its start (404), and fewer lines. After phase 0 and phase 1 the count stands at **459**, higher than at the start. That is expected, because phase 1 added the evidence types beside the old ones and phase 5 was where the deletions were planned. The user asked whether the framework can be shrunk now, before phases 2 to 4, and then asked for the cleanup. This document says which deletions are independent of phases 2 to 4, why, and how they are split into lanes.

## 1. What depends on phases 2–4, and what does not

A deletion can happen early only if nothing that replaces it still has to be built. The design's phase 5 (IRWB-079 §7.2) has four lanes, and they split cleanly on that test.

| Deletion | Waits for | Why |
|---|---|---|
| The old pass spelling (`PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync`, `gatedBy`) — design lane 5A | nothing | its replacement, `transformation` and `applyTransformation`, has existed since v7; only one source caller, two tools and the tests still use the old names |
| The labs-only contract surface: effects, objectives, the v6 transaction path (`beginTransformation`, `TransformationTransaction`) — part of 5C, decision D7 | nothing | no domain uses it (census below); labs and tests do |
| The six plan node kinds no domain builds (`conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint`) — part of 5C, with split S3 | nothing | the domains build plans from `sequence`, `attempt`, `apply`, `fork`/`chooseBest`, `repeatUntilStable` and `require` only |
| Dead exports, duplicate type names, the two dataflow re-export shims — part of 5C | nothing | a name no file imports can lose its `export`; a duplicate name is a rename |
| The bridge and domain registries; `applyTransformation*` and `execute*` → `run`/`runSync` — 5B | **2A** | `run` and `seq` are phase 2's |
| `CheckResult`, `Assurance`, `assuranceOf` — 5D | **2A/2C and the workbench** | consumers still read them; 1D moved the error codes, not the views |
| The private caches of `differential.ts`, the nine memos, the paired v6 contracts | **3B, 3C** | they are replaced by queries and content-identified definitions |
| The two hand-written backend compositions, Typed's pipeline loops | **2B, 2D** | replaced by `seq` |

So roughly half of phase 5 can run now. The other half is the payoff of phases 2 and 3, and stays there.

## 2. The census, on the merged branch

Lane 0B's census (IRWB-080) was re-run on `research/r5` after phase 1 (`scripts/01-census.mjs`, output `various/02-census.json` and `03-census-report.md`). It resolves imports with the TypeScript checker, so a name counts as used only where a file imports it. Of the **457** defining symbols in `src/framework`:

| Used by | Symbols |
|---|---:|
| nobody (no import anywhere outside the defining file) | 91 |
| other framework modules only | 151 |
| labs and tests only | 65 |
| tests only | 28 |
| at least one domain (Typed, Tix, workbench) | 122 |

The census's own caveats hold: computed and dynamic uses are listed but not resolved, and a type that is imported only to be re-exported counts as used. So the census selects candidates; each lane confirms a deletion with the compiler and the suites.

Two groups among the unused names are **not** dead and are protected:

- **Phase 2's inputs.** `src/framework/strategy/chain.ts` (the spike's `seq`, `run`, `Certificate`), `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` were built in phases 0 and 1 for phase 2 to adopt. Their names are unused because phase 2 has not run.
- **Test-only entry points that test real behaviour** — for example `differentialStats` and `setDifferentialReuse`, which the meaning-check tests use to observe the cache. A tests-only name stays unless the test exists only to test the thing being removed.

## 3. Rules for every lane

1. **A move, not a rewrite.** The baselines print `no differences`; every suite passes; `npm run check` is clean; `node tools/build-site.mjs` builds. A changed test is reported with its before and after, and may change only names, import paths and call shapes, never what it asserts.
2. **Delete only what the compiler confirms.** A candidate from the census is deleted, or loses its `export`, when `tsc` and the suites still pass without it. A name that a test uses as real coverage stays.
3. **Protected:** everything in section 2's first group, and the domains' behaviour.
4. **Labs keep working.** What labs use and no domain uses moves to `src/labs/` with its user, or labs are ported to the framework's current API; labs' tests (`tests/labs/`) pass.
5. **Report two numbers before and after:** exported names (`tests/framework/c0-laws.test.mjs` reports it) and lines of `src/framework`, and the census's "nobody" count for the files the lane owns.

## 4. Lanes

The lanes own disjoint source files. Tests that mention two lanes' names may conflict textually; the coordinator resolves those at merge.

### K1: the old pass spelling (design lane 5A)

`definePass`, `applyPass` and `applyNativePassSync` are the v6 spelling of a transformation and its application; `PassSpec`, `PassLike`, `asTransformation` and `gatedBy` are their types and adapters. Since v7 every transformation is written with `transformation` and applied with `applyTransformation`. The old names have one source caller, `src/tensor/index.ts:76` (`tixAlgorithm(pass: PassLike<Module>)`), two tool callers (`tools/mutation-score.mjs`, `tools/mutation-score-candela.mjs`), and about 107 mentions in 27 test files (`definePass` 19 in 5 files, `applyPass` 59 in 14, `applyNativePassSync` 29 in 8).

The lane deletes them: most of `src/framework/passes/define-pass.ts` (its `publishAccepted` and `Held` stay, since the runner uses them), the old-spelling parts of `passes/transformation.ts`, their exports from `passes/index.ts`, and the bridge's `PassLike` parameter (`passes/bridge.ts`) becomes a `Transformation`. It ports the three callers and rewrites the tests to `transformation` and `applyTransformation`, keeping every assertion.

**Files:** `src/framework/passes/define-pass.ts`, `transformation.ts` (the old spelling only), `index.ts`, `bridge.ts` (the parameter type only); `src/tensor/index.ts` (`tixAlgorithm` only); the two tools (the call sites only); the test files that mention the old names (those mentions only).

### K2: the labs-only contract surface (part of 5C; D7)

The v6 contract layer's effects (`defineEffect`, `EffectDefinition`, `MemoryResources`, `ResourcePort`), objectives (`defineObjective`, `ObjectiveDefinition`, `evaluateObjective`) and transaction path (`beginTransformation`, `beginFrom` at 362 lines and `verifySteps` at 162, `TransformationTransaction`) are used by `src/labs/` and tests only. The runner discharges contracts through `verifyTransformationSteps` and the publication handle (1A), not through the transaction path.

The lane moves this surface out of the framework: either into `src/labs/` with its users, or by porting labs' uses to the framework's current API (the runner, `contractCheck`) and deleting it. It also confirms with the census which `contracts/types.ts` names become unused, and removes their `export` or the name. Properties and facts stay (D7). **Decision point:** if labs' experiments depend on the transaction path in a way the runner cannot express, the lane keeps the path, moves only effects and objectives, and reports why.

This lane also prepares split S2 (IRWB-079 §12): with the transaction path gone, `analysis-manager.ts` is the analysis cache, facts and proofs, preservation, correspondence validation and records. The split itself is not this lane's.

**Files:** `src/framework/contracts/analysis-manager.ts`, `definitions.ts`, `types.ts`, `effects.ts`, `index.ts`; `src/labs/*`; `tests/framework/contracts.test.mjs`, `separable-analysis.test.mjs` and the other tests that use the moved names (those uses only); `tests/labs/`.

### K3: the strategy interpreter's unused kinds (part of 5C, with split S3)

`src/framework/strategy/interpreter.ts`'s `executeSteps` is 737 lines dispatching over 19 plan node kinds. Six have no domain builder: `conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint` (census; builders used by tests and labs only). The lane turns the dispatch into a table of handlers, one function per kind (S3), and moves the six kinds' handlers, builders, IR types and validation to `src/labs/` as an extension the interpreter accepts — or deletes them if labs do not use them. It also removes the `export` of `strategy/ir.ts`'s 19 unused types where `tsc` allows.

**Files:** `src/framework/strategy/interpreter.ts`, `ir.ts`, `builders.ts`, `validation.ts`, `editing.ts`, `index.ts` (not `chain.ts`, which is protected); new files under `src/labs/` for the moved kinds; the strategy tests.

### K4: dead exports, duplicate names, shims

What remains in the framework's other directories: `src/framework/core/`, `ir/`, `dataflow/`, and `contracts/differential.ts`.

1. Remove the `export` of every name no file outside its module imports, and delete code nothing uses at all, by the census and confirmed by `tsc`.
2. Rename the four names declared twice with different meanings: `Derivation` (`core/types.ts` and `ir/derivation.ts`), `Dependency` (`core/records.ts` and `contracts/types.ts`), `VersionRef` (`ir/types.ts` and `contracts/types.ts`), `TransformationResult` (`ir/types.ts` and `passes/transformation.ts`). Rename the copy in K4's files; the other copy is in K1's or K2's files and stays as it is.
3. Delete the dataflow re-export shims `src/framework/dataflow/lattices.ts` and `solver.ts`, porting their importers to `src/stdlib`.

**Files:** `src/framework/core/*`, `ir/*`, `dataflow/*`, `contracts/differential.ts`; importers' import lines anywhere (import lines only).

## 5. Cells

| Lane | Ticket | Cells | Why |
|---|---|---|---|
| K1 | IRWB-094 | Codex Sol medium; Pi GLM 5.3 high | wide and mechanical, 27 test files |
| K2 | IRWB-095 | Opus | the labs decision is a judgement, and `analysis-manager.ts` is 2,143 lines |
| K3 | IRWB-096 | Codex Astra medium | an interpreter refactor with an extension point |
| K4 | IRWB-097 | Pi GLM 5.3 high; Pi DeepSeek Flash xhigh | many small, independent edits |

## 6. What this does not do

It deletes nothing phase 2 or 3 will replace, and it does not split `analysis-manager.ts` (S2), the workbench factories (S5) or the tensor emitters (S6). Those stay in their phases. A lane that finds it needs a file outside its set stops and reports.
