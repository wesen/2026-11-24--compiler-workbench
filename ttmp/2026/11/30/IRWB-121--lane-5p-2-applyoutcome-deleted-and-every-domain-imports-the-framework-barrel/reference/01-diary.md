---
Title: Diary
Ticket: IRWB-121
Status: active
Topics:
    - framework
    - ir
    - imports
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T20:15:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide, create the ticket, measure the base, write the design note

I read phase 5's intern guide (sections 1-2, 3.3, 3.5, 5.1-5.5, 9, 10, 11), the design's sections 4 and 13.1
summary, and the current sources the lane touches; created the ticket; took the four base measurements and
confirmed the oracle imports; and wrote the design note before changing any code.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-113). Your step is one of them.
>
> Your ticket is IRWB-121. This is a **framework refactor lane**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md` is phase 5's intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane's section in full; the round's design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.
>
> ## Your task: lane 5P-2, the import rewrite (guide section 5.2 "5P-2", 5.4, rule R2 of section 3.3, decision 5P-5 (b)), preceded by one deletion
> Waves 2 and 3 merged: 5E-2 (IRWB-117), 5B-2 (IRWB-118), 5B-3 (IRWB-119: `strategy/leaves.ts`, `bridge.ts` deleted, `PassResult` importers moved), 5D (IRWB-120: `evidenceOf`, the compatibility views deleted, `Check` → `CheckResultType`), and the coordinator folded `PassResult` into `TransformationResult` and deleted it. Line numbers in the guide predate these: find code by name.
> **Part 1, first and in its own commit: `applyOutcome` and `applyOutcomeSync` deleted.** They are aliases in `strategy/chain.ts` with no caller left in `src/` (5B-3 and 5D moved them; `tools/audit-preservation.mjs` and `workbench/checked.ts` mention them in comments only: correct the comments). Replace their calls in the eight test files that still use them (`tests/framework/c1-evidence`, `c2-chain`, `c5-obligations`, `decision`, `tests/tensor/evidence`, `tolerance`, `tests/workbench/checked-lowering`, `outcome-consumers`) with `run`/`runSync` of the transformation, as 5B-3 did in `typed/program.ts` (read its report, `ttmp/2026/11/28/IRWB-119--*/`): `run(step(t, { params, also: ensures }), before, { manager, store, origin, inputs, pending })`; the outcome is the same plus a `certificate`, so a `deepEqual` on a whole outcome compares without the certificate. Each assertion keeps what it asserts. Then delete the two aliases, their lines in `passes/index.ts`, and the comment in `passes/outcome.ts` that names them.
> **Part 2: the rewrite.** Regenerate `src/framework/index.ts` from the merged tree (rerun the guide's probes 02 and 04 in `ttmp/2026/11/30/IRWB-113--*/scripts/`; they are read-only, run them, copy them into your ticket's `scripts/` if they need changes). Rewrite the framework imports of every file in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/engine-worker.js` and the domain tests (every test outside `tests/framework/` and `tests/stdlib/`, rule R2) into one declaration per file from the barrel (`import { a, b, type C } from '…/framework/index.js'`, or `import type { … }` when every name is a type; tools' dynamic imports `await import('../dist/framework/index.js')`; `site-src/engine-worker.js` to `'../src/framework/index.ts'`). Under R2 the names only domain tests use enter the barrel in a commented group "used by domain tests", and the differential measurement hooks stay internal, reached through the one allow-listed path `dist/framework/contracts/differential.js`. Decision 5P-5 (b): delete `typed/backend/index.ts`'s re-exports of `correspondencePairs` and `traceBack`; `backend-chain.test.mjs` imports them from the barrel. Flip the two `todo: '5P-2'` tests in `tests/framework/public-api.test.mjs` and make them pass. Run prettier on every changed file.
> **Keep:** the directory barrels (`passes/index.ts` and the rest; decision 5P-4 (a)); **the oracle imports `dist/framework/passes/index.js` (`applyTransformationSync`) and `dist/typed/strategies.js`, so both must keep working unchanged.** No framework module may import `src/framework/index.ts` (the public-api test checks it).
> **Measure** the site bundle (`node tools/build-site.mjs`; the sizes it writes) before and after the rewrite, and report both.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** every suite passes with no assertion changed except the `applyOutcome` calls of part 1; `public-api.test.mjs` with its two tests no longer `todo`; `layering.test.mjs`.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them: part 1 is tests only, and part 2 changes import lines only. Run the check after each part.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** Part 1: `src/framework/strategy/chain.ts` (the two aliases only), `passes/index.ts`, `passes/outcome.ts` (a comment), comments in `workbench/checked.ts` and `tools/audit-preservation.mjs`, the eight test files named. Part 2: the import lines (and nothing else) of the files named, `src/framework/index.ts`, `src/typed/backend/index.ts` (two re-exports), `tests/framework/public-api.test.mjs` (the two `todo` flags and whatever they need to pass). Not any other line of `src/framework/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-121:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

### What I did

Read the intern guide's sections 1-2 (the system at `c6fa016`), 3.3-3.5 (rule R2, collisions, the proposed
barrel), 4 (the duplicate-path inventory), 5.1-5.5 (lane 5P), 9 (files, waves, cells), 10 (findings) and 11
(the measures). Checked the guide's claims against the merged tree: `src/framework/index.ts` exists (283 lines,
184 names), `applyOutcome`/`applyOutcomeSync` are still real functions in `strategy/chain.ts:531-575` with 8
test-file callers and no `src/` caller, `typed/backend/index.ts:116` still re-exports `correspondencePairs` and
`traceBack`, and `tests/framework/public-api.test.mjs` has the two `todo: '5P-2'` tests.

Took the base measurements after `npm run build`:

| Measure | Base (`cae92ec`) |
|---|---|
| framework declarations (c0-laws) | **373** |
| public barrel names (c0-laws) | **184** |
| lines `src/framework` + `src/typed` + `src/tensor` | **42,347** (12,829 + 24,260 + 5,258) |
| site bundle | app.js **3,540 KiB** (3,624,616 bytes), on demand **1,647 KiB** (engine-worker.js 940,945 bytes), 50 projects, 17 chapters, 150 source files |
| files importing the framework outside `src/framework` | 170 (incl. 57 domain test files) |

Created the ticket with `docmgr ticket create-ticket` and three documents (design-doc, reference diary,
analysis report), then wrote the design note.

### Why

The brief requires the design note to be written and committed before any code changes, and the measurements
have to be taken on an unmodified tree so that "before" is trustworthy.

### What worked

`npm run build` (6.4 s), `node --test tests/framework/c0-laws.test.mjs` (12 pass, prints the two numbers) and
`node tools/build-site.mjs` (247 ms) all run clean at the base, so the base row above is measured, not quoted.

### What didn't work

Nothing failed yet. One deviation to report: the guide's probes 02 and 04 write their output into the read-only
IRWB-113 ticket (`various/04-barrel-inventory.json`, `05-barrel-inventory.md`, `06-barrel-draft.ts`,
`07-barrel-names.json`), so "rerun the guide's probes" would write into a ticket the brief marks read-only. The
brief permits copying a probe into this ticket's `scripts/` "if it needs changes"; a changed output path is such
a change, and I will copy both probes with their `ticket` constant retargeted.

### What I learned

- The lane is smaller than the guide's estimate in one place and bigger in another: `applyOutcome*` are already
  thin wrappers over `runSteps`, so part 1 is mechanical; but the rewrite touches 170 files (74 non-test + 57
  domain tests + tools/site-src), more than the 74 the guide counted, because R2 pulls in the domain tests.
- The barrel has drifted since 5P-1 (5D and 5E added and removed names), so "regenerate" is not a formality.
- The third public-api test compares the barrel exactly against the seven domain areas' barrel imports, which
  under R2 leaves out the domain-test group. It has to widen, or the group would make it fail.

### What was tricky

Deciding what "one declaration per file" means for the two namespace imports in `tests/labs` and for dynamic
`await import()` in tools and tests: a namespace import is a path through the barrel but not a name list, which
the third test cannot audit. The design note resolves it by expanding namespaces to named imports.

### What warrants a second pair of eyes

- The `c2-chain` test 6 assertion that becomes `{ origin: p.origin }`. It is the one assertion whose content
  changes; the guide (2.3, M2) says the chain's `inputs.origin` is the deviation the cleanup removes, so the
  line is expected to flip back later.
- The decision to widen the third public-api test rather than export the domain-test names outside the measured
  list.

### Code review instructions

Read the design note first; it names each alternative that was rejected. The design note is the only file this
step changes apart from the ticket's own documents.

## Step 2 — Part 1 implemented: the two aliases deleted, the eight test files on the chain, and one surprise about the origin

Part 1 is done and verified: `applyOutcome`/`applyOutcomeSync` are gone from `strategy/chain.ts` and
`passes/index.ts`, `applyTransformation*` drive `applySteps` themselves, the eight test files run one step of the
chain through a three-line helper, the framework suite passes (34 files), `npm run check` is clean and the oracle
prints `no differences`.

### What I did

1. `src/framework/strategy/chain.ts`: deleted `applyOutcome` (3 signatures + body) and `applyOutcomeSync`;
   `applyTransformation` is now `orThrow(await driveAsync(applySteps(t, before, options)))` and
   `applyTransformationSync` `orThrow(driveSync(applySteps(t, before, options), \`Pass ${t.id}\`))`, so the
   `Pass <id>` label of the synchronous driver is unchanged. `applySteps` stays.
2. `src/framework/passes/index.ts`: the re-export list is now one line, `applyTransformation` and
   `applyTransformationSync`.
3. `src/framework/passes/outcome.ts`: the header comment now says the throwing aliases are `orThrow` over
   `run`/`runSync` of one step.
4. `src/workbench/checked.ts` and `tools/audit-preservation.mjs`: their comments stop naming `applyOutcome*`.
5. The eight test files: each got the same local helper, and its calls were replaced by it:

```js
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = await run(step(t, { also: ensures, outputId, params }), input, {
    ...ctx,
    params,
  });
  return outcome;
};
```

   with a `runSync` twin where the file used the synchronous driver (`decision`, `c5-obligations`,
   `tensor/evidence`, `tensor/tolerance`) and one `sync` flag in `c1-evidence`. Two places in `c2-chain` carry
   the same helpers as `outcomeOf`/`outcomeOfSync`.

### Why

The brief's part 1: the aliases have no `src/` caller, and every remaining caller is a test that can use the
chain's `run`/`runSync` directly, which is the one runner (guide section 6.1's target).

### What worked

- `run`/`runSync` of `step(t, { also: ensures, outputId, params })` with `{ ...ctx, params }` reproduces the
  deleted drivers exactly, including the synchronous driver's `Pass <id>` label (5B-1's unit law and 5B-2's
  labels).
- The oracle: `no differences from …/various/baselines/main.json`, `timing: inline on attention 0.562 -> 0.54 ms
  per application` (54 s).
- Framework declarations fell from 373 to **371** (two functions), the barrel is unchanged at 184 names, lines
  42,347 → 42,303.

### What didn't work

- The helper in `c1-evidence.test.mjs` was first written without `async`, so it destructured a promise:

```
ℹ pass 6
ℹ fail 2
  AssertionError [ERR_ASSERTION]: eligible refuses
  + actual - expected
  + undefined
  - 'ineligible'
      at tests/framework/c1-evidence.test.mjs:496:12
```

  Fix: make it `async` and `await run(...)`, and `await` the second (synchronous-driver) call too.
- The design note's first draft expected `c2-chain` test 6 (`assert.deepEqual(seen.inputs, {})`) to change. It
  did not: `runChain` builds `{ ...ctx.inputs, origin }` for the *spanning* application only and hands a step's
  application `inputs: ctx.inputs` unchanged, so a bare step still sees `{}` with `origin` in the run's context.
  I corrected the design note in the same commit rather than leave a wrong prediction in it.

### What I learned

- Guide section 2.3's "difference 4" (the origin in `inputs`) is narrower in the merged code than in the guide's
  text: it is the spanning application's `inputs`, not every application's.
- Two tests had the deleted driver as their *subject*, not just as a convenience:
  `c2-chain`'s "bare-step unit law" table and `c5-obligations`' 5E-7 list. Both now assert the chain against
  itself (its own law) and the throwing alias against the chain; the driver-vs-chain field comparisons have no
  subject left. Nothing else changed in either file.

### What was tricky

Keeping "each assertion keeps what it asserts" in a test whose subject is a deleted function. I chose to keep
every case of the table and every assertion that still has two sides (the chain's status and certificate, the
throwing alias's result or error), and to drop only the comparisons against the deleted outcome.

### What warrants a second pair of eyes

- The trimmed `c2-chain` unit-law loop (it no longer compares `Object.keys` of two outcomes) and the two entries
  dropped from the 5E-7 list.
- The helper's `{ ...ctx, params }`: `params` is passed both on the step term and on the run context, exactly as
  `applySteps` did, so an explicit `null` stays `null` (`c2-chain`'s null-parameter test passes).

### Code review instructions

`git show <this commit> -- src/framework tests tools` and read the eight helpers first; each is the same three
lines. Then check the two trimmed tests against the reasoning above. The baselines were run after `npm run
build` at this state.

## Step 3 — Part 2: probes on the merged tree, the barrel's domain-test group, and a scripted rewrite that needed three fixes

Part 2 is implemented: the barrel carries the eight names only domain tests use, every file outside `src/framework`
reaches the framework through one declaration from it, `typed/backend/index.ts` no longer re-exports framework
names, both `public-api` tests are live, and the suites, `tsc`, the site build and the oracle are green.

### What I did

1. Copied IRWB-113's probes 02 and 04 into this ticket as `scripts/01-barrel-inventory.mjs` and
   `scripts/02-barrel-draft.mjs`, retargeting their output paths at this ticket (they write into the coupling
   ticket's `various/` otherwise) and pointing them at the checkout's prettier (this worktree has no
   `node_modules`). Result on the merged tree: **1,413 bindings from 162 files, 220 symbols, 184 imported by a
   domain area (107 values + 77 types), 36 only by tests, 0 unresolved**; one collision left (`diff`:
   `ir/diff` / `strategy/editing`), which 5P-1 resolved as `diffPlans`. Probe 04's draft has 184 names in 168
   formatted lines, and estimates 452 → 495 framework import lines over 74 non-test files.

2. Compared the draft's name set with the committed barrel: **identical, all 183 unique names** (184 lines, one
   per name). Regeneration therefore came to nothing except the group rule R2 needs; the one-name-per-line style
   of 5P-1 is kept (the probe's draft puts a module's names on one line, which is neither the brief's rule nor
   reviewable per name).

3. Added the eight names only domain tests import to `src/framework/index.ts` in a commented group
   "used by domain tests": `PassError`, `semanticCorrespondence` (`passes/define-pass.js`), `isCross`
   (`passes/transformation.js`), `deserializeIR`, `project` (`ir/adapters.js`), `correspondenceFromDerivation`,
   `validateDerivation` (`ir/derivation.js`), `attempt` (`strategy/builders.js`). Barrel: 184 → **192** names.
   The three differential measurement hooks are *not* added: the rewrite sends them to
   `dist/framework/contracts/differential.js`, the one allow-listed path.

4. Deleted `typed/backend/index.ts`'s re-export of `correspondencePairs` and `traceBack` (decision 5P-5 (b)) and
   left a comment saying where they went; `backend-chain.test.mjs` now imports `correspondencePairs` from the
   barrel.

5. Wrote `scripts/03-rewrite-imports.mjs`: a TypeScript-checker-driven rewrite (not a regular expression) for
   `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/engine-worker.js`
   and the domain tests. It resolves each imported name to its declaration, looks the declaration up in the
   barrel's export list, and emits one declaration per file (`import { a, type B }`, `import type { … }` when every
   name is a type, `public as local` for the one aliased name); it expands the two namespace imports and the two
   dynamic namespaces to named imports, rewrites `S.foo` → `foo`, merges a file's top-level dynamic imports into
   one, and sends the three hooks to the allow-listed module. **130 files rewritten, 0 unresolved.**

6. Flipped both `todo: '5P-2'` tests in `tests/framework/public-api.test.mjs`; the third test's input set gained
   `tests/typed`, `tests/tensor`, `tests/workbench`, `tests/labs`, because under R2 the barrel also carries the
   domain-test group (without it the test compares the barrel against a smaller set and fails).

7. Ran `npm run check`, `npm run build`, every CPU suite, the oracle, `npm run format:check` and
   `node tools/build-site.mjs`; wrote `scripts/04-import-lines.mjs` to measure the import lines and declarations
   before and after from `git show HEAD:<file>`.

### Why

The brief's part 2 and decision 5P-5 (b); rule R2 keeps the barrel meaningful (a user's API plus a small, named
concession to domain tests) while the framework's own tests stay white-box.

### What worked

- The checker-driven script: every name resolved to exactly one public spelling, so `tsc` was clean on the first
  full run and stayed clean after each fix.
- The suites: `node --test tests/framework/*.test.mjs` 292 pass / 0 fail; `tests/typed` 274 pass / 0 fail / 2 skipped;
  `tests/tensor` (non-GPU) 110 / 0; `tests/workbench` 35 / 0 / 1 skipped; `tests/labs` 73 / 0; `tests/stdlib`
  93 / 0.
- The oracle after part 2: `no differences`, `timing: inline on attention 0.562 -> 0.719 ms per application`.
- `npm run format:check` reports only the three files that were already unformatted at `cae92ec`
  (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`; verified by piping
  `git show HEAD:<file>` through prettier).

### What didn't work

- **The shared barrel record was mutated.** The first dry run wrote `import { type AnalysisManager, … }` into a
  `.mjs` file, and prettier refused the file:

```
[error] tests/tensor/fusion.test.mjs: SyntaxError: Unexpected token, expected "," (5:15)
[error] >  5 | import { type AnalysisManager, applyTransformationSync, run, tallyOf } from '../../dist/framework/index.js';
```

  Cause: `add()` stored the barrel's own record object and one file's `import type` wrote `typeOnly: true` into
  it, so every later file saw `AnalysisManager` as a type. Fix: copy the record instead of mutating it.
- **A dynamic namespace's expanded names were not declared**, found by the typed suite:
  `ReferenceError: AnalysisManager is not defined` at `tests/typed/parallel.test.mjs:29`. Fix: a
  `const X = await import('<framework module>')` is replaced *in place* by the destructuring of the names its
  property accesses became (barrel names and hooks separately), so the file's load order does not change.
- **The whole-file prettier pass reformatted files that were never prettier-formatted** (`site-src/engine-worker.js`
  gained three unrelated wrapped lines). Fix: only `src/**` files are formatted whole (they are prettier-clean
  before, `format:check` guarantees it); elsewhere only the declarations the script writes are formatted.
- **The merge of dynamic imports compared the wrong node.** `entry.declaration.parent?.parent?.parent` is the
  `SourceFile`, not the `VariableStatement`, so the first merge attempt did nothing (four `await import` lines
  stayed in `tests/typed/lowering.test.mjs`). Fix: two `parent`s, and `tests/typed/lowering.test.mjs` now has one
  declaration of 13 names.
- **The backend's removed re-export had a third reader**, `tests/framework/c0-laws.test.mjs`
  (`TypeError: B.correspondencePairs is not a function`), and `tests/typed/backend-steps.test.mjs` had a second.
  Both are updated: the framework test imports `correspondencePairs` from `dist/framework/ir/index.js` (white-box,
  rule R2), the domain test from the barrel.

### What I learned

- `runChain` gives a *step's* application `inputs: ctx.inputs` unchanged and the origin-enriched bag only to a
  `spanning` application — the guide's M2 is narrower than its text reads.
- The barrel and the merged tree had not drifted: 5D and 5E kept it exact, so "regenerate" was a verification,
  and the only real addition is R2's group.
- A namespace import cannot survive R2: the third `public-api` test compares *named* import lists, so a namespace
  would make the barrel's names look unused. Four files therefore had to expand (`tests/labs/effects-objectives`,
  `tests/labs/strategy-leaves`, `tests/typed/meaning-memo`, `tests/typed/parallel`).

### What was tricky

- Deciding what "one declaration per file" means for `await import('…/framework/…')`: the brief names the path
  change for tools. I kept a dynamic import that sits inside a function (two files: `tests/typed/candela.test.mjs`,
  `tests/workbench`-style helpers, `tests/typed/outcome-consumers.test.mjs`) and merged the top-level ones, so no
  lazy load became eager.
- `localFor()`: the labs test declares `const plan = …` and expands `S.plan`, so the imported name is aliased
  `plan as frameworkPlan` instead of shadowing the file's own helper.

### What warrants a second pair of eyes

- The four namespace expansions: the property accesses became bare names, which is a change *inside* the file
  body, not only in import lines. It is the only way to satisfy the third test, but a reviewer should read those
  four files rather than trust the script.
- The third `public-api` test's widened input set: it now enforces "the barrel is exactly what the domains **and
  the domain tests** import".
- The eight names in the domain-test group: is `semanticCorrespondence` (a helper `contractSteps` used to call)
  really the API a domain test should see, or should the two Tix tests build the record another way? It is the
  name the tests already used; the group is the honest place for it.

### Code review instructions

`git show <this commit> --stat` first (135 files); then read `scripts/03-rewrite-imports.mjs` (it is the change),
then `src/framework/index.ts`'s new group, then the four namespace-expanded tests. The rewrite is mechanical, so
the risk is concentrated in the script's exceptions, which section 3 of the design note lists.

## Step 4 — The script was not idempotent; a second run corrupted two files, and the fix is a skip rule

After committing part 2 I re-ran the rewrite with `--dry` as a consistency check, and it reported that two files
would still change. Running it for real showed the script's dynamic-import branch re-processes a file it has
already rewritten, and the two files became:

```js
const const { setDifferentialReuse } = await import('../../dist/framework/contracts/differential.js');;
```

(diff of `tests/typed/parallel.test.mjs` and `tests/typed/meaning-memo.test.mjs` after the second run).

### What I did

Reverted the two files (`git checkout -- tests/typed/meaning-memo.test.mjs tests/typed/parallel.test.mjs`, the
committed state), then gave the script an idempotence rule: a file whose *every* framework specifier already
resolves to `src/framework/index.ts` or `src/framework/contracts/differential.ts` is skipped. A dry run now
reports **0 file(s) would change**, and `node --test tests/typed/meaning-memo.test.mjs
tests/typed/parallel.test.mjs` is 8 pass / 0 fail again.

### Why

A rewrite script that is not idempotent is a trap for the next lane: "rerun the script after a merge" is exactly
what the coordinator's fixed last step (guide section 9.2) does with probes 02 and 04.

### What worked

The skip rule: it is a property of the file, not of the edit history, so it does not depend on running the script
in any particular order.

### What didn't work

Re-running a text-rewriting script on its own output. The bug was in the split "hooks and domain names in one
dynamic import" branch, which rebuilds a whole statement from `declaration.name.getText()`; the second time round
the text it reads is already the emitted statement.

### What I learned

- A code-rewriting script needs an idempotence test in its own acceptance: run it twice and diff.
- Keeping the rewrite committed in one commit (before the idempotence probe) made the revert trivial; no
  `git stash` was needed.

### What warrants a second pair of eyes

The script is not used by anything the repository runs, but a later lane may copy it. The idempotence rule is at
the top of the per-file loop, before any collection, so a rerun cannot even see the files it has finished.
