---
Title: Report
Ticket: IRWB-097-B
Status: active
Topics:
    - compiler
    - ir
    - framework
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane K4 (IRWB-093 cleanup) closed: 26 dead exports removed from src/framework/core, ir, dataflow and contracts/differential.ts (one name kept with the compiler's reason), the four duplicate names renamed in this lane's declarations, the two dataflow re-export shims deleted. Exported names 459 -> 433, lines 13181 -> 13158, the census's nobody rows in these files 26 -> 1; baselines no differences; all suites green."
LastUpdated: 2026-11-29
WhatFor: "The lane's acceptance evidence and the list of what changed, for the coordinator's merge of lanes K1-K4."
WhenToUse: "While merging IRWB-097-B, or when a later phase asks why these names are spelled this way."
---

# Report: lane K4, dead exports, duplicate names and the two dataflow shims

Ticket `ttmp/2026/11/28/IRWB-097-B--lane-k4-dead-exports-duplicate-names-and-the-two-dataflow-shims/`; design note
`design-doc/01-design-note-dead-exports-duplicate-names-and-the-two-dataflow-shims-lane-k4.md`; diary
`reference/01-diary.md` (4 steps); scripts `scripts/01-census.mjs` (the census, run as `before` and `after`),
`scripts/02-surface.mjs` (exported names and lines of `src/framework`), `scripts/03-census-summary.mjs` (the lane's
"nobody" rows). Last commit: **`aa0f340`** (`IRWB-097-B: 26 dead exports gone (one kept, tsc TS4053), four duplicates
renamed, two dataflow shims deleted; diary steps 2-4, after numbers`), preceded by `7286afb` (ticket, design note and
the before numbers).

## 1. Acceptance

### 1.1 The lane's own evidence

| Measurement | Before | After |
|---|---:|---:|
| exported names in `src/framework` (`scripts/02-surface.mjs`, the counting rule of `tests/framework/c0-laws.test.mjs`) | **459** (51 files) | **433** (49 files) |
| lines of `src/framework` (`scripts/02-surface.mjs`) | **13181** | **13158** |
| defining symbols in this lane's files (`scripts/01-census.mjs`) | 193 | 167 |
| rows nobody imports, in this lane's files (`scripts/03-census-summary.mjs`) | **26** | **1** |

The one remaining row is `core/records.ts` `CacheExplanation`. It became a nobody row *because* this lane removed a
dead import of it in `core/runtime.ts`, and it cannot then lose its `export`: `Queries.compare` (`query.ts:129`) and
`CompilationRun.explainCache` (`runtime.ts:598`) have no written return type, so the declaration emit must name the
interface and `tsc` refuses (`TS4053 ... but cannot be named`). It stays exported, with that reason written above it.

The census's whole-tree numbers, for reference: 583 → 557 defining symbols, 383 → 357 with no Typed or Tix import.

### 1.2 The baselines

`npm run build && node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` on the last commit:

```
no differences from …/IRWB-039--…/various/baselines/main.json
timing: inline on attention 0.562 -> 2.293 ms per application
```

(The timing line is informational and never compared; the baseline file is untouched.)

### 1.3 The suites (on the last commit)

| Suite | tests | pass | fail | skipped / todo |
|---|---:|---:|---:|---:|
| `tests/framework/*.test.mjs` + `tests/stdlib/*.test.mjs` | 340 | 339 | 0 | 1 todo |
| `tests/typed/*.test.mjs` | 265 | 263 | 0 | 2 skipped |
| `tests/workbench/*.test.mjs` | 35 | 34 | 0 | 1 skipped |
| `tests/tensor/*.test.mjs` minus `*-gpu.test.mjs` | 101 | 101 | 0 | — |
| `tests/labs/*.test.mjs` (not required; run because the lane touches six labs import lines) | 67 | 67 | 0 | — |

The 1 todo is the pre-existing `tests/framework/c0-laws.test.mjs` "…a third smaller than at the round start (404 names
by probe 01)" (`{ todo: 'IRWB-079 target, checked at the end of phase 5' }`); a todo test that does not hold is not a
failure, and its number is now 433. The 2/1 skips are pre-existing in those files.

`npm run check` (tsc) is clean; `node tools/build-site.mjs` built (`dist/site built in 602 ms: app.js 3586 KiB,
app.css 80 KiB, 50 projects, 17 chapters, 150 source files`); `npm run format:check` reports six files, all already
unformatted at the branch head and none touched here (`src/framework/core/data.ts`, `src/framework/ir/store.ts`,
`src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`).

## 2. What changed, file by file

### 2.1 Dead exports (24 lost their `export`, 2 deleted, 1 dead import removed)

