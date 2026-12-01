---
Title: 'Report: choose and bind on the chain'
Ticket: IRWB-131-A
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Lane 7B result: choose and bind on the strategy chain, the decision in strategy/choose.ts, Certificate.choices; 15 CPU tests (L1-L8, refusals, pending, certificate, drivers, store, bind, step); baselines no differences; every CPU suite passes; probe 04 replayed through the built code with the same winners.'
LastUpdated: 2026-12-01T07:40:45.613903313-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: choose and bind on the chain (lane 7B, IRWB-131-A)

## 1. What was built

| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` | `ChooseTerm`, `Alternative`, `Proposer`, `Decider`, `ChoiceRecord`, `choose`, `bind`, `StepTerm.decider`, `StepReport.decided`, `Certificate.choices` and its concatenation in `composeCertificate`; a `choose` item in `runChain` (`runChoose`, `adopt`; fused discharge factored into `discharge`); `step()` refuses an unknown relation kind; `runSync` marks its run synchronous |
| `src/framework/strategy/choose.ts` (new) | `decide(cost, candidates, options)`, `ChooseOptions`, `Decision` |
| `src/framework/strategy/index.ts` | exports `decide` and `Decision` (one line) |
| `tests/framework/c7-choose.test.mjs` (new) | 15 tests (section 4) |

The public barrel is untouched, as the brief asks. Every new name is reachable from `strategy/index.ts`; 7T and Q-F add the barrel names with their first import. The design note (`design-doc/01-design-note-choose-and-bind.md`) was committed before any code.

## 2. Choices made where the guide left one open

These are the points a reviewer comparing the two 7B cells should look at. Each names the simplest alternative.

1. **Fused mode: a `choose` is a full discharge point.** At a `choose`, the prefix's deferred obligations are discharged and, with a store, the prefix is published. The alternatives then run on a checked input, and the steps after the `choose` form a new fused segment.
   - The simplest alternative was the guide's 6.2 wording: keep the prefix's discharge deferred to the end. It would measure every alternative on an input that might later be refused. It would also need to publish the winner on top of an unpublished prefix, which `PreparedApplication.publish` cannot express.
   - The cost: with a store, a fused run publishes once per segment. A chain without a `choose` is one segment, so nothing existing changes.
   - The test L7 includes a refused prefix: no `choose` record and no measurement.
2. **Publication: the winner is re-run with the store** (the guide's "simpler of the two").
   - The re-run must give the same status and result revision, or the runner throws `badResult` ("gave another outcome when run again to publish it"). Revisions are content-addressed, so that check is exact.
   - With no store (tests, Q1's likely use) there is no re-run.
   - The alternative, committing the winner's held records, needs a way to publish an off-store chain result as the store's next revisions, which the IR layer lacks (section 6).
3. **Pending: every alternative is still run (prepared, nothing checked), and no cost is observed.** The chain continues from the first alternative with a result, reason `pending`.
   - "The first with a result" is the incumbent unless the incumbent is refused; the guide says "the incumbent's" and does not cover that case.
   - The simplest alternative was to run only the incumbent. That loses the record of which alternatives were eligible, which costs only preparations to keep.
   - `ctx.pending` counts as owed by itself, so a `choose` whose alternatives are all `unchanged` under pending does not measure either.
4. **The incumbent is the first *accepted* alternative.** `ChoiceRecord.incumbent` names it: the burden of proof passes down the order when alternative 0 is refused. With none accepted, the chain's outcome is alternative 0's (L1), and `incumbent` names alternative 0.
5. **A sampled challenger never shares the incumbent's observation key.**
   - The guide's rule compares the best-median challenger, and a copy of the incumbent gives `fails`. With `[a, a, c]` the copy can have the least median and stop the decision before a faster `c` is tested.
   - Skipping it keeps L3: `[a, a]` measures one key, makes no comparison and keeps the incumbent. A test covers `[a, a, c]` → `c`.
   - Script 02 shows no false switch in null trials with this rule.
6. **An exact cost compares every challenger with the incumbent** (`compareExact`, recorded in order). The winner is the least value among the incumbent and the challengers whose comparison holds, ties to the earlier. At margin 0 this is "least value, ties to the earlier", and an explicit margin works too.
7. **A sampled cost under `runSync` is refused when the runner reaches the `choose`, before any alternative runs.** It is not refused by walking the term, because a proposer's alternatives exist only at run time. The refusal applies under `pending` too, as the brief says it without exception.
8. **The record's `alternatives[].evidence` is the alternative's outcome evidence**: for a refusal, the evidence that refused it (point 1), with its parts. `refusal` (the reason or error message) and `refused` (phase and id) sit beside it. `result` and `relation` are present for every alternative with a result (point 2). `observation` is present for every measured alternative.
9. **The winner is adopted step by step.** Its step reports, kept results (one correspondence each), relation (composed after the prefix) and evidence parts enter the chain as if its term had been written there. So `chain.length`, the correspondence pairs and the flat evidence equal `seq`'s (L1, L5).
   - `finish` now flattens a refusal's evidence with `partsOf` (a no-op for every existing refusal, whose claim is never `chain`), so a refused winner composes flat too.
   - Nested `choices` come first, then the outer record.
10. **`bind(decider, t, options)`** is `step(t, options)` with `decider`. The value is computed by `yield* wait(decider.decide(current))` on the step's input (in fused mode, the previous step's candidate) and recorded as `decided: { by: 'id@version', value }`. A promise under `runSync` fails as any asynchronous step does.
11. **`step()` refuses a relation object whose `kind` is not `exact` or `within`**, with the message `Step <id> must declare its relation`. This is the same set `transformation()` accepts for an object. A string spelling is refused, because `StepOptions.relation` is a relation object.
12. **Comparison premises** are `cost model <id>@<version>` for both kinds. The guide's 6.4 also wants the device, the workload and the protocol; see section 6.

The decision procedure, the defaults (margin 0.02, alpha 0.05, looks [5, 10, 15]) and the Bonferroni split are the guide's T7-9 values. This lane adds no threshold of its own.

## 3. The interface agreed with IRWB-123 (diary step 2, points 1–5)

| Point | Where | Test |
|---|---|---|
| 1. refusing evidence in `alternatives[].evidence` | `runChoose`'s record | refusals |
| 2. the certificate's relation is the winner's; each alternative's relation in the record | `adopt`; the record's `relation` | certificate (a `within` winner after an exact prefix), refusals |
| 3. exact under `runSync`, no promise; sampled refused there with a clear error | `runChoose` (`sync`) | drivers; L4, L6 and others run under `runSync` |
| 4. `bind` records the decided value | `StepReport.decided` | bind |
| 5. `step()` refuses what `transformation()` refuses | `step` | step |

## 4. Tests (`tests/framework/c7-choose.test.mjs`, 15, CPU only)

| Test | What it checks |
|---|---|
| L1, unit | `choose(id, [a])` ≡ `a` for a step and a `seq`, in both modes, under a cost that throws if observed; the same for an ineligible, a rejected and a refused-after-prefix alternative (same error) |
| L2 | 1 % faster: incumbent stays, one `fails` comparison; 20 % faster: challenger wins with a `holds` comparison whose lower end is at least 1.02 and whose keys and sizes are the challenger's and the incumbent's five samples; a 4 % gap under a ±10 % spread is `unknown` at the first look, and more looks follow (n = 5, 10, (15)) |
| L3 | `[a, a]` ≡ `[a]` under a sampled and an exact cost; one key, five samples; `[a, a, c]` chooses `c` |
| L4 | an exact tie: `[a, twin]` keeps `a`, `[twin, a]` keeps `twin` |
| L5 | `seq(p, choose([a, c]))` ≡ `choose([seq(p, a), seq(p, c)])`, both modes, both cost kinds |
| L6 | exact, margin 0: `choose([x, choose([y, z])])` ≡ `choose([x, y, z])` on four price patterns (including ties); the inner record comes first when the inner wins |
| L7 | `seq(P, choose([a, b, c]), Q)` stepwise ≡ fused, with records equal as JSON, for both cost kinds; a refused prefix in fused mode stops before any alternative is measured |
| L8 | a second run on the same `memoryStore` takes no sample and gives the same record (as JSON) and outcome; `decide` over the record's observations gives the same winner, reason and comparisons |
| refusals | ineligible, rejected and undecided alternatives beside two accepted ones, both modes: dropped; recorded with status, phase, evidence (verdict and the refusing part) and refusal text; no result, no observation; with none accepted, ≡ the incumbent's own run, for three orders |
| pending | `seq(P, choose([inel, a, c]), Q)` under `pending`, both modes: undecided, owed reason, `pending`, `a` chosen, nothing observed, ≡ `seq(P, a, Q)`; an exact cost under pending is not observed either, under `runSync` |
| certificate | a `within` winner after an exact prefix ≡ the winner written in the chain; record relations; cost record; no `faster:` claim in the meaning evidence; a `Proposer` (alternatives depend on the input) recorded as `id@version`; `choices` absent with no `choose` (also after `composeCertificate`); `composeCertificate` concatenates and equals `seq` of the two `choose`s |
| drivers | exact under `runSync`; sampled under `runSync` throws the message, with zero alternatives prepared; the same term runs under `run`; duplicate names and zero alternatives refused |
| store | both modes with an `IRStore`: the head is the result, the winner's revision is published, the losers' are not; a winner whose re-run differs throws |
| bind | the decider sees the step's input (after `P`, both modes); the value reaches `params` and `decided`; an ineligible value gives `ineligible` with the step's reason and the report still records it; an async decider throws under `runSync` and runs under `run`; `bind` inside an alternative |
| step | `{kind: 'bag'}`, `'exact'`, `{}` and `null` refused; `within`, exact and the default accepted; `bind` with a bad relation refused; an `attemptStep` before a `choose` composes |

No existing test was changed.

## 5. Acceptance and numbers

- **Baselines:** `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints `no differences`. It was run after the change and again on the last commit.
- **Suites** (pass/total; the skips predate this lane):

  | Suite | Pass | Tests | Skipped |
  |---|---|---|---|
  | framework | 326 | 326 | 0 |
  | typed | 274 | 276 | 2 |
  | workbench | 35 | 36 | 1 |
  | stdlib | 98 | 98 | 0 |
  | labs | 73 | 73 | 0 |
  | query | 52 | 52 | 0 |
  | tensor (without `*-gpu`) | 117 | 117 | 0 |

  No failures.
