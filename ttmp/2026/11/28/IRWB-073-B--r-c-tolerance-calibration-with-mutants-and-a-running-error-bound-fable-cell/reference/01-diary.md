---
Title: Diary
Ticket: IRWB-073-B
Status: active
Topics:
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:50:19.204735435-05:00
WhatFor: ""
WhenToUse: ""

# Diary

Ticket IRWB-073-B: research lane R-C (tolerance calibration with mutants; BACKLOG T4 with F15), the Fable cell. Worktree `.claude/worktrees/r5-rc-fa-irwb-073-b`, branch `r5-rc-fa/irwb-073-b`.

## Step 1: read the brief, the guide and the gate

I read the brief, the intern guide's sections 0, 1 and 6 to 10, and the code the lane owns: `src/tensor/contract.ts`, `evaluate.ts`, `passes.ts`, `model.ts`, and BACKLOG's T4, F15 and F22.

### Prompt Context

The task, quoted once:

> **Your task: R-C, tolerance calibration with mutants (BACKLOG T4, with F15).** Tix's `split-sum` reassociates a sum, so its meaning gate accepts results within a tolerance (`src/tensor/contract.ts`; the bound is the fixed `|c − r| ≤ 2e-6 + 2e-5·|r|` of BACKLOG F15, checked against the origin's f64 on sampled cases). A tolerance loose enough to accept legal reassociation may also accept real bugs. **The question:** which bug classes hide inside the tolerance, and how does the miss rate depend on the tolerance and on the number of cases? 1. **Mutants:** mutants of the Tix passes and of the lowered programs by bug class (for example a dropped term, a duplicated term, an off-by-one index or extent, a wrong operator, a sign error, a swapped accumulator), applied to the corpus programs. 2. **Miss rate** per class, against the current bound and the number of cases. 3. **F15:** replace the fixed bound by one derived from the computation (a running first-order error bound in the style of Higham's analysis of summation), or add "inconclusive when the origin itself fails the bound"; treat identical non-finite values as agreeing. Every pass the gate accepts today on the corpus must still be accepted. 4. Measure the miss rate again under the new rule. CPU only: the gate runs against the interpreter. Do not run the GPU tests.

Constraints from the brief: existing pipelines, options and baselines unchanged (new behaviour behind an option); scope `contract.ts`, `evaluate.ts`, the tolerance code it uses, `passes.ts` where the gate is configured, mutant generators under `tests/tensor/` and the ticket's `scripts/`; no `git stash`, no GPU tests, no push.

### What I did
- `docmgr ticket create-ticket --ticket IRWB-073-B ...`; added the diary, the design note and the report documents.
- `npm run build` (5 s, clean) to have `dist/`.

### Why
The gate's structure decides where a derived bound can attach: the reference of a tolerance pass is the origin in f64, computed once per case in `cases()`, so a bound computed with the reference costs one extra number per element.

### What worked
The build; `docmgr`.

### What didn't work
Nothing failed. (`grep --include=*.ts` needs quoting under zsh: `no matches found: --include=*.ts`.)

### What I learned
- The tolerance gate compares the candidate's **f32** result with the **origin's f64** result. So the bound has to cover every operator's rounding (`exp`, `/`, `sqrt`, `tanh`), not only the sum's: a bound for summation alone would reject the origin itself.
- `split-sum` only splits sums over exactly one axis; `conv2d`'s `sum(c,dy,dx)` is never split.
- `tests/tensor/passes.test.mjs` already holds F15's false rejection as an asserted behaviour: `sum(k)((16777216+x)-16777216)` is rejected under tolerance.
- BACKLOG F22: the absolute term `2e-6` accepts anything at small scale. That is a bug class hiding in the tolerance before any mutant is written.

### What was tricky
Nothing yet.

### What warrants a second pair of eyes
Nothing yet.

### Code review instructions
None for this step.

## Step 2: the design note

I wrote `design-doc/01-design-note-...md` before changing code: the mutant classes, the case pools, and the derivation of the bound.

### What I did
Decided:
1. **The bound is derived from the origin and holds for any summation order** (`γ(n−1)·Σ|xᵢ|`), because the origin does not know how the candidate grouped its sums.
2. **Each operator's propagated error is bounded exactly**, not to first order, so the only constant is the unit roundoff, widened by `2^-26` for the reference being f64.
3. **Mutants are applied to the `split-sum` output** of each corpus program: every mutant is a tolerance pass with one bug.
4. **The miss rate at N cases is computed exactly** from a pool: `C(P−k, N)/C(P, N)` for a mutant killed by `k` of `P` cases.
5. **A `perturb` class** (a value scaled by `1 + 2^-k`) measures the gate's detection threshold directly.
6. **A scale sweep** of both rules' bounds answers "how does the miss rate depend on the tolerance".

### Why
(1) is the choice with consequences. A bound specific to split-sum's grouping (`w + n/w` in place of `n − 1`) would be tighter, but would certify one pass. The sweep in (6) measures what the tighter constant would buy, so the choice can be revisited with numbers.

### What worked
n/a (design).

### What didn't work
n/a.

### What I learned
`fl(a/b)`'s propagated error has a closed exact bound, `(ea + |a/b|·eb)/(|b| − eb)`, valid whenever `eb < |b|`; otherwise the divisor may be zero and the honest answer is "no claim". The same shape recurs for `log` and `sqrt`. "No claim" is F15's "inconclusive".

### What was tricky
Deciding what a non-finite reference means. I chose: identical non-finite values agree (F15 asks for it), anything else is inconclusive, because an f64 overflow or 0/0 says nothing reliable about the f32 value.

### What warrants a second pair of eyes
The `2^-26` widening argument (design note 4.3): it assumes `e` grows at least linearly in `u`, which holds because every rule is monotone in `u` and every term carries a factor `u` or `η`.

### Code review instructions
Read the design note section 4.

## Step 3: the bound, the tracked evaluation and the gate option

Implemented the rules, one tracked mode in the interpreter, and `meaningGate`'s `rule` option. The default is unchanged.

### What I did
- `src/tensor/error-bound.ts` (new): `U`, `ETA`, `FLT_MAX`, `constantBound`, `opBound`, `sumBound`.
- `src/tensor/evaluate.ts`: `evaluate(fn, inputs, precision, sampling, track)`; with `track`, a closure variable `err` holds the bound of the value `scalar` last returned, and each statement stores a `bound` array. `evaluateBounded(fn, inputs, sampling)` is the f64 tracked call. `BufferValue` gains optional `bound`.
- `src/tensor/contract.ts`: `ToleranceRule`, `Verdict`, `fixedVerdict`, `runningVerdict` (exported so the harness measures with the gate's own functions), `cases(..., rule)` exported, `compare` uses the bound when the reference carries one, `meaningGate(origin, relation, { rule })`, and "No conclusive case" coverage for `running`.
- `src/tensor/passes.ts`: `tixMeaning` reads `inputs.toleranceRule`.
- Prettier on the four files; `npm run build` clean.

### Why
One interpreter with a tracking flag, not a second evaluator: the loop, the addressing and the operator table are the same job. The untracked path does a few extra scalar assignments.

### What worked
It compiled on the first build.

### What didn't work
Nothing.

### What I learned
`0·∞` appears naturally (a zero operand next to an operand with no claim). `claim()` in `error-bound.ts` turns a NaN bound into ∞ because `|y| + NaN <= FLT_MAX` is false.

### What was tricky
- `tanh`: a bound of ∞ on the operand must stay ∞ (the operand may be NaN), although `tanh` is bounded.
- The `max` reduction: an empty one is −∞ in both precisions; its bound is ∞ and the verdict's "identical non-finite values agree" handles it.

### What warrants a second pair of eyes
- `evaluate.ts`'s `op` case now evaluates `args[0]` then `args[1]` into locals; the order is the same as before (left then right), which the exact baselines confirm (step 6).
- The differential invariant's id is `tensor.meaning.tolerance.running` under the new rule, so evidence of the two rules is never confused in a memo.

### Code review instructions
`git diff 49603e2 -- src/tensor/`; start with `error-bound.ts` against the design note's table.

## Step 4: probe 1, soundness and corpus acceptance

`scripts/01-soundness-and-acceptance.mjs`: the origin's own f32 evaluation and its `split-sum`/`inline` forms against the bound, on today's cases and two pools; then the corpus passes through the pass runner under both rules.

### What I did
- `scripts/00-lib.mjs`: the corpus, `pool()` (random shapes 1..8 per symbol, named streams), `todayCases()`, `judge()` (both rules' verdicts and the ratio `|a−b|/bound` per case), `effect()`, `missAt()`.
- `node scripts/01-soundness-and-acceptance.mjs 120 > scripts/out/01-soundness-and-acceptance.md` (exit 0).

### Why
The bound's derivation is checkable: by its invariant the origin's f32 result and every reassociation of it must have ratio ≤ 1. A ratio above 1 on a legal form would be a bug in the derivation.

### What worked
- **Sound:** 0 rejections of a legal form under `running` over every case of every set; the largest ratio is below 1 everywhere.
- **Tight:** the worst ratios reach 0.95 to 0.97 (matmul, mlp, layernorm on the scale pool), so the constant has almost no slack on short sums.
- **Corpus acceptance unchanged:** 24 of 24 pass sequences get the same verdicts under `fixed`, under `running` and from `optimizeTix`.
- **F15 reproduced:** the fixed rule rejects the origin's own f32 evaluation on the scale pool (matmul: ratio 1433 on the worst case; conv2d: 8662), where `running` accepts.

### What didn't work
Nothing failed.

### What I learned
`attention` is inconclusive on most `huge`/`offset`/`alternating` cases: the scores carry an absolute error far above 1, so `exp(score − shift)` has no bound. That is the origin being ill-conditioned, and "inconclusive" says so; the fixed rule compares such cases anyway.

### What was tricky
Nothing.

### What warrants a second pair of eyes
Whether "inconclusive" cases should count against coverage more strictly than "one conclusive case per function".

### Code review instructions
Run the probe; read part (b) of its output.
