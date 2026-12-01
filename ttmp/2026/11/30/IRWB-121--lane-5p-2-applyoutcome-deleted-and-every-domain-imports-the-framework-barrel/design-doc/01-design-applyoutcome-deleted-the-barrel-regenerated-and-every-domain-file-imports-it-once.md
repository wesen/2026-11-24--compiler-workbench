---
Title: 'Design: applyOutcome deleted, the barrel regenerated, and every domain file imports it once'
Ticket: IRWB-121
Status: active
Topics:
    - framework
    - ir
    - imports
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - src/framework/strategy/chain.ts
    - src/framework/passes/index.ts
    - src/framework/passes/outcome.ts
    - src/framework/index.ts
    - src/typed/backend/index.ts
    - tests/framework/public-api.test.mjs
ExternalSources: []
Summary: "Lane 5P-2 of phase 5 (IRWB-113 guide sections 5.2, 5.4, 3.3 rule R2, decision 5P-5 (b)), the last wave: part 1 deletes the two applyOutcome* aliases and moves their eight test files onto the chain's run/runSync; part 2 regenerates src/framework/index.ts from the merged tree and rewrites every framework import outside src/framework (src, tools, site-src, and the 57 domain test files) into one declaration per file, flips the two public-api todo tests, and deletes typed/backend/index.ts's two framework re-exports. Imports only: no artifact, decision or baseline may move."
LastUpdated: 2026-11-30T20:10:00-05:00
WhatFor: "Reviewing lane 5P-2 before and after its two commits; checking that the rewrite is import lines only and that the barrel's name list is exactly what the domains and domain tests import."
WhenToUse: "When merging 5P-2, when a later lane edits an import line outside src/framework, or when the public-api test fails and the reviewer must tell a real leak from a new legitimate name."
---

# Design: `applyOutcome` deleted, the barrel regenerated, and every domain file imports it once

Lane 5P-2 of phase 5. Phase 5 is "one spelling per concept" (IRWB-079 design §14); the exported-name target
(at most 269) is dropped and two measures replace it: the size of the public barrel `src/framework/index.ts`,
and the number of duplicate paths. This lane does the last wave (guide section 9): part 1 deletes the two
`applyOutcome` aliases, part 2 makes the barrel the only way a domain reaches the framework.

## 1. What exists at the base commit, and what changes

The base commit is `cae92ec` (waves 2 and 3 merged: 5E-2, 5B-2, 5B-3, 5D, and the coordinator's folding of
`PassResult` into `TransformationResult`).

| Thing | At the base | After this lane |
|---|---|---|
| `applyOutcome`, `applyOutcomeSync` | real functions in `strategy/chain.ts:531-575`, executed only by `applyTransformation*` inside the same file and by 8 test files; no `src/` caller | deleted; `applyTransformation*` calls `driveAsync`/`driveSync` over `applySteps` itself |
| `src/framework/index.ts` | 283 lines, 184 names, written by 5P-1 against an older inventory; lists `applyOutcome`? no, lists names 5D and 5E removed and misses names they added | regenerated from the merged tree; every name the domains and domain tests import, one name per line, values and types split per module, plus a "used by domain tests" group |
| Framework imports outside `src/framework` | 74 non-test files through 37 paths, 57 domain test files, 2 namespace imports, dynamic `dist/` imports in tools and tests | one static declaration per file from the barrel (or `import type` when every name is a type); dynamic imports name `../dist/framework/index.js`; `site-src/engine-worker.js` names `../src/framework/index.ts` |
| `tests/framework/public-api.test.mjs` | two tests `todo: '5P-2'` | both live |
| `src/typed/backend/index.ts` | re-exports `correspondencePairs` and `traceBack` from the framework (a domain module as a second path, finding 31) | the two re-exports deleted; `backend-chain.test.mjs` imports `correspondencePairs` from the barrel |

The lane changes import lines and deletes two functions. It must not change an artifact, a decision, an edit
record, a manager recording or a CUDA source: the oracle (`02-baselines.mjs check`) is run after each part.

## 2. Part 1: deleting the two aliases

`applyOutcome`/`applyOutcomeSync` are the runner's outcome without the chain's certificate. Since 5B-2 they are
already thin: `applySteps` runs `runSteps(step(t, { params, also: ensures, outputId }), before, ctx)`, and 5B-1's
unit law makes `finish` return a bare step's own outcome inside the chain's. So `run(step(t, …), before, ctx)`
gives the same value plus `certificate`.