- `npm run check` is clean; `node tools/build-site.mjs` builds; Prettier is clean on the changed source files.
- `npm run format:check` warns on three files this lane did not touch (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`). They were already unformatted at the base commit `c8bcaaf`, and this lane changed no file there.
- **Sizes:**
  - framework declarations 383 → 393;
  - public barrel 192 → 192;
  - `src/query` 2,424 → 2,424 lines;
  - `strategy/chain.ts` 566 → 832, `strategy/choose.ts` 0 → 102, `strategy/index.ts` 9 → 10.
- **Script 02** (the measured experiment) reruns the guide's probe 04 through the built code:
  - on probe 03's real GPU samples, `run(choose(...))` picks the same winner, at the same look, with the same verdict as probe 04 on all four programs: layernorm and attention switch at five samples, mlp keeps the default (`fails`), softmax keeps it (`unknown` after fifteen);
  - in simulation (500 trials per row), no null row switched, and the power at 5 % was 0.982–1.0;
  - interval endpoints differ from the probe's in the fourth digit (7A's own rank computation); no verdict changes.

## 6. Framework machinery to report

- **A `median` in `choose.ts`** (three lines) duplicates `check/compare.ts`'s unexported `median`. Proposal: export it from `compare.ts` (7A's file, out of this lane's scope) and import it.
- **No way to publish an off-store result.** The IR layer cannot publish a chain result computed without a store as that store's next revisions (what "commit the winner's held records" would need). So the winner is re-run with the store. Proposal: a `Publication`-style handle on a whole nested chain run that can be committed into a store later. Its second use is any speculative run whose result is kept, such as an `attempt` of a sequence.
- **Proposed change to `measure/`:** `Cost` should expose its premises, for example `premises: readonly string[]`, which `sampledCost` builds from `device`, `workload` and `protocol`. Comparisons could then carry them, as guide 6.4 asks ("the claim holds given them"). Today the comparisons carry only `cost model <id>@<version>`, and the device and workload are reachable only through the observation keys.
- **A sampler that never waits:** 7M's `sampledCost.sample` returns `Steps`, so it can be synchronous, but the brief makes a sampled cost async only. `choose` enforces the rule by `cost.kind`, not by what the sampler does.

## 7. Left out, and Later

- `attemptStep` of a `choose`: `attemptStep` takes a step, and I1 asks only for nesting in `seq`.
- A losing alternative's nested `choices`: the record keeps its result revision, relation and evidence.
- `chooseParams` sugar (guide 6.6): it has no client.
- Later: the barrel names (`choose`, `bind`, `ChooseTerm`, `ChoiceRecord`, `Term`, `decide`), added by 7T and Q-F with their first import.
- Later: comparison premises with the device, workload and protocol, after the `measure/` change above.
- Later: publishing a held nested run instead of re-running the winner, after the IR-layer change above.

## 8. What may be wrong in the brief

- "Under `pending` the incumbent's pending outcome": when the incumbent is ineligible under pending, there is no pending outcome of its own. This lane continues from the first alternative with a result (section 2, item 3).
- "A sampled cost is async only" applies also under `pending`, where nothing is measured. A synchronous pending run of a term with a measured `choose` (a printer, like `cudaSource` for the baselines) is therefore refused. If 7T wants one, the rule should exempt `pending`.
