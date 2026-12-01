---
Title: 'Report: the plan bridge in strategy/leaves.ts, on the chain'
Ticket: IRWB-119
Status: active
Topics:
    - framework
    - ir
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/leaves.ts
      Note: the new plan adapter (passAlgorithm, analysisAlgorithm) on runSteps
    - Path: repo://src/framework/passes/bridge.ts
      Note: deleted
    - Path: repo://src/framework/index.ts
      Note: passAlgorithm repointed; applyOutcome and PassResult out
    - Path: repo://tests/framework/ext-e3-e6.test.mjs
      Note: the leaf's imports plus four plan-leaf law tests
ExternalSources: []
Summary: "Lane 5B-3 is done: the plan adapter lives in strategy/leaves.ts and runs every plan leaf through runSteps; its options are also and origin; the outcome's status replaces PassError.code, so a false preservation claim is a plan rejection (one pinned behaviour change); passes/bridge.ts, BridgeOptions and metricsAlgorithm are deleted; the lane's applyOutcome callers use run and PassResult's four importers name TransformationResult; the public barrel is 187 to 185 names, framework declarations 378 to 378, framework+typed+tensor lines 42,473 to 42,466; the IRWB-039 baselines print no differences after the move and at the end on both drivers, all five non-GPU suites pass (800 pass, 0 fail, 3 skipped, 2 todo), tsc is clean and the site builds. tools/audit-preservation.mjs needs a larger heap than Node's default, which is not this lane's change (measured: identical retained heap under both drivers)."
LastUpdated: 2026-11-30T19:35:00-05:00
WhatFor: "Reviewing lane 5B-3, and telling 5D, 5P-2 and the cleanup what this lane left them."
WhenToUse: "When merging wave 3, when 5D removes CheckResult's views and checked.ts's applyOutcome, and when 5P-2 rewrites the domain imports."
---

# Report: lane 5B-3, the plan bridge in `strategy/leaves.ts`, on the chain

The plan adapter is no longer a second runner in `passes/`: it is `strategy/leaves.ts`, every plan leaf yields
`runSteps(step(t, …))`, and what a plan sees of the application comes from the outcome's status instead of the error's
code. The one intended behaviour change — a false preservation claim is now a rejected candidate rather than a failed
plan — is pinned by a test that failed before the move. The oracle prints `no differences` both after the move and at
the end, so no CUDA hash, instruction count or edit census moved.

## What changed, file by file

| File | Change |
| --- | --- |
| `src/framework/strategy/leaves.ts` | **new** (96 lines): `TransformationLeafOptions { manager, store, origin, also, onResult }`, `passAlgorithm` (steps yield `runSteps(step(pass, { params: args, also }), input, { manager, store, origin })`; `rejected`/`undecided` → `ctx.reject('contract-rejected', message, evidence)`; `ineligible` → `throw o.error`), `analysisAlgorithm` unchanged in body |
| `src/framework/passes/bridge.ts` | **deleted** (106 lines), with `BridgeOptions` and the dead `metricsAlgorithm` |
| `src/framework/strategy/index.ts` | `export * from './leaves.js'` |
| `src/framework/passes/index.ts` | the bridge's line dropped; the four drivers stay |
| `src/framework/index.ts` | `passAlgorithm` repointed to `./strategy/leaves.js`; `applyOutcome` and `PassResult` removed (187 → 185 names) |
| `src/framework/passes/outcome.ts` | two comments only: they name `run`/`runSync`, `applyTransformation*` and `applyOutcome*` instead of the deleted `runApplication`/`runTransformation` |
| `src/typed/strategies.ts` | `passAlgorithm` from `strategy/leaves.js`; `also: [contract]`, `origin: p.origin`, `onResult: opts.onResult` — the `contract: … as never`, `contractInputs` and the second `as never` are gone; `PassResult` → `TransformationResult` |
| `src/typed/project.ts` | `PipelineStep.result` names `TransformationResult` |
| `src/typed/program.ts` | `applyWithOutcome` uses `run(step(pass, { also: [contract] }), this.head, { manager, params, origin: this.origin })`; no `inputs: { origin }` |
| `src/tensor/strategy.ts` | `passAlgorithm` from the strategy barrel; `makeScheduleRegistry`, `Scheduled.results` and `scheduleWith` name `TransformationResult` |
| `src/tensor/index.ts` | `tixAlgorithm` passes `origin` (no `contractInputs`); `PassResult` → `TransformationResult`; the strategy names come from `strategy/index.js` in one import |
| `tools/audit-preservation.mjs` | `applyOutcome` → the chain's `run` (bound as `apply`, because the loop's own `const run` is the pipeline's result) |
| `tests/framework/ext-e3-e6.test.mjs` | the leaf imported from `strategy/index.js` (with `execute`, `attempt`); four new plan-leaf law tests (step 2 of the diary, below) |

