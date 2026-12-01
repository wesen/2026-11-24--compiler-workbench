---
Title: Diary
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
Summary: ""
LastUpdated: 2026-12-01T07:18:36.157749982-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

Lane 7B of round 7 (T7): `choose` and `bind` on the strategy chain, with the choice recorded in `Certificate.choices`, in `src/framework/strategy/chain.ts` and a new `src/framework/strategy/choose.ts`, tested in `tests/framework/c7-choose.test.mjs`.

## Step 1: read the brief, the guide and wave 1; numbers before; probe 01

I read the brief, the T7 guide (sections 1–3, 6, 7 and 8), the coordinator's diary (steps 2 and 3), the IRWB-123 guide's section 3.6 (requirements I1–I10) and finding 2, and the wave 1 code this lane uses: `check/compare.ts`, `measure/`, `relation.ts`, `passes/transformation.ts` (`prepareApplication`, `transformation()`), `check/application.ts` (`Publication`) and `strategy/chain.ts`. I created the ticket and wrote probe 01 before relying on 7A and 7M.

### Prompt Context

The task, quoted once (brief `IRWB-039/various/prompts/r7-7b/claude/IRWB-131-A.md`, "Your task"):

> lane 7B, `choose` and `bind` on the chain (T7 guide sections 6.2, 6.3, 6.6, 6.11, 7.6; decisions T7-1, T7-2, T7-5). Build `ChooseTerm`, `choose`, `Alternative`, `Proposer`, `ChooseOptions`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation in `src/framework/strategy/chain.ts`, with the decision in a new `src/framework/strategy/choose.ts` that uses 7A's comparisons and 7M's costs (an exact cost: least value, ties to the earlier alternative, margin 0, `proved` with the cost model as premise; a sampled cost: the incumbent stays unless a comparison `holds`, looks 5/10/15, alpha 0.05, margin 2 %). `flatten` must stop at a `choose`. Alternatives run as nested chains without a store and the winner is published once; a `choose` is a discharge point in fused mode; under `pending` the incumbent's pending outcome with reason `pending`. [...] 1. each refused alternative's record carries its refusing evidence [...] 2. the certificate's relation is the chosen alternative's (law L1), and each alternative's relation is in the record; 3. `choose` runs under `runSync` when its cost is exact [...] a sampled cost is async only, and `runSync` given one throws a clear error; 4. `bind` records the decided value in the step's report; 5. `step()` refuses a relation `transformation()` would refuse.

### What I did
- `git log --oneline -1` gives `c8bcaaf`; `src/framework/check/compare.ts` and `src/framework/measure/` exist.
- `npm run build`, then `node --test tests/framework/c0-laws.test.mjs`. Before: **framework declarations 383, public barrel 192**; `src/query` 2,424 lines (`find src/query -name '*.ts' | xargs wc -l`); `strategy/chain.ts` 566 lines; `strategy/index.ts` 9 lines.
- `docmgr ticket create --ticket IRWB-131-A ...`, a diary and a design note.
- Probe `scripts/01-probe-costs.mjs` (output beside it):
  - `exactCost.observe` under `driveSync` answers without a promise;
  - `sampledCost` measures `[a, a, c]` as two keys, five rounds of one call each;
  - a second `observe` on the same store takes 0 samples;
  - `compareSampled` at confidence 1 − 0.05/3: a 1 % shift with margin 2 % `fails` (interval [1.001, 1.015]), a 20 % shift `holds` ([1.240, 1.260]), and the same key `fails` with [1, 1].

### Why
Points 3 and L8 rest on 7M's costs behaving exactly so. The scripted samples for L2 need shapes that decide at the first look.

### What worked
All four probe items behaved as the guide describes.

### What didn't work
Nothing failed.

### What I learned
- `sampledCost` calls `sample(candidates, 1)` once per round, with the candidates in a seeded shuffled order; a scripted sampler must key on the artifact, not on the position.
- Revisions are content-addressed (`ir/adapters.ts:140`, `revisionOf(kind, schemaVersion, snapshot)`), so an alternative re-run with a store gets the same revision as without one.
- `Session` has a `rounds` field that the guide's 6.5 does not list.

### What was tricky
- The guide's fused-mode wording ("the steps before it keep their deferred discharge") and the brief's ("a `choose` is a discharge point") pull different ways. See step 2.

### What warrants a second pair of eyes
Nothing yet.

### Code review instructions
`node ttmp/2026/12/01/IRWB-131-A--*/scripts/01-probe-costs.mjs` after `npm run build`.

## Step 2: the design note

I wrote `design-doc/01-design-note-choose-and-bind.md` before changing code. The choices the guide left open:

- **fused mode:** the whole prefix is discharged (and, with a store, published) when a `choose` is reached;
- **pending:** every alternative is still run (prepared only), and no cost is observed;
- **sampled challengers:** a challenger with the incumbent's observation key is skipped;
- **the record:** it names the effective incumbent (the first accepted alternative);
- **publication:** with a store, the winner is re-run and must give the same revision;
- **drivers:** a sampled cost under `runSync` is refused at run time, through a private flag.

