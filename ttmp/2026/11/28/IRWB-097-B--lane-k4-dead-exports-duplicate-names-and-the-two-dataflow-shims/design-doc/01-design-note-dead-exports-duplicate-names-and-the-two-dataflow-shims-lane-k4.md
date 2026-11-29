---
Title: 'Design note: dead exports, duplicate names and the two dataflow shims (lane K4)'
Ticket: IRWB-097-B
Status: active
Topics:
    - compiler
    - ir
    - framework
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane K4 of the IRWB-093 cleanup: remove the export of the 26 names in src/framework/core, ir, dataflow and contracts/differential.ts that nothing outside their own file imports (and delete the two that nothing uses at all), rename the four names this lane declares a second time (Derivation, Dependency, VersionRef, TransformationResult), and delete the two dataflow re-export shims by porting their importers to src/stdlib. The design lists every name with its new spelling, the two tests that assert the shims exist and how they change, and the evidence the lane reports."
LastUpdated: 2026-11-29
WhatFor: "Implementing and reviewing lane K4; the before numbers of the lane's two measurements."
WhenToUse: "Before changing what src/framework/core, ir, dataflow or contracts/differential.ts exports, or renaming an IR or core type."
---

# Design: dead exports, duplicate names, shims (lane K4)

## 1. The task (prompt context)

Lane K4 of the cleanup design (IRWB-093, `design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` §4, ticket IRWB-097-B). The brief's three items, quoted:

> In `src/framework/core/`, `ir/`, `dataflow/` and `contracts/differential.ts`:
> 1. **Dead exports:** remove the `export` of every name no file outside its module imports, and delete code nothing uses at all. Work from the census in the cleanup ticket's `various/02-census.json` (its "nobody" rows), and confirm each with `tsc` and the suites. A tests-only name that a test uses as real coverage stays (for example `differentialStats`).
> 2. **Duplicate names:** rename the copy in your files of the four names declared twice with different meanings: `Derivation` (`core/types.ts`; the other copy is `ir/derivation.ts`), `Dependency` (`core/records.ts`), `VersionRef` (`ir/types.ts`) and `TransformationResult` (`ir/types.ts`). Choose names that say what each is.
> 3. **The shims:** delete `src/framework/dataflow/lattices.ts` and `solver.ts`, porting their importers to `src/stdlib`.

**The input domain.** The lane's own files (`src/framework/core/*`, `src/framework/ir/*`, `src/framework/dataflow/*`, `src/framework/contracts/differential.ts`), plus the import lines of files that import from them, plus the four test files quoted in §5. The protected files (`strategy/chain.ts`, `relation.ts`, `check/*`, `passes/outcome.ts`), `contracts/`'s other files and the coordinator's IRWB-039 directory are not touched.

## 2. Before numbers (this lane's evidence)

Measured on the branch head before any change, with this ticket's scripts:

| Measurement | Command | Before |
|---|---|---|
| exported names in `src/framework` | `scripts/02-surface.mjs before` | **459** (51 files) |
| lines of `src/framework` | `scripts/02-surface.mjs before` | **13181** |
| defining symbols in this lane's files | `scripts/01-census.mjs before` | 193 |
| of those, rows nobody imports | `scripts/03-census-summary.mjs before` | **26** |

The census is IRWB-093's own script, copied here (`scripts/01-census.mjs`) and pointed at this ticket's `various/` so that the cleanup ticket's evidence is not overwritten; it resolves imports with the TypeScript checker and writes `various/census-<label>.json` / `census-report-<label>.md`. "Nobody" is the design's own term: the row's `users` map is empty, i.e. no file outside the defining file imports the name. A name that only other `src/framework` modules import is **not** in this set: it is used, so its `export` stays (for example `IRError`, `requireText`, `Json`, `Steps`).

## 3. The 26 names

Twenty-four keep their code and lose only the `export`; two are deleted because nothing at all uses them. The count of occurrences in the table is the name's occurrences in its own file (`scripts/03-census-summary.mjs`): 2 means the declaration and one use.

