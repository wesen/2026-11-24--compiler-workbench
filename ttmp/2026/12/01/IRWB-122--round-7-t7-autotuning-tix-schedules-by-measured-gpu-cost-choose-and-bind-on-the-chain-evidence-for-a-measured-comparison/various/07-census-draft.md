# Round 7 census, draft (coordinator; collected from the lane reports of waves 1–4a)

Each item names the lane that found it and where it is. **Verified** means I checked the code at e4afd7d. Wave 5 sorts
the items into a cleanup lane, a framework addition, or "leave, with a reason". The rule from phase 5 still applies:
general machinery found in a domain moves to the framework or the stdlib, and only from standard theory.

## Framework

| # | Item | Found by | Where | Verified | Proposal |
|---|---|---|---|---|---|
| F1 | A `Decider` cannot read the run's analysis manager: `decide(input)` receives only the artifact | Q-E2 f1 | `strategy/chain.ts` `Decider` | yes | `Decider.needs`, computed by the chain through `ctx.manager` as it does for a transformation's `needs` (a decider is an analysis of its input) |
| F2 | `decision()` reports a `conforms` that returns a `CheckResult` as `sampled` | Q-E2 f3 | `check/application.ts:83-94` `evidenceOf` → `strengthOfMethod(undefined)` | yes | report it as `proved` (method `conforms`); this raises Tix's schedule-decision evidence, so it is visible in the baselines and needs a re-recording that I decide on |
| F3 | Replaying a `ChoiceRecord` from its observations is reimplemented in tests and scripts with `decide` | 7T f2 | `tests/tensor/autotune*.test.mjs`, IRWB-137 `scripts/03` | yes | `replayChoice(record)` in `strategy/choose.ts`; `decide` then leaves the barrel |
| F4 | Staged choice (each stage's alternatives end at a unit, while the next stage needs the source program) needs a final re-run, and the earlier records are attached by copying property descriptors | 7T f3 | `src/tensor/autotune.ts` | yes | a certificate helper that attaches `ChoiceRecord`s from earlier runs (`withChoices(cert, records)`), or `composeCertificate` carrying `choices` |
| F5 | `ChoiceRecord` does not show the device, workload or protocol; they appear only in the session key | 7T f4 | `measure/`, `ChoiceRecord` | yes | `Cost.provenance` copied into the record |
| F6 | The differential's verdict reuse holds four entries, so a second run re-checks (Q1's modules have ten keys per query; the autotuner re-runs GPU checks for 20–30 s) | Q-B, Q-D, 7T f5 | `contracts/differential.ts:188` `REUSE_MAX = 4` | yes | size it from the caller (an option), or key the reuse by content and bound it by bytes |
| F7 | The differential labels an exhaustive case list `sampled` | Q-D (guide finding 7) | `contracts/differential.ts` tally | to check after Q-FW | if Q-FW's exhaustive option does not already make it `proved`, do so |
| F8 | `campaign` in Q-D's rule verification is a general case-campaign runner | Q-D f9 | `src/query/rules-verify.ts:107` | yes | `fromCampaign` in the framework's contracts |
| F9 | The term library has no context for function right-hand sides | Q-D | `stdlib/term/` | to check | — |
| F10 | Fingerprints taken from `toString()` miss captured values | Q-D | rule fingerprints | to check | fingerprint by declared parameters |
| F11 | `Cost` premises are not exposed; a second `median` | 7B | `check/compare.ts:21` `median` | `median` yes | one `median` in the stdlib (`num/`) |
| F12 | The IR layer cannot publish a result computed without a store | 7B | `ir/store.ts` | to check | — |

## Stdlib

| # | Item | Found by | Proposal |
|---|---|---|---|
| S1 | `csgCmpPairs`, the DPccp enumeration of connected subgraph and complement pairs (Moerkotte and Neumann 2006) | Q-E2 f6 | `stdlib/graph/` |
| S2 | `median` (see F11) | 7B | `stdlib/num/` |

## Domain (Q1 and Tix)

| # | Item | Found by | Proposal |
|---|---|---|---|
| D1 | `orderReaches` in `reorder.ts` restates the normal form's "row order reaches the observation" condition | Q-E2 f5 | export it once from `normal-form.ts` |
| D2 | Import cycles planner ↔ lower and planner ↔ reorder | Q-E2 | move `splitJoin`, `floatSum`, `observesRunning` into a module that both import |
| D3 | A `Planner` is a function of the module value, so the `cost` planner's estimates are computed uncached | Q-E2 f2 | follows F1 |
| D4 | Column typing duplicated between `ir.ts` and `evaluate.ts` | Q-B | check after the `literalType` change |
| D5 | `CudaCheckResult` has no `ineligible`; `warps: 'rule'` differs from the plain strategy after `inline` + `split-sum` | 7C-1 | document the difference (7C-2 kept today's behaviour) and add `ineligible` |
| D6 | `choose` in Q-F picks a strategy for the whole module, not per query | Q-F | design note: a per-query `choose` needs per-query alternatives; decide whether that is wanted |

## Measurements still owed
- The autotuner's acceptance script at full corpus shapes (running: `06-acceptance-full/`).
- The question of guide finding 16 ("default greedy fusion was never beaten") at full shapes, given that 7T beat it at reduced shapes on mlp and attention.