**Test files.** The eight files are moved to `run`/`runSync` as 5B-3 moved `typed/program.ts`
(`run(step(pass, { also: contract ? [contract] : [] }), this.head, { manager, params, origin })`). Each file
gets the same three-line local helper:

```js
const outcomeOf = async (t, before, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = await run(step(t, { also: ensures, outputId, params }), before, {
    ...ctx,
    params,
  });
  return outcome;
};
```

with a `runSync` twin where the file used the synchronous driver. A helper rather than inlining the call at
each site, because the files also assert on whole outcomes (`assert.deepEqual(explicit, shorthand)`) and the
certificate would have to be stripped at each comparison; the helper keeps every assertion as it is.

**One assertion nearly changes, and does not.** The guide (2.3, difference 4) says the chain puts the origin
into the application's `inputs`, and `tests/framework/c2-chain.test.mjs` test 6 pins `seen.inputs` as `{}`
through `applyOutcome`. Read on the merged tree, `runChain` builds `{ ...ctx.inputs, origin }` but hands the
*step's* application `inputs: ctx.inputs` unchanged (the origin-enriched bag goes only to a `spanning`
application, `chain.ts:431`). So a bare step sees `{}` with `origin` in `ctx` as well, and test 6's assertion
holds unchanged; the origin reaches the check through the application's `origin` field. (Correction, measured in
diary step 2, after this note's first draft expected the assertion to move.)

