---
Title: 'Design: the plan bridge in strategy/leaves.ts, on the chain'
Ticket: IRWB-119
Status: active
Topics:
    - framework
    - ir
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/bridge.ts
      Note: deleted; its two live adapters move to strategy/leaves.ts
    - Path: repo://src/framework/strategy/leaves.ts
      Note: new; passAlgorithm and analysisAlgorithm on runSteps
    - Path: repo://src/framework/strategy/chain.ts
      Note: read only; runSteps, step, run, runSync are what a leaf yields
    - Path: repo://src/typed/strategies.ts
      Note: the registry's leaf options - also and origin replace contract and contractInputs
    - Path: repo://src/tensor/strategy.ts
      Note: Tix's schedule leaves
    - Path: repo://tests/framework/ext-e3-e6.test.mjs
      Note: the leaf's import path, plus the three plan-leaf law tests
ExternalSources: []
Summary: "Lane 5B-3: move the plan adapter out of passes/ into strategy/leaves.ts, run every plan leaf on the chain's runSteps, read the outcome's status instead of PassError.code (so a false preservation claim becomes a plan rejection), rename the leaf options (also, origin), and remove PassResult's importers, the bridge's barrel line and the applyOutcome call sites this lane owns."
LastUpdated: 2026-11-30T19:00:00-05:00
WhatFor: "Reviewing the move before the code changes, and checking afterwards that the CUDA hashes and the RV32 census cannot have moved."
WhenToUse: "Before reviewing the diff of IRWB-119, and when a later lane (5D, 5P-2, the cleanup) needs to know what the plan leaf now is."
---

# Design: the plan bridge in `strategy/leaves.ts`, on the chain

## 1. What exists after wave 2

IRWB-118 made the four transformation drivers aliases over one loop (`runSteps` in `strategy/chain.ts`); IRWB-117
replaced the five paired v6 contracts with `differentialCheck`s. What is left of lane 5B is the plan adapter, still in
`passes/bridge.ts` under the name of the district it serves:

- `passAlgorithm(t, options)` registers a transformation as a `transform` plan leaf. Its `steps` generator yields
  `runSteps` (since IRWB-118), so it already runs on the one loop; but its options still say `contract` (typed as a
  v6 `TransformationDefinition`, so `typed/strategies.ts` passes a check through `as never`) and `contractInputs`
  (the origin as a key of the application's `inputs` bag). It maps a refusal by `PassError.code`: only
  `contractRejected` becomes a plan rejection, so a false preservation claim (`preserveViolated`) fails the plan.
- `analysisAlgorithm(def, { manager })` registers an analysis leaf; `metricsAlgorithm` is dead.
- `passes/index.ts` re-exports the bridge; `src/framework/index.ts` (the public barrel) points `passAlgorithm` at
  `./passes/bridge.js`. `passes/bridge.ts` imports `../strategy/chain.js`, so `passes` depends on `strategy` while
  `strategy/chain.ts` imports `passes/transformation.ts`: a cycle that the move removes.

The guides' section 6.4 is the brief: the bridge moves to `src/framework/strategy/leaves.ts`, keeps the name
`passAlgorithm`, and reads the outcome's status. Decision 5B-3 chose (ii), the move, over (i) keeping it in `passes/`
and (iii) teaching the interpreter to resolve transformations itself (which would change the plan IR's leaf and the
execution record the workbench shows).

## 2. What this session builds

### 2.1 `strategy/leaves.ts` (new; `passes/bridge.ts` deleted)

```ts
export interface TransformationLeafOptions {
  readonly manager?: AnalysisManager;   // a pass's needs, preservation claims and contracts
  readonly store?: IRStore;
  readonly origin?: Artifact<any>;      // replaces contractInputs: the application's origin, not a key in inputs
  readonly also?: readonly Ensures[];   // replaces contract: added to the pass's own ensures, not substituted
  readonly onResult?: (result: TransformationResult<any>) => void;
}
export function passAlgorithm<S>(pass: Transformation<S, Needs, any>, options = {}): StrategyAlgorithm;
export function analysisAlgorithm<S, R>(def: AnalysisDefinition<S, R>, { manager }): StrategyAlgorithm;
```

`steps` is the bridge's with two changes:

1. `const o = yield* runSteps(step(pass, { params: args, also: options.also }), input, { manager, store, origin })`
   — no `inputs` bag, no `orThrow`.
2. The mapping reads `o.status`:
   - `'result' in o` (accepted, unchanged, or owed): `onResult`, the `pass` record, and the artifact, as before;
   - `rejected` or `undecided`: `ctx.reject('contract-rejected', o.error.message, o.error.evidence)`, as before;
   - `ineligible`: `throw o.error` — a plan fault, as before (decision 5B-5 (a): Tix's `scheduleWith` throws on a
     failed execution, and a refused decision must fail the plan).

**The one deliberate behaviour change** (finding 30): the code test becomes a status test, so a `preserves` refusal
(`PassError.code === 'preserveViolated'`, outcome `rejected`) is now a rejected candidate instead of a plan fault.
One new test pins it.

### 2.2 The leaf's two options, and why they are not the old ones

`contract` → `also`: the option was never a contract after IRWB-117; `typed/strategies.ts` passed a `Check` through
`as never`. `prepareApplication` appends `options.ensures` after the pass's own (`transformation.ts:344-347`), so
"added" is what the runner already did; the old bridge had to substitute because the option was typed for a contract
and a transformation takes at most one. Typed's `typedPass` declares only `preserves`, and Tix's passes keep their own
`tixMeaning`, so adding is the same behaviour at every call site — and the `as never` cast, which IRWB-117's report
asked the owner of the option to remove, is gone.

`contractInputs` → `origin`: the origin is an application field (`TransformationOptions.origin`), and the bag was the
compatibility channel finding 21 pins. Both call sites that used it (`typed/strategies.ts`, `tensor/index.ts`) pass the
same artifact. Nothing else about the application changes: the chain's `ctx.inputs` is what reaches `app.inputs`, so a
leaf's `inputs` is `{}` unless the caller gave one — which is guide 6.6's rule and gets a test.

The alternative considered is the reverse: keep the names and only delete the dead `metricsAlgorithm`. It would leave
the two spellings of the origin that finding 21 lists for this lane and the `as never` that IRWB-117 reported; the
brief fixes both, so it is rejected.

### 2.3 The other call sites this lane owns

| File | Change | Why |
| --- | --- | --- |
| `strategy/index.ts` | `export * from './leaves.js'` | the adapter's new home |
| `passes/index.ts` | the bridge's line dropped | deleted file; the four drivers stay |
| `src/framework/index.ts` | `passAlgorithm` repointed to `./strategy/leaves.js`; `applyOutcome` and `PassResult` removed | the barrel's names are the domains' names: this lane moves `program.ts` and `audit-preservation.mjs` off `applyOutcome`, and the four `PassResult` importers onto `TransformationResult` |
| `typed/strategies.ts` | `passAlgorithm` from `strategy/index.js`; `also: [contract]`, `origin: p.origin`, `onResult: opts.onResult`; `PassResult` → `TransformationResult` | §2.2 |
| `typed/project.ts`, `tensor/strategy.ts`, `tensor/index.ts` | `PassResult` → `TransformationResult`; `tensor/index.ts`'s `tixAlgorithm` passes `origin` | one result name (M3); `PassResult` itself stays, `define-pass.ts` is 5D's |
| `typed/program.ts` | `applyOutcome` → `run` with `origin: this.origin`; `inputs: { origin }` gone | one entry per driver; the application's origin is a field |
| `tools/audit-preservation.mjs` | `applyOutcome` → `run` (from `dist/framework/strategy/index.js`) | the tool is a framework client, not a domain |
| `passes/outcome.ts` | two comments only | they still name `runApplication`/`runTransformation`, deleted in wave 2 |

Not touched, deliberately: `workbench/checked.ts` (5D owns it this wave; it keeps `applyOutcome` until then), the two
`applyOutcome*` aliases and their nine test files (wave 4 rewrites them), `passes/transformation.ts`,
`define-pass.ts`, `strategy/chain.ts`, `check/`, `contracts/`.

### 2.4 Tests

- `tests/framework/ext-e3-e6.test.mjs`: the leaf imports move from `passes/index.js` to `strategy/index.js`. Three
  new tests, the leaf law of guide 6.6, written `todo` first and then made to pass:
  1. a plan leaf whose obligation refuses is a rejected candidate (exists today as `contract-rejected`; kept);
  2. a plan leaf whose input is ineligible is a failed plan (exists today; kept);
  3. a plan leaf whose preservation claim is false is a **rejected candidate** (changes today; §2.1).
  The second and third also check guide 6.6's "no `origin` in an application's `inputs` unless the caller put it
  there": a leaf's application sees `inputs` `{}` and the origin it was given as `app.origin`.
- `tests/typed/strategies.test.mjs`, `tests/tensor/plans.test.mjs`, `tests/tensor/r3-tix-in-plans.test.mjs`: expected
  to pass unchanged. If they do not, the change is wrong, not the test.
- The drivers' tests (`transformation-drivers`, `one-runner`, `c2-chain`, `cross-transformation`, `native-pass-sync`):
  unchanged, and the lane touches nothing they import.

### 2.5 What could move a baseline, and why it will not

The baselines compare, per corpus project under r0/O2/`speed`, the RV32 image hash, the instruction counts and the
per-pass edit census, and per Tix program the CUDA source hash and `optimizeTix`'s revision.

- Typed's census is `Program.pipeline` → `runPipeline` → `run(seq(...))`: chain terms, not leaves. Untouched by this
  lane. `typed/program.ts`'s `applyWithOutcome` moves from `applyOutcome` to `run`, which IRWB-118's probe 03 (and
  IRWB-118's own report) showed to be the same application on the same loop; it does not feed the baselines (they use
  `runPipeline`).
- Every CUDA hash is decided by `scheduleWith`'s plan leaves. Their `runSteps` call is unchanged by the move; what
  changes is that the result is read from the outcome instead of through `orThrow`, which returns the same object. The
  `origin` the leaves see is the same artifact (today `inputs: {origin}` → the fallback, tomorrow the field).
- The oracle itself imports `applyTransformationSync` from `dist/framework/passes/index.js` and answers a
  `CheckResult` from an `ensures` function: both stay.

## 3. Acceptance

As the brief states: the named tests, the two measures (framework declarations and the barrel, lines) before and
after, `no differences` from the IRWB-039 baselines after the move and at the end, the five non-GPU suites,
`npm run check`, and `node tools/build-site.mjs`.

## 4. Later

- 5D removes `CheckResult`'s compatibility views and `workbench/checked.ts`'s `applyOutcome`; the cleanup deletes
  `PassResult`. 5P-2 makes every domain import the public barrel, which is where `analysisAlgorithm` (today imported
  only by `ext-e3-e6`) decides whether it is public.
- The origin fallbacks (`chain.ts`, `transformation.ts`, `tensor/passes.ts`) go in the cleanup, after this lane's
  callers have moved to the field.
