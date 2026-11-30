---
Title: 'Design note: delete the definition memo maps in Typed'
Ticket: IRWB-112-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/passes.ts
      Note: '`contracts` deleted: `optimizationContract` builds its definition per call'
    - Path: repo://src/typed/cases-strong.ts
      Note: '`strongChecks` and `contracts` deleted; `caseCache` kept (a result cache)'
    - Path: repo://src/typed/evaluate.ts
      Note: '`meaningChecks` deleted (the file 3B owns, assigned to this lane by the brief because 3B is deferred)'
    - Path: repo://src/typed/backend/run.ts
      Note: '`imageChecks` and `loweringContracts` deleted'
    - Path: repo://src/typed/backend/steps.ts
      Note: '`machContracts` deleted'
    - Path: repo://src/typed/backend/compile.ts
      Note: '`lowerings` deleted: `imageLowering` builds its transformation per call'
ExternalSources: []
Summary: 'Lane 3C-2 of phase 3 (IRWB-108 guide section 7.3, finding 10), the deletion half of 3C. Wave 1 merged 3C-1: the registry now accepts a second definition whose descriptor equals the first''s and keeps the first. The eight definition memo maps in Typed exist only to hand the registry one object per id and version; this note deletes seven of them plus `meaningChecks` (assigned here because 3B is deferred), so every factory builds its definition on every call, and keeps `caseCache`, a result cache. It states the two side effects the guide names and how each is checked (a construction per call, measured; a WeakMap keyed by a definition object), records the identity assertions three tests pin and what replaces them, and verifies that every factory''s version names the values its closures capture (one factory, `imageLowering`, does not: its version is constant `1` and its captures are in the descriptor instead).'
LastUpdated: 2026-11-29T21:55:00-05:00
WhatFor: 'Reviewing the IRWB-112-B diff before reading it, and seeing which alternatives (keep the memo, a per-manager construction cache, an identity-carrying wrapper) were rejected and why.'
WhenToUse: 'At the review of IRWB-112-B; when a later lane wonders why `optimizationContract` or `imageLowering` returns a new object per call, or which test may assert definition identity.'
---

# Design note: the definition memo maps deleted

Ticket: `ttmp/2026/11/28/IRWB-112-B--lane-3c-2-the-memo-maps-deleted/`. Brief: lane 3C-2, the memo maps deleted
(IRWB-108 intern guide, section 7.3, finding 10). Wave 1 merged 3C-1 (IRWB-109, `src/framework/contracts/registry.ts`).
This note is written before the code; the remainder of 3C (the five paired v6 contracts) is phase 5's (finding 13) and
out of this lane, and the query halves of 3B and 3D are deferred.

## 1. The defect

`ContractRegistry.register` (`registry.ts:5-21`) keys a definition by `JSON.stringify([id, version])` and, before
3C-1, refused any second object under one key. Every manager call registers what it is given (`analyseFrom`, `:653`;
`invariantFrom`, `:1349`; `verifyTransformationSteps`, `:1487`), and a transformation definition registers its
conditions' invariants (`dependencies`, `:45-66`). So a factory that built a fresh check for equal parameters broke the
second time one manager saw it, and eight module-level `Map`s in Typed existed only to make repeated calls return the
same object (guide 2.5, finding 10):

| Factory | Map | File:line (base) | Key |
|---|---|---|---|
| `meaningKept` | `meaningChecks` | `typed/evaluate.ts:582` | `configurationKey({count, seed, inputs, limit, roots})` |
| `optimizationContract` | `contracts` | `typed/passes.ts:277` | the check's version |
| `meaningKeptStrong` | `strongChecks` | `typed/cases-strong.ts:361` | `canonicalJson` of nine parameters |
| `strongOptimizationContract` | `contracts` | `typed/cases-strong.ts:466` | the check's version |
| `imageAgrees` | `imageChecks` | `typed/backend/run.ts:350` | `canonical({count, seed, inputs, limit, imageLimit})` |
| `loweringContract` | `loweringContracts` | `typed/backend/run.ts:418` | the check's version |
| `selectionContract` | `machContracts` | `typed/backend/steps.ts:576` | `canonical({count, seed, inputs, limit, imageLimit})` |
| `imageLowering` | `lowerings` | `typed/backend/compile.ts:535` | `` `${facts} ${contract.version}` `` |

