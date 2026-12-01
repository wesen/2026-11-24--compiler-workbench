---
Title: Diary
Ticket: IRWB-119
Status: active
Topics:
    - framework
    - ir
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T19:05:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide, create the ticket, take the pre-change measurements, write the design note

I read phase 5's intern guide (sections 1-2, 6.4, 6.6, 9, 10, 11) and the current sources, created the ticket under
`ttmp/2026/11/28/`, measured the three numbers and confirmed the oracle at the current commit, and wrote the design
note before touching any code.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-113). Your step is one of them.
>
> Your ticket is IRWB-119. This is a **framework refactor lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md` is phase 5's intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane's section in full; the round's design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.
>
> ## Your task: lane 5B-3, the bridge into `strategy/leaves.ts`, on the chain (guide section 6.4, with the changes below)
> Wave 2 merged 5E-2 (IRWB-117, Opus; report `ttmp/2026/11/28/IRWB-117--*/reference/02-report.md`): the five paired contracts are `differentialCheck`s with the paired contract's id as claim, `tallyOf` is the framework's, coverage is dropped. It also merged 5B-2 (IRWB-118, Sol; report `ttmp/2026/11/28/IRWB-118--*/analysis/01-5b-2-report.md`): the four drivers are aliases in `strategy/chain.ts` over `runSteps`, `runApplication` and `runTransformation` are deleted, `ApplicationCheck` is folded into `Ensures`, and `passes/bridge.ts` already calls `orThrow(yield* runSteps(t, ...))`. Line numbers in the guide predate wave 2: find code by name.
> - Create `src/framework/strategy/leaves.ts` with `passAlgorithm` (the name kept) and `analysisAlgorithm`, following guide 6.4's sketch: options `{ manager, store, origin, also, onResult }`; `contract` becomes `also: readonly Ensures[]` (added to the transformation's own ensures, not substituted), `contractInputs` becomes `origin`; the leaf reads the outcome's status instead of `PassError.code`: `rejected` or `undecided` → `ctx.reject('contract-rejected', message, evidence)`, `ineligible` → thrown as today (decision 5B-5 (a): Tix's schedule relies on it). A `preserves` refusal becomes a plan rejection: a deliberate behaviour change; add one test for it.
> - Delete `passes/bridge.ts`, `BridgeOptions` and `metricsAlgorithm` (dead); re-export from `strategy/index.ts`; drop the bridge's line from `passes/index.ts`; repoint the barrel's `passAlgorithm` line.
> - Callers: `typed/strategies.ts` (the registry's options: `also: [check]` replaces `contract: contract as never`, so the cast goes, which 5E-2's report asked for; `origin` replaces `contractInputs`; `onResult` without `as never` if the types allow), `tensor/strategy.ts`, `tensor/index.ts` (`tixAlgorithm`: `origin`, imports).
> - `PassResult` → `TransformationResult` in its four importers (`typed/project.ts`, `typed/strategies.ts`, `tensor/strategy.ts`, `tensor/index.ts`); do **not** delete `PassResult` itself (5D owns `define-pass.ts`; the coordinator deletes it after this wave).
> - `applyOutcome`/`applyOutcomeSync` → `run`/`runSync` of the transformation (same outcome plus a certificate) in `typed/program.ts` and `tools/audit-preservation.mjs`. **Do not delete the two aliases and do not edit their test files:** `workbench/checked.ts` is 5D's this wave, and the nine test files that call them are rewritten in wave 4.
> - No `origin` in an application's `inputs` unless the caller put it there: move the callers that pass `inputs: { origin }` for the bridge to `origin`, and add guide 6.6's new tests (`todo` first): a plan leaf whose obligation refuses is a rejected candidate, whose input is ineligible is a failed plan, whose preservation claim is false is a rejected candidate.
> - The two comments in `passes/outcome.ts` (`:4`, `:16`) still name the deleted runners: correct them (comments only).
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** `ext-e3-e6.test.mjs` (the bridge's records and `contract-rejected`), `tests/typed/strategies.test.mjs`, `tests/tensor/plans.test.mjs`, `r3-tix-in-plans.test.mjs` pass unchanged except where a change is named above; the drivers' tests unchanged.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane must not change them: `scheduleWith`'s transformation leaves decide every CUDA hash, and Typed's presets decide the census. Run the check after the move and at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/passes/bridge.ts` (deleted), `src/framework/strategy/leaves.ts` (new), `strategy/index.ts`, `passes/index.ts`, `passes/outcome.ts` (two comments), `src/framework/index.ts` (names only); `typed/strategies.ts`, `typed/project.ts`, `typed/program.ts`, `tensor/strategy.ts`, `tensor/index.ts`, `tools/audit-preservation.mjs`; tests `ext-e3-e6`, `strategies`, `plans`, `r3-tix-in-plans` and new tests. Not `passes/transformation.ts`, `define-pass.ts`, `strategy/chain.ts`, `check/`, `contracts/`, `workbench/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-119:`, as you go, so that your last commit always holds working code. Do not push.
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