### What I did
Wrote the note: supported domain, surface, the run of a `choose` in six steps, the decision, modes, pending, drivers, `bind`, `step`, the certificate, the test table and what is left out.

### Why
The brief asks for the note first, committed before code.

### What worked
Every point of the brief and the five reconciled points map onto one place in `runChain`. The winner is adopted step by step, so the certificate's `chain`, `steps`, `relation` and `evidence` come out as `seq`'s would.

### What didn't work
Nothing at this stage.

### What I learned
`finish(failure)` already puts a refusing outcome's evidence last. If it flattens that evidence with `partsOf` (a no-op today, because no step's claim is `chain`), a refused winner composes flat, as `seq` does.

### What was tricky
- **Fused mode.** Keeping the prefix's discharge deferred (the guide's wording) would measure alternatives on an unchecked input. It would also need a publication of the winner on top of an unpublished prefix, which `PreparedApplication.publish` cannot express. Segmenting costs one publication per segment with a store.
- **Pending.** Running the other alternatives costs preparations, but the record then shows which ones were eligible.

### What warrants a second pair of eyes
- The fused-mode decision (design note 3.2).
- Skipping challengers that share the incumbent's key (3.1).

### Code review instructions
Read the design note's sections 3 and 3.1–3.4 against the guide's 6.2–6.4.

## Step 3: the code (`choose.ts`, the runner's `choose` item, `bind`, `step`'s relation check)

I wrote `strategy/choose.ts` (`decide`, `ChooseOptions`, `Decision`) and extended `strategy/chain.ts`:
- the types and constructors;
- a `choose` item in `runChain`, with `discharge`, `adopt` and `runChoose` as local generators;
- `bind` through `StepTerm.decider`;
- `step()` refusing a relation kind it does not know;
- `Certificate.choices` and its concatenation in `composeCertificate`.

`runSync` now calls `runChain` with a private `sync` flag. `strategy/index.ts` exports `decide` and `Decision`.

### What I did
- **Fused mode:** the deferred-discharge loop at the end of `runChain` became `discharge()`, which the `choose` item calls first. Then `lastPrepared.publish(held)` runs, `held` is reset, and the next segment starts at the winner (`segment`, `generation`).
- **Running and adopting:** `runChoose` runs every alternative through `runChain` with no store and the outer origin, classifies the outcomes, calls `decide` when two or more are accepted, builds the record and, with a store, re-runs the winner. `adopt` appends the winner's reports, kept results, relation and evidence parts.
- **`finish`:** it flattens a failure's evidence with `partsOf`, so a refused winner's evidence is flat as in `seq`. This changes nothing today: no step's claim is `chain`.
- **Checks:** `npm run build`, `npm run check`, then `node --test tests/framework/*.test.mjs`: 311/311 before the new file.

### Why
Each part does one job of design note section 3. The existing path (no `choose`) goes through the same statements in the same order. The end-of-run discharge loop moved into `discharge()` without a change. The one new branch, `else if (owes === undefined) held.commit()`, is reachable only when a fused run kept steps with no `lastPrepared`, which needs a `choose`.

### What worked
`tsc` was clean on the first build, and the framework suite stayed at 311/311.

### What didn't work
- The first test run failed L6:

  ```
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
      actual: [ 'o', 'i' ],
      expected: [ 'o' ],
  ```

  `runChoose` pushed its own record before `adopt` pushed the winner's nested records, so the order was outer, inner. I fixed it by returning the record from `runChoose` and pushing it after `adopt`; the guide's order, inner first, now holds.
- My first version of the pending rule (`owed` only when some alternative was undecided with a result) would have measured under `pending` when every alternative was `unchanged`. `ctx.pending` now counts as owed by itself.

### What I learned
- `exactCost.observe` waits on a plain number, so an exact `choose` under `runSync` yields no promise. Point 3 needed only the refusal of a sampled cost.
- The spanning check's fallback relation was `items[0].relation`, the first *item's* claim. My first version used the first kept step's claim, a silent change in an edge case. I restored the old expression and use the winner's relation only when the first item is a `choose` (commit `a0b9b97`).

### What was tricky
- Keeping the certificate exactly `seq`'s. The winner is adopted step by step, so `chain` has one correspondence per step, and L1 compares `chain.length` and the correspondence pairs. Adopting the winner's composed result as one kept entry would have given a chain of length one.
- Pushing the refused winner's parts would have counted its evidence twice: `finish(failure)` already puts the failure's evidence last. So `adopt` pushes parts only for a winner with a result.

### What warrants a second pair of eyes
- `runChain`'s `finally` closes every deferred phase with `published`. Phases of an earlier fused segment were already published, and `close` returns early for them (`passes/transformation.ts`: `if (published || publishedWithChain) return`). Worth confirming that this holds for every phase kind.
- A winner re-run with a store must give the same revision; otherwise the runner throws `badResult`.

### Code review instructions
- `git show f0ed7bc -- src/framework/strategy/chain.ts`.
- Read `runChoose`, `adopt` and the `choose` branch of the loop against design note section 3.

## Step 4: the tests (`tests/framework/c7-choose.test.mjs`)

