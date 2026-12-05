---
Title: 'Report: tolerance calibration with mutants'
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
LastUpdated: 2026-11-28T09:50:20.534753365-05:00
WhatFor: ""
WhenToUse: ""

# Report: tolerance calibration with mutants (R-C; BACKLOG T4 with F15), Fable cell

## 1. The question

Tix's `split-sum` is checked within a tolerance: the candidate's f32 result against the origin's f64 result, by the fixed bound `|a − b| ≤ 2e-6 + 2e-5·|a|`. Which bug classes does a tolerance loose enough for legal reassociation also accept, how does the miss rate depend on the tolerance and on the number of cases, and does a bound derived from the computation do better while accepting everything accepted today?

## 2. The answer in brief

1. **On the gate's own inputs, the fixed bound hides small bugs, not structural ones.** Of 481 live structural mutants (dropped and duplicated terms, off-by-one, wrong operator, sign, swaps) the gate misses 15 (3.1 %) under either rule. Of 386 live perturbation mutants (a value scaled by `1 + 2^-k`) it misses 177 (45.9 %) under the fixed bound and 75 (19.4 %) under the derived bound.
2. **The derived bound misses nothing larger than itself.** Measured by a mutant's real effect in units of the bound: under the derived bound, 0 of 783 mutants with an effect above 1 are missed (today's cases plus the random pool). Under the fixed bound 94 of them are missed, up to an effect of about 1000 times the origin's rounding-error bound.
3. **The 15 structural survivors are one class, and it is a case-selection problem, not a tolerance problem.** All 15 remove or change the stabilizing shift of a softmax (`exp(x − max)`), in `softmax` and `attention`. They are equal to the origin in real arithmetic for inputs of magnitude 1 and overflow for large ones. No tolerance and no number of cases from the gate's three streams rejects them. One stream of large values does: the derived bound then rejects all 15.
4. **The number of cases matters little beyond about 16.** The structural miss rate on random cases falls from 12 % at one case to its floor of 3.1 % at 16 to 32 cases. Today's set (21 to 30 cases per function) is already at the floor.
5. **The derived bound is sound and has no slack to trade.** The origin's own f32 result and every legal form stay within it on every one of 13 360 scale-pool and 9 990 random-pool evaluations, with a worst ratio of 0.998. Halving it rejects 19 of 33 legal variants. The fixed bound has no usable setting: on inputs outside its three streams it rejects legal forms, the origin's own f32 result among them (912 of 13 360 evaluations), and it still rejects 7 of 33 legal variants when multiplied by 256.
6. **The price of soundness:** where the origin is ill-conditioned, the derived bound is large or absent, and a bug smaller than the origin's own rounding error is accepted. On the scale pool the derived rule misses 3.5 % of structural mutants against the fixed rule's 2.1 %, and needs more cases to get there (8.3 % against 4.4 % at 8 cases).

**Recommendation:** make `running` the tolerance rule, and add one large-magnitude stream to the gate's cases under it. The first is implemented behind an option (the default is unchanged, so the baselines are); the second is measured here and not implemented.

## 3. Method

Everything is reproducible from the worktree root after `npm run build`:

| Probe | Command | Output |
|---|---|---|
| 1 soundness, corpus acceptance | `node scripts/01-soundness-and-acceptance.mjs 120` | `scripts/results/01-soundness-and-acceptance.md` |
| 2 mutant kills | `sh scripts/02-run-all.sh 120` | `scripts/results/02-kills-<program>.json` |
| 3 tables | `node scripts/03-tables.mjs` | `scripts/results/03-tables.md` |
| 4 evaluation cost | `node scripts/04-evaluate-cost.mjs <old-evaluate.mjs>` (header says how to build it) | `scripts/results/04-evaluate-cost.md` |
| 5 survivors by stream | `node scripts/05-survivors-by-stream.mjs 60` | `scripts/results/05-survivors-by-stream.md` |

