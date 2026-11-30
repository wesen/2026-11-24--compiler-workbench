---
Title: 'Report: lane 3C-2, the memo maps deleted'
Ticket: IRWB-112-B
Status: complete
Topics:
    - compiler
    - ir
    - typescript
DocType: report
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/evaluate.ts
      Note: '`meaningChecks` deleted; `meaningKept` builds per call'
    - Path: repo://src/typed/passes.ts
      Note: '`contracts` deleted'
    - Path: repo://src/typed/cases-strong.ts
      Note: '`strongChecks` and `contracts` deleted; `caseCache` kept'
    - Path: repo://src/typed/backend/run.ts
      Note: '`imageChecks` and `loweringContracts` deleted'
    - Path: repo://src/typed/backend/steps.ts
      Note: '`machContracts` deleted'
    - Path: repo://src/typed/backend/compile.ts
      Note: '`lowerings` deleted'
ExternalSources: []
Summary: 'Lane 3C-2 of phase 3 (IRWB-108 guide section 7.3, finding 10), deletion half: eight definition memo maps deleted from Typed (contracts, strongChecks, contracts, imageChecks, loweringContracts, machContracts, lowerings and meaningChecks, which the brief assigns here because 3B is deferred), so every factory builds its definition on every call; `caseCache` kept as a result cache. 378 framework names unchanged, 42,175 -> 42,142 lines. Baselines `no differences`. Four tests changed (five identity assertions replaced by content assertions; the guide said none should change), one acceptance test added. Every factory verified to put its captured values in its version, except `imageLowering`, whose version is the constant 1 and whose captures are in its descriptor (reported; the lowering is never registered, so no rule is violated). Two framework gaps reported: `ContractRegistry.dependencies` has no branch for `category: cross`, and the registry does not intern definitions.'
LastUpdated: 2026-11-29T23:50:00-05:00
WhatFor: 'Reviewing IRWB-112-B: the file-by-file change, the acceptance results (tests, baselines, suites, numbers), the tests changed and why, and what the lane found but did not fix.'
WhenToUse: 'At the merge of lane 3C-2; when a later lane needs to know whether definition identity is still available, what a construction per call costs, or which factories name their captures in the version.'
---

# Report: lane 3C-2, the memo maps deleted

Ticket: `ttmp/2026/11/28/IRWB-112-B--lane-3c-2-the-memo-maps-deleted/`. Lane 3C-2 of phase 3 (IRWB-108 guide,
section 7.3, finding 10). Base: wave 1's last commit `5903748` (378 framework names, 42,175 lines). Design note:
`design-doc/01-design-note-delete-the-definition-memo-maps-in-typed.md` (committed first, `0cdfb7c`). Diary:
`reference/01-diary.md`.

## 1. What changed, file by file

**Code (six files, the memo sites only):**

- `src/typed/evaluate.ts` — `meaningChecks` deleted; `meaningKept` builds its differential on every call
  (`configFingerprint`, `caseInputs`, `workerParams` hoisted out of the old `if`; the version is the same
  `1+hash(configurationKey(…))`).
- `src/typed/passes.ts` — `contracts` deleted; `optimizationContract` returns `defineTransformation({…})`.
- `src/typed/cases-strong.ts` — `strongChecks` and `contracts` deleted; `meaningKeptStrong` and
  `strongOptimizationContract` build per call. **`caseCache` kept** (a result cache of version 2's generated cases by
  origin revision and parameter key, cleared past 64 entries; version 2's only reuse because it declares no
  `baselineKey`, and deleting it would regenerate 2,000 cases per check).
- `src/typed/backend/run.ts` — `imageChecks` and `loweringContracts` deleted.
- `src/typed/backend/steps.ts` — `machContracts` deleted; `selectionContract` builds the invariant and the contract
  per call (the check moved out of the old `if`).
- `src/typed/backend/compile.ts` — `lowerings` deleted; `imageLowering` builds its cross transformation per call.

Eight maps, and about 33 lines. No version string, key or closure changed, which is why no baseline moved.

**Tests (five files):**

- `tests/typed/lowering.test.mjs` — the definition-shape test's four identity assertions became content assertions;
  a new test added (section 2, first item).
