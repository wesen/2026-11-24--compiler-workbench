---
Title: 'Report: tolerance calibration with mutants and a running error bound'
Ticket: IRWB-073-A
Status: active
Topics:
    - tensor
    - verification
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T10:26:44.583495348-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: tolerance calibration with mutants and a running error bound (IRWB-073-A, R-C)

## 1. The question

Which bug classes hide inside the tolerance of Tix's meaning gate (`|c − r| ≤ 2e-6 + 2e-5·|r|`, BACKLOG F15), how does the miss rate depend on the tolerance and on the number of cases, and does a bound derived from the computation catch more without rejecting a pass the gate accepts today?

## 2. Answer in brief

- **Gross bugs do not hide in any tolerance.** Every non-equivalent mutant of the classes the brief names (dropped or duplicated term, off-by-one index or extent, wrong operator, sign error, swapped accumulator, transposed read, and seven wrong split-sum rewrites) is killed by every rule on today's case set, with margins above 10⁴: the fixed bound could be ten thousand times looser and still catch them.
- **Small relative errors hide in the fixed bound.** A read scaled by `1 + k·2⁻²³` (a wrong scale factor) or a literal off by `k` ulps survives the fixed bound in 100% of mutants at k = 1 and 8, 64% at k = 64, 9% at k = 512 (today's cases). These are the bug classes the tolerance hides, and only these.
- **A running error bound (F15) halves the miss rate** (22.0% → 10.9% of all non-equivalent mutants today, 19.8% → 10.2% on the large set), entirely in those classes: scaled reads at 8 ulps 100% → 33%, at 64 ulps 64% → 9%, at 512 ulps 9% → 0%. What it still misses is mostly a 1-ulp scale (88%), indistinguishable from one f32 rounding, and reads whose error is attenuated downstream (layernorm's variance under the square root).
- **It rejects nothing correct.** It accepts every pass the gate accepts on the corpus (same revisions), and every one of 823 correct split-sums on random programs, where the fixed bound rejects 73 (7 with a disagreeing case on ill-conditioned inputs, 66 with no comparable case because every reference is NaN). It held on 78,538 random-program cases and every corpus case: no f32 result, origin or candidate, outside its bound.
- **Cases matter less than the rule.** With k cases drawn from the large set the overall miss rate falls from 61–68% (k = 1) to its floor by k ≈ 32 (fixed 22.2%, running 10.7%); today's 23–30 cases sit at the floor. More cases (16 draws, 441–490 per program) lower the fixed rule's miss rate by only 2 points; the rule, not the case count, decides what hides.
- **Cost:** the running rule costs the same as today's (median ratio 0.92–1.10 over the five programs, within the spread); the origin check adds 30–80% (an extra f32 evaluation per case) and changes nothing once the bound is sound.

**Recommendation:** make `{ rule: 'running' }` the tolerance gate's default (without the origin check). Switching the default changes no baseline (§6). It is a coordinator decision; this step keeps the default and adds the rule as an option.

## 3. What was built

- `src/tensor/evaluate.ts`: `referenceWithBound(fn, inputs, sampling)`, the f64 reference with a per-element bound `E ≥ |f32 − f64|` computed beside it (one interpreter: `evaluate` and it share `run(…, track)`).
- `src/tensor/contract.ts`: `ToleranceOptions { rule: 'fixed' | 'running', originCheck, draws, tiny }` on `meaningGate`; `judge` (the one comparison, returning verdict and margin); `gateCases` (the gate's own cases, exported for measurement). Identical non-finite values agree under every non-default rule; inconclusive cases use the framework's existing `inconclusive` hook. With no options the gate is today's, character for character.
- `src/tensor/passes.ts`: `tixMeaning` reads `inputs.tolerance`.
- `tests/tensor/mutants.mjs` (the generator) and `tests/tensor/tolerance.test.mjs` (7 tests).
- Scripts in the ticket: `01-gate-probe`, `02-bound-soundness`, `03-mutant-margins`, `04-mutant-tables`, `05-gate-cost`, `06-random-programs`.

The derivation of the bound is the design note §4. Its key step: each reduction uses Higham's order-free a-priori bound `γ(n−1)·Σ|x|`, which holds for every association order (a split sum's terms pass at most `(k−1)+(m−1) ≤ n−1` roundings), not his running bound over the origin's partial sums, which is specific to one order and would reject legal split-sums; every other operation propagates a first-order running bound. Constants: `ū = 2⁻²⁴(1 + 2⁻²⁶)`, `SLACK = 1 + 2⁻²⁷`, `η = 2⁻¹⁵⁰`, cut-offs `e ≤ |·|/2`; there is no fitted constant.

## 4. Method

- **Mutants** (`tests/tensor/mutants.mjs`) of the six corpus programs, as candidates for the tolerance gate against the origin: program mutants (one change at one site of the inlined program, then the correct split-sum), pass mutants (split-sum rewritten wrongly at every site), legal mutants (the split itself, commuted operands, reversed axes of conv2d's three-axis sum, reassociated `+`/`×` chains). Equivalence: f64 results within `2⁻⁴⁰(1 + |r|)` of the origin's on every large-set case.
- **Margins:** for each mutant, rule and case, `judge`'s margin (difference over allowed difference, largest over the case's elements). A rule scaled by s accepts iff every margin ≤ s, so one evaluation gives every scale. Each mutant's scale-1 verdict was cross-checked against `meaningGate` itself on today's set (fixed and running): no disagreement.
- **Case sets:** today's (`draws = 1`: 23–30 decided cases per program), and a large one (`draws = 16` and a `tiny` stream at 2⁻²⁰: 309–490; conv2d `draws = 4`, because its cases are near the evaluator's 10⁶-step limit). Miss rate at k cases: exact, `C(N−K, k)/C(N, k)` per mutant.
- Commands (from the worktree root, after `npm run build`): `node <ticket>/scripts/03-mutant-margins.mjs <program> [draws]` for each program (`conv2d 4`), then `node <ticket>/scripts/04-mutant-tables.mjs` → `various/04-mutant-tables.md`; `node <ticket>/scripts/02-bound-soundness.mjs` → `various/02-bound-soundness.txt`; `node <ticket>/scripts/06-random-programs.mjs 1000 1` → `various/06-random-programs.txt`; `node <ticket>/scripts/05-gate-cost.mjs 15` → `various/05-gate-cost.txt`.

## 5. Measurements

MUTANT_TABLES

### 5.4 False rejections and soundness

| Programs | fixed | fixed + origin | running | running + origin |
|---|---|---|---|---|
| corpus, inline + split-sum (6) | accepted | accepted | accepted | accepted |
| random, correct split-sum (823 of 1000 generated; seed 1) | 750 (7 disagree, 66 no case) | 823 | 823 | 823 |
| tests' ill-conditioned `(2²⁴ + x) − 2²⁴` | rejected | rejected today (no comparable case), accepted on the large set | accepted | accepted |
| tests' `sqrt(−1)·x` (all NaN) | rejected (no case) | accepted | accepted | accepted |

The running bound's largest margin (actual f32 error over bound): 0.97 (layernorm, mlp), 0.83 (matmul), 0.41 (softmax), 0.19 (attention), 0.16 (conv2d) on the large sets; 1.000 (to four digits, inside) on the ill-conditioned test program and on random programs. The bound is nearly attained by single roundings near powers of two, so it is tight where it matters and leaves no room for an error in the derivation; `tolerance.test.mjs` pins it on the corpus.

### 5.5 Cost (`05-gate-cost.mjs`, 15 interleaved repetitions, ms, median [IQR])

| program | fixed | fixed + origin | running | running + origin |
|---|---|---|---|---|
| attention | 24.1 [17.4–29.8] | 34.7 [28.2–44.2] | 22.3 [19.8–34.5] | 41.6 [29.3–59.1] |
| layernorm | 11.9 [9.3–17.2] | 16.1 [14.3–19.5] | 11.5 [11.1–12.8] | 14.9 [13.3–20.6] |
| matmul | 7.8 [6.4–13.2] | 10.9 [10.7–21.6] | 7.9 [6.9–13.6] | 10.9 [9.9–20.3] |
| mlp | 57.4 [34.6–65.0] | 64.3 [38.5–91.1] | 53.8 [40.4–86.3] | 79.9 [61.9–109.2] |
| softmax | 2.9 [2.7–3.2] | 4.3 [4.0–5.9] | 3.2 [3.1–3.8] | 5.8 [4.5–7.1] |

The machine was loaded (the conv2d mutant run was in progress); the spreads overlap for fixed and running.

## 6. Acceptance

- `02-baselines.mjs check`: `no differences` on the last commit, and also `no differences` with the default temporarily switched to `{ rule: 'running' }` (built, checked, reverted; not committed): switching the default changes no recorded revision.
- Suites (non-GPU): typed 200 pass / 0 fail (2 skipped), framework 168/0, workbench 24/0 (1 skipped), stdlib 67/0, labs 108/0, tensor 71/0 (including `tolerance.test.mjs`, 7/7). `npm run check` clean; Prettier clean on the changed files (`format:check` warns on six files this step does not touch). No file under `src/framework/`, `src/stdlib/` or `src/workbench/` changed, so the site build is not required.
- No existing test changed. Two existing tests pin today's rejections that the running rule would reverse (`passes.test.mjs`: the `16777216` program and `sqrt(-1)`); they stay valid because the default is unchanged, and would need updating if the default switches.

## 7. What held and what did not

- **Held:** soundness of the derived bound on every corpus and random case; no false rejection; the miss rate halved where the fixed bound is weak; no cost.
- **Did not:** the origin check (rule c) is not a good remedy on its own: it accepts the NaN program and the random programs, but on an ill-conditioned program it turns every case inconclusive and rejects for lack of a case on today's set, accepting only with more cases. It also leaves the fixed bound's misses untouched (18.7% vs 19.8%).
- **Not covered:** reassociating `+`/`×` chains outside a reduction (design note §4.4). The four such mutants in mlp were accepted anyway; the proof does not cover them.
- **Framework:** no framework machinery duplicated; the inconclusive rule uses the differential spec's existing `inconclusive` hook. The bound is Tix-specific numerics (it lives beside Tix's evaluator); a second numeric domain with a tolerance relation would be the client that justifies moving `γ`, `rounded` and the per-operation propagation into `src/stdlib/num/` as a running-error-analysis module.

## 8. Next

1. Make `running` the default tolerance rule (update the two `passes.test.mjs` assertions that pin today's rejections).
2. Mutants in lower-precision accumulation (bf16/f16) when the evaluator can express them, and for T10–T12's tolerance-checked stages (split-K, FMA contraction, tensor cores), which need the same bound with their own rounding model (FMA: one rounding per multiply-add).
3. An order-free bound for reassociated `+`/`×` chains, if an expression-level reassociation pass appears.

## Left out

- Mutants of the CUDA lowering (checked exactly, F17; GPU out of scope).
- Lower-precision accumulation mutants (not expressible in Tix's IR or evaluator).
- conv2d's large set uses 4 draws instead of 16 (its cases cost about 0.1 s each).
