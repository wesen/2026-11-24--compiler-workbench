---
Title: Report
Ticket: IRWB-117
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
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
    - src/framework/index.ts
    - tools/candela-o2.mjs
ExternalSources: []
Summary: "Lane 5E-2 report: the five paired v6 contracts are differentialChecks claimed as the contracts' ids; the readers use the framework's tallyOf and the outcome's status; coverage dropped, its substantive half a projection test per domain (vacuous on Typed: its three IR types declare no entities); baselines no differences; suites pass."
LastUpdated: 2026-11-30T19:40:00-05:00
WhatFor: "Merging lane 5E-2 and writing 5D's and 5B-3's briefs."
WhenToUse: "When reviewing the lane, or when a later lane meets a v6 contract record that is gone."
---

# Report: lane 5E-2, the five paired contracts deleted

Base `p5w2-base` (`c09039b`); branch `p5-e2-op/irwb-117`. Design note:
`design/01-design-note-the-five-paired-contracts-deleted.md` (committed before any code, `c64c2e9`). Diary:
`reference/01-diary.md`.

## 1. What changed, file by file

| File | Change |
|---|---|
| `src/typed/passes.ts` | `optimizationContract` is `differentialCheck(meaningKept(p), origin/candidate, { claim: 'typed.optimization' })` |
| `src/typed/cases-strong.ts` | `strongOptimizationContract`: the same over `meaningKeptStrong` |
| `src/typed/backend/run.ts` | `loweringContract` is the check of `imageAgrees` on program/image, claim `typed.lower-rv32` |
| `src/typed/backend/steps.ts` | `selectionContract` is the check of `rv32.mach-agrees`, claim `rv32.select`; `machAgrees` reads `.invariant`; the select step's `bind` gone |
| `src/typed/backend/compile.ts` | `ensures: [loweringContract(check)]`; the lowering's `bind` gone |
| `src/typed/backend/chain.ts` | spanning check `...loweringContract(o.check)` (no `contractCheck`, no cheap `covers` correspondence); `rejection` names the check `tallyOf(evidence)?.invariant` |
| `src/typed/strategies.ts` | passes the check as the bridge's `contract` (cast: the option is typed for a contract) |
| `src/tensor/cuda-contract.ts` | the contract, `Fuse`/`Split` port types, `tallyOf` and `byCause` deleted; `gpuCheck` (claim `tensor.lower-cuda`); `refusal(o)` by status |
| `src/workbench/checked.ts` | its `tallyOf` deleted; the framework's over `outcome.evidence` |
| `src/framework/index.ts` | `-contractCheck`, `+tallyOf`, `+differentialCheck` |
| `tools/candela-o2.mjs` | `check` from the result's `typed.optimization` part (finding 20) |

## 2. Acceptance

All on the last commit.

- **Baselines** (`scripts/00-baselines-lane.out.txt`): `no differences from …/various/baselines/main.json` (also at
  the base, `scripts/00-baselines-at-base.out.txt`).
- **Suites** (`scripts/01-suites.sh`, one file at a time, no `*-gpu`):

  | Suite | Base (`01-suites.base.out.txt`) | Lane (`01-suites.lane.out.txt`) |
  |---|---|---|
  | typed | 273 pass, 0 fail | 274 pass, 0 fail (+1: the Typed projection test) |
  | framework | 281 pass, 0 fail, 2 todo | 282 pass, 0 fail, 2 todo (+1: the replay test) |
  | workbench | 35 pass, 0 fail | 35 pass, 0 fail |
  | stdlib | 93 pass, 0 fail | 93 pass, 0 fail |
  | tensor | 109 pass, 0 fail | 110 pass, 0 fail (+1: the Tix projection test) |

- `npm run check`: clean. `node tools/build-site.mjs`: built (`dist/site`, app.js 3547 KiB). Prettier: the changed sources pass
  `prettier --check`; of the changed tests, those formatted at the base were formatted again.
- GPU files touched: none.

## 3. Numbers (`scripts/02-measures.*.out.txt`)

| Measure | Base | Lane |
|---|---:|---:|
| Framework declarations (c0-laws) | 379 | 379 |
| Public barrel (c0-laws) | 186 | 187 (`-contractCheck`, `+tallyOf`, `+differentialCheck`) |
| Lines, `src/framework` | 12,921 | 12,922 |
| Lines, `src/typed` | 24,363 | 24,295 (−68) |
| Lines, `src/tensor` | 5,336 | 5,274 (−62) |
| Lines, total | 42,620 | 42,491 (−129) |

The barrel matches what the domains import, both ways (`scripts/03-barrel-names.mjs`: no name imported and missing,
none listed and unimported). `defineTransformation`, `TransformationDefinition` and `ContractError` stay: labs
imports them.

## 4. Changed tests, and why

Each keeps what it asserted, reading the outcome (`obligations`, `evidence`, `tallyOf`) or the certificate instead of
the manager's records, which these five no longer produce.

