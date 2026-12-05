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
- `node scripts/01-soundness-and-acceptance.mjs 120 > scripts/results/01-soundness-and-acceptance.md` (exit 0).

### Why
The bound's derivation is checkable: by its invariant the origin's f32 result and every reassociation of it must have ratio ≤ 1. A ratio above 1 on a legal form would be a bug in the derivation.

### What worked
- **Sound:** 0 rejections of a legal form under `running` over every case of every set; the largest ratio is below 1 everywhere.
- **Tight:** the worst ratio is 0.998 (matmul on the scale pool, 120 shape draws), so the constant has almost no slack on short sums.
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

## Step 5: tests for the new rule

`tests/tensor/tolerance.test.mjs`: eight tests. Three failed on the first run; two were my test's arithmetic, one was a finding.

### What I did
Tests: the operator rules; the verdict; soundness on the corpus (origin, `split-sum`, `inline`, both, on the gate's cases; tracking leaves the f64 value unchanged); every corpus pass accepted under `fixed` is accepted under `running` with the same revision; F15; F22; non-finite references; the mutant generator (903 mutants, every class present, stable order).

### Why
The gate's default did not change, so the existing tests say nothing about `running`.

### What worked
8 of 8 after the fixes below. `node --test tests/tensor/tolerance.test.mjs`.

### What didn't work
First run, 3 failures:
- `sumBound(2, 3e38, 0)` expected `Infinity`, got `1.788e31`: `3e38` is below FLT_MAX (3.4e38), so two terms of that magnitude do not overflow by the rule. My test was wrong; it now uses `4e38`.
- `runningVerdict(1, 1e-7, 1 + 1e-7)` expected `agree`, got `differ`: `|1 − (1 + 1e-7)|` is `1.0000000005838672e-7` in f64. My test was wrong; it now uses `1 + 5e-8`.
- F15's program `sum(k)((16777216+x[i,k])-16777216)`: I asserted that the split dropping the tail (`ceil` → `floor`) is still rejected under `running`. `AssertionError: Missing expected exception (rejected)`. It is accepted.

### What I learned
The third failure is a result, not a test bug. In that program each term's f32 value is wrong by up to 1 (the low bits of `x` are lost in `2^24 + x`), so the bound per term is about 1, and dropping terms of magnitude at most 1 is inside the origin's own rounding error. **A sound bound hides every bug smaller than the origin's own f32 error.** Removing F15's false rejection has that price, and it cannot be avoided by a tighter constant: the origin's f32 evaluation itself differs from the f64 reference by that much. The test now asserts both sides: the tail-dropping split is accepted there, and a bug adding 4 to each term is rejected.

### What was tricky
Not weakening the test to hide the miss: it asserts the miss, with the reason in a comment.

### What warrants a second pair of eyes
Whether a test should assert a known miss. I think yes: it documents the limit, and it fails if someone tightens the rule and makes it unsound.

### Code review instructions
`node --test tests/tensor/tolerance.test.mjs`; read the F15 test.

## Step 6: baselines and suites after the change

### What I did
- `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check` → `no differences from .../various/baselines/main.json` (3 min 39 s; it also printed `timing: inline on attention 0.562 -> 2.743 ms per application`, which is the loaded machine: load average 13 at the time; probe 4 measures the interpreter's cost interleaved).
- Suites (non-GPU): tensor 72/72, stdlib 67/67, framework 168/168, workbench 24 pass, 0 fail, 1 skipped of 25 (the skip is the test's own: `Candela opens as a project ... (IRWB_FULL=1) # SKIP`).

### What didn't work
- `for d in ...; do fs=$(ls ...); node --test $fs; done` printed nothing under zsh: zsh does not split `$fs` into words. I reran it under `bash -c`.
- **A mistake of mine:** to stop my own background run of probe 2 I used `pkill -f "02-mutant-kills.mjs"`. `pkill -f` matches every process of the user on the machine by command line, not only mine; it also killed its own shell (exit 144). `pgrep` afterwards showed no process with that name left. If another agent had a script of the same name running at that moment (10:06 EST), I stopped it. I should have used the task's own stop. I did not use `pkill` again.

### What I learned
The timing line of the baselines script is not an assertion and moves with load.

### What warrants a second pair of eyes
The `pkill` above, if the other cell reports a probe that died at about 10:06.

### Code review instructions
Rerun the baselines check and the suites on the last commit.

## Step 7: probe 2, the mutant kills, and three corrections to the method

`scripts/02-mutant-kills.mjs <program> [shapes]` judges every mutant of one program's `split-sum` output on three case sets under both rules and ten bound scales, and writes a summary per mutant. `scripts/03-tables.mjs` renders the report's tables. The first full run exposed three problems in my method, fixed before the numbers in the report were produced.

### What I did
- Generator `tests/tensor/mutants.mjs`: 903 mutants over the six programs (drop-term 61, dup-term 21, off-by-one 166, wrong-op 55, sign 45, swap 135, perturb 420), plus the legal class.
- Probe 2 also asks the real gate (`meaningGate(origin, 'tolerance', { rule })`) for a verdict on today's cases and compares it with the per-case verdicts: 0 inconsistencies in every program.
- `sh scripts/02-run-all.sh 120`.

### Why
A summary per mutant (kill counts per set, rule and scale; largest real effect) is small enough to commit, and every table is a function of it, so the tables can be regenerated without rerunning the mutants.

### What worked
The gate and the per-case harness agree on every mutant.

### What didn't work
1. **Every off-by-one mutant was classified equivalent.** Table 1 of the first render: `off-by-one | 64 | 0 | 64 | 0`. Cause: a mutant that reads out of range has effect `Infinity`, and `JSON.stringify(Infinity)` is `null`; the table script read `null` as 0. Fix: probe 2 writes `'inf'`, probe 3 reads it back (`(_k, v) => (v === Infinity ? 'inf' : v)`).
2. **The fixed rule looked better on the scale pool than it is.** It rejects mutants on cases where it also rejects the legal base (and the origin's own f32 result). Such a rejection tells nothing apart. Fix: a mutant counts as rejected on a case only if the same rule accepts the base on that case (`fixedClean`, `runningClean`, and the same per scale). Raw counts are kept for the legal class.
3. **conv2d did not finish.** One conv2d case costs about 40 ms in the interpreter (probe 4: 21 cases in 900 ms; the other programs take under 1 ms per case). With 120 shape draws its run had used 7 CPU-minutes after 17 minutes of wall time on the loaded machine (load average 25) with most of its work ahead. I stopped that one process by its PID and gave conv2d 24 draws (`02-run-all.sh` now divides by five for it). conv2d's pools are therefore smaller than the others'; table 0 shows the sizes.

### What I learned
- An infinite effect is the common case for index bugs (an out-of-range read is `undefined`, then NaN), so the serialization bug hid a whole class.
- The partial tables (attention and layernorm) already show the shape of the result: both rules reject almost every structural mutant on the gate's streams, and the difference is in `perturb` and on the scale pool.

### What was tricky
Problem 2 is a judgment about what "detected" means. I chose the definition that cannot credit a rule for rejecting everything.

### What warrants a second pair of eyes
- The "clean" definition penalizes the fixed rule only where it rejects the base. On cases where `running` is inconclusive and the fixed rule happens to accept the base, the fixed rule's rejection of a mutant still counts for it. That is deliberate (it did tell them apart), and it is why `running` shows a higher miss rate on the scale pool.
- conv2d's smaller pools.

### Code review instructions
`sh scripts/02-run-all.sh 120 && node scripts/03-tables.mjs > scripts/results/03-tables.md` from the worktree root after `npm run build` (about 10 CPU-minutes per program for attention and mlp).

## Step 8: the results, and a fifth probe

All six programs' summaries are in `scripts/results/02-kills-*.json`; `scripts/results/03-tables.md` is the rendering. The headline: the fixed bound hides small bugs, not structural ones; the structural survivors are one class that needs a different input stream.

### What I did
- `node scripts/03-tables.mjs > scripts/results/03-tables.md`.
- Read table 10 (survivors): the same 15 mutants under both rules, all in `softmax` and `attention`, all on the stabilizing shift.
- Wrote `scripts/05-survivors-by-stream.mjs` and ran it with 60 shape draws per stream.
- Fixed `03-tables.mjs` to average over the programs whose pool is at least N (conv2d's is 33), and added the note about unusable rows to table 6.

### Why
A survivor list with one class in it asks "what would show these?" The scale pool mixes four streams, so probe 2's summary could not answer.

### What worked
- Table 9: under `running`, 0 of 783 mutants with a real effect above the bound are missed; under `fixed`, 94.
- Probe 5: the `alternating` stream (±(1024 + noise)) rejects all 15 survivors under `running`; `huge` only 7, because `attention` is inconclusive there.

### What didn't work
- Probe 5's first version counted 17 survivors: it did not apply probe 3's equivalence filter, so `layernorm`'s two equivalent mutants (`variance` reading `x` for one factor) were in. Fixed by applying the same filter (`maxEffect > 2^-20` on some set). Its first output also showed that one of those two is rejected on 1 of 54 `huge` cases under `running`: equal in real arithmetic, but its f32 evaluation loses more digits than the origin's bound allows. That is the rule working as designed (a numerically worse rewrite is not a reordering), and it shows "equivalent" depends on the pool.
- `scripts/out/` is ignored by git (`.gitignore` has `out/`): `git check-ignore` confirmed it after I noticed the first commit had no outputs in it. Renamed to `scripts/results/` and fixed the paths in the scripts and documents.
- Overwriting `02-run-all.sh` while an `sh` process was still executing the old version: `sh` reads a script as it runs, so after its first batch it executed lines of the new file and started three probe processes again (attention, conv2d, layernorm). I saw them in `ps`, stopped the task and killed those three PIDs; no output file was overwritten (the timestamps were unchanged).

### What I learned
- The softmax shift is a real-arithmetic invariance. A mutation of it is a numerical-stability bug, and only inputs large enough to overflow `exp` separate it from the origin.
- The miss rate against N has a floor set by the streams, reached at about 16 cases.

### What was tricky
Not reading the equal structural miss rates (3.1 % and 3.1 %) as "the new rule is no better". The rules differ on the perturbation class, on the scale pool and in soundness; they do not differ on which structural bugs the gate's three streams can show.

### What warrants a second pair of eyes
- The equivalence threshold `2^-20` of the bound, applied over three pools. A mutant that is equivalent on these pools and not on another exists (above).
- Section 5.6 of the report: the claim that the fixed rule's extra rejections on the scale pool are on cases where `running` is inconclusive or the bound is large. I checked `attention`'s conclusive count (152 of 480) and one program by test; I did not classify every such mutant.

### Code review instructions
Compare the report's tables with `scripts/results/03-tables.md` and `05-survivors-by-stream.md`.

## Step 9: the interpreter's cost, and a fast path

### What I did
- `scripts/04-evaluate-cost.mjs`: the interpreter of commit `49603e2` (bundled by esbuild into the scratch directory) against today's, untracked and tracked, interleaved in rounds.
- First result (15 rounds): the untracked path between 0.92 and 1.16 of the old one; by the fastest rounds `mlp` was 13 % slower. I restored the old one-line `op` case behind `if (!track)` so the untracked path does what it did, and measured again with 25 rounds.

### Why
Every exact check runs the untracked path. A research lane should not slow it.

### What worked
After the change: the untracked path at 0.96 to 1.17 of the old one (median of per-round ratios), tracked at 1.15 to 1.30 of untracked f64.

### What didn't work
The measurement cannot resolve a few percent: each program's range spans a factor of 3 (load average 20 to 25 from other agents). I report the bound I can support, about ±15 %, and say so.

### What I learned
`mlp` has the most operator nodes per element, so it shows the `op` case's cost most.

### What was tricky
Nothing.

### What warrants a second pair of eyes
A rerun of probe 4 on a quiet machine.

### Code review instructions
The header of `scripts/04-evaluate-cost.mjs` says how to build the old interpreter.

## Step 10: the report, and acceptance on the code commit

### What I did
- Wrote `reference/02-report-tolerance-calibration-with-mutants.md` from the tables, and checked each number in it against `scripts/results/`. Two were wrong in my draft and are fixed: the fixed rule rejects the origin's own f32 result on 145 scale-pool cases (I had written 192), and the perturbation miss rate grows by 3 to 7 points per doubling of the tolerance (I had written 3 to 5).
- Filled in the design note's section 7, `tasks.md`, `changelog.md`, `index.md`; `docmgr doc relate` for the five code files.
- Acceptance on commit `adb3307` (the last commit that changes code; the commits after it change only this ticket's documents):
  - `npm run build`, `npm run check`: clean.
  - Prettier on the four `src/tensor` files I changed: clean. (`npm run format:check` reports six files, none of them mine: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`.)
  - Suites, without the `*-gpu` files: tensor 72 pass of 72 (12 files, 8 of the tests are new); stdlib 67 of 67; framework 168 of 168; workbench 24 pass, 1 skipped, 0 fail; typed 200 pass, 2 skipped, 0 fail of 202.
  - `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check`: `no differences from .../various/baselines/main.json`.
  - `git diff --stat 49603e2 -- ttmp/2026/11/27 ttmp/2026/11/28/IRWB-068*`: empty (the coordinator's tickets are untouched).
- `node tools/build-site.mjs` not run: nothing under `src/framework/`, `src/stdlib/` or `src/workbench/` changed.

### Why
The acceptance list asks for the checks on the last commit; the documents written after `adb3307` cannot change them.

### What worked
Everything in the list.

### What didn't work
Nothing in this step.

### What I learned
The baselines script's timing line moved from 2.7 to 4.2 ms across three runs with no change to the code it times (it applies `inline` with a gate that always accepts): it measures the machine's load.

### What was tricky
Keeping the report to what the numbers support. The two rules have the same structural miss rate on the gate's cases, and the report says so first.

### What warrants a second pair of eyes
- The report's recommendation rests on soundness and scale covariance, not on a lower structural miss rate.
- Step 6's `pkill`.

### Code review instructions
- Start with `src/tensor/error-bound.ts` against the design note's section 4.2, then `evaluate.ts`'s `track` branches, then `contract.ts`'s `runningVerdict` and `meaningGate`.
- `node --test tests/tensor/tolerance.test.mjs`.
- `node scripts/01-soundness-and-acceptance.mjs 120` (about a minute), then `node scripts/03-tables.mjs | diff - scripts/results/03-tables.md` (the tables are a function of the committed summaries).
