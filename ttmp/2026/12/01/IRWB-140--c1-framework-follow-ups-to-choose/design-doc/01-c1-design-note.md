---
Title: C1 design note
Ticket: IRWB-140
Status: active
Topics:
    - compiler
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Design of the framework follow-ups to choose (census C1: F1, F3, F4, F5, F6, F11/S2, D3, W3, then F2), written before any code change."
LastUpdated: 2026-12-01T10:40:00-05:00
WhatFor: "What lane C1 builds, item by item, with the simplest alternative for each decision"
WhenToUse: "Reviewing IRWB-140's changes"
---

# C1 design note

Lane C1 of round 7 wave 5 (census `IRWB-122/various/07-census.md`, decision C1). Base `r7w5-base` (5e71896).
Input domain: the framework's chain (`strategy/chain.ts`, `choose.ts`), its costs (`measure/`), the differential's
verdict reuse, and their two clients, Tix's autotuner and Q1's pipeline. Nothing here changes what any check
decides; F1–F11 must leave the IRWB-039 baselines at `no differences`, F2 may not.

## What I found in the code before designing

- **F4 is half done.** `composeCertificate` already concatenates `choices` (`chain.ts:299`). What is missing is a
  way to attach records of runs that do not compose: the autotuner's stage S and W runs start at `program.current`
  or at an earlier best program, and the final run starts at `program.current` again, so none of them is a prefix
  of another. That is why `autotune.ts:410-418` copies property descriptors (a spread would read the lazy
  `correspondence` getter).
- **W3 cannot be a plain `bind`.** `lowerStep(m, planner)` (`lower.ts:301`, not mine) builds `lower(mode)`, whose
  *relation* (`exact` or `within`) is fixed in the transformation and guarded by its `eligible` (the planner's
  choice must need that mode). `bind(decider, t)` decides a parameter of a fixed `t`; it cannot decide `t`'s
  relation. Q-F's report says the same (IRWB-138 report, "The optimizer's lowerer must be constructed after
  `joinStep()`"). This is the one place where the brief's wording does not fit the code (see W3 below).
- **The framework already imports the stdlib** (`dataflow/analysis.ts` imports `stdlib/lattice` and
  `stdlib/flow`), so F11's `median` goes to `src/stdlib/num/` as the census proposes.
- **The differential's reuse map is process-wide** (`differential.ts:184-188`), and the CUDA check's spec is built
  in `cuda-contract.ts` (not mine), so a per-spec option cannot be set by the autotuner.

## F1: `Decider.needs`

`Decider<S, P, N extends Needs = {}>` gains `needs?: N`, and `decide(input, analyses: FactValues<N>)`. The chain
computes each need on the decider's input through `ctx.manager.analyseSteps` before calling `decide`, exactly as
`prepareApplication` does for a transformation's `needs` (`transformation.ts:379-385`), and with the same rule: a
decider that declares needs and runs without a manager is an error, `Decider <id> needs an analysis manager`. A
decider is an analysis of its input, so it reads other analyses the same way a transformation does, and shares the
run's cache and records.

*Simplest alternative:* let the decider close over a manager (today's `joinPlanner(manager?)`). It works, but the
manager is the run's, not the term's: a term built once and run under two managers reads the wrong cache, and
without one the estimate is recomputed uncached (D3). Rejected for that reason.

**D3, adopted:** `joinPlanner(options)` declares `needs: { cardinality }`; `joinStep()` loses its `manager` option.
`optimizeQuery` runs its chain with a fresh `AnalysisManager` (as `autotuneTix` does), and the three query tests
that ran `joinStep()` without a manager pass one.

## W3: the singleton proposer goes (a decided step)

The lowering's step depends on the planner's choice in two ways: its parameter (the physical operators) and its
relation (`within` when a hash aggregate sums FLOATs in arrival order). `bind` covers the first only. Options:

| Option | What | Problem |
|---|---|---|
| (a) `bind(physicalPlanner, lower(mode))` | the brief's wording | the mode is not known when the term is built; needs `lower.ts` to claim its relation from its parameter (C2's file) |
| (b) keep the singleton proposer | today | a `ChoiceRecord` with one alternative for something that is not a choice (W3) |
| (c) a left choice `orElse(bind(d, lower('exact')), bind(d, lower('within')))` | Stratego's `<+` | a new term kind with its own fused-mode semantics, and a refused step report in every certificate |
| (d) **a decided step:** `bind(decider, (value, input) => stepTerm)` | the decider's value selects the step, not only its parameter | a term whose step is known only when it runs |