(`scripts/` is this ticket's.) All probes are seeded; none measures time except probe 4.

**Mutants** (`tests/tensor/mutants.mjs`). A mutant is the `split-sum` output of a corpus program with one change at one site: a tolerance pass with one bug. 903 mutants over the six programs; none is invalid IR.

| Class | Operators | Generated | Equivalent | Live |
|---|---|---|---|---|
| `drop-term` | an addend, a subtrahend, a factor or a divisor dropped; a sum one term short; the block count rounded down (the tail lost) | 61 | 0 | 61 |
| `dup-term` | an addend or subtrahend counted twice; a sum one term long; overlapping blocks (stride 3) | 21 | 0 | 21 |
| `off-by-one` | a read index ± 1; a full lane count in the tail block; stride 5 | 166 | 0 | 166 |
| `wrong-op` | `+`↔`-`, `*`↔`/`, `sum`↔`max`, a unary operator dropped | 55 | 0 | 55 |
| `sign` | a read or a literal negated | 45 | 0 | 45 |
| `swap` | operands of `-` or `/` exchanged; a read transposed; a read of another tensor of the same rank; block and lane exchanged | 135 | 2 | 133 |
| `perturb` | a statement, a sum's body or a literal times `1 + 2^-k`, k ∈ {23, 22, 20, 18, 16, 14, 12, 10, 8, 4} | 420 | 34 | 386 |
| `legal` (must be accepted) | `split-sum`, with `inline` before or after; one sum split alone; `*` reassociated; a division distributed into a sum | 33 | – | – |

A mutant is **equivalent** when its f64 result stays within `2^-20` of the derived bound of the origin's on every element of every case of all three sets (design note 3.1). The two structural equivalents are `layernorm`'s variance read from `x` instead of `centered` in one factor: `Σ centered·x = Σ centered²` in real arithmetic, because the centred values sum to zero.

**Rules.** `fixed`: today's. `running`: the derived bound (section 4). Each also with its bound multiplied by a scale.

**Case sets.** *Today*: the gate's own cases, judged by the gate itself (`meaningGate(origin, 'tolerance', { rule })`); the harness's per-case verdicts agree with the gate on all 936 candidates. *Random pool*: the gate's three streams over random shapes (every symbol 1..8); 360 cases per program (314 for `layernorm`, 33 for `conv2d`). *Scale pool*: four streams the fixed bound was not tuned on (inputs × 2^-20, × 2^20, 1024 + noise, ±(1024 + noise)); 480 cases per program (416 and 60). `conv2d` has small pools because one of its cases costs about 40 ms in the interpreter.

**Miss rate at N cases.** For a mutant rejected on `k` of a pool's `P` cases, the expected miss of a random `N`-case subset is `C(P−k, N)/C(P, N)`, exactly; the table gives the mean over the class.

**What counts as a rejection.** A mutant counts as rejected on a case only if the same rule accepts the base (the legal `split-sum` output) on that case. A rule that rejects both tells nothing apart. This matters only for the fixed rule on the scale pool.

## 4. The derived bound (`running`)

The design note (section 4) has the derivation. In short: the reference evaluation carries, next to each f64 value `v`, a bound `e` such that every f32 evaluation of the expression, with every sum added in any order, is within `e` of `v`. Each operator's propagated error is bounded exactly, plus one rounding; a sum of `n` terms gets Higham's bound for any order, `Σeᵢ + γ(n−1)·Σ(|xᵢ| + eᵢ)`. `e = ∞` means no claim (a possible overflow, a divisor that may be zero). The only constant is the unit roundoff, widened by `2^-26` because the reference is f64 and not exact.

The rule, per element: a non-finite reference agrees with an identical candidate and is otherwise inconclusive; `e = ∞` is inconclusive; otherwise the candidate must be finite and within `e`. The gate requires one conclusive case with non-empty extents per function.

**It is sound on everything measured** (probe 1; 120 shape draws):

| | cases × forms | rejected by `fixed` | rejected by `running` | worst `|a−b|/e` |
|---|---|---|---|---|
| today's cases, 5 forms (origin, `split-sum`, `inline`, both orders) | 780 | 0 | 0 | 0.510 |
| random pool, 5 forms | 9 990 | 0 | 0 | 0.975 |
| scale pool, 5 forms | 13 360 | 912 | 0 | 0.998 |

The worst ratio, 0.998, is `matmul` on the scale pool: for a sum of one or two products the bound is one or two roundings, and a rounding can be a full half-ulp. So the constant is not conservative on short sums.

**Corpus acceptance is unchanged:** `split-sum`, `inline`, and both orders on all six programs get the same verdicts under `fixed`, under `running` (through the passes' own obligation, with `inputs.toleranceRule`) and from `optimizeTix`: 24 of 24 sequences, and the resulting revisions are identical (`tests/tensor/tolerance.test.mjs`).

**Cost** (probe 4, 25 interleaved rounds; the machine had a load average of 20 to 25, so the spread is wide). The untracked interpreter, which every existing check runs: between 0.96 and 1.17 of its time before this ticket by the median of per-round ratios, with ranges that overlap entirely; I cannot show a difference. A tracked f64 reference costs 1.15 to 1.30 times an untracked one, once per case.

## 5. Results

Full tables: `scripts/results/03-tables.md`. Miss rates are percentages of live mutants.

### 5.1 Today's case set, before and after

| class | live | missed, `fixed` | | missed, `running` | |
|---|---|---|---|---|---|
| drop-term | 61 | 2 | 3.3 % | 2 | 3.3 % |
| dup-term | 21 | 2 | 9.5 % | 2 | 9.5 % |
| off-by-one | 166 | 0 | 0.0 % | 0 | 0.0 % |
| wrong-op | 55 | 4 | 7.3 % | 4 | 7.3 % |
| sign | 45 | 4 | 8.9 % | 4 | 8.9 % |
| swap | 133 | 3 | 2.3 % | 3 | 2.3 % |
| perturb | 386 | 177 | 45.9 % | 75 | 19.4 % |
| all but perturb | 481 | 15 | 3.1 % | 15 | 3.1 % |
| all | 867 | 192 | 22.1 % | 90 | 10.4 % |

The 15 structural misses are the same 15 mutants under both rules (5.5).

### 5.2 Against the number of cases (random pool: the gate's streams)

| class | rule | N=1 | 2 | 4 | 8 | 16 | 32 | all |
|---|---|---|---|---|---|---|---|---|
| drop-term | fixed | 11.4 | 5.4 | 3.5 | 3.3 | 3.3 | 3.3 | 3.3 |
| | running | 10.8 | 5.2 | 3.5 | 3.3 | 3.3 | 3.3 | 3.3 |
| dup-term | fixed | 33.7 | 22.8 | 13.8 | 10.0 | 9.5 | 9.5 | 9.5 |
| | running | 32.6 | 21.7 | 13.0 | 9.8 | 9.5 | 9.5 | 9.5 |
| off-by-one | fixed | 6.0 | 3.4 | 1.7 | 0.8 | 0.3 | 0.0 | 0.0 |
| | running | 6.0 | 3.4 | 1.7 | 0.8 | 0.3 | 0.0 | 0.0 |
| wrong-op | fixed | 24.1 | 14.9 | 9.4 | 7.5 | 7.3 | 7.3 | 7.3 |
| | running | 22.9 | 14.0 | 9.1 | 7.5 | 7.3 | 7.3 | 7.3 |
| sign | fixed | 11.3 | 9.2 | 8.9 | 8.9 | 8.9 | 8.9 | 8.9 |
| | running | 11.3 | 9.2 | 8.9 | 8.9 | 8.9 | 8.9 | 8.9 |
| swap | fixed | 11.4 | 4.3 | 2.6 | 2.3 | 2.3 | 2.3 | 2.3 |
| | running | 11.1 | 4.2 | 2.5 | 2.3 | 2.3 | 2.3 | 2.3 |
| perturb | fixed | 54.3 | 51.5 | 49.3 | 47.3 | 45.7 | 44.4 | 42.2 |
| | running | 29.1 | 25.1 | 22.3 | 20.2 | 18.9 | 18.1 | 15.8 |
| all but perturb | fixed | 12.0 | 6.6 | 4.2 | 3.5 | 3.2 | 3.1 | 3.1 |
| | running | 11.6 | 6.4 | 4.2 | 3.4 | 3.2 | 3.1 | 3.1 |

Structural bugs are rejected by a few cases or by none. The floor (3.1 %) is the 15 survivors, and it does not move with N. Perturbations near a rule's threshold keep falling slowly with N, because more cases raise the chance of one that is sensitive enough.

### 5.3 The detection threshold (`perturb` by magnitude, every case of the set)

| relative change | live | today: fixed | today: running | random: fixed | random: running |
|---|---|---|---|---|---|
| 2^-23 = 1.2e-7 (one ulp) | 38 | 100.0 | 86.8 | 100.0 | 78.9 |
| 2^-22 = 2.4e-7 | 38 | 100.0 | 68.4 | 100.0 | 44.7 |
| 2^-20 = 9.5e-7 | 38 | 100.0 | 23.7 | 100.0 | 18.4 |
| 2^-18 = 3.8e-6 | 38 | 81.6 | 2.6 | 60.5 | 2.6 |
| 2^-16 = 1.5e-5 | 38 | 65.8 | 0.0 | 50.0 | 0.0 |
| 2^-14 = 6.1e-5 | 38 | 2.6 | 0.0 | 2.6 | 0.0 |
| 2^-12 = 2.4e-4 | 38 | 0.0 | 0.0 | 0.0 | 0.0 |
| 2^-10 to 2^-4 | 40 | 5.0 | 5.0 | 5.0 | 5.0 |

The fixed bound misses most relative errors up to `1.5e-5` (its relative term is `2e-5`) and all of them below `1e-6`. The derived bound rejects nearly all at `3.8e-6` and most at `1e-6`: its threshold is about 16 times finer on these programs. It cannot go below a few ulps: that is the origin's own rounding error. The 5 % at large magnitudes is two mutants that scale the softmax shift (`m`, `shift`): equal in real arithmetic, like the survivors.

### 5.4 Against the tolerance (both bounds multiplied by a scale; every case of the random pool)

| scale | fixed: miss, structural | fixed: miss, perturb | fixed: legal variants rejected (random / scale pool, of 33) | running: miss, structural | running: miss, perturb | running: legal variants rejected |
|---|---|---|---|---|---|---|
| 1/64 | 1.5 | 2.3 | 29 / 29 | 7.1 | 4.7 | 33 / 33 |
| 1/16 | 3.1 | 17.6 | 9 / 29 | 1.0 | 2.6 | 33 / 33 |
| 1/4 | 3.1 | 31.3 | 0 / 29 | 1.0 | 2.8 | 30 / 26 |
| 1/2 | 3.1 | 35.5 | 0 / 29 | 2.1 | 6.5 | 19 / 19 |
| 1 | 3.1 | 42.2 | 0 / 29 | 3.1 | 15.8 | 0 / 0 |
| 2 | 3.1 | 45.3 | 0 / 25 | 3.1 | 20.5 | 0 / 0 |
| 4 | 3.1 | 52.1 | 0 / 24 | 3.1 | 28.5 | 0 / 0 |
| 16 | 3.1 | 61.9 | 0 / 22 | 3.1 | 38.6 | 0 / 0 |
| 64 | 3.1 | 71.8 | 0 / 14 | 3.1 | 48.4 | 0 / 0 |
| 256 | 3.1 | 81.3 | 0 / 7 | 3.1 | 58.3 | 0 / 0 |

(Rows where a rule rejects legal variants on the random pool are not usable settings, and their miss rates are not comparable: a mutant counts as rejected only where the rule accepts the base.)

- The structural miss rate does not depend on the tolerance over four orders of magnitude. The perturbation miss rate grows by about 3 to 7 points per doubling.
- The fixed bound could be 4 to 16 times tighter on the gate's streams, and would still be wrong elsewhere: it rejects 29 of 33 legal variants on the scale pool at scale 1, and 7 at scale 256. **No multiple of it is right for every input scale.** That is F15 and F22 measured.
- The derived bound at half its size rejects 19 of 33 legal variants. A tighter constant (for `split-sum`'s own grouping) would buy little: at scale 1/2, were it sound, the perturbation miss rate would be 6.5 % instead of 15.8 %, on mutants that are within a factor of two of rounding noise.

### 5.5 What hides

**By size** (real effect = largest `|mutant f64 − origin f64| / bound` over today's cases and the random pool; miss = never rejected on those):

| effect, in units of the bound | live | missed by `fixed` | missed by `running` |
|---|---|---|---|
| (0, 1] | 84 | 84 (100 %) | 76 (90.5 %) |
| (1, 4] | 46 | 43 (93.5 %) | 0 |
| (4, 16] | 38 | 24 (63.2 %) | 0 |
| (16, 64] | 38 | 18 (47.4 %) | 0 |
| (64, 1024] | 76 | 9 (11.8 %) | 0 |
| above 1024 | 585 | 0 | 0 |

Under `running`, what hides is what is below the bound: a change no larger than the rounding error a legal reassociation may make. Under `fixed`, changes up to a thousand times that hide.

**The 15 structural survivors** (both rules; `scripts/results/03-tables.md` section 10): in `softmax` and `attention`, the shift's `max` replaced by `sum`, its read negated, transposed or taken from another tensor, and the subtraction of the shift dropped, doubled, turned into `+` or its operand negated. A softmax is invariant under any shift in real arithmetic, so on inputs of magnitude 1 these mutants differ from the origin by `1e-9` of the bound. They are numerical-stability bugs: with large inputs `exp` overflows.

By stream (probe 5; survivors rejected on at least one case of 60 per stream):

| rule | signed | positive | half-ulp | tiny | huge | offset | alternating |
|---|---|---|---|---|---|---|---|
| fixed | 0 | 0 | 0 | 0 | 15 | 14 | 15 |
| running | 0 | 0 | 0 | 0 | 7 | 14 | 15 |

One stream of large values (`alternating`: ±(1024 + noise)) lets `running` reject all 15. Under `huge` (× 2^20) it rejects only 7, because `attention` is inconclusive there (5.6). The fixed rule also rejects them on these streams, but cannot use the streams: it rejects the origin there.

**Small-scale results (F22).** The fixed bound's absolute term accepts anything when results are below `2e-6`. `tests/tensor/tolerance.test.mjs` has the case: `sum(k) x[i,k]*0.0000001` with the tail dropped is accepted under `fixed` and rejected under `running`.

### 5.6 The scale pool: what the derived bound gives up

| | N=1 | 2 | 4 | 8 | 16 | 32 | all |
|---|---|---|---|---|---|---|---|
| structural, fixed | 28.7 | 14.3 | 7.0 | 4.4 | 3.5 | 3.1 | 2.1 |
| structural, running | 32.0 | 22.2 | 13.9 | 8.3 | 5.6 | 4.5 | 3.5 |
| perturb, fixed | 68.1 | 58.8 | 53.3 | 50.6 | 48.7 | 46.5 | 33.9 |
| perturb, running | 54.0 | 43.4 | 34.8 | 28.9 | 25.6 | 24.1 | 22.5 |

On these inputs the fixed rule rejects the origin's own f32 result on 145 of 2 396 cases (attention 1, conv2d 9, layernorm 70, matmul 44, mlp 21, softmax 0 at 120 draws, 24 for conv2d), and the legal `split-sum` output on 144. Those cases do not count for it above. On the rest it rejects structural mutants more often than `running`, for two reasons:

- **Inconclusive cases.** `attention` has a conclusive element in only 152 of its 480 scale-pool cases: with scores of magnitude 2^40 carrying an absolute error of 2^16, `exp(score − shift)` has no bound. The f32 result is in fact often right there (the softmax is one-hot), and the fixed rule's comparison then rejects a mutant that `running` cannot judge.
- **Large bounds.** Where the origin loses digits (cancellation after centring), the bound is the origin's real error, and smaller bugs are inside it. `tests/tensor/tolerance.test.mjs` asserts one: in `sum(k)((16777216+x)-16777216)` the split that drops the tail is accepted under `running`, because each term is already wrong by up to 1 in f32. A bug adding 4 per term is rejected.

Neither can be fixed by a constant. Both are the origin being ill-conditioned on that input.

### 5.7 The legal class

| variant | count | gate, today: fixed | running | rejected cases, random pool: fixed | running | scale pool: fixed | running |
|---|---|---|---|---|---|---|---|
| `split-sum` | 6 | 6 accepted | 6 | 0 / 1787 | 0 | 144 / 2396 | 0 |
| `inline`, `split-sum` | 6 | 6 | 6 | 0 / 1787 | 0 | 144 / 2396 | 0 |
| `split-sum`, `inline` | 6 | 6 | 6 | 0 / 1787 | 0 | 144 / 2396 | 0 |
| one sum split | 9 | 9 | 9 | 0 / 3148 | 0 | 228 / 4192 | 0 |
| division distributed into a sum | 3 | 3 | 3 | 0 / 988 | 0 | 139 / 1312 | 0 |
| `*` reassociated | 3 | 3 | 3 | 0 / 1080 | 0 | 63 / 1440 | 0 |

The last two are not reorderings of a sum, so the derivation does not cover them; they were accepted on every case anyway. I would not rely on that: for a sum of two cancelling terms, `Σ(xᵢ/d)` can exceed the bound of `(Σxᵢ)/d` by one rounding.

## 6. What held and what did not

Held:
- The derived bound accepts every pass accepted today, on the corpus and on 23 000 further evaluations, and rejects nothing legal.
- It rejects every mutant whose real effect exceeds it on the cases it sees.
- F15's false rejection and F22's small-scale hole are both gone under it (tests).
- Baselines: `no differences`. The default rule is unchanged. (The baselines script also prints `timing: inline on attention 0.562 -> 2.992 ms per application`. It is informational, it applies `inline` with a gate that always accepts, so it runs none of the code this ticket changed, and the machine's load average was above 20.)

Did not hold, or is weaker than I expected:
- **On today's cases the structural miss rate did not improve** (15 before, 15 after). The fixed bound was not hiding structural bugs on the gate's streams; the missing piece is a stream, not a bound.
- **On ill-conditioned inputs the derived rule misses more than the fixed rule** among the cases the fixed rule can use (5.6).
- **The cost measurement is weak.** The machine was loaded; I can bound the untracked path's change at about ±15 % and no better.
- The bound covers reordered sums. A tolerance pass of another kind (FMA contraction, T11; a precision change, T12) needs its own rule in `error-bound.ts`.

## 7. What I would do next

1. **Make `running` the default tolerance rule** (the option exists: `meaningGate(origin, 'tolerance', { rule: 'running' })`, or `inputs.toleranceRule`). It changes no accepted revision on the corpus. One existing test asserts the old behaviour (`tests/tensor/passes.test.mjs`, "a rejected optimization step reports the first counterexample": the F15 program) and would be updated.
2. **Add one large-magnitude stream to the gate's cases under `running`** (`±(1024 + noise)` rejects all 15 survivors). Only a scale-covariant rule can afford it.
3. **Report inconclusive elements in the gate's evidence**, so a pass accepted with little conclusive coverage is visible.
4. **Move the operator rules to `src/stdlib/num/`** when T10 to T12 bring a second client, and add rules for FMA and for a lower-precision accumulation there.

## 8. Framework notes (the standing instructions' questions)

- **Machinery built inside the domain:** `src/tensor/error-bound.ts` is a running error analysis over a scalar operator signature. It mentions no Tix type except the operator names. It is domain-independent and standard (Higham §3.3, §4.2); it lives in `src/tensor/` because this lane's scope excludes `src/stdlib/` and the library admits a concept with two clients. Typed's f32 passes and T10 to T12 are the candidates.
- **The mutant harness** (`tests/tensor/mutants.mjs`, `scripts/00-lib.mjs`) repeats what `src/typed/mutate.ts` and `tools/mutation-*.mjs` do for Typed: enumerate sites, apply one operator, classify survivors. The two share no code. A domain-independent mutation harness (operators over an IR adapter's entities, kill matrix, equivalence by a reference check) would be the framework's concept; I did not build it.
- **The miss rate at N cases from a pool** (the hypergeometric closed form) is a property of any sampled differential check and would fit `src/framework/contracts/` as a way to report a contract's strength.

## 9. Left out

- Mutants of accumulation precision (the IR has one precision) and of the CUDA source (the lowering is checked exactly).
- The large-magnitude stream in the gate itself (measured only).
- A bound specific to a pass's declared grouping (5.4 shows what it could buy).
- `conv2d` at full pool size (cost).