**Alias deletion.** In `chain.ts`, `applyTransformation` becomes `orThrow(await driveAsync(applySteps(...)))` and
`applyTransformationSync` becomes `orThrow(driveSync(applySteps(...), 'Pass ' + t.id))`, keeping the current
labels; `applySteps` stays (its `pending`-without-store refusal is the drivers'). `passes/index.ts` loses the two
lines. The comment in `passes/outcome.ts` that says "`applyOutcome`/`applyOutcomeSync` are that outcome without
the certificate" is corrected to name the chain's `run`/`runSync`, and `workbench/checked.ts`'s comment and
`tools/audit-preservation.mjs`'s comment stop naming the deleted names.

**Two tests lose a part, because their subject was the deleted driver.** Beyond the call-site moves, two tests
compared the old drivers against the chain:

- `c2-chain`'s "bare-step unit law" table (nine cases × two drivers) compared `applyOutcome*`'s outcome against
  `run*`'s field by field. With one side gone, the case table stays and asserts the chain's own law (the status,
  one certificate report) plus the throwing alias's agreement with the chain's result or error; the
  driver-vs-chain field comparisons have no subject left.
- `c5-obligations`' 5E-7 test listed the two outcome drivers beside the two chain modes; the two chain modes
  remain.

Both are named in the report. No other assertion in the eight files changes.

*Alternative rejected:* keeping `applyOutcome` as a one-line alias of `run` and hiding it from the barrel. It
would leave the concept with two spellings in the tree the phase is measured on, which is what the lane exists
to remove.

## 3. Part 2: the barrel and the rewrite

### 3.1 The barrel is generated from a measurement, not edited by hand

Probe 02 (inventory) and probe 04 (draft) are run on the merged tree, copied into this ticket's `scripts/` with
their output paths retargeted at this ticket (they must not write into the read-only IRWB-113 ticket). The
barrel is then **derived from what the rewritten files actually import**: after the rewrite, the set of names
imported from the barrel by `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools`,
`site-src` is the barrel's main list, and the set imported by the domain test files is the "used by domain tests"
group. That is the same information probe 02 gives, taken after the change rather than before it, so the barrel
cannot disagree with the files by a typo in a name list.

Groups keep the 5P-1 shape (a comment naming the defining module, values then types, sorted, one name per line),
because a later lane that removes a name edits one line and two lanes rarely touch the same line.

*Alternative rejected:* keeping 5P-1's file and adding/removing names by hand from probe 02's diff. It is the
same work with a second source of truth, and the file has already drifted from the tree (5D and 5E added and
removed names after 5P-1 merged).

### 3.2 One declaration per file, and the three exceptions rule R2 names

Every file in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/` and
`site-src/engine-worker.js` gets exactly one framework import declaration:
`import { a, b, type C } from '<relative>/framework/index.js'`, or `import type { … }` when every name it
imports is a type. Tools keep their lazy loading but name `../dist/framework/index.js`.

Domain tests (`tests/typed`, `tests/tensor`, `tests/workbench`, `tests/labs`, every test outside
`tests/framework/` and `tests/stdlib/`) follow rule R2: they import the barrel like a domain, so the names only
they use (`PassError`, `isCross`, `attempt`, `deserializeIR`, `project`, `correspondenceFromDerivation`,
`validateDerivation`) enter the barrel in a commented group. The three differential measurement hooks
(`setDifferentialReuse`, `differentialStats`, `runDifferentialAsync`) stay **out** of the barrel and are reached
through the one allow-listed path `dist/framework/contracts/differential.js`, which
`public-api.test.mjs` names.

`tests/framework/` and `tests/stdlib/` are left alone: they are white-box tests of modules and boundaries.

*Alternative rejected:* R1 (tests import any path). It would leave two paths per name in the test tree, which is
the duplicate this phase removes. R3 (every test imports the barrel) would put test hooks such as
`sha256Portable` and `validateOnce` into the measured API.

### 3.3 The mechanical rewrite

A script (`scripts/03-rewrite-imports.mjs`) does the rewrite with the TypeScript compiler API, not with regular
expressions, because a name's public spelling is not always its local or defining name:

- `strategy/editing`'s `diff` is the barrel's `diffPlans` (the 5P-1 collision resolution), so a file that
  imports it gets `diffPlans as diff`;
- a type must be imported with `type` under `verbatimModuleSyntax` (finding 7), so each name's value-or-type is
  read from the barrel's own export list;
- the two namespace imports in the domain tests (`import * as S from '…/strategy/index.js'`) are expanded to
  named imports and their property accesses rewritten (`S.apply` → `apply`, `S.diff` → `diffPlans`), because a
  namespace import would keep the barrel unaudited by the third test (it compares named import lists).

The script prints what it could not resolve (a name with no barrel spelling) instead of guessing; those names
are added to the barrel and the script is run again.

### 3.4 The two `todo` tests, and the one test that must widen

Both `todo: '5P-2'` tests in `tests/framework/public-api.test.mjs` are flipped. The second one ("outside the
framework imports use its barrel") passes unchanged. The third one ("the barrel exports exactly what domains
import") compares the barrel's export list with the names seven domain areas import from it; under R2 the
barrel also carries the domain-test group, so the test's input set gains `tests/typed`, `tests/tensor`,
`tests/workbench`, `tests/labs` — keeping its meaning ("the barrel is exactly the API its importers use") and
making the group load-bearing rather than decorative. Without that change the test would fail on every
domain-test name. This is the one line of that test the brief allows changing ("whatever they need to pass").

## 4. What the lane does not do

- The directory barrels (`passes/index.ts` and the rest) stay: the oracle imports
  `dist/framework/passes/index.js`, and `tests/framework/` uses them (decision 5P-4 (a)).
- `applyTransformation`/`applyTransformationSync` stay as the documented throwing aliases; the oracle imports
  `applyTransformationSync` and must keep working.
- `tests/framework/` and `tests/stdlib/` keep their white-box paths (rule R2).
- No framework module imports the barrel; the public-api test's fourth check enforces it, and a framework module
  that did would create an evaluation cycle through every module.
- Removing the `inputs.origin` spelling (concept M2) belongs to the coordinator's cleanup, not here; this lane
  only records that `c2-chain` test 6 now sees it.

## 5. Inputs, and what the lane assumes

The lane's input is this repository's tree at `cae92ec`. It assumes every framework name a checked file imports
has exactly one public spelling (either its own name, `diffPlans`, or `CheckResultType`) or can be given one by
adding it to the barrel; a name the script cannot resolve is a hard error in the script, not a silent skip. It
assumes TypeScript resolves the barrel the same way the checker does in `tsc`; `npm run check` is the witness.
Nothing in the lane has a runtime input, so it specifies no error handling beyond the script's refusal to guess.

## 6. Measurement plan

- **The barrel and the declarations**: `node --test tests/framework/c0-laws.test.mjs` prints both (373
  declarations and 184 barrel names at the base).
- **Lines**: `find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l` (42,347 at the base;
  12,829 / 24,260 / 5,258).
- **The site bundle**: `node tools/build-site.mjs` before and after (3,540 KiB app.js, 1,647 KiB on demand at
  the base), since every domain module now imports the whole barrel and only esbuild's tree shaking keeps the
  size.
- **The baselines**: `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` after each part; it must
  print `no differences`.