| File | Name | Occurrences in file | Action |
|---|---|---:|---|
| `core/types.ts` | `finite` | 4 | **delete** (only `positive` calls it, and nothing calls `positive`) |
| `core/types.ts` | `positive` | 2 | **delete** (nothing calls it) |
| `core/types.ts` | `PassPolicyCacheCandidate`, `PassPolicyResult`, `PassPolicyReuse` | 2, 3, 3 | de-export (used in `PassPolicy`'s hooks) |
| `core/records.ts` | `InputDependency`, `TaskDependency` | 2, 2 | de-export (members of the `Dependency` union) |
| `core/records.ts` | `KindDescriptor` | 2 | de-export (member of `DatabaseSnapshot.kinds`) |
| `core/runtime.ts` | `artifactKey` | 12 | de-export |
| `core/runtime.ts` | `CompilerOptions`, `RunOptions` | 2, 5 | de-export (parameter types of the exported runtime) |
| `core/sha256.ts` | `Sha256` | 5 | de-export (used by `sha256Parts`, `sha256Portable`) |
| `dataflow/analysis.ts` | `DataflowSpec`, `ReadSet`, `RegionFacts`, `readsTouched` | 3, 3, 5, 2 | de-export (`dataflow()`'s parameter and result shapes) |
| `dataflow/scoped.ts` | `Scope` | 2 | de-export (parameter of `walkDominatorTree`) |
| `ir/adapters.ts` | `compareRelations` | 2 | de-export (used by `project`) |
| `ir/attribution.ts` | `CreditGroup`, `CreditLink`, `CreditSide` | 2, 2, 3 | de-export (`creditLink`'s parameter and result shapes) |
| `ir/common.ts` | `nonempty` | 3 | de-export (used by `requireText`) |
| `ir/derivation.ts` | `DerivationRelation`, `LocalityPolicy` | 2, 2 | de-export (used by `DerivationStep`, `locality`) |
| `ir/traversal.ts` | `relationFilter` | 4 | de-export |
| `contracts/differential.ts` | `CaseComparison` | 2 | de-export (return shape of a spec's `compare`) |

De-exporting a type that an exported declaration mentions (`PassPolicyResult` in `PassPolicy.after`, `RegionFacts` in `DataflowResult.regions`, `Scope` in `walkDominatorTree`, `CreditGroup` in `creditLink`'s result) is legal and intended: with `declaration: true` TypeScript emits the interface in the `.d.ts` as a local declaration, and a caller who never names the type keeps working. The names become unnameable by import, which is the point — nothing names them.

One further dead import goes with it: `core/runtime.ts` imports `CacheExplanation` and never uses it (`npx tsc --noUnusedLocals` reports `runtime.ts(21,3): TS6196`). The import is removed. That flag reports nothing else unused in this lane's files, so there is no other dead code to delete here.

**Simplest alternative considered:** leave the `export` on names that only other `src/framework` modules import, which would shrink `src/framework`'s surface further but force those modules to stop importing across files (a merge of `ir/common.ts` into its users, `core/records.ts` into `runtime.ts`). Rejected: it is not a deletion of dead code, it is a restructuring of live code, and phases 2–4 move these modules anyway.

## 4. The four duplicate names

Each is a type this lane declares a second time with a different meaning from another `src/framework` file's same-named type. The other copy is another lane's (`ir/derivation.ts` and `passes/transformation.ts` stay as they are; `contracts/types.ts` is K2's).

| My file | Old name | New name | What it is | The other copy, which keeps its name |
|---|---|---|---|---|
| `core/types.ts` | `Derivation` | **`DerivationEdge`** | one source → target entity relation with a relation label, as the compilation database persists it (`DerivationRecord extends DerivationEdge` adds the run and invocation) | `ir/derivation.ts` `Derivation`: a producer's step record for one revision change |
| `core/records.ts` | `Dependency` | **`InvocationDependency`** | one dependency recorded on an invocation: an input key's fingerprint, or a task's exact artifact revision | `contracts/types.ts` `Dependency`: an analysis, property or resource dependency of a contract body |
| `ir/types.ts` | `VersionRef` | **`NamedVersion`** | an id and a version: the identity base of an IR adapter, its descriptor, and an IR-side predicate | `contracts/types.ts` `VersionRef`: a reference to a registered contract definition |
| `ir/types.ts` | `TransformationResult` | **`EditResult`** | what `IREdit.prepare()` / `commit()` return: the new artifact with its change set, correspondence and diagnostics | `passes/transformation.ts` `TransformationResult`: a pass's result with its evidence |

**Why these names.** `DerivationEdge` and `EditResult` name the object's shape at its use site (`records.ts` persists edges; `transactions.ts` returns the edit's result). `InvocationDependency` names whose dependency it is. For `ir/types.ts`'s `VersionRef`, a narrower name (`AdapterVersionRef`) fits its two in-framework users (`IRAdapter`, `AdapterDescriptor`) but misnames its two outside users: `src/labs/patterns.ts` and `src/labs/rewrites.ts` use it for the id and version of a rewrite rule or a pattern predicate. `NamedVersion` is what all four are. The alternative — declare the pair twice, once per user — adds a declaration rather than removing an ambiguity, so it was rejected.

**Importers outside this lane.** `src/labs/{lab,patterns,rewrites,types}.ts` and `src/labs/conformance/{02-ir-manipulation,03-strategy-contracts}.ts` import the two `ir/types.ts` names. Their bodies use the old spelling in many places, and this lane may change import lines only, so those six files get an **aliased import line** (`type EditResult as TransformationResult`, `NamedVersion as VersionRef`): the labs keep compiling and keep their own wording, and the renamed declaration is the only one in the framework. No test imports any of the four names, so no test changes for this item.

## 5. The two shims

`src/framework/dataflow/lattices.ts` (10 lines) re-exports `src/stdlib/lattice/lattices.ts`; `src/framework/dataflow/solver.ts` (10 lines) re-exports `src/stdlib/flow/solve.ts`. Both were the temporary half of a move done in IRWB-048-B and IRWB-053-A ("so every caller of the dataflow layer keeps its import"). Their importers, all of them:

| Importer | Line today | Change |
|---|---|---|
| `src/framework/dataflow/index.ts` | `export * from './lattices.js'`, `'./solver.js'` | both lines removed |
| `src/framework/dataflow/analysis.ts` (this lane) | `./lattices.js`, `./solver.js` | import from `../../stdlib/lattice/lattices.js` and `../../stdlib/flow/solve.js` |
| `src/typed/analyses.ts` | `../framework/dataflow/lattices.js`, `../framework/dataflow/solver.js` | `../stdlib/lattice/lattices.js`, `../stdlib/flow/solve.js` |
| `src/workbench/workbench.ts` | `../framework/dataflow/lattices.js` | `../stdlib/lattice/lattices.js` |
| `tests/framework/ext-e4.test.mjs` | `dist/framework/dataflow/index.js` (`lattice`, `solve`, `DataflowError`, `I32_MAX` among others) | one import line becomes two: `dataflow`, `flowGraphOf` from the framework layer; `lattice`, `solve`, `DataflowError`, `I32_MAX` from `dist/stdlib/index.js` |
| `tests/stdlib/graph.test.mjs` | `dist/framework/dataflow/solver.js` (`depthFirst as solverDepthFirst`) | `dist/stdlib/flow/solve.js` |
| `tests/stdlib/solve.test.mjs` | `dist/framework/dataflow/index.js` (`solve as frameworkSolve`, `DataflowError as FrameworkError`)
 | `dist/stdlib/index.js`; see below |
| `tests/stdlib/lattice.test.mjs` | `dist/framework/dataflow/index.js` (dynamic) | `dist/stdlib/index.js`; see below |

**The two tests that assert the shims exist** are the point of this item and change with it; everything they assert about behaviour stays.

- `tests/stdlib/solve.test.mjs`, `solve: the framework dataflow layer re-exports the library solver, one copy not two` asserts `frameworkSolve === solve` and `FrameworkError === DataflowError`. After the deletion the framework layer exports neither, so the test instead asserts that it exports neither (`solve` and `DataflowError` absent from the module's exports) while the library exports them: the claim it was making — one copy, not two — is now the stronger one that there is no second path to the solver. The rest of the file, including every fixpoint assertion, is untouched.
- `tests/stdlib/lattice.test.mjs`, `the framework re-exports these lattices, so there is one copy` asserts that nine lattice names reachable through the framework layer are the library's objects. It becomes the same claim in the negative: the framework dataflow layer exports none of the nine, and the library's nine are the only copy. The other lattice-law tests are untouched.

**Simplest alternative considered:** keep the two shims as deprecated files. Rejected: the design's §4 K4 names them, and the dependency is already one-way (framework → stdlib); a re-export file that one framework file and two domains import is exactly the indirection the cleanup removes. A stale sentence is left in `src/stdlib/index.ts` (the comment at line 44 says `depthFirst` "stays reachable … through the framework dataflow layer that re-exports the whole solver"): that file is outside this lane's set, so the report records it for the coordinator rather than editing it.

## 6. What this lane does not do

- It does not touch the protected files, `passes/`, `strategy/`, `check/`, `relation.ts`, the other files in `contracts/` or `src/stdlib/`.
- It does not move the labs' wording to the new names (import lines only, §4), and it does not touch labs' behaviour — K2 owns those files, and the six aliased import lines are the lane's only edits there.
- It does not delete names that only other `src/framework` modules import (§3's alternative), nor any tests-only name: `differentialStats`, `setDifferentialReuse`, `runDifferentialAsync`, `flowGraphOf`, `ref`, `sha256Portable`, `sha256Implementation`, `revisionOf`, `validateOnce`, `driveAsync`, `wait`, `byText`, `correspondenceFromDerivation`, `AdapterRegistry`, `deserializeIR`, `project`, `ContractRegistry` and `verdictOf` all stay; every one of them is imported by a test that tests the thing itself.
- **Later:** a follow-up can drop the aliases in `src/labs/` once K2's lane has the labs' wording in hand, and can fix the comment in `src/stdlib/index.ts`.

## 7. How the lane is checked

- `npm run build` and `npm run check` clean; `node tools/build-site.mjs` (this lane changes `src/framework/`); Prettier on the files it writes (`npm run format:check` covers `src/**/*.ts`).
- The baselines oracle: `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` prints `no differences` (RV32 image hashes, instruction counts and edit records under r0, O2 and `speed`; every Tix program's CUDA source and `optimizeTix` revisions). Verified clean on this worktree at the branch head before the first change.
- The suites: `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/tensor/*.test.mjs` minus `*-gpu.test.mjs`.
- The after numbers of §2, and every changed test listed with what changed (names, import paths and call shapes only, never what it asserts).