Each is a cache the design calls a defect (4.2): it is a function of tracked inputs with its own key, its own bound
(none: they grow with every distinct parameter set) and no record. And each was a **slow** cache: guide probe 01
measured, on chess-search's inputs, a hit costing nearly a miss, because the key is computed either way
(`optimizationContract` 0.6495 ms miss / 0.6367 ms hit; `imageLowering` 1.2559 / 1.2329; `imageAgrees` 1.3063 /
1.1811 — the numbers I re-measured at this base, script `02`, against the guide's 0.90/0.92, 1.80/1.84, 1.70/1.90).
And each is consulted about once per pipeline run or lowering: on one `O2` run of chess-search plus `lowerToImage`,
`contracts` 1 get, `meaningChecks` 1, `imageChecks` 2, `loweringContracts` 2, `lowerings` 2, all misses (guide probe
01, re-run at this base).

With 3C-1's rule — a second definition is accepted when `canonical(describeDefinition(existing))` equals the first's,
and the registry keeps the first — the maps have no job left. `describeDefinition` (`definitions.ts:228-237`) erases
functions (`shape`, `:220`) and turns nested definitions into `{id, version}` refs, so two constructions from one
factory with equal parameters have equal descriptors exactly when their versions (which carry the parameters) and
their ports agree.

## 2. What this lane changes

Seven maps deleted, plus `meaningChecks`, so each factory builds its definition on every call:

| File | Deleted | Factory after |
|---|---|---|
| `typed/passes.ts` | `contracts` | `optimizationContract` returns `defineTransformation({…})` |
| `typed/cases-strong.ts` | `strongChecks`, `contracts` | `meaningKeptStrong` and `strongOptimizationContract` build per call; **`caseCache` stays** |
| `typed/evaluate.ts` | `meaningChecks` | `meaningKept` builds per call (the brief gives 3B's file to this lane, since 3B is deferred) |
| `typed/backend/run.ts` | `imageChecks`, `loweringContracts` | `imageAgrees`, `loweringContract` build per call |
| `typed/backend/steps.ts` | `machContracts` | `selectionContract` builds the invariant and the contract per call |
| `typed/backend/compile.ts` | `lowerings` | `imageLowering` builds the cross transformation per call |

`caseCache` (`cases-strong.ts:363`) stays: it is a **result** cache (the generated cases of version 2's check, by
origin revision and parameter key, cleared past 64 entries), not a definition memo, and it is version 2's only reuse
because that check declares no `baselineKey`. Deleting it would regenerate 2,000 cases per check; the guide puts it
in section 7.3 as "keep". Version 2's queries are 3B's later client.

Every version string stays byte-for-byte what it was: the version carries `hash(key)` of the same key, and the keys
are untouched. That is what keeps the baselines still.

## 3. The two side effects, and how each is checked

**(a) A construction per call.** The measured cost of a construction is 0.01–0.13 ms more than a memo hit (script
`02`, medians of 50 calls at this base). The call sites are once per pipeline run (`Program.meaningContract`,
`program.ts:315`, `project.ts:139`, `strategies.ts:120`), once per chain (`backend/chain.ts:91`), once per lowering
(`lowerToImage`, `lowerImageChecked`, `workbench/checked.ts:34`) and once per selection check (`steps.ts:757`,
`:800`). A pipeline run is 4.0–6.1 s at this loaded base (script `01`: median 3,976 ms of three; guide probe 01 workload A: 6,055 ms) and the construction is at most 0.13 ms of
it. **Measured before and after** (script `01`): the wall time of one `O2` pipeline, `lowerToImage` and
`lowerImageChecked` on chess-search, three runs each, medians reported. What is *not* negligible is the registry's
new comparison on every *repeat* registration: before, the same object returned early with `existing === definition`;
after, a second object goes through `canonical(describeDefinition(existing))`, whose `immutable` hashes a small
descriptor. `verifyTransformationSteps` registers on every contract verification (11 per O2 run on chess-search), so
the comparison runs 10 times per run instead of 10 identity tests. Script `01` reports the run time so the reader can
see it is inside the noise.

**(b) A WeakMap keyed by a definition object.** The only module-level `WeakMap` in the three directories whose key is
a *definition* is `SPECS` (`framework/contracts/differential.ts:145`): `differential()` sets it for the invariant it
returns, and `differentialSpec(inv)` reads it. Every caller in `src/` holds or has just built the object it passes:
`meaning-worker.ts:54` (`differentialSpec(meaningKept(job.params))` builds and looks up in one expression), `steps.ts`
`machAgrees` (the same, through `selectionContract(check).ensures[0].invariant`), and `meaning-exec.ts`'s comment. The
worker realm's `SPECS` is filled per job, so a fresh definition per job keeps working; the `REUSE` entries it enables
are keyed by **content** (`spec.id`, version, seed, count, `baselineKey`, `caseInputsKey`), so a new spec object at
each call still hits the same entry, and `caseSets` (`typed/parallel/node-pool.ts:83`) still sees one cases array per
`Reuse`. The check for (b) is `tests/typed/parallel.test.mjs`, `meaning-memo.test.mjs` (its `differentialSpec` use at
`:158`) and the new test's second half.

**The identity question.** Three assertions pin that repeated calls return the same object, and all three must change
(this lane's report lists them):

- `tests/typed/meaning-memo.test.mjs:190`: `meaningKept({ inputs: { f: { x: -0 } } }) === keys[1]` — the brief asks
  whether this identity is still needed.
- `tests/typed/evaluate-analyses.test.mjs:49`: `check === E.meaningKept({ inputs: project.inputs })`, "one definition
  per parameter set".
- `tests/typed/lowering.test.mjs:41`, `:46`, `:48`: `contract === B.loweringContract()`,
  `contract.ensures[0].invariant === B.imageAgrees()`, `B.imageLowering() === t` ("one definition per check and facts
  mode"), with `:49` `notEqual` for a different check.

**Decision: the identity is not needed, and the assertions become content assertions.** After 3C-1 nothing in `src/`
consumes definition identity — the registry compares descriptors, the manager keys its store by `definitionRef`
(`epochKey`, `analysisKey`), and `SPECS` is read with the object the caller holds. Each assertion is replaced by the
property that the memo used to *witness*: equal parameters give an equal `version` and an equal descriptor, and a
different parameter gives a different version. The `notEqual` at `lowering.test.mjs:49` becomes a version inequality.
Keeping the identity by another means (a frozen identity wrapper, an interned construction per parameter set inside
the factory, a `WeakMap` from descriptor to definition) would reintroduce exactly the map this lane deletes, in a
place the runtime cannot see; it is listed as a rejected alternative in section 5.

## 4. Does each version name every value its closures capture?

3C-1's rule is sound only then (guide 2.5, finding 12). Checked factory by factory against the closures as the code
builds them (script `03` varies each parameter and compares versions):

| Factory | Captured by its closures | In the version? | Verdict |
|---|---|---|---|
| `meaningKept` | `count`, `seed`, `limit`, `roots`, `caseInputs` (a `structuredClone` of `inputs`), `configFingerprint` (`sha256(key)`), `workerParams` | all are functions of `key = configurationKey({count, seed, inputs, limit, roots})`, and `version = 1+hash(key)` | sound |
| `optimizationContract` | the check | `version = check.version` | sound |
| `meaningKeptStrong` | `count`, `extra`, `seed`, `inputs`, `limit`, `coverage`, `divergence`, `layout`, `roots` | all in `key = canonicalJson({generator, count, extra, coverage, divergence, layout, seed, inputs, limit, roots})`, `version = 2+hash(key)` | sound, with the caveat below |
| `strongOptimizationContract` | the check | `version = check.version` | sound |
| `imageAgrees` | `count`, `seed`, `inputs`, `limit`, `imageLimit` | `key = canonical({count, seed, inputs, limit, imageLimit})`, `version = 1+hash(key)` | sound, with the caveat below |
| `loweringContract` | the check | `version = check.version` | sound |
| `selectionContract` | `count`, `seed`, `inputs`, `limit`, `imageLimit` | same key, `version = 1+hash(key)` | sound, with the caveat below |
| `imageLowering` | `check` (through the contract), `facts` mode | **no**: the transformation's `version` is the constant `'1'`; the captures are in the *descriptor* — `needs` (`{}` or `FACTS`) and `obligations.ensures[0]` (the contract, shaped to `{id, version}`) | **reported**: the descriptor distinguishes the two facts modes (script `03`, part 1), but the version alone does not, and the lowering is a `category: 'cross'` transformation that nothing registers, so the registry rule never sees it |

The caveat, common to `imageAgrees`, `selectionContract` and `meaningKeptStrong`: their key is computed from the
`inputs` **object** and the closures read that same object later, so mutating the caller's `inputs` after a
construction changes what the cases generate without changing the version. That is pre-existing (the memo keyed on
the same object at the first call and the closures read it too, so a second call with a mutated object used to get the
*first* check back), it is not made worse by a construction per call — it is made *smaller*, since a mutated object
now yields a definition whose version is computed from the mutated value — and no caller in `src/` mutates an
`inputs` object after passing it (`Program.inputs` is built once). `meaningKept` is safe because it clones
(`structuredClone(inputs)`, J2's fix). It is out of scope to fix here and listed under "Later".

`imageLowering`'s constant version is the one thing this verification finds. Part 3 of script `03` settles what it
costs: a `cross` transformation is **never** registered — the eighteen registrations of two `lowerImageChecked`
calls are `ir`, `type`, `analysis`, `invariant` and `transformation`, and `cross` is not among them (the chain wraps
the cross lowering; the manager only verifies the contract, `typed.lower-rv32`, whose version does carry the check).
So the weakness is a name, not a rule violation: nothing compares two lowerings' descriptors. Fixing it means a version
that names the facts mode and the check, which moves a string `tests/typed/lowering.test.mjs:44` reads and which no
baseline records. Reported, not fixed: it is a decision for whoever adds a third lowering.

**Found on the way, reported and not fixed:** `ContractRegistry.dependencies` (`registry.ts:45-66`) switches on
`d.category` and has no branch for `'cross'`, so registering a cross transformation directly throws
`this.dependencies is not a function or its return value is not iterable` (script `03`, part 2) instead of a clear
error. It is pre-existing (the same throw happens at this base), it is latent (nothing registers one), and the fix is
in a framework file this lane does not own.

## 5. Alternatives considered

**Keep the maps (the simplest alternative).** They are correct and cheap enough; deleting them buys no visible
speedup (a hit costs nearly a miss) and costs one descriptor comparison per repeat registration. It falls short of
the design's position (4.2) that a hand-written cache is a defect, and of the round's purpose: the maps are eight of
the tables phase 3 exists to remove, they are unbounded, and every one of them would have to be re-keyed by hand for
every new parameter. The comparison they hide behind is in the registry, where a record and a law can exist.

**An interned construction inside each factory** (`new Map<descriptor, definition>` per factory) is the same map
under a new name; rejected.

**An identity wrapper** — the registry returns the first definition and callers key their `WeakMap`s by it — is how
`SPECS` already works; a general wrapper would add a framework concept (definition interning) for one client, and
3C-1's comparison already gives the registry the equality it needs. Rejected as framework machinery no lane needs.

**A per-manager cache** (`WeakMap<AnalysisManager, Map<key, definition>>`) is bounded by managers, not by parameter
sets, and still a cache with no record. Rejected.

**`structurallyEqual` in the registry** — comparing behaviour instead of descriptors — is undecidable for closures;
the descriptor plus a version that names captures is the standard theory (content addressing), and 3C-1 chose it.

## 6. Acceptance

- A new test (in `tests/typed/lowering.test.mjs`): `optimizationContract(p)` twice on one `Program`'s manager, and
  `lowerImageChecked` twice with equal parameters on one manager, both succeed — today only because of the maps.
- `tests/typed/lowering.test.mjs`, `backend-chain.test.mjs`, `backend-steps.test.mjs`, `program.test.mjs`,
  `outcome-consumers.test.mjs`, `meaning-memo.test.mjs` pass, the last with the identity assertion replaced.
- Exported names in `src/framework`: unchanged (this lane touches no framework file) — measured, 378 before.
- Lines of `src/framework` + `src/typed` + `src/tensor`: 42,175 at this base, expected −60 or so.
- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints `no differences`.
- `tests/typed/*`, `tests/framework/*`, `tests/workbench/*`, `tests/stdlib/*`, `tests/tensor/*` (no `*-gpu`) pass;
  `npm run check` clean. `tools/build-site.mjs` is not required (no framework, stdlib or workbench file changes) but
  is run to be sure.

## 7. Left out (Later)

- `caseCache`'s move onto 3B's queries (version 2's cases as a query, `caseInputs` and `parts`).
- `tensor.cuda-meaning@2`'s version, which names neither its profile nor its batch function (guide 2.5): Tix, out of
  this lane's scope, and never registered twice in one manager today.
- `imageLowering`'s constant version `'1'` (section 4): reported; a version bump is a separate decision.
- The five paired v6 contracts (`typed.optimization`, its version 2, `typed.lower-rv32`, `rv32.select`,
  `tensor.lower-cuda`): phase 5 (finding 13).
- The mutation of a caller's `inputs` object after a construction (section 4): fixing it means cloning in three
  factories, a behaviour change no call site needs.

## 8. References

- IRWB-108 guide: sections 2.5 (definitions and the registry), 2.7 (the inventory), 7.3 (this lane), 7.4 (the
  contracts, deferred), 10 (file ownership), 11 (findings 10, 12, 13, 14), 12 (the measures).
- IRWB-079 design: sections 4.2 (a cache is a defect), 13.1.
- 3C-1 (IRWB-109): `src/framework/contracts/registry.ts`.
- Probes: `scripts/01-one-pipeline.mjs` (a pipeline run before and after), `scripts/02-memo-costs.mjs` (hit and miss
  costs, register counts), `scripts/03-version-names-captures.mjs` (section 4, descriptor equality and the registry's
  verdict on each pair).
