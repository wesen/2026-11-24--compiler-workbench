---
Title: Report
Ticket: IRWB-104
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/transformation.ts
      Note: eligible refusal phase
    - Path: repo://src/framework/strategy/chain.ts
      Note: composeCertificate, Certificate.input, pending store refusal
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: the eleven chain tests
ExternalSources: []
Summary: composeCertificate on Certificate.input (Y's rule, flat evidence), pending refuses a store, eligible on Outcome.refused; Y's nine chain tests plus refusedBy and eligible tests; all gates green.
LastUpdated: 2026-11-29T16:25:10.537668753-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

IRWB-104 ports three things from cell IRWB-100-A (Y) onto the merged cell IRWB-100-B (X): the certificate
composition rule, Y's nine chain tests, and two optional items (`eligible` on `Outcome.refused`, a module header
for `chain.ts`). Branch `p2-a-port/irwb-103`, base `p2-2a-sol` (edb66cc). The design is
`design-doc/01-certificate-rule-port.md`, the work history `reference/01-diary.md`.

## What changed, by file

| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` | `Certificate.input` (where the run started), set by `runChain`. `composeCertificate(a, b)` is defined when `b.input` equals `a.result ?? a.input` and, when `b.relation` is `within`, `b.origin` equals `a.origin`; the composed certificate has `a`'s origin and input, `b.result` only when both have a result, and flat evidence `all('chain', ...parts(a), ...parts(b))`. A pending chain given a store throws `PassError('badResult', 'A pending chain publishes nothing; give it no store')`, as the runner does, where X ignored the store. Module header restored. |
| `src/framework/passes/outcome.ts` | `Outcome.refused.phase` may be `'eligible'`. |
| `src/framework/passes/transformation.ts` | An `eligible` refusal carries `refused: { phase: 'eligible', id: t.id }` (one line; reason, error and evidence unchanged). |
| `tests/framework/c2-chain.test.mjs` | X's nine tests replaced by Y's nine, items 8 extended, items 10 and 11 added (below). |

One deliberate difference from Y's code: Y's composed `result` is `b.result ?? a.result`, which reports a result
when `b` refused; `seq(a, b)` has none then. Here the result is `b.result` when both certificates have one, so the
law holds for a refusing `b` too (pinned in item 8). And `parts` opens only a chain certificate's own
`all('chain', ...)`, where Y opens any evidence's `parts`; on certificates `runChain` makes, the two agree.

## Every changed test, before and after

All in `tests/framework/c2-chain.test.mjs`. "Before" is X's test, "after" the test now in its place.

| Item | Before (X) | After |
|---|---|---|
| 1 | `preservation claims refuse in either mode`: a toy pass with a false `preserves` claim on a node count is rejected with `refused.phase === 'preserves'`, both modes. Only the false-claim path. | Y's: `typed.fold`'s true `preserves` claims run in both modes and each appears as `preserves:<id>` in the step's evidence; a lying `lvn` claiming `loops` on value-numbering is rejected in both modes with `refused` `{ phase: 'preserves', id: 'typed.loops' }`, error code `preserveViolated`, and one rejected step report. (X's toy false claim moved into item 10.) |
| 2 | `step also runs the Typed meaning contract`: the first O2 pass that changes start-here, with `also: [contract]`, is accepted with certificate strength `sampled` and the contract in the obligations. | Y's: `fold`, `constprop`, `dce` in turn on first-steps, both modes; the meaning part `typed.optimization` is in the step's evidence parts with holds/sampled and `counts.holds > 0`. |
| 3 | `default attempt rejects the coalescing plant in both modes`: bytecode-vm only; rejected, the rejected step is `rv32.coalesce`. | Y's: bytecode-vm and sha-chacha; today's `lowerImageStepped` rejects at coalescing too; the chain rejects in both modes with `refused` `{ phase: 'ensures', id: 'rv32.equations' }`; the mode law on evidence core and on the certificate's parts; the plant strikes at least once. |
| 4 | `pending owes every step and publishes nothing`: two toy steps with a store; both obligations `pending`; the store has no revision. | Y's: the backend chain end to end under `pending`, both modes; undecided; candidate and result are the `validate: false` image; select, allocate, encode each undecided with owed declared/unknown evidence; no contract execution; every `ensures` record pending. **And a pending chain with a store throws `/publishes nothing/`** (the runner's rule, now the chain's). |
| 5 | `an object relation reaches the application with its string spelling`: a custom check sees `app.relation` as the object. Never through `runApplication`'s `claimed`. | Y's: `t.relation === 'tolerance'`, `t.claimed` the object; through `applyOutcome` the ensures context sees `relation: 'tolerance'` and `claimed` the object, `result.relation` is `'tolerance'`; the chain's certificate relation is the object; the string spelling normalizes to `{ kind: 'exact', observe, anchor: 'input' }`; an unknown spelling throws. |
| 6 | `explicit origin reaches ensures and the default origin port`: a toy invariant bound to port `origin` of a toy contract. | Y's: `fold` with `origin` and `ensures: [sees, typed contract]`; accepted with the contract binding its port `origin` without `inputs`; the context's `origin`, empty `inputs`, `facts`, and `correspondence.from`. |
| 7 | `Evidence premises survive in the obligation and certificate`: premises in the record and the certificate (stepwise). | Y's: premises and strength in the record, the legacy record is the evidence's `detail`, the premises in the certificate in both modes. |
| 8 | `composed certificates agree with seq`: two exact toy steps, each run with its input as origin; relation, evidence core, correspondence and chain; reversed is undefined. | Y's, on Tix's `mlp` (inline, then split-sum) with an explicit `origin`: composed is defined and equals `seq` on relation (`within`), evidence core, premises, pairs, origin, input, result, chain length and steps; reversed is undefined; a `within` run anchored elsewhere does not compose. **Added:** the composed evidence's parts equal `seq`'s part for part (flat); without an explicit origin, X's exact toy case (origins differ, still composes) on relation, core, flat parts, correspondence, pairs, chain, origin/input/result; a refusing second run composes to no result, as `seq`. |
| 9 | `the chain outcome records the same obligations as the application`: a toy step, stepwise. | Y's: `fold` with the typed contract, both modes: `result.obligations`, `obligations`, revision, the step's outcome and evidence core equal `applyOutcome`'s. |
| 10 | — (new) | `attemptStep(..., { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })`: alone, the three toy steps refuse at `ensures`, `ensures`, `preserves`; stepwise, a rejected and an undecided meaning check are skipped and the chain accepts the last step; a false preservation claim still rejects in both modes with `refused` `{ phase: 'preserves', id: 'c2.count' }` and no result; without `refusedBy` the same claim is tolerated stepwise (`unchanged`); fused rejects a tolerated meaning refusal (only `ineligible` is tolerated there). |
| 11 | — (new) | An `eligible` refusal: `refused` is `{ phase: 'eligible', id: 'c2.cse' }` from `applyOutcomeSync` and from the chain in both modes, the reason unchanged; under a default `attemptStep` the chain is `unchanged` and the step's outcome carries the same `refused`. |

No other test changed. No statement of Y's was dropped or weakened.

Each new or strengthened statement was seen to fail on the code it guards (`scripts/02-mutations.sh`, output in
`02-mutations.out.txt`): X's nested evidence, X's old rule, no within-anchor rule (item 8 fails each); pending
ignoring the store (item 4); `refusedBy` ignored (item 10).

## The reviewer's probe, `y-tests-on-x`

Copied to `scripts/01-y-tests-on-x.test.mjs` with its hard-coded worktree path rewritten to this worktree.

| | tests | pass | fail | failing |
|---|---|---|---|---|
| before (edb66cc) | 9 | 7 | 2 | 4 (`Missing expected exception`, `/publishes nothing/`), 8 (`assert.ok(composed)`: `undefined`) |
| after (ea283a3) | 9 | 9 | 0 | — |

## Acceptance

| Gate | Result |
|---|---|
| `npm run check` | clean |
| `npm run build` | works |
| `node tools/build-site.mjs` | builds (`dist/site built in 416 ms`, 50 projects) |
| `tests/typed/*.test.mjs` | 265 tests, 263 pass, 0 fail, 2 skipped (Candela, `IRWB_CANDELA=1`) |
| `tests/framework/*.test.mjs` | 247 tests, 246 pass, 0 fail, 1 todo (the round's surface target in `c0-laws`) |
| `tests/workbench/*.test.mjs` | 35 tests, 34 pass, 0 fail, 1 skipped (Candela, `IRWB_FULL`) |
| `tests/stdlib/*.test.mjs` | 93 / 93 pass |
| `tests/labs/*.test.mjs` | 73 / 73 pass |
| `tests/tensor/*.test.mjs` except `*-gpu` | 103 / 103 pass |
| `02-baselines.mjs check` | `no differences` |
| Exported names (`c0-laws`) | 384 before, 384 after |

The brief gives 385 names at the base; `c0-laws.test.mjs` prints 384 at edb66cc and after. The new
`Certificate.input` is a field, not a name.

`npm run format:check` reports six files, none touched here (`src/framework/core/data.ts`,
`src/framework/ir/store.ts` and four in `src/typed/`); they fail Prettier at the base too. The three source files
changed here were run through Prettier.

## Left out

Nothing the brief asks for. Not changed, by the brief's scope: the runner's phases, the chain's mode logic
(including that `refusedBy` also filters `ineligible` refusals, and that fused tolerates only `ineligible`), the
plan interpreter, `builders.ts`.
