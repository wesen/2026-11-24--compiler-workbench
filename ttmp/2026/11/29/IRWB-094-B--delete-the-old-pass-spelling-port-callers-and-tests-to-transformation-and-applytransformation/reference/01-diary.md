# Diary — IRWB-094-B: delete the old pass spelling (lane K1)

## Step 1: orientation, ticket, baseline evidence, design note

**Prompt Context** (the task, quoted once): "Your task is lane K1, delete the old pass spelling (design section 4, K1): Delete `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync` and `gatedBy`, and port their users to `transformation` and `applyTransformation`/`applyTransformationSync`: One source caller (`src/tensor/index.ts:76`, `tixAlgorithm(pass: PassLike<Module>)`); Two tools (`tools/mutation-score.mjs`, `tools/mutation-score-candela.mjs`), output identical on a sample; Tests: rewrite each mention, keeping what the test asserts. `publishAccepted` and `Held` stay; the bridge takes a `Transformation`."

**What I did.** Read the intern guide (IRWB-093's design, §1–3 and §4's K1 part) and the round design's §5 references. Read every file that mentions the old names: `passes/define-pass.ts`, `passes/transformation.ts`, `passes/bridge.ts`, `src/tensor/index.ts`, both tools, and the 19 test files. Created the ticket (`docmgr ticket create-ticket IRWB-094-B`), copied IRWB-093's census script into `scripts/01-census.mjs` (parametrized to write into this ticket), built (`npm run build`), and took the before evidence.

**Why.** The lane is a wide mechanical port; the risk is in the call-shape decisions, so I wanted the census's user lists and every call site read before touching anything, and the evidence taken before any change.

**What worked.** The census confirms the design's numbers: 457 defining symbols in `src/framework`; `definePass` used by 5 test files, `applyPass` by 14 test files + the 2 tools, `applyNativePassSync` by 7 test files, `asTransformation`/`gatedBy` by the bridge only, `PassSpec` by transformation.ts only. `PassLike` by bridge.ts + `src/tensor/index.ts`. The grep hits in `src/typed/*.ts` are `TypedPassSpec` — Typed's own type, not the framework's `PassSpec`.

**What didn't work.** First census run crashed nothing but wrote `02-before-census.json` while I read `02-census.json` in the analysis one-liner (file-not-found, fixed by reading the actual name). `node --test tests/framework/c0-laws.test.mjs` before `npm run build` fails 9 tests with `ERR_MODULE_NOT_FOUND` on `dist/framework/check/index.js` — the worktree ships without `dist/`; build first.

**What I learned.** `applyNativePassSync`'s gate *replaces* the pass's own `ensures` (via `gatedBy`), and the Tix passes carry their own gate `tixMeaning`, which needs `inputs.origin`; so the port cannot use `TransformationOptions.ensures` (which *appends*) for Tix passes. And the tensor tests judge a `tolerance`-declared pass under an `exact` caller gate (`checked(sum, splitPass, 'exact')`), so they cannot be ported to "the pass's own gate with different inputs" either: a local `gated` helper replicating the replacement is the faithful port. The Typed passes declare no `ensures` of their own, so there `ensures: [contract]` in the options is exactly the old replacement.

**What was tricky.** `transformation-drivers.test.mjs` compares the old drivers against the new ones; after the port its `applyPass` leg is the same call as the async leg (they always were the same runner). Decided to keep the leg as an independent second application (fresh manager) so the records comparison still compares two runs, and to port the `applyNativePassSync` leg through the same local `gated` helper.

**What warrants a second pair of eyes.** The design note's port shapes (§ "The port shapes"), especially the `gated` helper and the one assertion whose *text* changes: `native-pass-sync.test.mjs` asserts `/legal must be a function/`; under `transformation` the equivalent field is `eligible` and the message says so.

**Code review instructions.** Read `design-doc/01-deleting-the-old-pass-spelling-design-note.md`; then diff each test file against its before (only names, imports and call shapes should move).

