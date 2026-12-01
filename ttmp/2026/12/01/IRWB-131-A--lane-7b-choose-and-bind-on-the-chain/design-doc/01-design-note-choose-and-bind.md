---
Title: 'Design note: choose and bind'
Ticket: IRWB-131-A
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: ChooseTerm, choose, bind, ChoiceRecord, Certificate.choices, the runner's choose item
    - Path: repo://src/framework/strategy/choose.ts
      Note: decide, the decision from observations
    - Path: repo://tests/framework/c7-choose.test.mjs
      Note: laws L1-L8, refusals, pending, certificate, bind, step relation validation
ExternalSources: []
Summary: 'Lane 7B (T7 guide 6.2, 6.3, 6.6, 6.11, 7.6): choose and bind on the strategy chain, written before the code. Choices the guide left open are listed with the simplest alternative and why it was or was not taken.'
LastUpdated: 2026-12-01T07:40:00-05:00
WhatFor: 'Reviewing lane 7B against the T7 guide and the five points agreed with IRWB-123.'
WhenToUse: 'Before reading the lane 7B diff; when comparing the two 7B cells.'
---

# Design note: choose and bind (lane 7B)

This note fixes what lane 7B builds, before any code changes. It follows the T7 guide (IRWB-122 design doc 01) sections 6.2, 6.3, 6.6 and 6.11 and decisions T7-1 (refused alternatives dropped and recorded), T7-2 (the speed claim in `Certificate.choices`) and T7-5 (`bind` as a decided parameter), and the five points of the coordinator's diary step 2. Only what differs from the guide, or what the guide left open, is argued here.

## 1. Supported domain

- A `choose` has one or more alternatives with distinct names. Each alternative is any chain term. Its cost is a 7M `Cost` (`kind` `exact` or `sampled`).
- An exact cost's `value` is deterministic. A sampled cost's observations come from one session, as 7M's `sampledCost` gives them.
- A `Decider` is deterministic in its input artifact. Its value is the parameter its transformation accepts.
- Other inputs are not specified: zero alternatives, duplicate names, a nondeterministic cost or decider. Zero alternatives and duplicate names are refused with an ordinary error, because the record names the winner by name. The other two are not checked, with one exception in 3.4.

## 2. The surface (in `strategy/chain.ts`, the decision in `strategy/choose.ts`)

```ts
interface Alternative { readonly name: string; readonly term: Term }
interface Proposer { readonly id: string; readonly version: string; alternatives(current: Artifact): readonly Alternative[] }
interface ChooseOptions { readonly margin?: number; readonly alpha?: number; readonly looks?: readonly number[] }
interface ChooseTerm { kind: 'choose'; id; alternatives: readonly Alternative[] | Proposer; cost: Cost<any>; options: ChooseOptions }
type Term = StepTerm | SeqTerm | AttemptTerm | ChooseTerm;
function choose(id, alternatives, cost, options?): ChooseTerm;

interface Decider<S, P> { readonly id: string; readonly version: string; decide(input: Artifact<S>): P | Promise<P> }
function bind(decider, t, options?: Omit<StepOptions, 'params'>): StepTerm;   // StepTerm.decider
StepReport.decided?: { by: 'id@version'; value: P }

interface ChoiceRecord {
  id; cost: { id; version; unit; kind }; proposer?: 'id@version';
  incumbent: string; chosen: string;
  reason: 'faster' | 'incumbent-not-beaten' | 'only-one-accepted' | 'none-accepted' | 'pending';
  alternatives: { name; status; result?: RevisionRef; relation?: Relation; evidence: Evidence;
                  refusal?: string; refused?: Outcome['refused']; observation?: Observation }[];
  comparisons: Evidence[]; looks: number;
}
Certificate.choices?: readonly ChoiceRecord[]       // absent when no choose ran

// choose.ts
function decide(cost, candidates: readonly Artifact[], options?): Steps<Decision>;   // candidates[0] is the incumbent
interface Decision { winner: number; reason: 'faster' | 'incumbent-not-beaten'; comparisons; looks; observations }
```

`decide` is exported so that a record can be replayed: it is `decide` over a cost that serves the record's observations (L8, and the 7T acceptance item 5). It is not added to the public barrel, as the brief says: 7T and Q-F add the names they import.

## 3. Running a `choose` (`runChain`, a new item kind; `flatten` stops at it)