| File | Change |
|---|---|
| `src/framework/core/types.ts` | de-exported `PassPolicyResult`, `PassPolicyCacheCandidate`, `PassPolicyReuse`; **deleted** `finite` and `positive` (nothing uses them; `positive` called `finite` only) |
| `src/framework/core/records.ts` | de-exported `InputDependency`, `TaskDependency`, `KindDescriptor` |
| `src/framework/core/runtime.ts` | de-exported `artifactKey`, `CompilerOptions`, `RunOptions`; removed the unused `CacheExplanation` import |
| `src/framework/core/sha256.ts` | de-exported `Sha256` (the streaming class; `sha256Parts`/`sha256Portable`/`sha256Implementation` stay exported) |
| `src/framework/dataflow/analysis.ts` | de-exported `DataflowSpec`, `ReadSet`, `RegionFacts`, `readsTouched` |
| `src/framework/dataflow/scoped.ts` | de-exported `Scope` |
| `src/framework/ir/adapters.ts` | de-exported `compareRelations` |
| `src/framework/ir/attribution.ts` | de-exported `CreditLink`, `CreditSide`, `CreditGroup` |
| `src/framework/ir/common.ts` | de-exported `nonempty` |
| `src/framework/ir/derivation.ts` | de-exported `DerivationRelation`, `LocalityPolicy` |
| `src/framework/ir/traversal.ts` | de-exported `relationFilter` |
| `src/framework/contracts/differential.ts` | de-exported `CaseComparison` |

No `passes/`, `strategy/`, `check/`, `relation.ts`, other `contracts/` file or `src/stdlib/` file is touched. Every
name that another `src/framework` module imports keeps its `export`, because it is used: `IRError`, `requireText`,
`revisionRef`, `sameCanonical`, `Json`, `Steps`, `driveSync`, `deepFreeze`, `Queries`, `Coverage`, `EntityRef`,
`IRSubgraph`, `WalkOptions`, and the rest of the census's "no external users but a framework importer" rows. Names a
test imports stay too (`differentialStats`, `setDifferentialReuse`, `runDifferentialAsync`, `flowGraphOf`, `ref`,
`sha256Portable`, `sha256Implementation`, `revisionOf`, `validateOnce`, `driveAsync`, `wait`, `byText`,
`correspondenceFromDerivation`, `AdapterRegistry`, `deserializeIR`, `project`, `ContractRegistry`, `verdictOf`).

### 2.2 Duplicate names