- `tests/typed/meaning-memo.test.mjs` — "distinct f32 inputs select distinct case configurations" now compares
  `.version` rather than the definition object (over objects it would have become vacuous).
- `tests/typed/evaluate-analyses.test.mjs` — `check === meaningKept(…)` became `.version` equality.
- `tests/typed/backend.test.mjs` — `imageAgrees({count:5}) === imageAgrees({count:5})` became "equal versions, not
  equal objects"; title adjusted.
- Nothing else.

## 2. Acceptance, checked on the last commit

**My test.** Added to `tests/typed/lowering.test.mjs`:
`IRWB-112-B: definitions built twice with equal parameters are accepted by one manager`. It builds
`optimizationContract(params)` twice (asserting the objects differ), verifies both on one `AnalysisManager` through
`manager.verifyTransformation`, then calls `lowerImageChecked` twice with equal parameters on that same manager and
asserts the two images and the direct construction agree, and that two `typed.lower-rv32` executions were recorded. It
fails on the base at its second line (`assert.notEqual(contracts[0], contracts[1])`), so it pins the deletion, and it
would fail again if the registry stopped accepting an equal descriptor. The first version of this test was wrong and
is described in the diary (step 5): applying `constprop` to `blend` at r0 changes nothing, so the run ends
`unchanged` before the `ensures` are checked and nothing is registered.

**The named tests.**

| Test | Result |
|---|---|
| `tests/typed/lowering.test.mjs` | 6 pass, 0 fail |
| `tests/typed/backend-chain.test.mjs` | 9 pass, 0 fail |
| `tests/typed/backend-steps.test.mjs` | 11 pass, 0 fail |
| `tests/typed/program.test.mjs` | 8 pass, 0 fail |
| `tests/typed/outcome-consumers.test.mjs` | 7 pass, 0 fail |
| `tests/typed/meaning-memo.test.mjs` | 6 pass, 0 fail (with the identity assertion changed; section 3) |

**The baselines.**

```
$ npm run build && node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check
no differences from …/various/baselines/main.json
timing: inline on attention 0.562 -> 0.743 ms per application
```

**The suites** (files, because Node 24 wants files; `*-gpu.test.mjs` excluded):

| Suite | Files | Tests | Pass | Fail |
|---|---:|---:|---:|---:|
| `tests/typed` | 48 | 272 | 272 | 0 |
| `tests/framework` | 32 | 251 | 251 | 0 |
| `tests/workbench` | 7 | 35 | 35 | 0 |
| `tests/stdlib` | 13 | 93 | 93 | 0 |
| `tests/tensor` | 19 | 109 | 109 | 0 |
| **total** | **119** | **760** | **760** | **0** |

One failure was seen on the way and fixed: `tests/typed/backend.test.mjs`'s identity assertion (section 3).