1. **Alternatives.** The runner takes the static list, or `proposer.alternatives(current)`. It runs each alternative as a nested chain on `current`, under the same mode, manager, inputs, `pending` and `owed`. The nested run gets the outer `origin`, so `within` stays anchored at the chain's origin. It gets no store, and its `onStep` only collects timings.
2. **Classification.** `accepted` and `unchanged` count as accepted. `ineligible`, `rejected` and `undecided` without a result are refusals (T7-1 (a)). An `undecided` outcome with a result is *owed*: its checks were left owed under `pending` or `owed`.
3. **Decision** (first rule that applies):
   - some alternative is owed: no measurement; the winner is the first alternative, in order, that is accepted or owed (the incumbent unless it was refused); reason `pending`;
   - none accepted: the incumbent's (alternative 0's) outcome becomes the chain's refusal; reason `none-accepted`;
   - one accepted: that one, with no measurement; reason `only-one-accepted`;
   - otherwise `decide(cost, accepted results, options)`. The first *accepted* alternative is the incumbent, so `ChoiceRecord.incumbent` names it.
4. **Publication.** Without a store there is nothing to publish. With a store, the winner is re-run with the store (the guide's "simpler of the two", 6.2). Its outcome replaces the first run's in the chain. The re-run must give the same status and result revision; otherwise the runner throws (a fault: a nondeterministic alternative). Revisions are content-addressed (`ir/adapters.ts:140`), so a run with a store and one without give the same revision.
5. **Adoption.** The winner's step reports are appended to the chain's reports. Its changed steps join `kept`, so the certificate's `chain` has one correspondence per step, as in `seq`. Its relation is composed after the prefix's. Its evidence parts join the chain's parts, through `partsOf`, as `composeCertificate` does. A refused winner (none accepted) ends the chain with its outcome. Its kept prefix and its evidence are flattened, so `choose([seq(p, a)])` refusing equals `seq(p, a)` refusing. `choices` gets the winner's own `choices` first, then this record.
6. **The record.** One entry per alternative, in order:
   - status;
   - the evidence of its outcome (for a refusal, the evidence that refused: point 1);
   - `refusal` (the reason or error message) and `refused` (phase, id) for a refusal;
   - `result` and `relation` when it has a result (point 2);
   - `observation` when it was measured.

   The record also holds every comparison in order, and `looks` (0 when nothing was measured).

### 3.1 The decision (`choose.ts`)

- **Exact cost:** one look; `observe(candidates, 1)`; `compareExact(challenger, incumbent, { margin (default 0), premises: ['cost model <id>@<version>'] })` for every challenger, in order. The winner is the least value among the incumbent and the challengers whose comparison `holds`, ties to the earlier. At margin 0 this is "least value, ties to the earlier alternative" (I2).
- **Sampled cost:** `confidence = 1 - alpha / looks.length` (Bonferroni over the looks). The defaults are margin 0.02, alpha 0.05 and looks [5, 10, 15]; they are the guide's T7-9 values, justified by its probes 01, 02 and 04, and this lane adds no threshold of its own. At each look `n`:
  1. take `observe(candidates, n)`, and use each alternative's first `n` values;
  2. the challenger is the alternative with the least median among those whose observation key differs from the incumbent's (ties to the earlier);
  3. compute `compareSampled(challenger, incumbent, { margin, confidence, premises })`;
  4. `holds` makes the challenger the winner (`faster`); `fails` keeps the incumbent (`incumbent-not-beaten`); `unknown` goes to the next look. After the last look the incumbent stays.
- Using only the first `n` values of each observation makes the decision a function of the observations, whatever a store already held. That is what makes replay exact (L8).

**Open choice: challengers with the incumbent's key are skipped**, where the guide compares them and gets `fails` (L3). The simplest alternative is the guide's rule. It fails on `[a, a, b]`: the copy of `a` can have the least median among the challengers, and comparing it with `a` gives `fails`, so a faster `b` is never tested. With the copy skipped, `[a, a]` has no challenger left: the incumbent stays after one observation and no comparison is recorded. L3 still holds.

### 3.2 Modes: a `choose` is a discharge point in fused mode

When a fused run reaches a `choose`, the steps before it are discharged first. With a store, the result is also published, as the end of a fused run does (`lastPrepared.publish(held)`). The alternatives then run on a checked input, and the steps after the `choose` form a new fused segment that starts at the winner's result.

- **The simplest alternative** is the guide's wording in 6.2: keep the prefix's discharge deferred to the end and run the alternatives on the undischarged candidate. It falls short in two ways. A refused prefix would be found only after every alternative had been measured: a GPU measurement of a candidate whose input was never checked. And the one publication at the end would have to publish the winner's result on top of an unpublished prefix, which `PreparedApplication.publish` cannot express.
- **The cost:** with a store, a fused run publishes once per segment, not once in all. Without a `choose` there is one segment, so today's path is unchanged.
- **Law L7:** both modes run the same alternatives on the same artifact and give the same observations. So they choose the same alternative and give the same artifact.

### 3.3 Pending

Under `pending` (and under `owed` for external steps) every alternative is still run, so the record shows which were eligible. No cost is observed. The chain continues from the first accepted-or-owed alternative with reason `pending`, as an owed step does today. This keeps `cudaSource` deterministic, because a pending lowering measures nothing.

### 3.4 Drivers (point 3)

A `choose` with an exact cost runs under `runSync`: `exactCost.observe` waits on a plain number (probe 01, item 1), so no promise is yielded. A sampled cost is async only. `runSync` passes a private flag to the runner. When the runner reaches a `choose` whose cost is sampled under that flag, it throws `choose <id>: cost <cost>@<v> is sampled; a measured choice runs only under the asynchronous driver (run)` before running any alternative. The check happens at run time rather than by walking the term, because a proposer's alternatives exist only at run time.

## 4. `bind` (point 4) and `step` (point 5)

- **`bind(decider, t, options)`** is `step(t, options)` with `decider`. When the runner reaches it, the parameter is `yield* wait(decider.decide(current))`, in place of `step.params ?? ctx.params`. The step's report gains `decided: { by: 'id@version', value }`.
  - The decider is untrusted: the transformation's `eligible` and its obligations check what it proposes (`decision()`, `passes/decision.ts`).
  - A decider that answers a promise under `runSync` fails as any asynchronous step does.
  - The options were (a) a continuation, (b) a named environment and (c) a decided parameter; T7-5 chose (c).
- **`step(t, { relation })`** refuses a relation whose `kind` is not `exact` or `within`, with the error `transformation()` gives (`Step <id> must declare its relation`). This is exactly the set `transformation()` accepts (`passes/transformation.ts:207-209`) for a relation object. `step` takes no string spellings.

## 5. The certificate (T7-2 (ii))

- `choices` is present only when a `choose` ran. `composeCertificate` concatenates the two lists and omits the field when both are empty. No existing certificate changes.
- The certificate's `relation`, `evidence`, `steps` and `chain` are those of the winner, composed after the prefix, as if the winner had been written in the chain (L1). The speed claim never enters `evidence`.

## 6. Tests (`tests/framework/c7-choose.test.mjs`, CPU only)

The toy transformations are on the labs expression IR, as in `c2-chain`. Costs are scripted with `exactCost` and `sampledCost`, the latter fed by a fixed jitter pattern (probe 01, item 3, fixes the shapes: 1 % fails and 20 % holds at the first look).

| Test | What it checks |
|---|---|
| L1, unit | an accepted and a refused single alternative ≡ the alternative; no observation |
| L2 | a sampled challenger 1 % faster leaves the incumbent; 20 % faster wins, with a `holds` comparison |
| L3 | `[a, a]` ≡ `[a]`; measured once |
| L4 | swapping the order changes the winner (an exact tie) |
| L5 | a deterministic prefix factors out |
| L6 | exact cost, margin 0: nested ≡ flat |
| L7 | stepwise ≡ fused, with a prefix and a suffix around the `choose` |
| L8 | a second run on the same store takes no sample and gives the same record; `decide` over the record's observations gives the same choice |
| refusals | `ineligible`, `rejected` and `undecided` alternatives are dropped and recorded with their evidence; with none accepted, the incumbent's outcome |
| pending | the incumbent's owed outcome, reason `pending`, no observation |
| certificate | relation and evidence are the winner's after the prefix; `choices` is absent without a `choose`; `composeCertificate` concatenates |
| drivers | an exact `choose` under `runSync`; a sampled one under `runSync` throws the error above |
| store | with a store, only the winner is published |
| bind | the decided value reaches the step and the report; an ineligible plan is the step's `ineligible` |
| step | `step(t, { relation: { kind: 'bag' } })` throws |

## 7. Left out

- `attemptStep` of a `choose` (I1 asks only for nesting in `seq`): `attemptStep` takes a step.
- A losing alternative's own nested `choices`: the record keeps its result revision and evidence only.
- The comparisons' premises name only the cost (`cost <id>@<version>`). The guide's 6.4 also wants the device, the workload and the protocol, but the 7M `Cost` does not expose them; that is a proposed change to `measure/` for the report.
- `chooseParams` sugar (guide 6.6): no client yet.
