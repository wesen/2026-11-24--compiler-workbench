---
Title: 'Design note: the five paired contracts deleted (lane 5E-2)'
Ticket: IRWB-117
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - src/typed/passes.ts
    - src/typed/cases-strong.ts
    - src/typed/backend/run.ts
    - src/typed/backend/steps.ts
    - src/typed/backend/chain.ts
    - src/typed/backend/compile.ts
    - src/typed/strategies.ts
    - src/tensor/cuda-contract.ts
    - src/workbench/checked.ts
    - tools/candela-o2.mjs
    - src/framework/index.ts
ExternalSources: []
Summary: "Lane 5E-2 design note, written before any code change at p5w2-base (c09039b): each of the five factories returns one differentialCheck whose claim is the old contract's id; no coverage check (dropped by the coordinator); readers move to the framework tallyOf and the outcome's status; the bridge's contract option is typed for a contract, so strategies.ts passes the check with a cast and the widening is proposed for 5B-3."
LastUpdated: 2026-11-30T18:20:00-05:00
WhatFor: "Reviewing lane 5E-2 before and after its code changes."
WhenToUse: "Before reading the 5E-2 diff."
---

# Design note: the five paired contracts deleted (lane 5E-2)

Written before any code change, at `p5w2-base` (`c09039b`). Sources: the brief (IRWB-117), the phase 5 guide
(IRWB-113 sections 1-2, 7, 9, 10), the 5E-1 report (IRWB-116-A), and the code they cite, read again here.

## 1. Supported domain

The five paired contracts as they exist at the base, their call sites in `src/typed`, `src/tensor`,
`src/workbench` and `tools/candela-o2.mjs`, and the tests that read their records. Labs' contracts, the v6 manager
path (`contractSteps`, `contractCheck`, `Publication`) and the bridge are not changed (5E-6 (a); 5B-3 owns the
bridge). No framework source changes except names in `src/framework/index.ts`.

## 2. The five sites

