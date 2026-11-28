---
Title: Diary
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
LastUpdated: 2026-11-28T09:55:29.462872883-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary — IRWB-073-A: tolerance calibration with mutants (R-C, T4, F15)

## Step 1 — the ticket, the brief, the reading, a first probe

**Prompt Context.** Research lane R-C (Opus cell). The task, quoted once from the brief:

> ## Your task: R-C, tolerance calibration with mutants (BACKLOG T4, with F15)
> Tix's `split-sum` reassociates a sum, so its meaning gate accepts results within a tolerance (`src/tensor/contract.ts`; the bound is the fixed `|c − r| ≤ 2e-6 + 2e-5·|r|` of BACKLOG F15, checked against the origin's f64 on sampled cases). A tolerance loose enough to accept legal reassociation may also accept real bugs.
>
> **The question:** which bug classes hide inside the tolerance, and how does the miss rate depend on the tolerance and on the number of cases?
> 1. **Mutants:** mutants of the Tix passes and of the lowered programs by bug class (for example a dropped term, a duplicated term, an off-by-one index or extent, a wrong operator, a sign error, a swapped accumulator), applied to the corpus programs.
> 2. **Miss rate** per class, against the current bound and the number of cases.
> 3. **F15:** replace the fixed bound by one derived from the computation (a running first-order error bound in the style of Higham's analysis of summation), or add "inconclusive when the origin itself fails the bound"; treat identical non-finite values as agreeing. Every pass the gate accepts today on the corpus must still be accepted.
> 4. Measure the miss rate again under the new rule.
>
> CPU only: the gate runs against the interpreter. Do not run the GPU tests.
>
> Acceptance: the mutant table (class, count, miss rate before and after, at each case count); the corpus acceptance unchanged; the derivation of the bound in the design note; `02-baselines.mjs check` prints `no differences`; the typed, framework, workbench, stdlib and tensor (non-GPU) suites pass; `npm run check` clean. Scope: `src/tensor/contract.ts`, `src/tensor/evaluate.ts`, `src/tensor/passes.ts` only where the gate is configured, mutant generators under `tests/tensor/` and the ticket's `scripts/`, tests. Keep existing pipelines, options and baselines unchanged: new behaviour goes into a new option.

**What I did.** Read the intern guide (IRWB-068 design doc, §0, §1, §6–§10), BACKLOG T1/T4/F15/F21/F22, then `src/tensor/contract.ts`, `evaluate.ts`, `model.ts`, `ir.ts`, `passes.ts`, `index.ts` (`optimizeTix`), `src/framework/contracts/differential.ts` (the `differential` spec, `inconclusive` hook, `tally`), and `tests/tensor/passes.test.mjs`. Created the ticket with docmgr (`docmgr ticket create --ticket IRWB-073-A ...`), the design note and this diary (`docmgr doc add`). Built (`npm run build`, clean) and wrote `scripts/01-gate-probe.mjs`: inline then split-sum on each corpus program under today's gate.

**Why.** The bound has to be sound for every legal candidate the gate sees, so I needed the exact evaluation semantics (how f32 is emulated, how a reduction accumulates, what a split candidate's loops are) before deriving anything.

**What worked.** The probe: split-sum is accepted on attention, layernorm, matmul, mlp, softmax (5–35 ms per gate, 15 cases for a one-symbol sum); conv2d is unchanged (its `sum(c,dy,dx)` has three axes, outside split-sum's guard).

**What didn't work.** `T=ttmp/2026/11/28/IRWB-073-A--*; ls -R $T` printed `ls: cannot access 'ttmp/2026/11/28/IRWB-073-A--*'`: zsh does not glob in a plain assignment. I use `$(ls -d ...)` from here on.

**What I learned.**
- The f32 evaluator is `Math.fround` of the f64 operation. For `+ − × ÷ √` that is the correctly rounded f32 result (double rounding is innocuous when 53 ≥ 2·24 + 2); `exp`, `log`, `tanh` are V8's libm (about 1 ulp of f64) then rounded.
- `width = 4`, so the sampled sizes 3, 4, 7 and the mixed sizes (up to 11) exercise one partial block, one full block, and two or three blocks with a tail: split-sum's block structure is exercised.
- The `differential` spec already has an `inconclusive(outcome)` hook and counts inconclusive cases; a check with no decided case fails. "Inconclusive when the origin fails the bound" fits it with no framework change, as a flag on the reference outcome.
- Two existing tests pin today's behaviour that the new rule would change: `(16777216+x)-16777216` under split-sum is rejected (the origin's own f32 fails the fixed bound) and `sqrt(-1)*x` has no comparable case (every reference is NaN and skipped). Both are correct rejections under today's rule and stay as they are, because the default rule does not change.

**What was tricky.** The brief says both "replace the fixed bound" and "keep existing options unchanged: new behaviour goes into a new option". I resolve it by adding the derived rule as an option of the gate (default: today's rule), measuring both, checking that switching the default would change no corpus verdict, and recommending the switch for the coordinator to make.

**What warrants a second pair of eyes.** That reading of the brief.

**Code review instructions.** Nothing to review yet; `scripts/01-gate-probe.mjs` reproduces the probe (`node <ticket>/scripts/01-gate-probe.mjs` from the worktree root after `npm run build`).

## Step 2 — the design note

**Prompt Context.** Step 1's task: write a short design note before changing code.

**What I did.** Wrote `design-doc/01-design-note-...md`: the question, the supported input domain, the four rules (fixed; fixed + origin check; running; running + origin check), the derivation of the running bound (model, per-node propagation table, why the sum bound holds for every reassociation, the constants), the mutant classes and the measurement method (margins, exact subsampling for case counts, scales). Committed `b92eec9`.

**Why.** The bound must be sound for *every* legal candidate (any reassociation of any `sum`), and the gate does not know which reassociation a pass made. That decided the central choice before any code: Higham's *a priori* order-free bound `γ(n−1)·Σ|x|` for each reduction, not his running bound over the origin's partial sums (§3.3), which is tighter but specific to one order and so would reject legal split-sums. The "running" part is the per-element propagation through every other operation, computed beside the f64 reference.

**What I learned.** Every constant can be argued: `ū = 2⁻²⁴(1 + 2⁻²⁶)` absorbs the reference's own rounding and the libm's; `SLACK = 1 + 2⁻²⁷` absorbs the bound's own f64 arithmetic (≤ 2²⁴ roundings of 2⁻⁵²); the cut-offs `e ≤ |·|/2` (÷, √, log) keep the bound's two subtractions well conditioned, and past them the element is not judgeable anyway. The guide's constant `c` is 1.

**What was tricky.** The product of two f32 numbers is exact in f64, and the f32 sum is `fround` of an f64 sum of two f32 values; both are single correctly rounded f32 operations. The underflow term `η` is needed only for `× ÷ √` and the transcendental functions (underflowed sums are exact).

**What warrants a second pair of eyes.** §4.3 (the depth argument for split-sum: `(k−1) + (m−1) ≤ n−1` because each accumulator starts at an exact `0 +`), and §4.4: reassociating binary chains outside reductions is *not* covered.

**Code review instructions.** Read §4 of the design note against `src/tensor/evaluate.ts` (`propagate`, `rounded`, the `reduce` case).

## Step 3 — the running bound in the evaluator, the rules on the gate

**Prompt Context.** Design note §3–§4.

**What I did.**
- `src/tensor/evaluate.ts`: the interpreter body became `run(fn, inputs, precision, sampling, track)`; `evaluate` calls it with `track = false` (unchanged behaviour: the only additions on that path are `if (track)` tests). `referenceWithBound(fn, inputs, sampling)` runs it in f64 with `track = true`: `scalar` leaves the bound of the value it returns in a local `err`, statements store a bound array beside each tensor, and the result carries `bound`. `propagate` and `rounded` implement the table of design note §4.2.
- `src/tensor/contract.ts`: `ToleranceOptions { rule, originCheck, draws, tiny }`; `cases()` takes them (default: today's stream list and today's skip of non-finite references); `toleranceReference` builds the reference for the non-default rules (with the bound for `running`; `inconclusive` when no element can be judged, or with `originCheck` when the origin's own f32 fails the rule). `compare` became the exported `judge(ref, got, relation, options)` returning `{ ok, margin, reason }`: the verdict computed by direct comparisons (so today's verdicts are bit-for-bit today's), the margin for measurement. `gateCases(origin, baseline, relation, options)` is exported and used by `meaningGate` itself, so a measurement judges exactly the gate's cases. The gate passes the framework's existing `inconclusive` hook; the coverage rule also requires a non-inconclusive case.
- `src/tensor/passes.ts`: `tixMeaning` reads `inputs.tolerance` and passes it to `meaningGate` (the one place the gate is configured).
- Committed `d7b1c3b`.

**Why.** One interpreter path: the bound is a by-product of the f64 reference evaluation, not a second evaluator. Margins rather than verdicts make one evaluation per mutant give the miss rate at every tolerance scale.

**What worked.** `npm run build` clean; `tests/tensor/passes.test.mjs` 7/7; `02-baselines.mjs check`: `no differences` (1 min 56 s).

**What didn't work.** First build: `src/tensor/evaluate.ts(219,31): error TS2353: Object literal may only specify known properties, and 'bound' does not exist in type 'BufferValue'.` Fixed by building a `BoundedValue` explicitly.

**What I learned.** The `differential` spec's per-outcome `inconclusive` hook is enough for the origin check: the flag rides on the reference outcome.

**What was tricky.** Preserving today's verdict exactly: a margin `d/allowed` can round to exactly 1 when `d` exceeds `allowed` by less than an ulp, so the verdict is `d <= allowed` computed directly, never `margin <= 1`.

**What warrants a second pair of eyes.** `judge`'s non-finite handling: identical non-finite values agree under every non-default rule; under `fixed` a non-finite reference with a different candidate fails (and with `originCheck` an origin that differs makes the case inconclusive); under `running` an element with `E = ∞` is skipped.

**Code review instructions.** `git show d7b1c3b -- src/tensor`; check that with `options = {}` every branch reduces to the old code (stream list, skip, comparison, reason text, invariant id).

## Step 4 — soundness probe, a slow program, and a coverage rule fixed

**Prompt Context.** Design note §4.3's claim: for every legal candidate, `|f − r| ≤ E`.

**What I did.** `scripts/02-bound-soundness.mjs`: for the six corpus programs and the four test programs that run split-sum under tolerance, the origin's f32 and the inline + split-sum candidate's f32, judged under each rule on today's set and on a large set (`draws = 16`, `tiny`; `draws = 4` for conv2d). Output in `various/02-bound-soundness.txt`.

**What worked.** The running bound holds everywhere: largest margin 0.971 (layernorm), 0.968 (mlp), 0.833 (matmul), 1.000 for the ill-conditioned test program (its error is one rounding at 2²⁴, within `ū·2²⁴ ≈ 1.00000007`). The fixed bound's headroom on the corpus is large (largest margin 0.38, conv2d; ≤ 0.09 elsewhere): it is 10–100 times looser than it needs to be there. Today's verdicts reproduced (ill-conditioned and NaN programs rejected under `fixed`).

**What didn't work.**
- The first run did not finish in 120 s and then not in several minutes: conv2d's cases sit near the evaluator's 10⁶-step limit (about 0.1 s per evaluation; 2.2 s for today's gate, 7–22 s on a large set). It is not visible in today's gate because split-sum leaves conv2d unchanged, so its gate never runs. I use `draws = 4` for conv2d's large set.
- `pkill -f 02-bound-soundness` killed my own shell (exit 144): its command line contained the pattern. Not repeated.
- The `test:nan` program (every reference NaN) was rejected under `running` with "No comparable case": I had marked a case inconclusive when every element's bound is infinite, which includes elements whose reference is NaN. Such elements can still be decided by identity (F15: identical non-finite values agree), so a case is now inconclusive only when every element has an infinite bound *at a finite reference*.

**What I learned.** The origin check alone is fragile on the ill-conditioned program: on today's set every non-empty case is inconclusive, so the gate rejects ("No comparable case"); on the large set 108 cases are decided and it accepts. The verdict depends on the case count. The running bound accepts on both.

**What warrants a second pair of eyes.** Margins of 0.97 mean the bound is close to tight on single roundings near a power of two: sound, but with no slack for an error in the derivation; the soundness test pins it.

**Code review instructions.** `node <ticket>/scripts/02-bound-soundness.mjs` (about 3 minutes; conv2d dominates).

## Step 5 — the mutant generator and the tests

**Prompt Context.** Brief item 1 (mutants by class, of the passes and of the programs) and the acceptance's "your tests".

**What I did.**
- `tests/tensor/mutants.mjs`: `programMutants` (one change at one site of the inlined program: drop the last or first term of a reduction axis, extent + 1, duplicate a term, swapped accumulator, index ± 1, transposed read, sign error, wrong operator, dropped operand of `+`/`−`, a literal + 1/8/64 ulps, shape + 1), `passMutants` (split-sum done wrongly at every site: floor block count, short tail, unclamped tail, stride 3, no block offset, swapped block/lane address, max outer accumulator), `legalMutants` (commuted operands, reversed axes of a multi-axis sum, reassociated binary chains). On the corpus: 410 mutants, all valid IR.
- `tests/tensor/tolerance.test.mjs`, 7 tests: the bound holds for origin and candidate on the corpus; every pass accepted today is accepted under every rule with the same revision; the evidence names the rule and the default is unchanged (15 cases); identical non-finite values agree (NaN program) and the ill-conditioned program (rejected today; no comparable case with the origin check; accepted by `running`); scale covariance (F22: a zero result at Σ|x| ≈ 1.5e-6 is accepted by `fixed`, rejected by `running`); the bound's shape (3γ·Σ|x| for a cancelling 4-term sum; ∞ for a square root of a possibly negative value); the generator covers every class.
- `scripts/03-mutant-margins.mjs <program> [draws]` and `scripts/04-mutant-tables.mjs`.
- Committed `d5022fb`.

**What worked.** 7/7 tests; the matmul run of `03` (27 mutants, 15 s): every non-equivalent mutant killed by every rule; its cross-check against `meaningGate` agreed.

**What didn't work.** The F22 test first used inputs scaled by 2⁻²⁰: `AssertionError: the fixed bound accepts it` — Σx = 13·2⁻²⁰ ≈ 1.2e-5 is above the absolute term 2e-6, so the fixed bound rejects zero there. At 2⁻²⁴ the fixed bound is vacuous, as F22 says.

**What warrants a second pair of eyes.** Pass mutants are built by rewriting split-sum's *output* (`rewriteSplits`), not by editing the rule's source; they model a buggy rule that rewrites every site.

**Code review instructions.** `node --test tests/tensor/tolerance.test.mjs`.

## Step 6 — first mutant results: every gross bug is killed by every rule; a subtler class added

**Prompt Context.** Brief items 1–2: the miss rate per class.

**What I did.** Ran `03-mutant-margins.mjs` on all six programs in parallel (conv2d with `draws = 4`) and `04-mutant-tables.mjs` on the four that finished (attention, layernorm, matmul, softmax: 246 mutants).

**What worked.** The cross-check against `meaningGate` agreed on every mutant. 

**What I learned.**
- Every non-equivalent mutant of the classes the brief names (dropped, duplicated term; off-by-one index or extent; wrong operator; sign error; swapped accumulator; the seven split-sum mutants) is killed by every rule on today's case set, and with large margins: the smallest killing margin under the fixed bound exceeds 10⁴, so no tolerance up to 10⁴ times today's would hide them. On these programs the gross bug classes do not hide inside any tolerance.
- 14 mutants are equivalent in real arithmetic, all in softmax and attention, and all from one identity: softmax is shift-invariant (`exp(x − m)/Σexp(x − m)` does not depend on `m`), so any mutant of the shift `m` (its extent, `max → sum`, a transposed or negated read, `x − m → x + m`, dropping `m`) leaves the result unchanged except for overflow. Every rule accepts them, correctly.
- So the question "which bug classes hide inside the tolerance" needs bugs whose effect is *small and relative*: wrong scale factors, constants off by a few ulps. The only literals are mlp's four, so I added `scaled-read+k ulp` (a read multiplied by `1 + k·2⁻²³`, at every read) and raised the perturbations to k ∈ {1, 8, 64, 512}: 1 and 8 ulps are below the fixed bound's relative term (2e-5 ≈ 168 ulps), 512 above.

**What didn't work.** The parallel run had to be restarted for the new class (`kill` of the three remaining processes; mlp and conv2d had not finished).

**What was tricky.** Picking `pkill` patterns that do not match my own shell: `pgrep -af '[0]3-mutant-margins.mjs'` lists only the node processes.

**What warrants a second pair of eyes.** The equivalence threshold `2⁻⁴⁰(1 + |r|)` on f64 results: it classified exactly the shift-invariance mutants as equivalent and nothing else in these four programs.

**Code review instructions.** `node <ticket>/scripts/03-mutant-margins.mjs softmax && node <ticket>/scripts/04-mutant-tables.mjs`, then the "equivalent mutants" table.

## Step 7 — false rejections on random programs (F15's original finding)

**Prompt Context.** F15: "the same rule falsely rejected correct passes in K"; "P's running first-order error bound accepted every correct pass". The brief: every pass accepted today must still be accepted.

**What I did.** `scripts/06-random-programs.mjs [programs] [seed]`: random three-statement programs over `x[N,K]`, `w[K]`, `b[N]` (an elementwise statement, a sum over `k`, a result combining it with a second inner sum; bodies with `+ − × ÷ exp tanh sqrt log min` and negation, so they cancel, divide by values near zero, overflow and make NaN). Each: inline, then split-sum (a correct pass), then the gate under every rule on today's cases, and the soundness check on today's set and `draws = 4`.

**What didn't work.** First run: 6 of 20 programs parsed; `1:55 Cannot infer extent` — a statement like `t[i,k] = b[i]` gives no extent for `k`. Fixed by declaring statement shapes (`t[i,k]: f32[N,K] = ...`), as conv2d's source does.

**What worked.** 300 programs (seed 1): 245 parsed and split. `fixed` rejects 22 of the 245 correct split-sums (2 with a disagreeing case, e.g. `y = Σ(−x)/(b + Σ(−x))`: "expected 5592406.33, got 4194305, allowed 111.85"; 20 with no comparable case, every reference non-finite); `fixed+origin`, `running` and `running+origin` accept 245/245. The running bound held on all 23,468 cases (origin and candidate), largest margin 1.000. The 1000-program run is in `various/06-random-programs.txt`.

**What I learned.** The running bound removes both of F15's failure causes on these programs: ill-conditioned cases (judged by their own, wider bound) and non-finite references (identical values agree).

**Code review instructions.** `node <ticket>/scripts/06-random-programs.mjs 300 1` (about 30 s).

## Step 8 — the full mutant measurement

**Prompt Context.** Brief items 1, 2 and 4: miss rate per class, before and after, against the tolerance and the case count.

**What I did.** Re-ran `03-mutant-margins.mjs` for all six programs (in parallel; conv2d with `draws = 4`) with the scaled-read class, then `04-mutant-tables.mjs` → `various/04-mutant-tables.md`. The 1000-program run of `06-random-programs.mjs` finished in parallel.

**What worked.**
- Five programs (attention 121 mutants, 302 s; layernorm 123, 62 s; matmul 35, 28 s; mlp 164, 533 s; softmax 75, 28 s): every gross class 0% missed under every rule. Small-relative classes: scaled-read at 1/8/64/512 ulps missed by `fixed` 100/100/64/9% (today), by `running` 88/33/9/0%; constants at 1/8/64/512 ulps (mlp) 100/100/50/25% vs 100/50/25/0%. Overall 22.0% → 10.9% (today), 19.8% → 10.2% (large).
- Miss rate against k cases (exact subsampling from the large set): fixed 67.5% (k=1), 27.4% (8), 22.2% (32), 19.8% (512); running 61.5%, 15.3%, 10.7%, 10.2%. Today's 23–30 cases are at the floor.
- Against the scale: the fixed rule's false rejections of covered legal mutants start below s = 0.1 (23/24 rejected at s = 0.01), so it could be ~10× tighter on the corpus; the running rule rejects legal mutants at s = 0.5 (20/24), so it cannot be tightened at all, which is what a derived worst-case bound should look like.
- Random programs (1000, seed 1): 823 parsed and split; fixed accepts 750 (7 disagree, 66 no comparable case), every other rule 823; the running bound held on 78,538 cases.
- The legal reassociated-op mutants (mlp, 4) were accepted by every rule at scale 1, though the proof does not cover them.

**What I learned.** The bug classes that hide are exactly those whose effect is a small relative error comparable to f32 rounding; the derived bound is 30–100× tighter than the fixed one on short well-conditioned sums, which is where those bugs become visible. A 1-ulp scale error is below what any sound tolerance can see.

**What was tricky.** Subsampled curves include empty-extent and tiny-stream cases, which kill nothing; that is why gross classes show a nonzero miss at k = 8 (e.g. drop-last-term 8.9%) although every one is killed by today's full set.

**Code review instructions.** `various/04-mutant-tables.md`, sections A–D; rerun as in the report §4.

## Step 9 — cost, and the default switched as an experiment

**What I did.** `05-gate-cost.mjs 15` (interleaved, random rule order per repetition) → `various/05-gate-cost.txt`. Then, as an experiment only, changed `meaningGate`'s default to `{ rule: 'running' }`, built, ran `02-baselines.mjs check`, and reverted with `git checkout src/tensor/contract.ts` and a rebuild.

**What worked.** Running/fixed median ratio 0.92–1.10 (within spreads); the origin check adds 30–80%. The baselines result with the switched default is recorded in the report §6.

**What warrants a second pair of eyes.** That the experiment's edit is not in any commit (`git diff` of `src/tensor/contract.ts` against the last commit is empty after the revert).

## Step 10 — conv2d in shards, the final tables, the report

**What I did.** The conv2d run was CPU-starved (7 CPU-minutes in 30 minutes elapsed on the shared machine; about 28 CPU-seconds per mutant). Killed it, added an optional shard argument to `03-mutant-margins.mjs` (`conv2d 4 i/4`, mutants with index ≡ i mod 4; `04` reads every JSON file), ran four shards (11–12 mutants each, about 400 s). Regenerated `various/04-mutant-tables.md` over all six programs (565 mutants: 504 non-equivalent, 30 equivalent, 31 legal) and wrote the report (`reference/02-report-...md`). Re-ran build, baselines, the tensor suite and `npm run check` on the final source.

**What I learned.**
- conv2d adds nothing new to the gross classes (all killed); its scaled reads survive the running bound at 8 ulps and partly at 64, because a 63-term sum has a bound of about 60 u: the bound's width grows with the reduction length, so long reductions hide larger relative errors.
- Under the fixed bound the smallest killing margin of any gross mutant is 7.4×10³ (softmax, `split-wrong-stride`); under running 2.6×10⁴. I first wrote "above 10⁴" in the report from table C at s = 10⁴; the per-mutant query corrected it.

**What was tricky.** At s = 10⁴ the fixed rule's miss is 31.0%, above the small-relative classes' share (27.8%): a few gross mutants have largest margins between 7×10³ and 10⁴. The report states the per-mutant minimum instead of the table's coarse column.

**Code review instructions.** Report §2 and §5 against `various/04-mutant-tables.md`.
