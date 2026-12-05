---
Title: Report
Ticket: IRWB-140
Status: active
Topics:
    - compiler
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T10:57:37.096337658-05:00
WhatFor: ""
WhenToUse: ""
---

# IRWB-140 report: lane C1, framework follow-ups to `choose`

Base `r7w5-base` (5e71896). Design: `design-doc/01-c1-design-note.md`; diary: `reference/01-diary.md`. Every item of
census decision C1 is done; F2 stays (the baselines did not move). One item, W3, is done in a different form than
the brief names, for a reason in the code (below).

## What changed, by item

| Item | Change | Adopted by |
|---|---|---|
| F1 | `Decider<S, P, N>` with `needs?: N` and `decide(input, analyses)`; the chain computes the needs on the decider's input through `ctx.manager.analyseSteps` (`decideOn`), an error `Decider <id> needs an analysis manager` without one | `joinPlanner` (D3), Q1's `costPlanner` (W3) |
| D3 | `joinPlanner(options)` declares `needs: { cardinality }`; `joinStep()` lost its `manager` option | `optimizeQuery` runs with a fresh `AnalysisManager`; three query tests pass one |
| W3 | `bind(decider, (value, input) => step)`: a **decided step** (`BindTerm`); Q1's singleton proposer `query.lower-ordered` became `bind(costPlanner, (choice, input) => lowerStep(input.value, 'cost', { ...planners, cost: () => choice }))`; the decider `query.physical.cost@1` reads `cardinality` through the manager | `src/query/index.ts` |
| F3 | `replayChoice(record)` in `strategy/choose.ts` → `{ chosen, comparisons }`; `decide` left the barrel | `tests/tensor/autotune.test.mjs`, `autotune-gpu.test.mjs`, IRWB-137 `scripts/03-acceptance.mjs` |
| F4 | `identityCertificate(artifact, { origin, choices })`, the unit of `composeCertificate` (which already concatenated `choices`; it now keeps the other side's evidence when one side has no steps) | `autotune.ts`: no property-descriptor copy |
| F5 | `Cost.provenance?`; `exactCost(…, { provenance })`, `sampledCost({ …, provenance })`; copied into `ChoiceRecord.provenance` | `gpuTime`: `device`, `workload` (`softmax x:[1024,256]`), `data`, `protocol` |
| F6 | `reserveDifferentialReuse(entries)`: the verdict reuse bound, default 4, only grows | `autotuneTix` reserves the number of alternatives proposed so far before each stage |
| F11/S2 | `src/stdlib/num/median.ts`; `check/compare.ts` and `strategy/choose.ts` import it (the framework already imported the stdlib) | — |
| F2 | `decision()`: a bare `CheckResult` from `conforms` is evidence `proved`, method `conforms` | Tix's schedule decisions, Q1's `joinOrder` |

## Why W3 is a decided step, not a plain `bind`

The lowering's *relation* depends on the planner's choice (`within` when a hash aggregate sums FLOATs in arrival
order; the `shop` project is such a case). `lowerStep` (`query/lower.ts:301`) therefore builds `lower(mode)`, a
transformation whose relation is fixed and whose `eligible` refuses a choice of the other mode. `bind(decider, t)`
decides a parameter of a fixed `t` and cannot decide its relation; `lower.ts` is not in this lane's files. The
decided step is the monadic form of `bind` restricted to one step: the decider's value is recorded in the step's
report as for `bind`, there is no `ChoiceRecord`, and the lowering applies exactly the decided `PhysicalChoice`.
When `lower.ts` takes the decided choice as its parameter and claims its relation from it, Q1's lowering becomes a
plain `bind` (Later). The alternatives considered are in the design note's W3 table.

## Measurements

- **W3 keeps the certificates** (probe 01, `scripts/03-compare-certificates.out.txt`): for the four corpus projects
  under `estimate` (full rows) and `work` (rows / 200), the physical module hash, the relation and the evidence tree
  (claim, verdict, strength of every part) are identical before (base built from `git archive 5e71896`) and after.
  Only the lowering step's `decided` (now `query.physical.cost@1`) and the choices (`query.lower-ordered` gone)
  differ.
- **F6** (probe 02, attention, CPU engine): with the reserve, the second `autotuneTix` on the same store calls the
  engine **0** times (26 alternatives, bound 26); with the bound held at 4, **54** engine calls (2160 cases) again.
- **F2** (probe 07): Tix's `tensor.schedule.fuse`/`loops` evidence goes from `holds/sampled` to `holds/proved` on
  every corpus function. The baselines do not record evidence, so they print `no differences` after F2.

## Numbers, before → after

| | before | after |
|---|---|---|
| framework declarations (c0-laws) | 393 | 397 |
| public barrel names | 202 | 204 (`+identityCertificate`, `+reserveDifferentialReuse`, `decide` → `replayChoice`) |
| `src/query/*.ts` lines | 6211 | 6219 (`index.ts` 145 → 157, `planner.ts` 345 → 343, `reorder.ts` 366 → 364) |
| `strategy/chain.ts` | 965 | 1049 |
| `strategy/choose.ts` | 100 | 125 |
| `measure/cost.ts` | 118 | 127 |
| `contracts/differential.ts` | 509 | 519 |
| `check/compare.ts` | 206 | 200 |
| `passes/decision.ts` | 39 | 55 |
| `framework/index.ts` | 322 | 324 |
| `stdlib/index.ts` (+ `num/median.ts`, 12) | 145 | 146 |
| `tensor/autotune.ts` | 432 | 441 |

## Tests added or changed

| Test | Checks |
|---|---|
| `tests/framework/c8-choose-followups.test.mjs` F1 (3 tests) | needs computed through the manager once per revision, the missing-manager error, a decider without needs still runs without one; needs computed on the decider's own input after a prefix and inside a `choose` alternative, stepwise and fused; the decided step selects the step (id, result), records `decided`, is not a choice, answers alone as its step, rejects a body that returns a bind |
| same, F3 (3 tests) | `replayChoice` on exact choices, no-look records (`only-one-accepted`, `none-accepted`), sampled multi-look choices with default and explicit options, a tampered observation, and `earlierLooks` from a `fresh` cost |
| same, F4 | concatenation order; `identityCertificate` is a left and right unit (relation, evidence, steps, result); a non-`all` evidence is kept; it composes only where it stands |
| same, F5 | provenance copied for exact and sampled costs; absent without one |
| same, F6 | six baseline keys: none replayed at the default bound; `reserve(6)` replays every case; the bound only grows |
| same, F11 | `median` odd, even, no overflow, input unmodified; `compareSampled`'s `detail.median`; both framework files import the one median |
| same, F2 | a bare `CheckResult` → `proved`/`conforms` (holds and rejected); a sampled tally kept |
| `tests/query/corpus.test.mjs` (4 tests, W3) | per project: no one-alternative choice, only `query.strategy`; relation kind and every evidence part's strength as recorded at the base; the lowering decided by `query.physical.cost@1` with the cost planner's choice |
| `tests/query/planner.test.mjs` (changed, D3) | the cache test reads `cardinality` through the run's manager via `needs` (no recomputation), the same decision with a fresh manager, the missing-manager error; two other runs pass a manager |
| `tests/query/reorder.test.mjs` (changed) | runs `joinStep()` with a manager |
| `tests/tensor/autotune.test.mjs` (2 added, replay changed) | a second `autotuneTix` on the same store calls the engine 0 times and takes no sample, same records; `gpuTime`'s provenance fields; `replay` uses `replayChoice` |
| `tests/tensor/autotune-gpu.test.mjs` (changed, not run: GPU) | `replay` uses `replayChoice` |
| `tests/framework/decision.test.mjs` (changed, F2) | the shorthand equivalence: a `conforms` shorthand now equals `proved`/`conforms` evidence (F2 changes exactly this) |

`tests/framework/c7-choose.test.mjs` passes unchanged.

## Acceptance (last commit)

- Baselines: `no differences` before F2 (`scripts/05-…`) and after F2 (`scripts/06-…`).
- Suites (`scripts/04-suites-final.out.txt`, every `*.test.mjs` except `*-gpu`): typed 274/0, framework 350/0,
  workbench 41/0, stdlib 98/0, labs 73/0, query 117/0, tensor 123/0 (pass/fail). Before F2: the same, framework 349.
- `npm run check` clean; `npm run format:check` warns only on three files I did not touch
  (`framework/core/data.ts`, `framework/ir/store.ts`, `typed/candela-render.ts`, already at the base);
  `node tools/build-site.mjs` builds.

## Framework-concept notes (standing rule)

- No domain machinery was added. Q1's `costPlanner` is a domain decider (the cost table is Q1's); it uses F1's
  `needs` instead of a manager closure.
- The process-wide reuse bound is a property of the differential's process-wide cache; making the cache a query
  (design §4.2) would remove the bound altogether. Not attempted.

## Left out, and Later

- `lower.ts` claiming its relation from a decided `PhysicalChoice` parameter, so Q1's lowering becomes a plain
  `bind` (C2's file).
- `Proposer.needs` (a proposer is an analysis of its input too); no client needs it yet.
- Provenance for Q1's `query.work` cost (its sample database); not asked.
- The GPU suite (`autotune-gpu.test.mjs`) and IRWB-137's acceptance script were changed but not run (GPU; the
  coordinator runs them at merge). The script passes `node --check`.