Each factory keeps its name and returns **one** `DifferentialCheck` (5E-1's `differentialCheck`), with the paired
contract's id as its claim (decision 5E-4) and the invariant's version as its version (equal to the contract's for
the four Typed ones, which used `check.version`):

| Factory | Invariant | `bind` (annotated: `app.origin` is `Artifact<unknown>`) | Claim |
|---|---|---|---|
| `optimizationContract(params)` | `meaningKept(params)` | `origin: app.origin, candidate: app.candidate` | `typed.optimization` |
| `strongOptimizationContract(params)` | `meaningKeptStrong(params)` | same | `typed.optimization` |
| `loweringContract(params)` | `imageAgrees(params)` | `program: app.before, image: app.candidate` | `typed.lower-rv32` |
| `selectionContract(params)` | `rv32.mach-agrees` (built inside, unchanged) | `program: app.before, mach: app.candidate` | `rv32.select` |
| inside `createCudaLowering` | `tensor.cuda-meaning` (unchanged) | `baseline: app.before, fn: params.fn, host: params.host ?? '', subject: app.candidate` | `tensor.lower-cuda` |

`bind` reads `app.origin`, which the runner sets to `options.origin ?? inputs.origin ?? before`
(`transformation.ts:590`): the same value the contract's `origin` port received (`:606`). So every caller that
passes the origin only as `inputs: { origin }` (Program, the bridge's `contractInputs`) still compares against r0
(finding 21: no fallback is removed). The two cross transformations' `bind` fields (`imageLowering`, the selection
step, the CUDA lowering) existed only to name a contract's ports; with no contract among their `ensures` they are
dead and go.

**Why one obligation, not the guide's pair with a `coverage` check.** The coordinator dropped the coverage
requirement: on the runner's path every correspondence is completed by `makeCorrespondence`, so `covers`/`nonempty`
and `kernels`/`partial` cannot refuse a runner-built record (5E-1's probe 03). The simplest alternative that keeps
what still had substance, the check that each IR type's entities appear in its adapter's projection, is a test of
the three adapters, not a check run on every application: it is a property of the adapter code, not of one
candidate. One domain test per domain asserts it (section 5).

**Behaviour that changes, by design (5E-5).** An unreachable GPU: the contract path recorded a failed execution and
the outcome was `rejected`; `differentialCheck` runs with `onUnavailable: 'unknown'`, so the obligation is `unknown`
and the outcome `undecided`. `CudaCheckResult` does not change (`undecided`, "CUDA evidence unavailable: ...").

**What the records lose.** No `ContractExecution` for these five: the manager's snapshot has none of their
executions or correspondence records, and `TransformationResult.contract` holds the function-check view
(`toCheckResult` of the evidence) instead of a prepared execution (5D removes the field). Port validation goes
(5E-7 (a), settled by 5E-1). `cache: 'never'` goes with the CUDA contract (finding 23: it had no effect). A refusal's
`PassError` has no `ContractError` cause, and its message is the evidence's reason instead of
"`Pass X output rejected: <manager message>`".

## 3. The readers

| Reader | Change |
|---|---|
| `workbench/checked.ts` `tallyOf` | deleted; `tallyOf(outcome.evidence)` from the framework (the outcome's evidence is `all` over the obligations; depth first finds the image check's tally, and none for a pending lowering, as today) |
| `tensor/cuda-contract.ts` `tallyOf`, `byCause` | deleted. The verdict reads the status: `undecided` (and `ineligible`, as today) → `cudaUndecided(o.error.message)`; `rejected` → the first counterexample of `tallyOf(o.evidence)`, else the error's message. A thrown fault → `cudaUndecided(message)`, as `byCause` did for anything not a `ContractError`. `ContractError` and `defineTransformation` imports go |
| `backend/chain.ts` `rejection` | the check's name is `tallyOf(evidence)?.invariant` (`rv32.mach-agrees`, `rv32.image-agrees`), else the refusing obligation's id, else the step |
| `backend/chain.ts` spanning check | `spanning(term, { establishes, ...loweringContract(o.check) })`: the check is `differentialCheck(imageAgrees(...))` already; the `contractCheck`, its `bind` and its cheap `covers` correspondence go (`makeCorrespondence`, `coverEntries` imports with them if unused) |
| `backend/steps.ts` `machAgrees`, `symbolicSelection` | `differentialSpec(selectionContract(check).invariant)`; version `1+${selectionContract(check).version}` unchanged in value |
| `typed/strategies.ts:120` | passes the check as the bridge's `contract`. The bridge types that option as `TransformationDefinition` (`passes/bridge.ts:30`), outside this lane; the runtime puts it into `ensures`, which takes a `Check<Application>`. I cast at the call site (`as never`, the file's existing idiom) and propose the one-line widening to `Ensures<any, any, any>` for 5B-3, which renames the option |
| `compile.ts` ensures line, `cuda-contract.ts` ensures | `ensures: [loweringContract(check)]`, `ensures: [check]` |
| `program.ts:340` (`40/40`) | unchanged: it finds the part whose claim is `typed.optimization` and reads `counts`, which `fromDifferential` carries from the tally (`holds` = agree, `fails` = disagree) |
| `tools/candela-o2.mjs:55` | reads the `typed.optimization` part of the result's evidence: `agree` when it holds (finding 20) |

**`tallyOf`'s depth-first order.** For the workbench, the outcome's evidence has one ensures part
(`typed.lower-rv32`) whose `detail` is the image check's tally; the preservation parts carry no tally. For Tix, one
ensures part. For the backend's `rejection`, the evidence is the refusing obligation's own check. No reader sees
two tallies, so "first" is the only one.

## 4. Tests

- Tests that read a manager execution for these five read the outcome instead (`obligations`, `evidence`,
  `tallyOf`), keeping what they assert; where an assertion was about the contract's structure (`ensures[0]
  .invariant.id`, the `covers` requirement), it moves to the check's (`.invariant.id`, the claim, the version).
- `tests/tensor/lowering.test.mjs:135-150` rebuilds the `kernels` record from the outcome's correspondence with
  `semanticCorrespondence(c, 'kernels', 'statements-to-kernels', { source: TixIR.entities, target:
  CudaIR.entities })`, which is what `contractSteps` built for the manager, and compares it with
  `kernelCorrespondence` as before.
- `c5-obligations.test.mjs` test 2 compared the check with `P.optimizationContract`; that factory is now the check,
  so the test builds the old paired contract inline (the reference) and also checks the factory against it. The
  blind review's test is added: `checkInvariant` first, then the check on the same ports;
  `differentialStats().replayed === total`.
- Finding 19: `passes.test.mjs:26` asserts each step's `typed.optimization` part holds.
- Unchanged, by the brief: the `40/40` and `160/160` strings, `tests/tensor/evidence.test.mjs:148-169`,
  `cuda-outcome.test.mjs:38-40`, `mutate.test.mjs:37-43`, `meaning-memo`, `parallel`.

## 5. The projection test

The substantive half of the dropped requirement: `type.entities(value)` ⊆ the adapter's projection
(`openIR(artifact, adapter).graph().entities`), for both sides of BlocksIR → ImageIR (the lowering), BlocksIR →
MachIR (selection) and TixIR → CudaIR. Typed: over corpus projects, the stages of a pending `lowerImageStepped`
(no check runs) give the mach and image artifacts. Tix: over the corpus's lowerings, as the existing correspondence
test iterates them. One test in each domain's `lowering.test.mjs`. The simplest alternative, keeping `coverage`
checks on every application, was rejected by the coordinator; the test checks the same property once per adapter
and corpus input instead of once per application.

## 6. Baselines and barrel

The census is decided by `typed.optimization` on each pipeline step. `differentialCheck` drives the invariant's own
steps on the same ports (`origin`, `candidate`), so each decision is equal; the images and CUDA hashes come from
pending applications that run no obligation. The baselines check confirms it.

Barrel: names the domains (`src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools`,
`site-src`) stop importing are removed from `src/framework/index.ts`; names they start importing are added. Probe
`scripts/03-barrel-names.mjs` computes the imported-name set before and after (the public-api test's rule, over
every framework path). Expected: `+differentialCheck`, `+tallyOf`, `+DifferentialCheck`(if named), and
`-contractCheck`, `-defineTransformation`/`-ContractError` if no other domain imports them.

## Left out

- The `coverage` checks (dropped by the coordinator).
- Widening the bridge's `contract` type (5B-3's file).
- Moving `fromDifferential` into `differential.ts` (5E-1's Later).
