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
