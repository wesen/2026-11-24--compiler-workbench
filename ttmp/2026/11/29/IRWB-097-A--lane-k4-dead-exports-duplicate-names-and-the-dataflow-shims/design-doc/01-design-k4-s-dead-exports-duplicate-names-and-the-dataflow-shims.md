---
Title: "Design: K4's dead exports, duplicate names and the dataflow shims"
Ticket: IRWB-097-A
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
Summary: "Which of the census's nobody-rows in core/, ir/ and dataflow/ lose their export or die, the new names for the four duplicate declarations, and how the two dataflow re-export shims disappear with their importers ported to the standard library."
LastUpdated: 2026-11-29T10:55:00.000000000-05:00
WhatFor: "Briefing and reviewing lane K4 of IRWB-093's cleanup."
WhenToUse: "Before changing the export surface of src/framework/core, ir, dataflow or contracts/differential.ts."
---

# K4: dead exports, duplicate names and the dataflow shims

K4 sweeps `src/framework/core/`, `src/framework/ir/`, `src/framework/dataflow/` and `src/framework/contracts/differential.ts`. The census (re-run into this ticket, `scripts/01-census.mjs`, output `various/02-census.json`) reproduces the coordinator's exactly: 457 framework rows, 91 "nobody" rows, **26 of them in K4's files** (`scripts/02-nobody-count.mjs` prints the split). Every deletion below is confirmed by `tsc` and the suites; the baselines must print `no differences`.

## 1. Dead exports: the 26 "nobody" rows

A name with no importer anywhere outside its own file either loses its `export` (something in its own file still uses it) or is deleted (nothing uses it at all). Two die; twenty-four lose their `export`.

| Name | File | Verdict | Internal user that keeps it alive |
|---|---|---|---|
| `finite` | `core/types.ts` | **delete** | only `positive` calls it |
| `positive` | `core/types.ts` | **delete** | nobody |
| `PassPolicyCacheCandidate` | `core/types.ts` | unexport | `PassPolicy.reuse`'s `candidate` parameter |
| `PassPolicyResult` | `core/types.ts` | unexport | `PassPolicy.after`'s `result` parameter |
| `PassPolicyReuse` | `core/types.ts` | unexport | `PassPolicy.reuse`'s return type |
| `InputDependency` | `core/records.ts` | unexport | the `Dependency` union in the same file |
| `TaskDependency` | `core/records.ts` | unexport | the `Dependency` union in the same file |
| `KindDescriptor` | `core/records.ts` | unexport | `DatabaseSnapshot.kinds` |
| `artifactKey` | `core/runtime.ts` | unexport | the runtime's artifact maps |
| `CompilerOptions` | `core/runtime.ts` | unexport | the `Compiler` constructor |
| `RunOptions` | `core/runtime.ts` | unexport | `beginRun`'s parameter |
| `Sha256` | `core/sha256.ts` | unexport | `sha256Parts`'s implementation |
| `DataflowSpec` | `dataflow/analysis.ts` | unexport | `dataflow`'s parameter and `DataflowAnalysis.spec` |
| `ReadSet` | `dataflow/analysis.ts` | unexport | `DataflowSpec.reads`, `readsTouched` |
| `readsTouched` | `dataflow/analysis.ts` | unexport | the `dataflow` body |
| `RegionFacts` | `dataflow/analysis.ts` | unexport | `solveRegion`'s return, `DataflowResult.regions` |
| `Scope` | `dataflow/scoped.ts` | unexport | `scopedWalk`'s parameter |
| `compareRelations` | `ir/adapters.ts` | unexport | the relation sort in the same file |
| `CreditGroup` | `ir/attribution.ts` | unexport | `creditLink`'s return type |
| `CreditLink` | `ir/attribution.ts` | unexport | `creditLink`'s parameter |
| `CreditSide` | `ir/attribution.ts` | unexport | `creditLink`'s parameters |
| `nonempty` | `ir/common.ts` | unexport | `requireText`'s guard |
| `DerivationRelation` | `ir/derivation.ts` | unexport | `DerivationStep.relation` |
| `LocalityPolicy` | `ir/derivation.ts` | unexport | `makeDerivation`'s parameter |
| `relationFilter` | `ir/traversal.ts` | unexport | three calls in the same file |
| `CaseComparison` | `contracts/differential.ts` | unexport | `DifferentialCheck.compare`'s return type |