(`src/typed/program.ts` also imports `step`: see "Three things a reviewer should know", item 1.)

## Duplicate paths, before and after

| Concept | Before | After |
| --- | --- | --- |
| running one transformation for a plan leaf | the bridge over `orThrow(runSteps(…))` | the leaf over `runSteps(step(…))`, same loop as every driver |
| the origin at a plan leaf | `contractInputs: () => ({ origin })` (a key in `inputs`) | `origin` (the application's field) |
| a leaf's added obligation | `contract: TransformationDefinition` (substituted), passed as `as never` | `also: readonly Ensures[]` (added), no cast |
| the leaf's refusal test | `PassError.code === 'contractRejected'` | `status === 'rejected' \|\| 'undecided'` |
| `metricsAlgorithm` | dead, unexported | deleted |
| `passes → strategy` import | `passes/bridge.ts → strategy/chain.ts` | none (the cycle is gone) |
| an application's result at four domain sites | `PassResult` | `TransformationResult` |

## Numbers

`node --test tests/framework/c0-laws.test.mjs` (the rule wave 1 added) and `git ls-files <dir>` + `wc -l`:

| Measure | Before (`e4e49eb`) | After | Change |
| --- | ---: | ---: | ---: |
| Framework declarations | 378 | 378 | 0 |
| Public barrel names | 187 | 185 | −2 |
| `src/framework` lines | 12,909 | 12,899 | −10 |
| `src/typed` lines | 24,290 | 24,289 | −1 |
| `src/tensor` lines | 5,274 | 5,278 | +4 |
| Total (framework + typed + tensor) | 42,473 | 42,466 | −7 |
| `src/framework/index.ts` lines | 286 | 284 | −2 |

The declaration count is unchanged because `bridge.ts` exported three declarations (`BridgeOptions`, `passAlgorithm`,
`analysisAlgorithm`; `metricsAlgorithm` was not exported) and `leaves.ts` exports three. The barrel loses two names, not
the guide's estimated one: `applyOutcome` (this lane moves its two non-workbench callers to `run`) and `PassResult`
(this lane moves its four importers to `TransformationResult`, and 5D deletes the declaration). `analysisAlgorithm` was
not added: no domain imports it — only `tests/framework/ext-e3-e6.test.mjs` does, through `strategy/index.js`.

## Tests

| File | Change | Why |
| --- | --- | --- |
| `tests/framework/ext-e3-e6.test.mjs` | leaf imports from `dist/framework/strategy/index.js`; four new tests | the adapter moved; guide 6.6's law |
| `tests/typed/strategies.test.mjs` | none | the named acceptance: unchanged, passing |
| `tests/tensor/plans.test.mjs` | none | unchanged, passing (the schedule plan round-trips and runs) |
| `tests/tensor/r3-tix-in-plans.test.mjs` | none | unchanged, passing (`tixAlgorithm` still public) |
| the drivers' seven test files | none | unchanged, passing |

The four new tests, all in `ext-e3-e6.test.mjs`:

1. *a plan leaf whose obligation refuses is a rejected candidate*: alone the plan is `rejected` with
   `contract-rejected` and the check's evidence; under `attempt` the fallback runs and the plan keeps the input.
2. *a plan leaf whose input is ineligible is a failed plan*: `status: 'failed'`, the `eligible` refusal's message.
3. *a plan leaf whose preservation claim is false is a rejected candidate*: `status: 'rejected'`,
   `contract-rejected`, message `Pass test.cse-lies claims to preserve test.nodes, but it changed`. **Before the move
   this test failed with `actual: 'failed'`**: the bridge mapped by error code and `preserveViolated` was a fault.
4. *the leaf passes the origin as a field and leaves `inputs` to the caller*: the check sees the option's artifact as
   `origin`, `inputs` is `{}`, and the plan node keeps the runner's `pass` record
   (`{ pass, changed: true, edits: 2, revision }`).

## Verification

```
$ node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check     # after the move, and again at the end
no differences from …/various/baselines/main.json
timing: inline on attention 0.562 -> 0.876 ms per application
```

| Suite (non-GPU) | Files | Tests | Pass | Fail | Skip | Todo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `tests/typed` | 48 | 276 | 274 | 0 | 2 | 0 |
| `tests/framework` | 34 | 290 | 288 | 0 | 0 | 2 |
| `tests/workbench` | 7 | 36 | 35 | 0 | 1 | 0 |
| `tests/stdlib` | 13 | 93 | 93 | 0 | 0 | 0 |
| `tests/tensor` | 19 | 110 | 110 | 0 | 0 | 0 |
| **Total** | **121** | **805** | **800** | **0** | **3** | **2** |

The two `todo` are 5P-2's barrel tests (`outside the framework imports use its barrel`, `the barrel exports exactly
what domains import`), the same two as at the base; they print as failing todos, which is why the framework group's
tail shows `✖ failing tests:` with `fail 0`. `npm run build`, `npm run check` and `node tools/build-site.mjs`
(50 projects, 17 chapters) are clean; `npm run format:check` reports only the five pre-existing warnings
(`core/data.ts`, `ir/store.ts`, `typed/candela-render.ts`, `typed/ir.ts`, `typed/model.ts`).

`node tools/audit-preservation.mjs` exceeds Node's default 4 GB heap (OOM after 435 s). With
`--max-old-space-size=8192` it finishes: `applications 4050`, `no false preservation claims`, 6m41s. It is not this
lane's change: `scripts/01-audit-memory.mjs` runs the tool's loop under both drivers over the first five projects and
measures retained heap after `global.gc()` — `applyOutcome` 11.4/11.9/15.4/21.0/15.8 MB, `run` 11.4/11.9/15.4/20.9/15.7
MB. The two are memory-equivalent; the tool allocates a great deal per application (4,050 applications, each with a
meaning check over generated cases).

## Three things a reviewer should know

1. **`run` does not take added obligations.** `applyOutcome(t, input, { ensures })` accepted them; `run(t, input, ctx)`
   takes a `RunContext`, which has no `ensures`, so a caller moving from the alias must pass a term:
   `run(step(t, { also: […] }), input, ctx)`. This is the only call site where the move changed a call's shape rather
   than a name (`typed/program.ts`). It is the same shape the leaf uses, and the guide's sketch assumes it.
2. **`run` returns a certificate per application** while `applyOutcome` destructures it away. Nothing retains it at
   either of this lane's call sites (measured above), but a caller in a hot loop that drops the outcome immediately
   could use `const { certificate, ...outcome } = …` to keep the alias's shape.
3. **`tools/audit-preservation.mjs` shadows `run`.** The loop already binds `const run = await runPipeline(...)`, so
   the driver is imported as `apply` with a comment saying why.

## Left out, and what later lanes own

- **5D** (this wave): `workbench/checked.ts` still calls `applyOutcome` (from `passes/index.js`) and still uses
  `CheckResult`'s views; `Pass` keeps its importer in `typed/passes.ts`. The barrel's `Pass`, `EnsuresCheck` and the
  rest stay until 5D decides them.
- **The cleanup**: `PassResult`'s declaration (`passes/define-pass.ts`) and the origin fallbacks
  (`strategy/chain.ts:228`, `passes/transformation.ts:552`, `tensor/passes.ts:210`). This lane moved the callers the
  guide assigned to it; the fallbacks deliberately stay until then (finding 21).
- **The two `applyOutcome*` aliases and their nine test files**: not deleted, not edited, as the brief says.
- **5P-2**: the domain imports still name modules (`passes/transformation.js`, `strategy/leaves.js`,
  `strategy/chain.js`), not the public barrel; `analysisAlgorithm` is outside the barrel until 5P-2 decides whether a
  test-only import makes a name public.
- **`src/framework/strategy/README.md`** was not touched: it names `passAlgorithm`/`analysisAlgorithm` without a path
  and its "Real plans are built in … `src/typed/strategy.ts`" line was already stale before this lane (out of scope).

## Where the brief or the guide is off

- Guide 11.3 estimates the barrel loses one name (`applyOutcome`) in this lane; it loses two, because `PassResult`
  also loses all four domain importers here (`TransformationResult` supersedes it) and 5D deletes the declaration.
- The brief says "`applyOutcome`/`applyOutcomeSync` → `run`/`runSync`": only the asynchronous form had non-test callers
  in scope (`typed/program.ts`, `tools/audit-preservation.mjs` both awaited it), so `runSync` was not needed at either.
- Nothing else in the brief turned out wrong; the guide's `preserves`/`contractRejected` finding (30) was exactly as
  described.

## Commit trail

`IRWB-119:` on `p5-b3-ds-x/irwb-119`:

| Commit | Content |
| --- | --- |
| `f4ce041` | the design note, diary step 1 and the base measurements |
| `f2726b2` | the move: `strategy/leaves.ts`, `passes/bridge.ts` deleted, the call sites, the four law tests, diary steps 2-4 |
| the report commit | this report, the ticket index, tasks and changelog |

The report commit's own hash is the lane's last commit and is given in the hand-off message.
