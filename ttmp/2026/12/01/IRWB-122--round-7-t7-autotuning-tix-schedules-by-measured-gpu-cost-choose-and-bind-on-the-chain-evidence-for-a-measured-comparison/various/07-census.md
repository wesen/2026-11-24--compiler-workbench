# Round 7 census (coordinator; collected from the lane reports of waves 1–4b, checked against the code at 0fadbf8)

Each item names the lane that found it and where it is. **Verified** means I checked the code. The decisions are at
the end: two cleanup lanes in wave 5 (C1 framework, Opus; C2 Q1 and stdlib, Sol), and the items left, with reasons. The rule from phase 5 still applies:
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
| F7 | The differential labels an exhaustive case list `sampled` | Q-D (guide finding 7) | `contracts/differential.ts` tally | **resolved** | Q-FW's `exhaustive: { domain }` gives `proved` with the domain as premise (`differential.ts:339-355`); nothing to do |
| F8 | `campaign` in Q-D's rule verification is a general case-campaign runner | Q-D f9 | `src/query/rules-verify.ts:107` | yes | it runs a `CaseSemantics` (from `stdlib/term/verify.ts`) over its finite domain as a differential: move it next to `CaseSemantics` as `stdlib/term/verify.ts` `campaign` |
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
| D4 | Expression typing exists three times: `ir.ts`'s validator (`expr`, :26), `evaluate.ts` `typeOf` (:77), `physical.ts` `exprType` (:43) | Q-B (verified, larger than reported) | one `exprType` in `ir.ts`, used by all three |
| D5 | `CudaCheckResult` has no `ineligible`; `warps: 'rule'` differs from the plain strategy after `inline` + `split-sum` | 7C-1 | document the difference (7C-2 kept today's behaviour) and add `ineligible` |
| D6 | `choose` in Q-F picks a strategy for the whole module, not per query | Q-F | design note: a per-query `choose` needs per-query alternatives; decide whether that is wanted |

## From the browser check of Q-W (IRWB-123 diary step 9)

| # | Item | Proposal |
|---|---|---|
| W1 | Estimates print unrounded (`1041.6666666666665`) | format to three significant digits in `plan.ts` |
| W2 | Comparison claims print as `faster:<hash>:<hash>` | `plan.ts` maps an observation key to its alternative's name |
| W3 | Q-F's singleton proposer `query.lower-ordered` is listed as a choice | with F1, a `bind` of the lowering to a decider that reads the reordered module; the singleton goes |
| W4 | Certificate columns clipped in the default layout | wrap the claim cells; the table scrolls inside its panel |

## Measurements
The autotuner's acceptance at full shapes is done (diary step 7): splits chosen on layernorm (0.915) and attention
(0.909); stage S never left the default at full shapes, so guide finding 16 holds there.

## Decisions

**C1, framework follow-ups to `choose` (IRWB-140, Opus).** F1 (`Decider.needs`, computed through the run's manager), F3
(`replayChoice`), F4 (`composeCertificate` keeps `choices`; `autotune.ts` stops copying property descriptors), F5
(`Cost.provenance` into `ChoiceRecord`), F6 (the verdict reuse bounded by an option), F11/S2 (one `median` in
`stdlib/num`), and their adoption: `joinPlanner` reads `cardinality` through `needs` (D3), the singleton proposer goes
(W3), the tests and the acceptance script call `replayChoice`. F2 (a `CheckResult` from `conforms` reported `proved`) is
tried last: if the baselines differ, the lane reports the differences and leaves F2 undone; I decide.

**C2, Q1 and stdlib cleanup (IRWB-141, Sol medium).** D1 (`orderReaches` from `normal-form.ts`), D2 (the import cycles:
`splitJoin`, `floatSum`, `observesRunning` into one module both import), D4 (one `exprType`), S1 (`csgCmpPairs` to
`stdlib/graph/`), F8 (`campaign` to `stdlib/term/verify.ts`), W1, W2, W4.

**Left, with reasons.**
- F9 (no context for function right-hand sides) and F12 (publishing a result computed without a store): the reports
  name no failing case; without one there is nothing to design against.
- F10 (fingerprints from `toString()`): Q-D's rules already add the captured function's text (`rules.ts:381,457`); a
  captured *value* that changes without the text changing has not occurred in the corpus.
- D5 (`CudaCheckResult` has no `ineligible`): no caller needs it; 7C-2 kept today's `warps` behaviour.
- D6 (`choose` per module, not per query): per-query choice needs per-query alternatives and a per-query certificate;
  that is a design question for a later round, not a cleanup.