**Evidence (before).** `npm run build` clean; `c0-laws` reports `exported names in src/framework: 459`; lines `13,181` (`find src/framework -name '*.ts' | xargs wc -l`); census (`scripts/01-census.mjs 2-before`): 457 framework rows, 32 "no external users" rows in `src/framework/passes/` (names include `PassSpec`, `asTransformation`, `gatedBy`, `ApplyOptions`); baselines: `no differences`; `mutation-score.mjs --projects start-here --gates default --no-classify`: 55 sites, 42/55 killed, `total 2045 ms` (`various/03-mutation-score-before.txt`); `mutation-score-candela.mjs --count 1 --bcm 0 --gates default --no-classify`: `acosf`, 60 sites, 48/60 killed, `total 24525 ms` (`various/04-mutation-score-candela-before.txt`).

## Step 2: the source deletion (framework passes, bridge, tixAlgorithm)

**What I did.** Deleted from `src/framework/passes/transformation.ts`: `PassLike`, the `EARLIER` list, `asTransformation`, `definePass`, `gatedBy`, `ApplyOptions`, `applyPass`, `applyNativePassSync`. Deleted from `src/framework/passes/define-pass.ts`: the `PassSpec` interface; `undeclaredWrites` and `enforceWrites` now take the `writes` shape inline (`{ readonly entities: readonly string[]; readonly relations: readonly string[] }`). `TransformationSpec` quotes `IRType<S>`/`IRAdapter<S>` and the inline writes shape instead of `PassSpec[...]`. `passAlgorithm` in `passes/bridge.ts` takes `Transformation<S, Needs, any>` and inlines what `gatedBy(asTransformation(pass), options.contract)` did: `options.contract ? { ...pass, obligations: { ...pass.obligations, ensures: [options.contract] } } : pass`. `tixAlgorithm` in `src/tensor/index.ts` takes `Transformation<Module>`. `publishAccepted`, `Held`, `PassError`, `PassRunContext`, `NativeResult`, `PassResult` all stay.

**Why.** The old names were wrappers around the one runner; `PassSpec` survived only as a bag of field types, and a non-exported local type cannot appear in exported signatures (`declaration: true` in tsconfig), so the field shapes are inline literals — no new exported names.

**What worked.** `npm run check` was clean after the source change alone; every caller of `passAlgorithm` (typed/strategy.ts, typed/strategies.ts, tensor/strategy.ts) already passes transformations, so the parameter change broke nothing.

**What didn't work.** None of the deletions needed iteration. First attempt to drop the tail of transformation.ts with an exact-text `edit` failed (whitespace mismatch), so I truncated with a small python script instead.