**`npm run check`** (tsc, `--noEmit`): clean. **`node tools/build-site.mjs`**: not run — no file under
`src/framework/`, `src/stdlib/` or `src/workbench/` changed (the brief makes it conditional on that).
**Prettier:** `npx prettier --write` on the six changed `src` files; `prettier --check 'src/**/*.ts'` still reports
five files unformatted (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`,
`src/typed/ir.ts`, `src/typed/model.ts`), all unformatted at the base (`git diff` empty for them).

**The numbers.**

| Measure | Base (`5903748`) | Now | Δ |
|---|---:|---:|---:|
| exported names in `src/framework` (`node --test tests/framework/c0-laws.test.mjs`) | 378 | 378 | 0 |
| lines, `src/framework` + `src/typed` + `src/tensor` | 42,175 | 42,142 | −33 |
| — framework / typed / tensor | 12,443 / 24,396 / 5,336 | 12,443 / 24,363 / 5,336 | 0 / −33 / 0 |

The guide estimated −40 to −30 for this lane; the lane delivers −33. The name count does not move because no
framework file changed.

## 3. The tests changed, and why

Five identity assertions in four files pinned that a factory returns one object per parameter set. That is exactly
what this lane deletes, and nothing in `src/` needs the identity (section 5), so each became the content property the
memo used to witness. None was weakened: the object comparisons are replaced by *stronger or equal* ones (version
equality plus descriptor equality), and `backend.test.mjs` now also asserts the objects differ.

| Test | Was | Now |
|---|---|---|
| `tests/typed/meaning-memo.test.mjs:190` | `new Set(definitions).size === definitions.length`; `meaningKept({inputs:{f:{x:-0}}}) === keys[1]` | the same over `.version` — distinct f32 configurations still give distinct versions (`configurationKey`), which is the J2 defect it guards |
| `tests/typed/evaluate-analyses.test.mjs:49` | `check === E.meaningKept({inputs})`, "one definition per parameter set" | `.version` equality, "equal parameters, one version" |
| `tests/typed/lowering.test.mjs:41,46,48,49` | `contract === loweringContract()`, `contract.ensures[0].invariant === imageAgrees()`, `imageLowering() === t`, `notEqual(imageLowering({count:3}), t)` | `notEqual` for the objects, equal `.version` **and** equal `canonical(describeDefinition(…))`; `{count: 3}` gives a different contract version; the two facts modes differ by descriptor (both versions are `'1'`) |
| `tests/typed/backend.test.mjs:339` | `imageAgrees({count:5}) === imageAgrees({count:5})`, `notEqual(a, c)` | `notEqual` objects, equal versions; `{count:6}` gives a different version |

The brief named one of these (`meaning-memo.test.mjs:190`) and the guide said "tests: none should change"; the other
four are in the same suites. `meaning-memo.test.mjs`'s decision: **the identity is not needed and the test changed** —
after 3C-1 nothing reads a definition's object identity (5), so keeping it would need a map this lane deletes.

## 4. The two side effects the guide names

**(a) A construction per call.** `scripts/02-memo-costs.mjs` in both directions: at the base a hit cost 0.65–1.00 of a
miss; after, both columns are a construction (ratio 0.99–1.00). A construction is 0.6–1.9 ms. The census shows at
most eight factory calls per `O2` run plus image (`contracts` 1, `meaningChecks` 1, `imageChecks` 2,
`loweringContracts` 2, `lowerings` 2), so at most about 1 ms of added work — 0.03 % — in a four-second run.
`scripts/01-one-pipeline.mjs`:

| Measure (chess-search, median of 3) | Before | After |
|---|---:|---:|
| `Program.pipeline('O2')` with the meaning check | 4,199 ms (min 4,029) | 4,056 ms (min 3,853) |
| `lowerToImage` (pending, no check) | 444 ms | 379 ms |
| `lowerImageChecked`, mean of a call pair | 736 ms | 663 ms |

The differences are run-to-run variance on a shared host (the base and the after run are minutes apart); the error
argument above is the load-bearing number. One cost this lane does add is the registry's descriptor comparison on every
*repeat* registration (0.014 ms each, script 01) plus the dependency walk the accepting branch performs
(script 03, part 3: 7 registrations instead of 4 in the second `lowerImageChecked` call); together well under 0.1 ms
per call.

**(b) A `WeakMap` keyed by a definition object.** The only one is `SPECS` (`framework/contracts/differential.ts:145`).
`scripts/05-weakmap-by-definition.mjs`: two `meaningKept` calls give distinct objects with one version; `differentialSpec`
answers for **each** (its `SPECS` entry is set when the object is made), a non-differential object still throws
`x is not a differential invariant of this realm`; `selectionContract(check).ensures[0].invariant` resolves too; and
the second definition's differential run replays all 40 verdicts with 0 subject runs, so `REUSE` — keyed by content
(`spec.id`, version, seed, count, `baselineKey`, `caseInputsKey`) — is shared across definition objects. The worker
path (`typed/parallel/meaning-worker.ts:54`, `differentialSpec(meaningKept(job.params))` per job) is covered by
`tests/typed/parallel.test.mjs`, which passes. **Nothing loses an entry.**

## 5. Does each version name the values its closures capture? (3C-1's rule)

`scripts/03-version-names-captures.mjs`, part 1: for each factory, two equal-parameter calls give one version and one
descriptor, and each parameter varied one at a time moves the version.

| Factory | Captures | Named? |
|---|---|---|
| `meaningKept` | count, seed, limit, roots, a clone of inputs, the config fingerprint, the worker params | yes — all functions of `configurationKey({count, seed, inputs, limit, roots})` |
| `optimizationContract` | the check | yes (`check.version`) |
| `meaningKeptStrong` | count, extra, seed, inputs, limit, coverage, divergence, layout, roots | yes (`canonicalJson` of all nine) |
| `strongOptimizationContract` | the check | yes |
| `imageAgrees` | count, seed, inputs, limit, imageLimit | yes |
| `loweringContract` | the check | yes |
| `selectionContract` | count, seed, inputs, limit, imageLimit | yes |
| `imageLowering` | the check (through the contract), the facts mode | **no** — the transformation's version is the constant `'1'`; the captures are in the *descriptor* (`needs`, `obligations.ensures[0]` as a ref), which distinguishes them |

**Reported, not fixed:** `imageLowering`'s constant version. It violates no rule here because a `category: 'cross'`
transformation is never registered (script 03, part 3: the registered categories are `ir`, `type`, `analysis`,
`invariant`, `transformation`), so nothing compares two lowerings. Fixing it means a version that names the facts mode
and the check; that moves a string `tests/typed/lowering.test.mjs` reads and no baseline records, so it is a decision
for whoever adds a third lowering. Also reported: `imageAgrees`, `selectionContract` and `meaningKeptStrong` key on the
`inputs` **object** and their closures read it later, so a caller that mutated it after construction would see a
version that does not name what the cases now generate. Pre-existing, no caller in `src/` does it, and a construction
per call makes it *smaller* than before (the version is recomputed from the mutated value instead of a stale object
being returned). `meaningKept` clones, so it is safe.

## 6. Found and reported, not fixed (framework; not this lane's files)

1. **`ContractRegistry.dependencies` has no branch for `category: 'cross'`** (`registry.ts:45-66`), so registering a
   cross transformation directly throws `this.dependencies is not a function or its return value is not iterable`
   instead of a clear error. Pre-existing, latent (nothing registers one). The fix belongs to the registry: a
   `case 'cross': return [d.from.ir, d.to.ir, ...d.needs analyses…]` or an explicit refusal with a message.
2. **The registry does not intern definitions**: on an accepted equal definition it returns the first, so callers that
   want identity must keep their own object. That is 3C-1's decision and it is enough here; a `get` that returns the
   stored definition is already available (`registry.get(ref)`), which is the general way to get the interned one.

No machinery was built inside the domain for either: this lane only deleted.

## 7. Left out (Later)

- `caseCache` as a query (version 2's cases, `caseInputs` and `parts`): 3B's later client.
- `imageLowering`'s constant version (section 5).
- `tensor.cuda-meaning@2`'s version, which names neither its profile nor its batch function: Tix, out of scope, and
  never registered twice on one manager today.
- The five paired v6 contracts (`typed.optimization`, its version 2, `typed.lower-rv32`, `rv32.select`,
  `tensor.lower-cuda`): phase 5, by the guide's finding 13 and the brief.
- The mutation-after-construction caveat (section 5): three factories would need a clone; no caller needs it.

## 8. What I believe is wrong or incomplete in the brief

- "`tests/typed/meaning-memo.test.mjs:190` pins that repeated `meaningKept` calls return the same object" — true, but
  it is not the only one. Five assertions in four files pinned the same thing (`lowering.test.mjs`,
  `evaluate-analyses.test.mjs`, `backend.test.mjs` as well), and the guide's section 7.3 says "Tests: none should
  change", which is wrong for exactly this reason. All five are listed in section 3.
- The brief's "Verify each factory's version names every value its closures capture" presumes the version is where the
  captures live. For the six check factories it is; for `imageLowering` (a `Transformation` wrapper, not a check) the
  captures are in the descriptor and its version is a constant — reported above rather than "fixed", because the
  registry's rule is about descriptors and the lowering is never registered.
- The line count: the guide's estimate for this lane is −40 to −30; the actual is −33, and all of it is Typed's.
  Framework names cannot move here (no framework file is in scope).
