---
Title: 'Design note: delete the Typed definition memo maps (lane 3C-2)'
Ticket: IRWB-112-A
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
Summary: "Why the eight Typed definition memo maps can be deleted now that the registry accepts a second definition with an equal descriptor (3C-1, IRWB-109), what each deleted map keyed, the soundness check that each factory's version names every value its closures capture (with the one exception, imageLowering, and why it is still safe), the two identity tests that must change and how, the two new tests, the side effects to measure (one pipeline run before and after; no WeakMap keyed by a definition across calls), and the baseline exposure."
LastUpdated: 2026-11-30T00:10:00-05:00
WhatFor: "Reviewing the deletion before it is made: what is deleted, why it is safe, what is measured, what changes in the tests."
WhenToUse: "Before reviewing or merging the 3C-2 changes; when asking why a memo map was deleted or why a test changed."
---

# Design note: delete the Typed definition memo maps (lane 3C-2)

Written against base `5903748` (wave 1 merged). Lane: guide section 7.3. Scope: the eight memo sites and the tests named in the brief; nothing in `src/framework/`.

## 1. What changes and why it is safe now

The eight module-level maps gave the contract registry one object per id and version, because the registry refused a second object under a key it held. 3C-1 (IRWB-109, merged) changed the rule: a second definition is accepted when its descriptor's canonical text equals the first's, and the registry returns the first. A descriptor (`describeDefinition`, `definitions.ts:228`) is id, version, description, category and the definition's data with every function replaced by `'[implementation]'` and every referenced definition replaced by `{id, version}`. So two independently built definitions are equal exactly when their names, versions, descriptions and non-function data agree — and the factories put a hash of every captured parameter into the version (guide 2.5).

Each factory therefore builds its definition on every call, and these maps are deleted:

| Map | File:line | Factory | Key (today) |
|---|---|---|---|
| `contracts` | `typed/passes.ts:277` | `optimizationContract` | the check's version |
| `strongChecks` | `typed/cases-strong.ts:361` | `meaningKeptStrong` | `canonicalJson` of its parameters |
| `contracts` | `typed/cases-strong.ts:466` | `strongOptimizationContract` | the check's version |
| `imageChecks` | `typed/backend/run.ts:350` | `imageAgrees` | `canonical({count, seed, inputs, limit, imageLimit})` |
| `loweringContracts` | `typed/backend/run.ts:418` | `loweringContract` | the check's version |
| `machContracts` | `typed/backend/steps.ts:576` | `selectionContract` | `canonical({…})` |
| `lowerings` | `typed/backend/compile.ts:535` | `imageLowering` | `` `${facts} ${contract.version}` `` |
| `meaningChecks` | `typed/evaluate.ts:582` | `meaningKept` | `configurationKey({count, seed, inputs, limit, roots})` |

`meaningChecks` belongs to 3B's file in the guide's ownership table (finding 14), but 3B is deferred in this lean phase and the brief assigns it to this lane. **`caseCache` (`cases-strong.ts:363`) stays**: it is a result cache (version 2's generated cases by origin revision and parameters, cleared past 64), not a definition memo, and version 2's check declares no `baselineKey`, so it is that check's only reuse.

The deletion is purely of the memo lookup; every factory keeps computing its key, because the key's hash *is* the version that names the captured parameters.

## 2. The soundness check: does each version name every captured value?

The registry's content rule is sound only when equal descriptors imply equal behaviour, i.e. when the version distinguishes every value the definition's closures capture. Verified per factory at this base:

| Factory | Version | Captures | Named? |
|---|---|---|---|
| `meaningKept` | `` `1+${hash(key)}` ``, key = `configurationKey({count, seed, inputs, limit, roots})` | `count`, `seed`, `inputs` (cloned into `caseInputs`), `limit`, `roots`; the `WeakMap`s and `workerParams` derive from these | yes |
| `optimizationContract` | `check.version` (the `meaningKept` version) | only the check | yes |
| `meaningKeptStrong` | `` `2+${hash(key)}` ``, key = `canonicalJson({generator: 'strong-1', count, extra, coverage, divergence, layout, seed, inputs, limit, roots})` | all of those, plus the per-call `originFinished` WeakMap (created inside the definition) | yes |
| `strongOptimizationContract` | `check.version` | only the check | yes |
| `imageAgrees` | `` `1+${hash(key)}` ``, key = `canonical({count, seed, inputs, limit, imageLimit})` | those five | yes |
| `loweringContract` | `check.version` (the `imageAgrees` version) | only the check | yes |
| `selectionContract` (`rv32.mach-agrees`, `rv32.select`) | `` `1+${hash(key)}` ``, key = `canonical({count, seed, inputs, limit, imageLimit})` | those five | yes |

**The one exception to report: `imageLowering` (`compile.ts`).** The framework `CrossTransformation` it builds has the constant version `'1'`, which does not name the captured `check` parameters or the `facts` mode. It is still safe, because a framework transformation is never registered in a `ContractRegistry` — only its `ensures` obligation, the v6 `typed.lower-rv32` from `loweringContract`, is, and that definition's version carries the parameter hash (checked: `passes/transformation.ts` and `bridge.ts` register nothing). Two `imageLowering` calls with *different* check parameters would produce two `typed.lower-rv32@1` transformation objects with *different* descriptors (the descriptor keeps the ensures invariant's version); if a future lane ever registers the framework transformation itself, that constant version becomes a clash. The clean fix (out of scope here, a framework change) would be to carry the check's version into the transformation's version; the brief forbids `src/framework/` edits, so this note records it instead.