| File | Rename | Why that name |
|---|---|---|
| `src/framework/core/types.ts` | `Derivation` → **`DerivationEdge`** | one source→target entity relation as the database persists it; the other `Derivation` (`ir/derivation.ts`) is a producer's step record |
| `src/framework/core/records.ts` | `Dependency` → **`InvocationDependency`** | it is a dependency of one invocation (an input key or a task's exact revision); the other (`contracts/types.ts`) is a contract-body dependency |
| `src/framework/ir/types.ts` | `VersionRef` → **`NamedVersion`** | an id and a version of an IR adapter, its descriptor, or an IR-side predicate; the other (`contracts/types.ts`) is a reference to a registered contract definition. A narrower `AdapterVersionRef` fits two of its four users and misnames the labs' rewrite-rule/predicate identity |
| `src/framework/ir/types.ts` | `TransformationResult` → **`EditResult`** | what `IREdit.prepare()`/`commit()` and `EditOptions.verify` carry (artifact, change set, correspondence, diagnostics); the other (`passes/transformation.ts`) is a pass's result with evidence |

Each renamed declaration carries a doc comment naming the copy it is now distinguishable from. Follow-through:
`src/framework/core/records.ts` (imports `DerivationEdge`), `src/framework/core/runtime.ts` (imports
`InvocationDependency`, three uses), `src/framework/ir/transactions.ts` (`EditResult` in its import and three
signatures), `src/framework/ir/types.ts` (`IRAdapter`/`AdapterDescriptor extends NamedVersion`, `IREdit.prepare/commit`,
`EditOptions.verify`).

**The six labs files** — K2's files — changed on their import lines only, aliasing the new name to the labs' existing
spelling so no labs body changes: `src/labs/lab.ts`, `src/labs/patterns.ts`, `src/labs/rewrites.ts`,
`src/labs/types.ts`, `src/labs/conformance/02-ir-manipulation.ts`, `src/labs/conformance/03-strategy-contracts.ts`
(`type EditResult as TransformationResult`, `NamedVersion as VersionRef`). No test imports any of the four old names,
so no test changed for this item.

### 2.3 The shims

| File | Change |
|---|---|
| `src/framework/dataflow/lattices.ts` | **deleted** (10 lines: `export * from '../../stdlib/lattice/lattices.js'` and its comment) |
| `src/framework/dataflow/solver.ts` | **deleted** (10 lines: `export * from '../../stdlib/flow/solve.js'` and its comment) |
| `src/framework/dataflow/index.ts` | its two `export *` lines removed; still exports `analysis.js` and `scoped.js` |
| `src/framework/dataflow/analysis.ts` | `Lattice` from `../../stdlib/lattice/lattices.js`, `solve`/`FlowGraph`/`Solution` from `../../stdlib/flow/solve.js` |
| `src/typed/analyses.ts` | the lattices and `FlowGraph` now import from `../stdlib/lattice/lattices.js` and `../stdlib/flow/solve.js` (import lines only) |
| `src/workbench/workbench.ts` | the three lattices now import from `../stdlib/lattice/lattices.js` (import line only) |

Nothing else in `src`, `tests` or `tools` imports the two paths any more (`grep -rn
"framework/dataflow/\(lattices\|solver\)" src tests tools` finds only three historical comments).

### 2.4 Every changed test, and what changed in it

Names, import paths and call shapes only; no assertion about behaviour is weakened.

1. `tests/framework/ext-e4.test.mjs` — one import line becomes two:
   `{ lattice, solve, dataflow, flowGraphOf, DataflowError, I32_MAX } from '../../dist/framework/dataflow/index.js'`
   → `{ dataflow, flowGraphOf }` from `../../dist/framework/dataflow/index.js` and
   `{ lattice, solve, DataflowError, I32_MAX }` from `../../dist/stdlib/index.js`. No other line changes.
2. `tests/stdlib/graph.test.mjs` — `import { depthFirst as solverDepthFirst } from
   '../../dist/framework/dataflow/solver.js'` → `from '../../dist/stdlib/flow/solve.js'`. No other line changes.
3. `tests/stdlib/solve.test.mjs` — (a) the file's bullet "one copy, not two: the framework dataflow layer re-exports
   the library's own solver" becomes "one copy, not two: the library's own solver, and no second path to it through
   the framework"; (b) the import of `solve as frameworkSolve, DataflowError as FrameworkError` from
   `dist/framework/dataflow/index.js` is removed; (c) the test `solve: the framework dataflow layer re-exports the
   library solver, one copy not two`, which asserted `frameworkSolve === solve` and `FrameworkError === DataflowError`,
   becomes `solve: the library is the one copy of the solver, with no second path through the framework`, which
   asserts that `dist/stdlib/index.js` carries `solve` and `DataflowError` and that `dist/framework/dataflow/index.js`
   does not (`'solve' in fw === false`, `'DataflowError' in fw === false`). **Why:** the shim's re-export is what this
   lane deletes; the test's claim (one copy of the solver, not two) is kept and made stronger, since the framework
   layer can no longer offer a second path. Every fixpoint, widening, refusal and liveness assertion in the file is
   unchanged.
4. `tests/stdlib/lattice.test.mjs` — the test `the framework re-exports these lattices, so there is one copy`, which
   asserted that nine lattice names reached through `dist/framework/dataflow/index.js` equal the library's objects,
   becomes `the library is the one copy of the lattices, with no second path through the framework`, which asserts
   that none of the nine is exported by `dist/framework/dataflow/index.js` (`n in fw === false`). **Why:** same
   reason; the claim is the same one, stated against the layer that no longer re-exports. The lattice-law tests
   (commutativity, associativity, idempotence, bottom, widening, encode/decode) are unchanged.

No other test file changed.

## 3. What I left out, and what I think is wrong or missing in the brief

1. **`CacheExplanation` stays exported** (§1.1). The brief's rule ("remove the `export` of every name no file outside
   its module imports") cannot be applied to it: `tsc` refuses, and the alternatives (explicit return types on
   `Queries.compare` with `CacheExplanation` imported there, or inlining the shape) either keep the name imported or
   add duplication. So the lane's "nobody" count ends at 1, not 0.
2. **`src/stdlib/index.ts:44` carries a now-stale comment**: "The solver's own `depthFirst` … stays reachable through
   the module and through the framework dataflow layer that re-exports the whole solver." There is no such layer any
   more. That file is outside this lane's set, so it is reported, not edited; it is a one-line comment change for
   whoever owns `src/stdlib/` next.
3. **`depthFirst` is still not re-exported from `src/stdlib/index.ts`** (the graph module's `depthFirst` owns the
   name there). `tests/stdlib/graph.test.mjs` now imports it from `dist/stdlib/flow/solve.js`. Making the aggregate
   carry it under another name would be a different lane's decision.
4. **The census's "nobody" count is not stable under the lane's own edits** (§1.1): removing a dead import creates a
   new nobody row. The brief says "work from the census's nobody rows" — the after number is therefore measured on a
   re-run census (`scripts/01-census.mjs after`), not by subtracting.
5. **One merge hotspot to know about:** the other copies of two of the four names (`Dependency` and `VersionRef`) are
   both declared in `src/framework/contracts/types.ts`, which is K2's file (IRWB-093 §4 says so; the brief names only
   the file this lane renames in). If K2 deletes or moves that file's `VersionRef` in the same merge, the two lanes'
   diffs touch neighbouring lines there — but not the same lines.
6. **Aliased import lines in `src/labs/` are this lane's only edit outside its own files and the tests**; K2 owns
   those six files, and they may conflict textually at merge. If K2 would rather the labs' bodies say `EditResult`
   and `NamedVersion`, that is a follow-up, listed under "Later" in the design note.
7. **Not done, deliberately**: the design's §4 K4 also mentions "delete code nothing uses at all"; apart from
   `finite`/`positive` and one dead import, `tsc --noUnusedLocals` on the lane's files finds only one pre-existing
   unused parameter (`runtime.ts:298`'s `key` in an object-literal method, where the parameter documents the
   callback's shape). It is not dead code the lane created, so it stays.