**Recommendation (d).** It is the monadic form of `bind` (the guide's option 6.6 (a)) restricted to one step, so
the report keeps its meaning: one step report with `decided: { by, params, value }`. The decider is the
cost planner of the physical operators, `query.physical.cost@1`, with `needs: { cardinality }` (F1's second
client); its value is the `PhysicalChoice`, recorded in the lowering's report; the body builds
`lowerStep(input.value, 'cost', { ...planners, cost: () => choice })`, so the lowering applies, validates and
checks exactly the decided choice (same planner name, so the same physical module and hash). The term is not
inspectable before it runs, but neither was the proposer, and no code walks terms outside `chain.ts` (checked).
Its second use is Q-F's own "Later" item: a Tix lowering whose obligations depend on an earlier selected schedule.

When `lower.ts` claims its relation from its parameter (C2's file, "Later"), the query lowering becomes a plain
`bind(physicalPlanner, lower)` and (d)'s body is a constant.

**The assertion:** probe 01 prints every corpus project's certificate (relation, evidence verdict and strength per
part, steps, choices) under both costs, before and after; a test in `tests/query/corpus.test.mjs` asserts that no
`ChoiceRecord` has one alternative and that the certificate's relation and evidence strengths are the recorded
ones.

## F3: `replayChoice(record)`

In `strategy/choose.ts`: recompute every look's comparisons and the winner from a `ChoiceRecord` alone (its
alternatives' observations, `earlierLooks` when the cost replaced samples, its options or the defaults), returning
`{ chosen, comparisons }`. A record with no look (`only-one-accepted`, `none-accepted`, `pending`) replays to its
own `chosen` with no comparison. This is law L8 stated as a function. The three hand replays
(`tests/tensor/autotune.test.mjs`, `autotune-gpu.test.mjs`, IRWB-137 `scripts/03-acceptance.mjs`) call it and
assert `comparisons` equal to the record's, which is what they asserted look by look. `decide` then is imported
only by framework tests (through `strategy/index.js`), so it leaves the public barrel and `replayChoice` enters.

## F4: certificates carry choices through composition

Add the unit of `composeCertificate`, `identityCertificate(artifact, { origin?, choices? })`: no steps, no
relation, `all('chain')` as evidence, input = result = the artifact. `composeCertificate` keeps the other side's
evidence when one side has no steps, so `composeCertificate(identity, c)` equals `c` except for `choices` (the
unit law; today it rewraps a non-`all` evidence). The autotuner writes
`composeCertificate(composeCertificate(program.certificate ?? identity, identity(records)), own)`; no property
descriptors.

*Simplest alternative:* `withChoices(cert, records)`, a helper that copies descriptors (today's code moved into
the framework). It works and is smaller, but it is a second way to build a certificate beside composition; the
identity is the standard unit of `seq` and makes `program.certificate ? compose : own` one expression.

## F5: `Cost.provenance`

`Cost.provenance?: Readonly<Record<string, string>>`; `exactCost(..., { provenance })` and `sampledCost({...,
provenance })` take it; `runChoice` copies it into `ChoiceRecord.provenance` when the cost has one. A cost without
provenance leaves records as they are (so `c7-choose` is unchanged). `gpuTime` sets `device`, `workload` (the
function and its shapes), `data` (generator and hash) and `protocol` (the harness, cases per call, rounds).

*Simplest alternative:* derive provenance from `sampledCost`'s `device`/`workload`/`protocol` strings. They are
already in the session key, but as opaque strings; the record should show them as named fields, and an exact cost
has none of them.

## F6: the differential's reuse bound

The reuse map stays process-wide (so concurrent callers share it). Its bound becomes a setting,
`reserveDifferentialReuse(entries)`, default 4 as today: it raises the bound to at least `entries` and never lowers
it, so two concurrent autotunes cannot evict each other's entries by setting a smaller bound. The autotuner, before
each stage, reserves the number of alternatives proposed so far: each alternative ends at one lowering, whose CUDA
check is the only reuse-keyed check on these paths and has one baseline key per application (its input revision,
function and modes), so that count bounds the keys a rerun will look up. (Implementation note: an earlier draft of
this note said "checked steps"; the split steps' checks keep no reuse entry, so alternatives suffice.) A CPU test runs `autotuneTix` twice on the same store with `createCudaLowering`'s
injectable engine and counts engine calls: zero on the second run.

*Simplest alternative:* `setDifferentialReuse(enabled, { entries })`. It couples the bound with switching reuse on,
and a later caller with a smaller bound would evict the first caller's entries.

## F11/S2: one `median`

`src/stdlib/num/median.ts`: `median(values)`, the mean of the two middle order statistics, computed as
`low + (high - low) / 2` (the formula both copies use today, so no recorded `detail` changes). `check/compare.ts`
and `strategy/choose.ts` import it.

## F2 (last)

`decision()` wraps `conforms`: a `CheckResult` without an evidence method becomes evidence with method
`conforms` and strength `proved` (a conformance check decides the one candidate it is given). A `CheckResult`
that carries a method, or an `Evidence`, is kept as is. Then the baselines run; if they differ, F2 is reverted and
the differences are reported record by record.

## Tests (one file per item group)

- `tests/framework/c8-choose-followups.test.mjs`: F1 (needs computed through the manager, cached, missing manager
  is an error, decided step), F3 (replay of exact, sampled, multi-look and `earlierLooks` records), F4 (concatenation
  order, the unit law), F5 (provenance copied), F6 (the bound), F11 (`median`).
- `tests/query/planner.test.mjs` (D3: the manager's cache through `needs`), `tests/query/corpus.test.mjs` (W3).
- `tests/tensor/autotune.test.mjs`: `replayChoice`, and the second run re-running no check (F6).

## Later

- `lower.ts` claiming its relation from a decided `PhysicalChoice` parameter, so W3 becomes a plain `bind` (C2's file).
- `Proposer.needs` (a proposer is also an analysis of its input); no client needs it yet.
- Provenance for Q1's `query.work` cost (its sample database); not asked.