Fifteen tests on the labs expression IR.
- **The toys:**
  - `tag(name, value)` adds a constant node `t_<name>`, whose sum over a program is the toy's price;
  - `exact()` is an `exactCost` on the price;
  - `timed()` is a `sampledCost` whose sample `i` of a key is `price · (1 + JITTER[i])`; it counts its calls;
  - `untouchable(kind)` is a cost that throws if observed.
- **`equivalent(x, y)`** is the guide's `≡`: status, result revision, certificate result, relation, evidence (core and flat parts), step ids and statuses, `chain` length, correspondence pairs, `refused`.

### What I did
Wrote the tests in the table of the report (section 4) and ran them: 15/15. The framework suite gives 326/326.

### Why
Each law and each brief item is one test, as the brief asks.

### What worked
Every test passed after the ordering fix of step 3.

### What didn't work
My first undecided-look case in L2 scaled the incumbent by a counter (a hack). I replaced it with a second jitter pattern, `WIDE`, of ±10 %: a 4 % gap is `unknown` at five samples, and the test asserts at least two looks, with the comparisons at n = 5, 10, (15).

### What I learned
- `sampledCost` calls the sampler once per round with one sample per candidate. `[a, a]` therefore costs five calls of one sample, which L3 asserts exactly (`{ sample: 5, samples: 5 }`).
- `ChoiceRecord`s compare equal through JSON across modes (L7) and across a replay from the store (L8). So nothing in the record depends on time or on a mode.

### What was tricky
L1 for refusals: `run(step(t))` returns the step's own outcome, while `run(choose([step(t)]))` goes through `finish`. They agree on status, error, `refused` and the certificate (the guide's `≡`), but not on the outcome's top-level `evidence`, which is `all('chain', e)` against `e`. The law is stated on the certificate, so the test compares the certificate.

### What warrants a second pair of eyes
- The `[a, a, c]` case in L3 (a copy of the incumbent does not hide a faster challenger) depends on the key-skipping choice of design note 3.1.

### Code review instructions
`npm run build && node --test tests/framework/c7-choose.test.mjs`.

## Step 5: the acceptance runs and script 02 (probe 04 through what this lane built)

### What I did
- **Baselines:** `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints `no differences` (run after commit `f0ed7bc`, and again at the end).
- **Suites:** typed 274 pass (276 tests, 2 skipped), workbench 35 (36, 1 skipped), stdlib 98, labs 73, query 52, tensor 117 without the GPU files, framework 326. No failures.
- **Build:** `node tools/build-site.mjs` builds. `npm run check` is clean, and Prettier is clean on the changed files.
- **Numbers:**
  - framework declarations 383 → **393** (+10: `Alternative`, `Proposer`, `ChooseTerm`, `Decider`, `ChoiceRecord`, `choose` and `bind` in `chain.ts`; `ChooseOptions`, `Decision` and `decide` in `choose.ts`);
  - public barrel 192 → **192**;
  - `src/query` 2,424 → 2,424;
  - `chain.ts` 566 → 832, `choose.ts` 0 → 102, `strategy/index.ts` 9 → 10.
- **Script 02** (`scripts/02-replay-probe-04.mjs`) reruns the guide's probe 04 through this lane's code:
  1. probe 03's real GPU samples of four programs, each candidate a toy alternative of one `choose` run by `run` with a sampled cost serving the recorded samples in order;
  2. probe 04's null and 5 % trials (500 per row) through `decide`.

### Why
- The brief asks for the numbers and the baselines.
- Script 02 checks that the decision as built (7A's statistics, the key-skipping challenger, the chain around it) is the rule the guide simulated. The standing instructions ask for one measured result, negative or not.

### What worked
- **Replay:** on all four programs the winner, the look and the verdict equal probe 04's:
  - layernorm and attention switch at the first look (`holds`);
  - mlp keeps the default (`fails` at five samples);
  - softmax keeps it (`unknown` after fifteen).
- **Simulation:** no false switch in any null row (k = 1 and k = 8, three programs). The power at 5 % is 0.982–1.0, against probe 04's 0.987–1.0.

### What didn't work
The interval endpoints differ from probe 04's in the fourth digit (attention lower end 1.1229 against 1.1234, mlp 0.9887 against 0.9911). 7A computes Moses' rank at the per-look confidence through its own exact distribution and orders the endpoints by ratio. No verdict changed.

### What I learned
The per-look Bonferroni split and the 2 % margin are enough. Even with eight challengers and the best of them picked by median, no null trial switched, so skipping the incumbent's key cost nothing.

### What was tricky
The replay's sampled cost shuffles the candidates per round, so the scripted sampler must serve each candidate's next recorded sample by key, not by position.

### What warrants a second pair of eyes
The simulation uses 500 trials per row, not probe 04's 2,000, so a false-switch rate under about 0.6 % (3/500) would not show.

### Code review instructions
`node ttmp/2026/12/01/IRWB-131-A--*/scripts/02-replay-probe-04.mjs ttmp/2026/12/01/IRWB-122--*/scripts` after `npm run build`.