## 3. Two identity tests change, two are added

The guide's section 7.3 line "Tests: none should change" holds only for tests that pin *behaviour*; three assertions pin the memo identity itself and must change with the lane (the brief's rule: update a test that asserts what the step is meant to change, and say why).

1. `tests/typed/meaning-memo.test.mjs:190`: `assert.equal(meaningKept({inputs: {f: {x: -0}}}), keys[1])` — **decided: the identity is no longer needed, and the test changes to compare content, not object.** The registry no longer requires one object per id and version (3C-1), and nothing else does: `SPECS` (`differential.ts:145`) is a `WeakMap` filled per object by `differential()` and read with the object the caller holds (the worker builds a fresh `meaningKept(job.params)` per job, `meaning-worker.ts:54`), so it works with per-call objects; `REUSE` keys by content. The alternative — keeping identity by another means (a hidden memo elsewhere) — would reintroduce exactly the content-keyed table the round calls a defect, only less visibly. The test keeps its purpose (that `-0` and the other special f32 values select distinct case configurations) by asserting the definitions' **versions** are distinct, and that equal parameters give equal versions. `new Set(keys).size` still holds trivially (distinct objects), so it is replaced by version comparisons throughout.
2. `tests/typed/lowering.test.mjs:44`: `assert.equal(contract, B.loweringContract())` — identity of the v6 contract. Changes to descriptor equality: same id and version (the version carries the check's parameter hash).
3. `tests/typed/lowering.test.mjs:48-49`: `assert.equal(B.imageLowering(), t)` / `assert.notEqual(B.imageLowering({count: 3}), t)` — identity of the CrossTransformation. Changes to: equal parameters give a transformation whose obligation names the same check version (the transformation's own version is constant, so the distinguishing content is the ensures invariant's version); a different check parameter gives a different invariant version.

Two new tests (the guide's todo, restated by the brief):

4. `optimizationContract(p)` twice on one `Program`'s manager: two `apply` calls (or one `apply` and one `pipeline`-style registration) against one manager succeed — today only because the map returns the first object.
5. `lowerImageChecked` twice with equal parameters on one manager: both succeed (the second registration of `typed.lower-rv32` and `rv32.image-agrees` is accepted by content).

Both go in `tests/typed/lowering.test.mjs`'s file family; see the report for the exact placement.

## 4. Side effects to check, and how

**A construction per call.** Each factory call now builds a definition instead of a map hit; the guide measured a miss at 0.0–0.4 ms more than a hit, and each call site runs once per pipeline run or lowering. Measured directly: `scripts/01-pipeline-time.mjs` times `Program.pipeline('O2')` + `lowerToImage` + `lowerImageChecked` on chess-search, median of 5 rounds, before and after the change. Base (before): pipeline 4159.3 ms, `lowerToImage` 411.5 ms, `lowerImageChecked` 1274.9 ms.

**A `WeakMap` keyed by a definition object.** Checked the two the guide names: `SPECS` (`differential.ts:145`) keeps working per object as above; the worker's `differentialSpec(meaningKept(job.params))` builds its spec per job and reads it with the same object. `caseCache` (`cases-strong.ts`) is keyed by strings, not objects, and stays. `originFinished` (version 2) is created inside the definition, so per-call construction makes one per call — used only within one check run, which is its scope today.

**Baseline exposure.** `lowerToImage` and `Program.pipeline` build these definitions; a construction that differed from the memoized one would change an image or the census. The construction is unchanged code: the same `differential(...)`/`defineTransformation(...)`/`transformation({...})` literals over the same captured values, only without the memo lookup around them. The oracle must print `no differences`; if it does not, the lane reports, not re-records.

## 5. What is explicitly not done

- No framework change (the registry stays as 3C-1 left it; `imageLowering`'s constant version is recorded above, not fixed).
- The five paired v6 contracts stay (guide 7.4: an obligation-model change for phase 5).
- `caseCache` stays (a result cache; a later client of 3B's queries).
- 3B's queries, 3R, S2: deferred in this lean phase; nothing here depends on them.
