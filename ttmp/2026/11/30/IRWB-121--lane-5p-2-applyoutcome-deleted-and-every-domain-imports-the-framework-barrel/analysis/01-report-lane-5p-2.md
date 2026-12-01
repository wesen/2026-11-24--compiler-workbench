---
Title: 'Report: lane 5P-2'
Ticket: IRWB-121
Status: active
Topics:
    - framework
    - ir
    - imports
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - src/framework/index.ts
    - src/framework/strategy/chain.ts
    - src/typed/backend/index.ts
    - tests/framework/public-api.test.mjs
ExternalSources: []
Summary: "Lane 5P-2 reported: applyOutcome/applyOutcomeSync deleted and eight test files moved onto the chain's run/runSync; the barrel regenerated (192 names, of which 8 only domain tests use) and every framework import outside src/framework rewritten into one declaration per file (353 declarations -> 135, 589 lines -> 631); typed/backend/index.ts's two framework re-exports deleted; the two public-api todo tests live. Suites 877 pass / 0 fail (typed 274, framework 292, tensor 110, labs 73, stdlib 93, workbench 35; 3 skipped), tsc clean, oracle no differences, app.js -418 bytes and the on-demand worker +3,671 bytes."
LastUpdated: 2026-11-30T20:45:00-05:00
WhatFor: "Checking lane 5P-2's acceptance: what changed file by file, the numbers before and after, the tests that changed, and what the lane left out."
WhenToUse: "When merging 5P-2, when a later lane or the cleanup touches an import line outside src/framework or the barrel's domain-test group, or when the public-api test fails after a merge."
---

# Report: lane 5P-2

## 1. What the lane is

Phase 5 of the consolidation round is "one spelling per concept" (IRWB-079 design §14): the exported-name target
is dropped and two measures replace it, the size of the public barrel `src/framework/index.ts` and the number of
duplicate paths. This is the last lane (5P-2, guide sections 5.2 and 5.4, rule R2 of 3.3, decision 5P-5 (b)),
split in two: **part 1** deletes the two `applyOutcome*` aliases, **part 2** makes the barrel the only way a file
outside `src/framework` reaches the framework.

Base commit: `cae92ec` (waves 2 and 3 merged). Two commits:

| Commit | Content |
|---|---|
| `28d1a2d` | the design note and the base measurements |
| `b9a3607` | part 1: the aliases deleted, the eight test files on `run`/`runSync` |
| `139be02` | part 2: the barrel's domain-test group, the rewrite of 129 files, the two `public-api` tests, this report |
| `cf4dc9f` | the rewrite script's idempotence rule (a file already through it is skipped), found by re-running it |

## 2. Part 1: `applyOutcome` and `applyOutcomeSync` deleted

They were the chain's outcome without its certificate, already thin wrappers over `runSteps(step(t, …))`
since 5B-2. `applyTransformation`/`applyTransformationSync` now drive `applySteps` themselves
(`orThrow(await driveAsync(applySteps(…)))` and `orThrow(driveSync(applySteps(…), 'Pass ' + t.id))`), so the
`Pass <id>` label of the synchronous driver is unchanged and the oracle's `applyTransformationSync` keeps working.

The eight test files got one local helper each (a `runSync` twin in the four synchronous files, a `sync` flag in
`c1-evidence`), which runs one step of the chain and destructures the certificate away — so every assertion that
compared a whole outcome still compares the same thing.

**Two tests lost a part, because their subject was the deleted driver.** No other assertion changed:

| Test | What changed and why |
|---|---|
| `tests/framework/c2-chain.test.mjs`, the "bare-step unit law" loop (9 cases × 2 drivers) | the table compared `applyOutcome*`'s outcome against `run*`'s field by field. With one side deleted, the case table stays and asserts the chain's own law (the status, one certificate report) and the throwing alias's agreement with the chain's result or error; the driver-vs-chain field comparisons (`evidence`, `obligations`, `refused`, `candidate`, `reason`, `Object.keys`) have no subject left |
| `tests/framework/c5-obligations.test.mjs`, 5E-7 ("a malformed candidate is refused without a contract's port validation") | its four-entry list named the two outcome drivers beside the two chain modes; the two chain modes remain |
| `tests/framework/c2-chain.test.mjs`, "the throwing drivers identify the transformation when `pending` is combined with a store" | the two `applyOutcome*` entries are gone; the two throwing entries stay (the message is `applySteps`', unchanged) |

**One prediction was wrong and is corrected in the design note**: the guide's section 2.3 says the chain puts the
origin into the application's `inputs`, and `c2-chain` test 6 pins `seen.inputs` as `{}`. In the merged code
`runChain` hands a *step's* application `inputs: ctx.inputs` unchanged and the origin-enriched bag only to a
`spanning` application, so test 6's assertion holds as it was.

## 3. Part 2: the barrel and the rewrite

### 3.1 The barrel

Probes 02 and 04 were rerun on the merged tree (copies in `scripts/`, outputs in `various/`):

- 1,413 framework import bindings from 162 files outside `src/framework`, 220 distinct symbols; **184 imported by a
  domain area** (107 values, 77 types only), 36 only by tests, 0 unresolved;
- one name collision left, `diff` (`ir/diff` / `strategy/editing`), which 5P-1 resolved as `diffPlans`;
- the committed barrel exported **exactly** those 184 names already: regeneration found no drift, so the 5P-1 style
  (a comment per defining module, values then types, one name per line) is kept and the only addition is the group
  rule R2 needs.

`src/framework/index.ts` gains a commented group **"used by domain tests"** with the eight names only domain tests
import: `PassError`, `semanticCorrespondence` (`passes/define-pass.js`), `isCross` (`passes/transformation.js`),
`deserializeIR`, `project` (`ir/adapters.js`), `correspondenceFromDerivation`, `validateDerivation`
(`ir/derivation.js`), `attempt` (`strategy/builders.js`). The three differential measurement hooks
(`setDifferentialReuse`, `differentialStats`, `runDifferentialAsync`) are **not** in the barrel; the rewrite sends
them to `dist/framework/contracts/differential.js`, the one allow-listed path `public-api.test.mjs` names.

Barrel: **184 → 192 names**.

### 3.2 The rewrite (130 files)

`scripts/03-rewrite-imports.mjs` rewrites, with the TypeScript checker rather than regular expressions, every
framework import in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`,
`site-src/engine-worker.js` and the 57 domain test files:

- one declaration per file: `import { a, type B } from '<rel>/framework/index.js'`, or `import type { … }` when
  every name is a type (78 of 184 are types, so `verbatimModuleSyntax` needs this); the one aliased name is
  `diff as diffPlans` where a file imports `strategy/editing`'s `diff`;
- `import * as S from '…/framework/<module>.js'` and `const X = await import(…)` become named imports and their
  property accesses are rewritten (`S.plan` → `frameworkPlan` where the file declares its own `plan`);
- `const { … } = await import('…/framework/<module>.js')` keeps its destructuring and names the barrel; a file's
  top-level ones are merged into one declaration, an import inside a function stays where it is;
- tools and tests name `…/dist/framework/index.js`, src names `…/src/framework/index.js`, and
  `site-src/engine-worker.js` names `'../src/framework/index.ts'` (the site bundles TypeScript sources).

Measured (`scripts/04-import-lines.mjs`, HEAD against the working tree, `various/01-import-lines.txt`):

| Area | Files | Import lines before | after | Declarations before | after |
|---|---:|---:|---:|---:|---:|
| src/typed | 35 | 173 | 196 | 116 | 34 |
| src/tensor | 9 | 88 | 95 | 36 | 9 |
| src/labs | 16 | 172 | 189 | 61 | 16 |
| src/workbench | 4 | 14 | 12 | 14 | 4 |
| src/conformance | 2 | 5 | 2 | 5 | 2 |
| tools | 7 | 12 | 7 | 12 | 7 |
| site-src | 1 | 1 | 1 | 1 | 1 |
| tests (domain) | 57 | 124 | 129 | 108 | 62 |
| **total** | **131** | **589** | **631** | **353** | **135** |

(The declarations after are more than the files with framework imports because the allow-listed differential
declaration and the two function-local dynamic imports count too: 5 files carry a second declaration.)

### 3.3 Decision 5P-5 (b)

`src/typed/backend/index.ts` no longer re-exports `correspondencePairs` and `traceBack`; a comment says where they
moved. Readers updated:

| Reader | Change |
|---|---|
| `tests/typed/backend-chain.test.mjs` | imports `correspondencePairs` from the barrel (as the brief says) |
| `tests/typed/backend-steps.test.mjs` | same (a second reader the guide's list missed) |
| `tests/framework/c0-laws.test.mjs` | imports it from `dist/framework/ir/index.js` (a framework test stays white-box) |
| `tests/framework/c2-chain.test.mjs` | same |

## 4. The two `public-api` tests, and one that had to widen

Both `todo: '5P-2'` tests are live. The second ("outside the framework imports use its barrel") passes unchanged
over `src`, `tools`, `site-src`, `tests/typed`, `tests/tensor`, `tests/workbench`, `tests/labs`, with
`dist/framework/contracts/differential.js` as the one allow-listed path.

The third ("the barrel exports exactly what domains import") compares the barrel's export list with the names
imported **from the barrel** by the seven domain areas. Under R2 the barrel also carries the domain-test group, so
its input set gains `tests/typed`, `tests/tensor`, `tests/workbench`, `tests/labs`. Without that, the test would
fail on every domain-test name; with it, the group is load-bearing: a name added to the barrel and imported by
nobody fails the test.

The fourth ("no framework module imports the public barrel") is unchanged.

## 5. The numbers

| Measure | Base `cae92ec` | After part 1 | After part 2 |
|---|---:|---:|---:|
| framework declarations (`c0-laws`) | 373 | 371 | **371** |
| public barrel names (`c0-laws`) | 184 | 184 | **192** |
| lines `src/framework` + `src/typed` + `src/tensor` | 42,347 (12,829 / 24,260 / 5,258) | 42,303 (12,806 / 24,260 / 5,258) | **42,373** (12,806 / 24,302 / 5,265) |
| site bundle, `app.js` | 3,624,616 B (3,540 KiB) | — | **3,624,198 B (3,539 KiB)** |
| site bundle, Candela on demand (`engine-worker.js`) | 940,945 B (1,647 KiB) | — | **944,616 B (1,650 KiB)** |

The site bundle's main chunk shrank by 418 bytes, and the on-demand Candela worker grew by 3,671 bytes (+0.4%):
its bundle now pulls the barrel module graph instead of two module paths, and esbuild's tree shaking kept almost
all of it out of `app.js`. Nothing else in the bundle changed (50 projects, 17 chapters, 150 source files).

The barrel's own 9 lines of growth are the domain-test group; the framework's net −23 lines are part 1's −40 and
the barrel's group; typed's +42 and Tix's +7 lines are the merged import lists (a name per line under prettier).

## 6. The suites, `tsc`, the oracle, formatting

| Check | Result |
|---|---|
| `npm run check` (tsc) | clean |
| `node --test tests/framework/*.test.mjs` | 292 pass, 0 fail, 0 todo |
| `node --test tests/typed/*.test.mjs` | 274 pass, 0 fail, 2 skipped |
| `node --test tests/tensor/*.test.mjs` (except `*-gpu`) | 110 pass, 0 fail |
| `node --test tests/workbench/*.test.mjs` | 35 pass, 0 fail, 1 skipped |
| `node --test tests/labs/*.test.mjs` | 73 pass, 0 fail |
| `node --test tests/stdlib/*.test.mjs` | 93 pass, 0 fail |
| `02-baselines.mjs check` | `no differences from …/various/baselines/main.json`; `timing: inline on attention 0.562 -> 0.719 ms per application` |
| `node tools/build-site.mjs` | built in 309 ms |
| `npm run format:check` | 3 warnings, all pre-existing (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`; verified by piping `git show HEAD:<file>` through prettier) |

The oracle was run after `npm run build` on both commit states (before part 2's commit and after), and after part 1
it printed the same `no differences`.

## 7. Every changed test, and why

**Part 1's eight files** (assertions preserved except the two trimmed tests of section 2):

| File | What changed |
|---|---|
| `tests/framework/c1-evidence.test.mjs` | `applyOutcome`/`applyOutcomeSync` → one `outcomeOf` helper over `run`/`runSync` |
| `tests/framework/c2-chain.test.mjs` | nine call sites → `outcomeOf`/`outcomeOfSync`; the unit-law loop trimmed as in section 2; the pending+store test's two outcome-driver entries dropped |
| `tests/framework/c5-obligations.test.mjs` | six call sites → `outcomeOf`; the 5E-7 list keeps the two chain modes |
| `tests/framework/decision.test.mjs` | four call sites → `outcomeOf` |
| `tests/tensor/evidence.test.mjs` | three call sites → `outcomeOf` |
| `tests/tensor/tolerance.test.mjs` | one call site → `outcomeOf` |
| `tests/workbench/checked-lowering.test.mjs` | one call site → `outcomeOf` |
| `tests/workbench/outcome-consumers.test.mjs` | two call sites → `outcomeOf` |

**Part 2**: 57 domain test files changed **import lines only**, by the script, except four that also had a
namespace expanded and three named here:

| File | What changed |
|---|---|
| the 57 domain test files under `tests/{typed,tensor,workbench,labs}` | framework imports → one declaration from `dist/framework/index.js` (top-level dynamic imports merged; the three hooks to `contracts/differential.js`) |
| `tests/labs/effects-objectives.test.mjs` | `import * as C` expanded: `C.defineIR` → `defineIR`, … (body lines change with the import) |
| `tests/labs/strategy-leaves.test.mjs` | `import * as S` expanded: `S.apply` → `apply`, …; `S.plan` → `frameworkPlan` (the file declares its own `plan`) |
| `tests/typed/meaning-memo.test.mjs` | `const C = await import(contracts/index)` expanded in place to the names it used; the hooks to the allow-listed module |
| `tests/typed/parallel.test.mjs` | same as `meaning-memo` |
| `tests/typed/backend-chain.test.mjs` | `correspondencePairs` from the barrel (5P-5 (b)) |
| `tests/typed/backend-steps.test.mjs` | `correspondencePairs` from the barrel (5P-5 (b), a reader the guide missed) |
| `tests/framework/c0-laws.test.mjs` | `correspondencePairs` from `dist/framework/ir/index.js` (5P-5 (b), a reader the guide missed) |
| `tests/framework/c2-chain.test.mjs` | same import; the comment naming it |
| `tests/framework/public-api.test.mjs` | both `todo` flags removed; the third test's input set widened to the domain test dirs |

No assertion in any test was weakened. `git diff -U0 tests` contains only import declarations, the namespace
rewrites, the two `todo` removals, the widened directory list and the four `B.correspondencePairs` →
`correspondencePairs` renames.

## 8. What I left out, and what I believe is wrong in the brief

- **Dynamic imports inside a function keep their own statement** (two files: `tests/typed/candela.test.mjs`,
  `tests/typed/outcome-consumers.test.mjs`), so those two files have two declarations from the barrel. Merging them
  would move a binding out of the function's scope; the brief's parenthetical for tools ("dynamic imports
  `await import('../dist/framework/index.js')`") reads as a path change, not a merge.
- **`src/labs/strategy-leaves.ts:31` keeps `declare module '../framework/strategy/ir.js'`.** It is a module
  *augmentation*, not an import: it must name the module it augments, and the public-api test does not inspect it
  (it looks at `import`/`export … from` and dynamic imports). Rewriting it to the barrel would augment a different
  module.
- **The three pre-existing prettier failures** are left alone: they are not this lane's files.
- **`inputs.origin`** (concept M2) is untouched: the cleanup owns it.
- Brief/guide inaccuracies met on the way, all reported above: the guide's 5P-5 (b) says the two re-exports' "only
  readers are tests (`backend-chain.test.mjs`)", but `tests/framework/c0-laws.test.mjs` and
  `tests/typed/backend-steps.test.mjs` read `B.correspondencePairs` too; and guide section 2.3's difference 4 (the
  origin in `inputs`) applies to a spanning application only, so `c2-chain` test 6 did not need the change the
  guide's text implies.

## 9. Where to look

- `scripts/01-barrel-inventory.mjs`, `02-barrel-draft.mjs` — the guide's probes, with this ticket's output paths.
- `scripts/03-rewrite-imports.mjs` — the rewrite; its comments name each exception. It is idempotent: a dry run
  on the committed tree reports `0 file(s) would change`.
- `scripts/04-import-lines.mjs` — the before/after import-line measurement.
- `various/04-barrel-inventory.json`, `05-barrel-inventory.md`, `06-barrel-draft.ts`, `07-barrel-names.json`,
  `01-import-lines.txt` — the probe outputs.
- `src/framework/index.ts` — the barrel, including the new "used by domain tests" group.
- `tests/framework/public-api.test.mjs` — the rule, live.