Unexporting a type that a still-exported same-file declaration mentions is safe for declaration emit: `tsc` writes the type into the `.d.ts` without `export`. Tests import built `dist/`; the census resolves those imports to source, so no test reaches a name this table unexports — the suites confirm.

`differentialStats` and the other tests-only names are not in this table: tests import them, and they stay.

## 2. The four duplicate names

Each copy below is the one in K4's files; the other copy (in `contracts/types.ts` or `passes/transformation.ts`, K2's and K1's files) keeps its name.

| Old name | File | New name | Why the name says what it is |
|---|---|---|---|
| `Derivation` | `core/types.ts` | **`DerivationEdge`** | one edge of the runtime's provenance graph: `source` and `target` entity refs with a `relation`; `DerivationRecord` adds the invocation and run |
| `Dependency` | `core/records.ts` | **`InvocationDependency`** | the input or task dependency an invocation records, reused to explain and invalidate cache entries |
| `VersionRef` | `ir/types.ts` | **`IRVersionRef`** | the `{id, version}` identity of a versioned IR-layer component: adapters, adapter descriptors, labs' rewrite rules and pattern predicates |
| `TransformationResult` | `ir/types.ts` | **`EditResult`** | what applying an IR edit answers: the artifact, the change set, the correspondence and the diagnostics; the IR layer's `EditOptions`/`IREdit` all return it |

`DerivationEdge` and `InvocationDependency` live entirely inside `core/` (records and runtime); no import line outside the framework moves. `IRVersionRef` and `EditResult` are imported by `src/labs` (`rewrites.ts`, `patterns.ts`, `types.ts`, `lab.ts`, `conformance/02`, `conformance/03`) and by `ir/transactions.ts`; those importers' occurrences are **type-name positions only** — the brief's "import lines only" cannot hold for a rename, and aliasing the old name back (`import {IRVersionRef as VersionRef}`) would keep the ambiguity the rename exists to remove. Every out-of-scope edit is a type reference; `tsc` proves nothing behavioural moved.

The `ir/derivation.ts` `Derivation` (format version, label, steps) is the one Typed, Tix and the passes import; it keeps the plain name.

## 3. The dataflow shims

`dataflow/lattices.ts` and `dataflow/solver.ts` are `export *` re-export shims over `src/stdlib/lattice/lattices.ts` and `src/stdlib/flow/solve.ts` (IRWB-048-B, IRWB-053-A). Both are deleted, and `dataflow/index.ts` stops exporting them. Their importers move to the library directly — the dependency keeps running one way, framework → library:

- `src/framework/dataflow/analysis.ts`: `Lattice` from `../../stdlib/lattice/lattices.js`, `solve`, `FlowGraph`, `Solution` from `../../stdlib/flow/solve.js`.
- `src/typed/analyses.ts`: `intervalLattice`, `mapLattice`, `setLattice`, `Interval` and `FlowGraph` — import paths only.
- `src/workbench/workbench.ts`: `intervalLattice`, `mapLattice`, `setLattice` — import path only.
- `tests/framework/ext-e4.test.mjs`: `lattice`, `I32_MAX` from the lattice library, `solve`, `DataflowError` from the solver library; `dataflow` and `flowGraphOf` stay on the dataflow barrel.
- `tests/stdlib/graph.test.mjs`: `depthFirst` (used as `solverDepthFirst`) from the solver library; the test keeps its assertion and its name changes to say "the solver" instead of "the framework solver".

Two tests exist only to assert the shims themselves — that the framework re-export is the same function object as the library's. The shims' deletion is the change they were written to guard, so they are removed with them, and their imports with them:

- `tests/stdlib/lattice.test.mjs`: `the framework re-exports these lattices, so there is one copy`.
- `tests/stdlib/solve.test.mjs`: `solve: the framework dataflow layer re-exports the library solver, one copy not two`, and the header bullet that promises it.

Everything else those files assert stays untouched.

## 4. What this must not change

The RV32 and Tix baselines (`02-baselines.mjs check` → `no differences`), every suite's assertions, the protected files (`strategy/chain.ts`, `relation.ts`, `check/*`, `passes/outcome.ts`), and `contracts/` outside `differential.ts`. Numbers before/after: exported names (c0-laws reports 459 before), `src/framework` lines (13,181 `.ts` lines before), the census's K4 nobody count (26 before, `scripts/02-nobody-count.mjs`).
