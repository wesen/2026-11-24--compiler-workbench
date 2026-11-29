---
Title: 'Deleting the old pass spelling (design note)'
Ticket: IRWB-094-B
Status: active
Topics:
    - compiler
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "How lane K1 deletes PassSpec, PassLike, asTransformation, definePass, applyPass, applyNativePassSync and gatedBy, ports the one source caller, the two tools and 19 test files to transformation / applyTransformation / applyTransformationSync, and what each ported call shape is."
LastUpdated: 2026-11-29
WhatFor: "Reviewing the deletion of the v6 pass spelling before it is made."
WhenToUse: "Before touching src/framework/passes or a test that mentions the old names."
---
# Deleting the old pass spelling — design note (IRWB-094-B, lane K1 of IRWB-093)

## What is deleted and why

`definePass`, `applyPass` and `applyNativePassSync` are the v6 spelling of "a transformation" and "apply one";
`PassSpec`, `PassLike`, `asTransformation` and `gatedBy` are their types and adapters. Since v7 every
transformation is written with `transformation` and applied with `applyTransformation`/`applyTransformationSync`
(the same runner, `runApplication`). The old names are wrappers with no behaviour of their own except two field
renames (`run`→`prepare`, `legal`→`eligible`) and two gate placements (a caller's `contract`/gate in place of
the pass's own `ensures`). Nothing else depends on them, so they go now (IRWB-093 design §1, row 1).

Deleted from `src/framework/passes/transformation.ts`: `PassLike`, `asTransformation`, `definePass`, `gatedBy`,
`ApplyOptions`, `applyPass`, `applyNativePassSync`, the `EARLIER` list. Deleted from
`src/framework/passes/define-pass.ts`: the `PassSpec` interface (its `publishAccepted` and `Held` stay — the
runner calls them). `passes/index.ts` re-exports whole modules, so it needs no change. The bridge's
`passAlgorithm` parameter becomes `Transformation`; the gate placement `gatedBy(asTransformation(pass),
options.contract)` became inline: `options.contract ? { ...pass, obligations: { ...pass.obligations, ensures:
[options.contract] } } : pass`. `src/tensor/index.ts`'s `tixAlgorithm` takes `Transformation<Module>`.

`TransformationSpec` and `enforceWrites`/`undeclaredWrites` quoted `PassSpec`'s field types; they take the
structural types directly (`IRType<S>`, `IRAdapter<S>`, and the `writes` shape inline, a non-exported `Writes`).

## The port shapes (the whole design of the test changes)

1. `definePass({ id, version, description, ir, adapter, writes, run, legal?, preserves?, contract? })` becomes
   `transformation({ ..., relation: 'exact', prepare, eligible?, obligations: { ensures?: [contract],
   preserves? } })`. `definePass` accepted no `relation` and defaulted to `'exact'`; the ported call says it.
   A port of a *spread over an existing transformation* (`{ ...pass, preserves: [...] }`) puts the field where
   the new spelling reads it: `obligations: { ...pass.obligations, preserves: [...] }` (likewise `ensures`).
2. `applyPass(pass, before, { manager, params?, store?, contract?, contractInputs?, ... })` becomes
   `applyTransformation(pass, before, { manager, params?, store?, inputs?, ... })`. Two cases:
   - without `contract:` — a plain rename (`applyPass` was `applyTransformation` with no gate);
   - with `contract: c` and `contractInputs: i` — the gate replaced the pass's own `ensures`. For the Typed
     passes (which declare none) `ensures: [c]` in the options is exactly that replacement (the runner appends
     to an empty list). For `inlinePass` in tests/framework/r3-defects.test.mjs (whose own `ensures` is
     `tixMeaning`) the port replaces by spread, as the bridge does.
3. `applyNativePassSync(pass, before, gate, params?)` becomes `applyTransformationSync(gated(pass, gate),
   before, { params })` where `gated` is a three-line local helper in each test file that needs it:
   `{ ...pass, obligations: { ...pass.obligations, ensures: [{ id: 'gate', check: ({ before, candidate }) =>
   gate(before, candidate) }] } }` — exactly what `applyNativePassSync` did through `gatedBy`.
   **Why a helper and not `options.ensures`:** the runner *appends* `options.ensures` after the pass's own; the
   Tix passes carry `tixMeaning` as their own gate, which needs `inputs.origin`, so appending a caller gate
   would run `tixMeaning` first and throw. And the tensor tests *choose a different relation than the pass
   declares* (`checked(sum, splitPass, 'exact')` judges the `tolerance`-declared split under the exact gate),
   so they cannot use the pass's own gate with different inputs; the caller-chosen gate is the behaviour under
   test and the helper keeps it.

## What each test keeps asserting

Only names, imports and call shapes change; every assertion stays. Two places deserve a reviewer's eye:

- `tests/framework/native-pass-sync.test.mjs` asserts `/legal must be a function/` on `definePass({...,
  legal: 1})`. The equivalent check in `transformation` rejects `eligible: 1` with `/eligible must be a
  function/`. The assertion's *text* changes with the field's name; what it asserts (a non-function eligibility
  is refused before anything runs) is kept.
- `tests/framework/transformation-drivers.test.mjs` compares the old drivers against the new ones. After the
  port the `applyPass` leg is the same `applyTransformation` call as the async leg (it always was the same
  runner); the leg is kept as an independent second application so the managers' records comparison still
  compares two fresh runs. The `applyNativePassSync` leg becomes the local `gated` shape above, so the corpus
  test still compares a caller-supplied gate against the pass's own gate on every Tix program.

The two tools port by renaming `applyPass`→`applyTransformation` (both call sites pass no `contract:`), and
their printed tables are compared on a sample before and after.

## Evidence

Before the change: 459 exported names in `src/framework` (c0-laws), 13,181 lines, census "nobody" count over
`src/framework/passes/`: 32, `mutation-score.mjs` on `start-here` and `mutation-score-candela.mjs` on one
function (`acosf`) captured. After: the same numbers, the coordinator's baselines (`no differences`), the five
suites, `npm run check`, and `build-site` (framework files changed).