**What I learned.** `ApplyOptions` is the eighth exported name the deletion removes (the brief lists seven; `ApplyOptions` is `applyPass`'s options interface, used by nobody — the census said so — so it goes with it).

**What was tricky.** Keeping the bridge's gate *replacement* semantics (`options.contract` in place of the passes' own ensures) without `gatedBy`: `TransformationOptions.ensures` appends, so the bridge cannot use it (a Tix pass's own `tixMeaning` would run first and throw for lack of `inputs.origin`).

**What warrants a second pair of eyes.** The inline gate-replacement in `bridge.ts` (three lines) — it must be exactly `gatedBy`'s old behaviour, since `optimizeTix`'s bridge users rely on it.

**Code review instructions.** `git show 791d3b9 -- src/` and check the deletion does not touch `publishAccepted`/`Held` or anything under `strategy/`, `check/`, `relation.ts`.

## Step 3: the port (tools and 19 test files)

**What I did.** `tools/mutation-score.mjs` and `tools/mutation-score-candela.mjs`: `applyPass(p, a, { manager, params })` → `applyTransformation(p, a, { manager, params })` (neither passes a `contract:`). The 19 test files: `definePass({..., run, legal?, preserves?, contract?})` → `transformation({..., relation: 'exact', prepare, eligible?, obligations: {...} })` (5 files); `applyPass(..., { contract, contractInputs })` → `applyTransformation(..., { ensures: [contract], inputs })` for the Typed passes (no own ensures: append ≡ replace) and a spread-replacement for `inlinePass` in r3-defects (its own ensures is `tixMeaning`); `applyNativePassSync(pass, before, gate)` → `applyTransformationSync(gated(pass, gate), before)` where `gated` is a three-line local helper (in 7 files) that puts the caller's gate in the pass's `obligations.ensures` in place of its own; `{ ...pass, run(ctx) {...} }` overlays → `prepare`.

**Why.** See the design note's §"The port shapes": the runner *appends* `options.ensures`, and the Tix tests choose a gate with a different relation than the pass declares (`checked(sum, splitPass, 'exact')`), so only a gate-replacement preserves what those tests assert.

**What worked.** Every touched test file passed on the first run after the port. All five suites then passed in full.

**What didn't work.** A first scripted port left a stray `alwaysOk` helper (referencing an undefined `pass`) in tests/typed/derivations.test.mjs — removed before running anything.

**What I learned.** `applyPass` with no `contract:` and `applyTransformation` are the same call — 24 of the 33 `applyPass` sites needed nothing but the rename.

**What was tricky.** (a) `{ ...pass, preserves: [{}] }` overlays: a top-level `preserves` is ignored by the new spelling; the port writes `obligations: { ...pass.obligations, preserves: [{}] }`. (b) `native-pass-sync.test.mjs`'s `/legal must be a function/` becomes `/eligible must be a function/` — the only assertion whose *text* changes (the field's name changed with the spelling; what it asserts does not). (c) `transformation-drivers.test.mjs`'s `applyPass` leg is, after the port, the same call as its async leg — kept as an independent second application with a fresh manager.

**What warrants a second pair of eyes.** The `gated` helper in each of the 7 test files, and the two places where a *replacement* spread is used where append would differ (r3-defects' `applyTransformation({ ...inlinePass, obligations: ... })`).

**Code review instructions.** `git show 791d3b9 -- tests/ tools/` file by file; every hunk should be a name/import/call-shape change; grep the diff for removed `assert` lines — there should be none except the `/legal/` → `/eligible/` message.

## Step 4: evidence and validation

**What I did.** Ran the after census (`scripts/01-census.mjs 2-after`), the five suites, the two tool samples, the baselines check, `npm run check`, `npm run build`, `node tools/build-site.mjs`, and Prettier on the changed framework files.

**Why.** The acceptance list; the tools' output identity and the baselines are the proof this was a move, not a rewrite.

**What worked.** Tool samples identical (modulo `ms` timings): `mutation-score.mjs --projects start-here`: 55 sites, 42/55 killed; `mutation-score-candela.mjs --count 1 --bcm 0`: `acosf`, 60 sites, 48/60 killed. Baselines: `no differences`.

**What didn't work.** **The coordinator's `02-baselines.mjs` crashes**: its *timing* section (which `check` never compares) calls `applyNativePassSync` 50 times, and after the K1 deletion that import is `undefined`. The ticket is read-only, so I copied the script to my ticket's `scripts/02-baselines-check.mjs` with only the timing section ported (same 50 applications, same always-true gate, through `applyTransformationSync`) and compared against the coordinator's unmodified `various/baselines/main.json`: `no differences`. **The coordinator must port that one timing loop at merge** (any other K1-adjacent lane that runs the original script will hit the same crash).

**What I learned.** Exported names 459 → 451 (−8: the seven names plus `ApplyOptions`); lines 13,181 → 13,061; passes "nobody" 32 → 28.

**What was tricky.** Prettier: my two changed framework files were clean before, so I ran `prettier --write` on exactly those two (the 6 other `format:check` warnings — core/data.ts, ir/store.ts, typed/* — predate this lane and I left them); the reformat only re-wrapped an import and dropped a trailing blank line, then `npm run check` was clean again.

**What warrants a second pair of eyes.** The baselines-check copy (`scripts/02-baselines-check.mjs`) against the coordinator's original — the diff should be the header comment and the timing block only.

**Code review instructions.** `diff` the two scripts; re-run `node scripts/02-baselines-check.mjs check <IRWB-039 ticket>/various/baselines/main.json` and the two tool samples on the last commit.
