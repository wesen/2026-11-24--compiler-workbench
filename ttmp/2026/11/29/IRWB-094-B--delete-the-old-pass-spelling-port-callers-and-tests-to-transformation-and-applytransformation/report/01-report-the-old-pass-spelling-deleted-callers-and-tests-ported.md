---
Title: 'Report: the old pass spelling deleted, callers and tests ported'
Ticket: IRWB-094-B
Status: active
Topics:
    - compiler
    - framework
DocType: report
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane K1 done: PassSpec, PassLike, asTransformation, definePass, applyPass, applyNativePassSync, gatedBy (and ApplyOptions) are gone from src/framework; the bridge and tixAlgorithm take Transformation; both tools and 19 test files are ported; the baselines print no differences; the coordinator's baselines script needs its timing loop ported at merge."
LastUpdated: 2026-11-29
WhatFor: "Reviewing what IRWB-094-B changed and what evidence backs it."
WhenToUse: "Before merging lane K1, or before touching the pass spelling again."
---
# Report — IRWB-094-B: the old pass spelling deleted (lane K1 of IRWB-093)

## What changed

Framework (`src/framework/passes/`):
- **`transformation.ts`** — deleted `PassLike`, `asTransformation`, `definePass`, `gatedBy`, `ApplyOptions`, `applyPass`, `applyNativePassSync` and the `EARLIER` list; `TransformationSpec`'s `ir`/`adapter`/`writes` quote their types directly instead of `PassSpec`'s fields.
- **`define-pass.ts`** — deleted the `PassSpec` interface; `undeclaredWrites`/`enforceWrites` take the `writes` shape inline. `publishAccepted` and `Held` stay (the runner calls them), as do `PassError`, `PassRunContext`, `NativeResult`, `PassResult`.
- **`bridge.ts`** — `passAlgorithm` takes `Transformation` and inlines `gatedBy(asTransformation(pass), options.contract)`'s gate replacement (`options.contract` in place of the passes' own `ensures`).
- **`src/tensor/index.ts`** — `tixAlgorithm(pass: Transformation<Module>)`.

Tools (call sites only):
- **`tools/mutation-score.mjs`**, **`tools/mutation-score-candela.mjs`** — `applyPass` → `applyTransformation` (neither used `contract:`).

Tests (19 files; every change is a name, import or call shape; what each test asserts is unchanged):
- **`tests/framework/native-pass-sync.test.mjs`** — `definePass`→`transformation` (+ `relation: 'exact'`, `run`→`prepare`, `legal`→`eligible`), `applyNativePassSync(pass, before, gate)`→`applyTransformationSync(pass, before, { ensures: [gateCheck(gate)] })`, `applyPass`→`applyTransformation`. **The one assertion whose text changes:** `/legal must be a function/` → `/eligible must be a function/` (`transformation` rejects the non-function `eligible`, as `definePass` rejected `legal`).
- **`tests/framework/ext-e3-e6.test.mjs`** — `definePass`→`transformation` with `obligations: { ensures: [expressionContract] }` and `preserves` overlays under `obligations`; `applyPass`→`applyTransformation`.
- **`tests/framework/r3-defects.test.mjs`** — the F33 test replaces `inlinePass`'s own gate with the rejecting contract by spread; the false-claim pass is a `transformation` with `ensures`/`preserves` under `obligations`; the F35 gate runs through the local `gated` helper.
- **`tests/framework/transformation-drivers.test.mjs`** — the `applyNativePassSync` leg is the local `gated` helper (a caller-supplied gate in place of the pass's own, on every corpus program); the `applyPass` leg becomes an independent second `applyTransformation` application with a fresh manager (it was already the same runner).
- **`tests/framework/derivation.test.mjs`**, **`tests/framework/identity-caches.test.mjs`** — `definePass`/`applyPass` → `transformation`/`applyTransformation`.
- **`tests/typed/`** (10 files: passes, rules, ssa, f32, mutate, audit, meaning-memo, parallel, derivations) — `applyPass(..., { contract, contractInputs: { origin } })` → `applyTransformation(..., { ensures: [contract], inputs: { origin } })` (the Typed passes declare no `ensures` of their own, so append ≡ the old replace); plain `applyPass` → `applyTransformation`; `derivations.test.mjs`'s two `applyNativePassSync` calls go through the local `gated` helper (Tix's `inlinePass` carries its own gate).
- **`tests/tensor/`** (4 files: passes, terms, tolerance, r3-tix-in-plans) — the `checked` helper is `gated` + `applyTransformationSync`; `{ ...pass, run(ctx) }` overlays become `prepare`; `r3-tix-in-plans`'s `wrong` pass is a `transformation`.

The port shapes and their reasons are in `design-doc/01-deleting-the-old-pass-spelling-design-note.md`; the working log is `reference/01-diary.md`.

## Evidence

| Measure | Before | After |
|---|---|---|
| exported names in `src/framework` (c0-laws probe) | 459 | **451** |
| lines of `src/framework` | 13,181 | **13,061** |
| census "nobody" rows in `src/framework/passes/` | 32 | **28** |
| census "nobody" names that were this lane's | `PassSpec`, `asTransformation`, `gatedBy`, `ApplyOptions` | — (all four gone) |

`npm run check` (tsc): clean. `npm run build`: clean. `node tools/build-site.mjs`: builds (framework files changed).

**Suites** (every file, `*-gpu` excluded): `tests/framework/` 30 files — all pass (c0-laws: 10 pass, 1 todo, 0 fail); `tests/typed/` 52 files — all pass; `tests/workbench/` 7 files — all pass; `tests/stdlib/` 13 files — all pass; `tests/tensor/` 18 non-gpu files — all pass. No assertion was weakened.

**Tools, output identity** (samples in `various/`): `mutation-score.mjs --projects start-here --gates default --no-classify` — identical tables before/after (`03-mutation-score-*.txt`; only the `ms` timing lines differ). `mutation-score-candela.mjs --count 1 --bcm 0 --gates default --no-classify` — identical tables and progress lines (`04-mutation-score-candela-*.txt/.err`; only timings/memory differ).

**Baselines:** `no differences` — **but not with the coordinator's script unmodified**: IRWB-039's `02-baselines.mjs` crashes after this deletion, because its *timing* section (never compared by `check`) calls `applyNativePassSync` 50 times. Its ticket is read-only, so this ticket ships `scripts/02-baselines-check.mjs`, a copy whose only change is that timing loop ported to `applyTransformationSync` with the same always-true gate; run against the coordinator's unmodified `various/baselines/main.json` it prints `no differences`. **The coordinator must port that one timing loop at merge.**

## Left out / wrong in the brief

- The brief lists seven names; the deletion also removes **`ApplyOptions`** (exported by transformation.ts, used by nobody — `applyPass`'s options interface). That is the −8th exported name.
- The brief says "about 107 mentions in 27 files"; the census resolves **19 test files** (definePass 5, applyPass 14, applyNativePassSync 7; overlaps), plus the two tools and the source. The 27 count from the design included the source files and `TypedPassSpec` grep hits (Typed's own type, untouched).
- No test exercised behaviour that only the old spelling has and that could not be kept: the gate-replacement (`gatedBy`) behaviour is the one the new spelling has no single entry point for; it is kept as a three-line local helper in the seven test files that need it, and inlined in the bridge.