| Test | What changed | Why |
|---|---|---|
| `tests/framework/c5-obligations.test.mjs` | test 2 compares against the old paired contract rebuilt inline, and checks the factory against the check; new test: a check replays its invariant's memo | `optimizationContract` is the check now; the ported review test |
| `tests/framework/one-runner.test.mjs` (Typed sync/async) | the gate's record is the result's obligation, equal under both drivers; the manager holds no execution | no execution recorded |
| `tests/tensor/cuda-host.test.mjs:13-15` | the invariant is `check.invariant` | the obligation's structure |
| `tests/tensor/fusion.test.mjs:163-175` | the checked application's outcome: tally total, the `kernels` record rebuilt from the correspondence, gated flags from the unit; `correspondence.ok` and its relation dropped | coverage dropped; no execution |
| `tests/tensor/lowering.test.mjs` | test 1 on the check (id, invariant, version, host port); the correspondence test rebuilds the record from the outcome (brief); the runner test: no manager needed now, the obligation holds with a tally, the rejection's evidence is the tally, no `ContractError` cause; new projection test | the brief; the check needs no manager |
| `tests/typed/backend-chain.test.mjs` | question 3 compares the certificates' differential records in both modes; the planted test asserts no manager execution | no execution recorded |
| `tests/typed/backend-steps.test.mjs:64`, `:107-109` | selection's check id/invariant; its obligation record is the tally | the obligation's structure |
| `tests/typed/lowering.test.mjs` | test 1 on the check and its invariant's descriptor; the planted test on the outcome and the refusal's tally (message `20/20 sampled cases disagree`); IRWB-112-B on the invariants twice on one manager; new projection test | no contract, no execution |
| `tests/typed/c1-typed-evidence.test.mjs:234-238` | selection's method `sampled` (the tally's), not `contract` | evidence shape |
| `tests/typed/regex-nfa.test.mjs:51` | the tally by `tallyOf(step.result.evidence)` | `result.contract` holds no execution |
| `tests/typed/passes.test.mjs:26` | each revision's `typed.optimization` part holds with no failing case | finding 19 (it asserted nothing) |
| `tests/workbench/checked-lowering.test.mjs:167` | the case's key order is not fixed (still `"fn":"mixer"`, `"args":`, `expected …, got`) | the manager canonicalized (sorted) its records; the tally keeps `describeCase`'s order |

Unchanged and passing, as the brief requires: the `40/40` and `160/160` strings, `tests/tensor/evidence.test.mjs`,
`cuda-outcome.test.mjs`, `mutate.test.mjs`, `meaning-memo`, `parallel`.

## 5. Findings

1. **The Typed half of the dropped requirement was vacuous too.** `typed.blocks`, `rv32.mach` and `rv32.image`
   declare no `entities`, and `correspondenceFailure` skips a type without them, so `covers` on `typed.lower-rv32`
   and `rv32.select` never checked an entity. Only `tensor.lower-cuda`'s `kernels` had the projection half (both
   Tix types declare entities). The Typed projection test pins the absence and checks any type that declares
   entities (three projects); the Tix one checks every corpus lowering. The brief asked for one domain test; there
   is one per domain, in each domain's `lowering.test.mjs`.
2. **Visible changes, by design.** An unreachable GPU makes the lowering's outcome `undecided` instead of `rejected`
   (5E-5; `CudaCheckResult` unchanged). A refusal's `PassError` has no `ContractError` cause and its message is the
   check's reason (`[contractRejected] 20/20 sampled cases disagree`) instead of `Pass X output rejected: …`.
   Counterexample cases keep the check's key order (the manager sorted them), visible in `candela-render`'s
   message. The CUDA check's version is the differential's (`3`), not the contract's (`5`); the lowering stays `5`.
   `TransformationResult.contract` holds the function-check view for these five (5D removes it).
3. **Finding 20 is narrower than stated.** After this lane `result.contract` is still truthy for a checked step (the
   `CheckResult` view), so the old line reported `agree` correctly; it would go silent only once 5D removes the
   field. Probe `scripts/05-candela-check-field.mjs` shows old and new agree on every step of blend's O2.
4. **The bridge's `contract` option is typed `TransformationDefinition`** (`passes/bridge.ts:30`), though the bridge
   only puts it among `ensures`. `strategies.ts` passes the check with `as never`. Proposed: widen it to
   `Ensures<any, any, any>` (one line), with 5B-3's rename to `also`.
5. **`app.origin` is `Artifact<unknown>` on every `Application`**, so the meaning checks' `bind` casts it
   (`as Artifact<TypedBlocks>`); annotating the parameter cannot help. A typed origin would need `Application` to
   carry an origin type parameter (not proposed: one cast per factory, two factories).
6. No machinery was built inside a domain; the domains lost two `tallyOf` copies and `byCause`.

## 6. Left out

- The `coverage` checks (dropped by the coordinator).
- The bridge's type (5B-3), `fromDifferential`'s home (5E-1's Later), `TransformationResult.contract` (5D).

## 7. Later

- Widen `BridgeOptions.contract` to `Ensures` (or rename to `also`), and drop the cast in `strategies.ts`.
- If Typed's IR types gain `entities`, the Typed projection test checks them; its pin then changes.