- Read the guide's sections 1-2, 2.3, 2.5, 6.4, 6.6, 9, 10 and 11, IRWB-118's report, and IRWB-117's report section on
  the `contract as never` cast it asked this lane to remove.
- `docmgr ticket create --ticket IRWB-119 --title "Lane 5B-3: the plan bridge into strategy/leaves.ts on the chain"
  --topics framework,ir --root ttmp --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"` (the first run used the default
  date template and landed under `ttmp/2026/11/30/`, which I deleted and recreated with the template).
- `npm run build`, then took the pre-change numbers:
  - `node --test tests/framework/c0-laws.test.mjs` → `framework declarations: 378`, `public barrel names: 187`;
  - `git ls-files 'src/framework/*.ts' 'src/framework/**/*.ts' | xargs cat | wc -l` → 12,909; `src/typed` 24,290;
    `src/tensor` 5,274 (total 42,473);
  - `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` → `no differences from …/main.json`,
    `timing: inline on attention 0.562 -> 0.688 ms per application`.
- Read `src/framework/passes/bridge.ts`, `strategy/chain.ts` (the drivers, `runSteps`, `finish`'s unit law),
  `passes/transformation.ts` (`Ensures`, the `ensures` order at `:344-347`, the `pending` guard), `passes/outcome.ts`,
  `passes/index.ts`, `strategy/index.ts`, `src/framework/index.ts`, the six caller files, and the four test files.
- Wrote the design note (`design-doc/01-design-the-plan-bridge-in-strategy-leaves-on-the-chain.md`).

### Why

The design note is the brief's first gate: it states what moves where, which option changes and why, which call sites
this lane owns, and — because every CUDA hash in the baselines is decided by plan leaves — why the move cannot move
one. Taking the numbers and running the oracle first means the "before" column is measured at the base commit, not
reconstructed afterwards.

### What worked

The oracle printed `no differences` at the base commit on a fresh build, so a difference later is mine. The guide's
file map matched the code after a name-based search (its line numbers predate wave 2, as the brief warns).

### What didn't work

`docmgr ticket create` without `--path-template` used today's date (`ttmp/2026/11/30/IRWB-119--…`), not the brief's
`ttmp/2026/11/28/`. I removed that directory (`rm -rf`, it held only the freshly generated skeleton) and recreated the
ticket with `--path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.

### What I learned

- `prepareApplication` builds `ensures` as `[...(phase.checks ?? t.obligations.ensures), ...(options.ensures ?? [])]`,
  so the chain's `step(t, { also })` already *appends*. The old bridge's substitution was only ever needed because
  `BridgeOptions.contract` was typed for a v6 contract, of which an application takes at most one.
- A bare `step` term now returns its own outcome with the certificate added (`finish`, `term.kind === 'step'`), so
  `runSteps(step(t, …))` and `applyOutcome(t, …)` return the same fields; the only difference is `certificate`.
- The interpreter turns a `StrategyRejected` into `status: 'rejected'` and anything else into `'failed'` with code
  `'algorithm-error'` (`interpreter.ts:78-93`), which is the difference the ineligible-leaf test pins.

### What was tricky

Deciding what the public barrel must lose. The barrel's rule is "exactly what the domains import", and no domain
imports the barrel yet (5P-2 turns that test on). I removed `applyOutcome` (this lane moves its two non-workbench
callers to `run`; `workbench/checked.ts` keeps the alias through `passes/index.js` until 5D) and `PassResult` (its four
importers move to `TransformationResult`; 5D deletes the declaration), and repointed `passAlgorithm`. `analysisAlgorithm`
stays out: no domain imports it, only `ext-e3-e6` does.

### What warrants a second pair of eyes

- The barrel removals: `applyOutcome` and `PassResult`. If 5D does not land in this wave, the barrel has one fewer
  name than a domain uses — but the barrel's two consistency tests are `todo` until 5P-2, and `workbench/checked.ts`
  imports `passes/index.js`, not the barrel.
- The scope table's "not `workbench/`": 5D owns `checked.ts` in the same wave, so this lane must not touch it even
  though it calls `applyOutcome`.

### Code review instructions

1. Read the design note first; it says what is expected to change and what must not.
2. Confirm the base measurements in this step against the report's "before" column.
3. Review the code steps below against the note; then the baselines line at the end of the report.

### Technical details

- Base commit: `e4e49eb` (IRWB-113 wave 2 merged). Branch: `p5-b3-ds-x/irwb-119`.
- Files read for the move: `passes/bridge.ts` (102 lines), `strategy/chain.ts` (`runSteps` `:472-479`, `run` `:481-488`,
  `runSync` `:490`, `applySteps` `:497-529`, the four aliases `:531-604`), `passes/transformation.ts:330-350`
  (`ensures`), `:580-600` (`refused`, `ineligible`), `passes/outcome.ts:1-56`, `framework/index.ts:190`, `:197`, `:235`.

## Step 2 — The three plan-leaf law tests, written `todo` first

I added guide 6.6's law tests to `ext-e3-e6.test.mjs` as `todo` and ran them against the unmodified code, so that the
one deliberate behaviour change shows up as a failing test before the code moves.

### What I did

Appended four `todo` tests to `tests/framework/ext-e3-e6.test.mjs` (module-level `preserveLies`, `neverApplies`,
`keepAlgorithm` fixtures): an obligation that refuses is a rejected candidate (alone, and recoverable under
`attempt`), an ineligible input is a failed plan, a false preservation claim is a rejected candidate, and the leaf
gives the application its origin as a field while leaving `inputs` empty. Then
`node --test tests/framework/ext-e3-e6.test.mjs`.

### Why

The brief asks for `todo` first. Two of the four pin behaviour the move must keep, and two pin behaviour it changes:
seeing them fail now proves the tests are not vacuous and tells me exactly what to look for afterwards.

### What worked

```
ℹ tests 11   ℹ pass 7   ℹ fail 0   ℹ todo 4
⚠ a plan leaf whose preservation claim is false is a rejected candidate
    actual: 'failed', expected: 'rejected'
⚠ the leaf passes the origin as a field and leaves `inputs` to the caller
    actual: 0, expected: 1        (the `also` check never ran: the bridge has no `also` option)
```

The two "kept" cases already passed (`contract-rejected` for a refused obligation, `failed` for an ineligible input),
which is what the guide says the old bridge did.

### What didn't work

My first version of the preservation test let the plan *succeed*: without `await manager.analyse(nodeCount, r0)` the
claim is transferred rather than recomputed (only `auditPreservation` computes an absent fact), so it held and the
application was accepted (`actual: 'succeeded'`). The E3 test above it caches the fact first; I did the same and got
the expected `failed`.

### What I learned

A preservation claim is decided only when the manager holds the input's fact (or `auditPreservation` is set); a plan
leaf therefore reaches the `preserves` refusal only in that configuration. The test has to set it up.

### What was tricky

The tests must not depend on the file's static imports while they are `todo`: `ext-e3-e6` imported the leaf from
`dist/framework/passes/index.js`, and the final import path is the strategy barrel. I ran the `todo` round with the old
path and switched the imports together with the move (step 3), rather than breaking the file's other seven tests.

### What warrants a second pair of eyes

That the four tests are the right law: they are the guide's three sentences plus the `inputs`/`origin` rule. The
`attempt` half of the first test is new (the existing test only asserts `rejected`); it is what distinguishes a
rejection from a fault for a plan author.

### Code review instructions

Read the four tests at the end of `tests/framework/ext-e3-e6.test.mjs`; each asserts one status and, where it matters,
one message or evidence field.

## Step 3 — The move: `strategy/leaves.ts`, `passes/bridge.ts` deleted, the call sites

The adapter now lives in `strategy/`, runs its application through `runSteps`, and reads the outcome's status. Two
TypeScript errors on the first build found two real signature mismatches; both are recorded below.

### What I did

- Created `src/framework/strategy/leaves.ts`: `TransformationLeafOptions { manager, store, origin, also, onResult }`,
  `passAlgorithm` (same generic signature, `steps` yielding `runSteps(step(pass, { params: args, also }), input,
  { manager, store, origin })`, the `'result' in o` branch as before, `rejected`/`undecided` →
  `ctx.reject('contract-rejected', o.error.message, o.error.evidence)`, `ineligible` → `throw o.error`), and
  `analysisAlgorithm` unchanged in body.
- `git rm src/framework/passes/bridge.ts` (with `BridgeOptions` and the dead `metricsAlgorithm`).
- `strategy/index.ts`: `export * from './leaves.js'`; `passes/index.ts`: the bridge's line dropped.
- `src/framework/index.ts`: `passAlgorithm` repointed to `./strategy/leaves.js` (in the file's alphabetical module
  order, after `ir.js`), `applyOutcome` and `PassResult` removed (`187 → 185` names).
- `typed/strategies.ts`: leaf import, `also: [contract]`, `origin: p.origin`, `onResult: opts.onResult` (no cast),
  `PassResult` → `TransformationResult`.
- `typed/project.ts`, `tensor/strategy.ts`, `tensor/index.ts`: `PassResult` → `TransformationResult`;
  `tensor/index.ts`'s `tixAlgorithm` passes `origin` and imports the leaf from `strategy/index.js` (one strategy import
  line instead of two, since the barrel re-exports the chain too).
- `typed/program.ts`: `applyOutcome` → `run`, `inputs: { origin }` → `origin`.
- `tools/audit-preservation.mjs`: `applyOutcome` → `run` from `dist/framework/strategy/index.js`, bound as `apply`
  because the loop already has a `const run` (the pipeline's result).
- `passes/outcome.ts`: the two comments now name `run`/`runSync`, `applyTransformation*` and `applyOutcome*`.
- `ext-e3-e6.test.mjs`: the leaf imported from `strategy/index.js` (`execute`, `attempt` too), the four tests' `todo`
  removed.

### Why

Guide 6.4 and the brief. The `also`/`origin` names remove the two spellings of the origin and the `as never` that
IRWB-117's report asked this lane to remove; the status test is what makes a false preservation claim a rejection.

### What worked

`npm run build` clean after two fixes; `ext-e3-e6` 11/11; the named tests unchanged: `typed/strategies` (6),
`tensor/plans` (5), `r3-tix-in-plans` (1) all pass; the drivers' tests (67 across seven files) pass.

### What didn't work

```
src/framework/strategy/leaves.ts(21,24): error TS2459: Module '"../passes/transformation.js"' declares 'Needs'
locally, but it is not exported.
src/typed/program.ts(305,7): error TS2353: Object literal may only specify known properties, and 'ensures' does not
exist in type 'RunContext'.
```

Fixes: `Needs` is imported from `../passes/define-pass.js` (its defining module; `transformation.ts` only re-imports it
for its own use). And `run`'s third argument is a `RunContext`, which has no `ensures` — added obligations belong to
the *step*: `run(step(pass, { also: contract ? [contract] : [] }), this.head, { manager, params, origin })`. That is
also a finding: `applyOutcome(t, input, { ensures })` accepted added obligations, `run(t, input, ctx)` does not, so a
caller moving from the alias to `run` must wrap the transformation in `step(t, { also })`.

### What I learned

- `runSteps` accepts a bare transformation and normalizes it with `asTerm`, but a caller with added obligations must
  build the `step` itself; the guide's sketch for the leaf does exactly that.
- Deleting `bridge.ts` also deletes the last `passes → strategy` import, so `passes/` and `strategy/` no longer form a
  cycle (`strategy/chain.ts` imports `passes/transformation.ts` only).

### What was tricky

The tool's `const run` shadowing the imported driver: a destructuring `const { run }` would have called the pipeline's
result object inside the loop. It fails loudly (`run is not a function`), but only at run time of an audit that takes
minutes, so I bound it as `apply` at the import instead.

### What warrants a second pair of eyes

- `typed/program.ts`: the `step(pass, { also })` wrapper is the one place where the move changed the *shape* of the
  call rather than a name. The outcome is the same (a bare step's own outcome plus the certificate).
- The barrel removals (`applyOutcome`, `PassResult`): see the design note's review questions.

### Code review instructions

`git show` the commit and read `leaves.ts` beside the deleted `bridge.ts` (`git show HEAD~1:src/framework/passes/bridge.ts`): the only intended differences are the option names, `runSteps` instead of `orThrow(runSteps(...))`, and
the status test. Then check each caller's diff is a rename plus the option change.

## Step 4 — Measurements, baselines, suites, site build, and the audit tool's heap

Everything the brief's acceptance names, plus one investigation: `tools/audit-preservation.mjs` runs out of the default
heap, and I checked that my change is not the cause.

### What I did

- `npm run build`, `npm run check`: clean.
- `node --test tests/framework/c0-laws.test.mjs`: `framework declarations: 378`, `public barrel names: 185`.
- Lines (`git ls-files <dir>/*.ts | xargs cat | wc -l`): framework 12,909 → 12,899; typed 24,290 → 24,289; tensor
  5,274 → 5,278; total 42,473 → 42,466; the public barrel 286 → 284 lines.
- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` after the move: `no differences`, timing
  `0.562 -> 0.876 ms`.
- The five non-GPU suites, file by file (see the report's table): 805 tests, 800 pass, 0 fail, 3 skipped, 2 `todo`
  (5P-2's two barrel tests, the same two as at the base).
- `node tools/build-site.mjs`: 50 projects, 17 chapters.
- `npm run format:check`: only the five pre-existing warnings (`core/data.ts`, `ir/store.ts`, `typed/candela-render.ts`,
  `typed/ir.ts`, `typed/model.ts`), none of them mine.
- `node tools/audit-preservation.mjs` with the default heap: OOM after ~435 s (`FATAL ERROR: Ineffective
  mark-compacts near heap limit`), with `--max-old-space-size=8192`: `applications 4050`, `no false preservation
  claims`, 6m41s.

### Why

The acceptance asks for each number; the audit tool is a caller I changed, so I had to know whether its failure is new.

### What worked

`no differences` from the oracle after every CUDA hash and every census record had to move through the edited leaves.
All suites green.

### What didn't work

The default-heap OOM above. I wrote `scripts/01-audit-memory.mjs` to compare the two drivers over the first five
projects, measuring retained heap after `global.gc()`: `applyOutcome` 11.4, 11.9, 15.4, 21.0, 15.8 MB and `run` 11.4,
11.9, 15.4, 20.9, 15.7 MB — identical. The growth is garbage, not retention, and the two drivers are memory-equivalent,
so the OOM is the tool's own allocation pressure at the default 4 GB, not this lane's change (the `run` path allocates
one certificate per application, which the alias dropped).

### What I learned

The oracle's timing line is informational and moves between runs (0.562 → 0.688 at base, 0.876 here); the hash, count
and census comparisons are what `no differences` covers, and they are equal.

### What was tricky

Distinguishing "the tool fails" from "my change breaks the tool". Measuring retention with `--expose-gc` in child
processes was the cheap answer; comparing full-corpus runs at the base commit would have needed a rebuild of the base
tree (forbidden: no stash, no second worktree).

### What warrants a second pair of eyes

That `run`'s extra certificate per application is acceptable in the audit tool. It holds the step's own outcome and a
lazy correspondence, and after GC it costs nothing measurable; if a later lane wants the alias's shape there, it can
destructure `{ certificate, ...outcome }` at the call site.

### Code review instructions

Re-run the oracle (`npm run build && node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`) and the five
suites; compare the numbers above with `git diff --stat`'s files.
