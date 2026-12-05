---
Title: 'Report: does equality saturation beat simplify and fold'
Ticket: IRWB-072-B
Status: active
Topics:
    - research
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:48:36.31785058-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: does equality saturation beat simplify and fold?

Ticket IRWB-072-B, research lane R-B, cell Fable. Branch `r5-rb-fa/irwb-072-b`. All numbers are from this branch; each table names the script and the result file that produced it. Paths starting with `scripts/` or `various/` are relative to the ticket directory.

## 1. The question

Does equality saturation over Typed's value trees, with the verified rules and extraction by an RV32 cost model, execute fewer instructions than today's `simplify` and `fold`, and what share of its value edits rest on proofs?

## 2. The answer

**Yes, by a small amount, and the saturation is not what earns it.**

- `O2+egraph` executes **1.54%** fewer instructions than O2 on the corpus (seed 7, 10 cases) and **1.39%** fewer at the held-out seed (1103, 20 cases). `speed+egraph` executes **0.99%** and **0.84%** fewer than `speed`. 4 projects improve under O2 and 7 under `speed`. None gets worse. No application was rejected by the meaning check.
- With the 70 existing rules alone, saturation changes **0.02%**: four edits, all one rule of the `identities` table, which O2 does not run. The existing rules are directed simplifications, so their saturation is the fixpoint `fold` and `simplify` already reach. The gain comes from 40 new laws (commutativity, associativity, distribution, subtraction as addition, shift amounts modulo 32) that a first-match pass cannot hold.
- A directed first-match table of 24 rules, written from the same hot shapes and run by the existing table machinery, gets **80%** of that gain under O2 and **51%** under `speed`.
- Every `eqsat` edit cites the rules that prove it, and the citation was checked: for all 129 edits (36 under `O2+egraph`, 93 under `speed+egraph`), a fresh e-graph saturated with only the cited rules proves the original tree equal to the rewritten one. **100%** of the edits cite only rules whose evidence is `proof` or `by-construction` (the evaluator's own value). 31% (O2) and 28% (`speed`) cite only `proof` rules. None cites a rule that is sampled or that rests on a reduced-width argument. Of O2's own rule edits, 38% (69 of 183) rest on a reduced-width argument.
- `eqsat` can replace `fold` and `simplify` on this corpus: the pipelines without them have equal or better instruction counts on every project, with 82 rule edits where O2 has 183.
- Cost: 1,190 lines of source (e-graph 487, pass 417, rules 124, decision procedures 162), and about 12% (O2) and 8% (`speed`) more compile time in CPU, a coarse figure (section 5.7).

## 3. What was built

| File | What it is |
|---|---|
| `src/typed/egraph.ts` | An e-graph: union-find, hashcons, rebuild (congruence closure), e-matching of `stdlib/term` patterns, saturation with a node and an iteration budget, extraction over (class, context) pairs, explanations by a proof forest. It imports only `stdlib/term`. |
| `src/typed/eqsat.ts` | The pass `eqsat`: regions and opaque leaves, the class analysis (`pure`, `bool`), the cost model `rv32Cost`, rebuilding through `Tx`, derivation steps. |
| `src/typed/rules/algebra.ts` | The table `algebra`: 40 laws for saturation. |
| `src/typed/rules/decide.ts` | Two decision procedures (polynomial normal form over Z/2^32; shift amounts congruent modulo 32) and `verifyAlgebraRule`. |
| `src/typed/rules/evidence-algebra.ts` | The recorded evidence of the 40 laws (generated). |
| `src/typed/passes.ts` | Additions: `eqsat` in `PASSES`; `O2+egraph` and `speed+egraph` in `PIPELINES`. |

The design note (`design-doc/01-…`) gives each decision with the simplest alternative. In short:

**Regions and effects.** The e-graph is built over the pure part of one statement's tree. A value that is impure (`IMPURE` in `analyses.ts`: call, load, load16u, div, rem, caddr, result) or a `tuple` is an opaque leaf: one e-node named by its value id. Its operands are regions of their own. Rules reach a leaf only through variables. Every rule in the four tables passes the verifier's structural check (a variable that is dropped, duplicated or reordered needs `pure`), so by induction every term of an e-class has the same opaque leaves, once each, in the same order. Whatever term extraction picks, the effects are those of the original. A merge of a pure class with an impure one would break this and throws.

**Explanations.** Every e-node id denotes one concrete term. Every union records an edge in a proof forest: the rule application (or congruence) and the equalities it relied on. `explainExtraction` returns the rule applications that prove the original tree equal to the extracted one. The pass can replay an explanation (parameter `replay`): it saturates a fresh graph with only the cited rules and checks that the two terms end in one class. A test does this for toy terms, and section 5.4 for every edit on the corpus.

**The cost model.** `rv32Cost` gives the instructions `backend/select.ts` emits for one value in the context its consumer gives it: `v` in a register, `i` as an I-type immediate, `c` as a branch condition (a comparison fuses, `eqz` flips), `a<offset>` as a load or store address (a 12-bit constant joins the offset). Extraction is a least fixpoint over (class, context). A region is rewritten only when the extracted term has fewer predicted instructions.

**Proofs without a solver.** The 40 laws: 32 `proof`, 8 `reduced-width+argument` (the comparison laws), none sampled. 12 ring laws are proved by the polynomial normal form, 17 bitwise laws at width 1 by the verifier's own method, 3 shift-amount laws by congruence modulo 32. Without the two procedures 10 of them would be only sampled.

**Pipelines.** `O2+egraph` is O2 with `eqsat` after each `simplify` and after the last `subst`. `speed+egraph` is `speed` with `eqsat` after each `simplify` and after `identities`. O2 and `speed` are unchanged.

## 4. Method

| Script | What it does |
|---|---|
| `scripts/01-hot-shapes.mjs` | executed instructions of the corpus after a pipeline, by statement shape (used to choose laws) |
| `scripts/02-algebra-evidence.mjs` | verifies the 40 laws; `write` records the evidence file |
| `scripts/03-probe.mjs` | one project under a pipeline and its `+egraph` variant, with every rewritten statement and its rules |
| `scripts/04-budget.sh` | the budget sweep |
| `scripts/05-measure.mjs` | one pipeline variant over the corpus: instructions as `02-baselines.mjs` measures them, meaning checks, statistics, every value edit with its rules |
| `scripts/06-tables.mjs` | the tables of this report from two result files |
| `scripts/07-cost-model.mjs` | predicted against emitted instructions per rewritten statement |
| `scripts/08-compile-time.mjs` | compile time, interleaved |
| `scripts/09-tix-probe.mjs` | the e-graph over Tix expressions |
| `scripts/10-greedy-baseline.mjs` | the directed first-match table |

Instructions are the emulator's counts from `measure` in `src/typed/strategies.ts`, over every function of a project, with 10 cases at seed 7 and 20 at seed 1103: the recipe of the coordinator's baselines. Result files are in `various/results/`.

## 5. Measurements

### 5.1 Instructions

`node scripts/06-tables.mjs various/results/O2.json various/results/O2+egraph.json` (and the `speed` pair). Projects not listed are unchanged.

| project | O2 | O2+egraph | change | held-out O2 | held-out O2+egraph | change | eqsat edits |
|---|---:|---:|---:|---:|---:|---:|---:|
| chess-search | 423077 | 419174 | -0.92% | 843129 | 835311 | -0.93% | 13 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 49030 | 47074 | -3.99% | 85060 | 81888 | -3.73% | 17 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| sha-chacha | 232820 | 221880 | -4.70% | 461965 | 440085 | -4.74% | 4 |
| **all 50** | 1090271 | 1073462 | -1.54% | 2366832 | 2333942 | -1.39% | 36 |

| project | speed | speed+egraph | change | held-out speed | held-out speed+egraph | change | eqsat edits |
|---|---:|---:|---:|---:|---:|---:|---:|
| call-chain | 330 | 270 | -18.18% | 660 | 540 | -18.18% | 2 |
| chess-search | 278850 | 274876 | -1.43% | 555142 | 547189 | -1.43% | 50 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 45209 | 43445 | -3.90% | 77583 | 74715 | -3.70% | 17 |
| first-steps | 80 | 70 | -12.50% | 160 | 140 | -12.50% | 1 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| regex-nfa | 31587 | 31380 | -0.66% | 56713 | 56371 | -0.60% | 2 |
| sha-chacha | 111277 | 109497 | -1.60% | 219171 | 215611 | -1.62% | 19 |
| **all 50** | 789710 | 781905 | -0.99% | 1764291 | 1749408 | -0.84% | 93 |

One project (`my-analysis`) has runs at the step limit under all four pipelines; its counts are equal in each pair.

### 5.2 Which shapes, which rules

From `scripts/03-probe.mjs` and the `edits` of the result files:

| Shape (project) | Before | After | Rules the edit cites |
|---|---|---|---|
| `x << (32 - n)` and `x >>> (32 - n)` (sha-chacha's rotations; 11 + 5 edits once `speed` has inlined them) | `li 32`, `sub`, shift | `sub` from `x0`, shift | `shl-amount-32`, `shru-amount-32` |
| `((a & b) ^ (a & c)) ^ (b & c)` and `(e & f) ^ (~e & g)` (sha-chacha's majority and choice) | 5 and 4 operations | 4 and 3 | `and-xor-factor`, `and-xor-dist`, `and-comm`, `xor-assoc`, `xor-assoc-left`, `and-ones` |
| `((v + 1) << 1) + 1` (f32-dsp, 13 statements) | `addi`, `slli`, `addi` | `slli`, `addi 3` | `shl-add-dist`, `fold-shl`, `add-assoc`, `fold-add` |
| `(x << 1) << 1` (f32-dsp, 8 statements, 4 of them alone) | two shifts | one | `shl-shl-one` (the `identities` table, which O2 does not run) |
| `18 - (d - 2) * 36` and its relatives (chess-search) | `addi`, `li`, `mul`, `li`, `sub` | `li -36`, `mul`, `addi 90` | `sub-as-add`, `mul-add-dist`, `mul-assoc`, `fold-mul`, `add-assoc-left`, `add-comm`, `fold-add` |
| `x * b + c * x` (constants) | two multiplications | one | `mul-add-factor`, `mul-comm` |

The third and fifth rows are the case the brief describes: a step that makes the tree larger (distribution) before folding and reassociation make it smaller. A first-match pass with these laws would not terminate; without them it has nothing to apply.

### 5.3 Where the gain comes from: four variants

`scripts/05-measure.mjs` with the environment variables in its header; `scripts/10-greedy-baseline.mjs`. Totals over 50 projects.

| Variant | seed 7 | change | held-out | change | eqsat edits |
|---|---:|---:|---:|---:|---:|
| O2 | 1090271 | | 2366832 | | |
| `O2+egraph` | 1073462 | -1.54% | 2333942 | -1.39% | 36 |
| `O2+egraph`, existing 70 rules only | 1090079 | -0.02% | 2366528 | -0.01% | 4 |
| `O2+egraph`, also rewriting on ties | 1073462 | -1.54% | 2333942 | -1.39% | 67 |
| `O2=egraph` (no `fold`, no `simplify`) | 1073392 | -1.55% | 2333802 | -1.40% | 82 |
| O2 + a directed table of 24 rules, first match | 1076871 | -1.23% | 2340599 | -1.11% | |
| `speed` | 789710 | | 1764291 | | |
| `speed+egraph` | 781905 | -0.99% | 1749408 | -0.84% | 93 |
| `speed=egraph` (no `fold`, `simplify`, `identities`) | 781779 | -1.00% | 1749158 | -0.86% | 219 |
| `speed` + the directed table | 785728 | -0.50% | 1756974 | -0.41% | |

What each line shows:

- **Existing rules only.** Saturation over the tables the lane was given does not beat `simplify` and `fold`. The four edits are `(x << 1) << 1`, from a table O2 does not run.
- **Ties.** Rewriting when the extracted term has equal instructions and fewer nodes makes 31 more edits and changes no count. The pass rewrites only on a predicted gain.
- **Replacing `fold` and `simplify`.** Equal or better on every project, with 82 rule edits against O2's 183. Two cautions. First, 40 of the instructions it gains (div-magic, 769 to 729) are not a gain: without `fold`, the divisor `0 - 3` stays unfolded, because `-3` and `0 - 3` both cost one instruction and the pass does not rewrite on a tie; the backend then emits a `div` where it would have emitted the multiply-and-shift sequence for a constant divisor. That is fewer instructions and slower on hardware. Second, `div` and `rem` are opaque to `eqsat`, so `div-one`, `fold-div` and `fold-rem` never fire in it; the corpus has no case where that costs an instruction, which is not a proof that none exists.
- **The directed table.** 13,400 of the 16,809 instructions under O2, 3,982 of 7,805 under `speed`. It is the simplest alternative to the lane, so its limits matter: it needs four variants of each factoring law (one per operand position) where the e-graph needs one law and commutativity; it cannot produce `d * -36 + 90`, because the rule language has no template for a negated constant, where the e-graph derives the constant through `sub-as-add` and `fold-mul`; and I wrote it after seeing which shapes pay. After inlining the constant chains are longer and it reaches fewer of them.

### 5.4 Evidence

`scripts/06-tables.mjs`; an edit is a `replace` record, its rules are the ones its derivation steps cite, and it is counted under the weakest evidence among them.

| Pipeline, pass | edits | proof | exhaustive | by construction | reduced-width + argument | no rule | proof or exhaustive | proof, exhaustive or by construction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| O2, `simplify` | 140 | 71 | 0 | 0 | 69 | 0 | 50.7% | 50.7% |
| O2, `fold` | 43 | 0 | 0 | 43 | 0 | 0 | 0.0% | 100.0% |
| O2, rule passes together | 183 | 71 | 0 | 43 | 69 | 0 | 38.8% | 62.3% |
| O2, other passes | 309 | 0 | 0 | 0 | 0 | 309 | | |
| `O2+egraph`, `eqsat` | 36 | 11 | 0 | 25 | 0 | 0 | 30.6% | 100.0% |
| `O2=egraph`, `eqsat` (all its rule edits) | 82 | 16 | 0 | 66 | 0 | 0 | 19.5% | 100.0% |
| `speed`, rule passes together | 383 | 178 | 18 | 104 | 83 | 0 | 51.2% | 78.3% |
| `speed`, other passes | 1943 | 0 | 0 | 0 | 0 | 1943 | | |
| `speed+egraph`, `eqsat` | 93 | 26 | 0 | 67 | 0 | 0 | 28.0% | 100.0% |
| `speed=egraph`, `eqsat` (all its rule edits) | 219 | 50 | 10 | 153 | 6 | 0 | 27.4% | 97.3% |

- Every `eqsat` edit cites at least one rule, and all cited rules have recorded evidence. No edit depends on a sampled rule.
- The citations are proofs. `EQSAT_REPLAY=1 node scripts/05-measure.mjs O2+egraph various/results/O2+egraph-replay.json` (and `speed+egraph`): `explanations replayed: 36 rewritten regions; the cited rules alone proved 36` and `93 … proved 93`. These two runs also reproduced the instruction totals of section 5.1 exactly.
- Most `eqsat` edits involve a constant fold, so their weakest evidence is `by-construction`: the constant is the value the evaluator computes, which is the reference the meaning check uses.
- The 69 `reduced-width+argument` edits of O2's `simplify` are the `not-*` rewrites (`!(a < b)` to `a >= b`). `O2=egraph` makes none of them and loses no instruction: under O2 they are cost-neutral on this corpus, because a branch fuses and flips a comparison either way.
- The larger share of value edits has no rule at all: 309 of 492 under O2 and 1,943 of 2,326 under `speed` come from `constprop`, `subst`, `lvn`, `licm` and the like. Their evidence is the meaning check alone. An e-graph over value trees does not touch that share.

### 5.5 The budget

`sh scripts/04-budget.sh O2+egraph …` on the 9 projects where the pass rewrites something or stops at a budget, and `speed+egraph` on 11 (chess-search apart, at 100 and 1000 nodes). Files `various/results/budget-O2.txt`, `budget-speed.txt`.

| Budget (nodes, iterations) | O2 set, instructions | regions stopped | pass body | speed set, instructions |
|---|---:|---:|---:|---:|
| 25, 8 | 697560 | 84 | 1608 ms | 189553 |
| 50, 8 | 693562 | 37 | 1538 ms | 188903 |
| 100, 8 | 693410 | 23 | 1250 ms | 188893 |
| **300, 8** | 693410 | 20 | 1917 ms | 188853 |
| 1000, 8 | 693410 | 15 | 3414 ms | 188853 |
| 3000, 8 | 693410 | 12 | 4825 ms | 188853 |
| 300, 2 | 699525 | 368 | 692 ms | 191615 |
| 300, 4 | 693884 | 108 | 982 ms | 188863 |
| 300, 16 | 693410 | 19 | 1453 ms | 188853 |

300 nodes and 8 iterations is the smallest tested budget at which neither set changes. Over the whole corpus at that budget, 20 of 4,317 regions under `O2+egraph` and 39 of 6,836 under `speed+egraph` stop at a budget; the rest saturate (7.1 and 7.7 e-nodes per region on average). chess-search under `speed` has 274,876 instructions at 100, 300 and 1000 nodes. (The pass-body times are single runs on a loaded machine; read them as an order of magnitude.)

### 5.6 The cost model

`node scripts/07-cost-model.mjs O2+egraph` and `speed+egraph`: for every statement `eqsat` rewrote, the predicted change against the change in the image instructions that cover that statement, right after the application.

| Pipeline | rewritten statements | predicted | statements' instructions | whole images | exact |
|---|---:|---:|---:|---:|---:|
| `O2+egraph` | 36 | -45 | -46 | -46 | 35 of 36 |
| `speed+egraph` | 93 | -121 | -121 | -123 | 93 of 93 |

The one miss saved one instruction more than predicted. The images shrink by what the statements shrink (two more under `speed`), so on this corpus no rewrite caused a spill or lengthened another statement. That answers the guide's open question 5 for this corpus: the extracted tree was never worse than predicted.

The model is wrong in two places it does not look at:

- **Sharing by a later pass.** `my-first-pass`: `(y + 1) + (y + 1)` becomes `(y + y) + 2`, three predicted instructions to two, and the project's count stays at 50. Without the rewrite, `lvn` puts `y + 1` in a temporary, which is also two instructions. The model prices a tree; it does not know a later pass would share a subtree.
- **The consumer of a region below an opaque value.** The divisor case of section 5.3.

### 5.7 Compile time

`node scripts/08-compile-time.mjs O2 4 various/results/compile-time-O2.json` and `… speed 2 …`. Each round compiles every project under the base pipeline and its `+egraph` variant, alternating which goes first. The time is the pipeline alone (every pass with its checks). The clock is the process's CPU time (`process.cpuUsage`), because wall time on this machine measured the load (load average 14 to 31 during the lane).

| Pipeline | CPU time per round (ms) | `+egraph` per round (ms) | ratio over all rounds | ratio per round |
|---|---|---|---:|---|
| O2 | 35486, 26759, 27323, 22378 | 35007, 35796, 25576, 29393 | **1.124** | 0.987, 1.338, 0.936, 1.313 |
| `speed` | 100932, 74936 | 98503, 91294 | **1.079** | 0.976, 1.218 |

- `eqsat` adds about **12%** to O2's compile time and about **8%** to `speed`'s. The estimate is coarse: whichever pipeline compiles a project first in a round pays about 30% more (a cold heap and cold caches), which is why the per-round ratios alternate around 1. An even number of rounds balances the two orders; the ratio over all rounds is the balanced figure. I would not trust it to better than a few points.
- Inside the `+egraph` pipelines (wall time, so inflated by load, but measured in the same runs): the `eqsat` applications with the runner's checks take 8.2 s under O2 and 13.0 s under `speed`, of which the pass body (saturation, extraction, rebuilding) is 2.5 s and 4.6 s. Most of what `eqsat` costs is the meaning check of the revisions it produces and of the three extra applications, not the e-graph.
- An earlier run of the same script with wall time only is kept as `various/results/compile-time-*-wall-run1.*`. It shows why wall time was dropped: chess-search under O2 took 45.8, 52.7 and 95.2 s in three rounds.

### 5.8 Meaning checks

Under `O2+egraph` 5 applications of `eqsat` changed a program, under `speed+egraph` 10; all 15 agreed with r0 on every generated case (40 per root, seed 7, the contract every pass has). Across all ten corpus runs of section 5.3 no application of any pass was rejected. A test plants an unsound rule (`x + y → x`): alone, the gate rejects the application; together with the tables, saturation derives `3 = 6` from it and the e-graph refuses the merge before anything is extracted.

## 6. What held and what did not

Held:

- Saturation with the verified rules is sound over trees with impure leaves, given the `pure` guards. 4,317 + 6,836 regions, no rejected application, and the two internal consistency checks never fired on the tables.
- Explanations give each edit the rules it depends on, and those rules suffice: 129 of 129 edits replayed.
- The cost model predicts what the backend emits for a statement.
- A small budget is enough.
- No rule needed a solver.

Did not hold, or held only in part:

- "Saturation beats greedy rewriting" as such. With the given rules it does not. It needs laws that only make sense in an e-graph, and then a directed table recovers half to four fifths of the gain.
- The gain is narrow: 4 of 50 projects under O2, 7 under `speed`, and three of them are teaching examples of a few instructions. Two projects (sha-chacha, chess-search) carry 88% of the instructions saved under O2.
- The opaque-leaf rule of the brief costs the pass its division rules. I followed the brief; the invariant would also hold with `div` and `rem` as impure e-nodes.
- Value trees are small (7 e-nodes per region). Most statements are a copy, a call, a load or a compare-and-branch, and algebra has nothing to say about them. The orders that matter in this compiler are between passes over statements (`subst` before or after `lvn`, the `O2+` finding), which an e-graph over one tree does not reach.

## 7. Machinery built inside the domain

Per the standing instruction, what I built in `src/typed/` that duplicates or should be a framework or library concept:

- **The e-graph** (`src/typed/egraph.ts`). It is a library concept (equality saturation; egg) and is written as one: no Typed import. It is in `src/typed/` because the library's admission rule asks for two clients and Tix is not one yet (section 8). Its second use would be Tix's algebra under a tolerance relation.
- **The decision procedures** (`src/typed/rules/decide.ts`). A polynomial normal form over Z/2^n is domain-independent and belongs beside `stdlib/term/verify.ts`. It is in `src/typed/rules/` because it reads Typed's rule forms (`Pat`, `Tpl`, `Num` with `log2` and `eval`) and extends Typed's `verifyRule`, which is itself there.
- **The cost model** (`rv32Cost`). It restates `backend/select.ts`'s case analysis as a table of costs. The concept that is missing is a backend query "what does this value cost in this context", which the selector could answer from the same code that emits. I could not add it: `src/typed/backend/` is outside the lane (R-A owns it).
- **The observer** (`eqsatObserver`). A module-level object a script sets to collect counts. The framework concept would be a pass's report or trace events; the typed pass wrapper builds the report itself and gives the body no way to add to it.
- **Rule derivations.** I used `Tx.inPlace` once per cited rule. The transaction has no notion of "one edit licensed by a proof of several rule applications", so the steps are flat: they name the rules and the guards, not the order of the proof.

## 8. Left out, and what is wrong or imprecise in the brief

Left out (one line each, also in the design note's "Later"):

- `div` and `rem` as impure e-nodes, so `eqsat` can replace `fold` and `simplify` outright.
- One e-graph per block or function with versioned locals (equalities across statements; it would subsume `lvn`).
- A context for the operands of opaque values (the divisor case).
- Upward propagation of analysis data on merges (needed for ranges).
- The `algebra` table in the workbench's rules listing (`RULE_SETS` in `rules/listing.ts`).
- Proof order in the derivation (the explanation is a set of rule applications, not a sequence).
- Moving `egraph.ts` to `src/stdlib/egraph/`.

About the brief:

- "Tix's expression signature `exprSig` could be one [second client]". The signature could; the rules cannot yet. `exprSig` is a private `const` of `src/tensor/passes.ts`; Tix's two rules build their right-hand sides with functions (they substitute binders), which a template-based e-graph rejects; and algebraic laws over f32 are not exact, so they would be tolerance rules. `scripts/09-tix-probe.mjs` runs the e-graph over Tix expressions with a copy of the signature and three rules of its own, to show the module needs no change.
- "with the verified rules". The question cannot come out positive with the verified rules as they are, for the reason in section 2. I read the brief's "`src/typed/rules/` (additions for proofs)" as permission to add rules with proofs, and did.
- "Effectful or trapping values are opaque leaves". Followed. It is stricter than soundness needs for `div` and `rem`.
- The measure "executed instructions" rewards a `div` instruction over the constant-divisor sequence (section 5.3). Any cost model tuned to it would learn to avoid constant divisors.

One existing test was updated: `tests/workbench/strategies.test.mjs` ("wb.compiler and wb.source: declarations…") asserted 22 built-in passes and the exact list of pipeline names. It now asserts 23, the list with the two new names, and that `eqsat`'s source is found. No assertion was removed.

One thing the coordinator should know (diary step 13): to stop a suite run of my own I ran `pkill -f "node --test --test-concurrency=2"`, which matches by command line across all of the user's processes. A `ps` immediately afterwards showed no `node --test` process of any agent running and my own measurement processes alive, so I have no sign that it hit another agent's run, but I cannot rule out that it killed one that had been started with exactly those flags. If another lane reports a test run that ended without a result around 11:08 on 2026-11-28, this is the likely cause.

`npm run format:check` warns about six files the lane did not touch (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`); the files the lane adds or changes pass.

## 9. What I would do next

1. **Decide by the directed table first.** If the goal is the instructions, add the shift-amount rules and the constant-reassociation rules to a greedy table: 80% of the O2 gain for 24 rules and no new machinery. The three shift-amount rules alone are most of sha-chacha.
2. **Keep the e-graph as an optional pipeline**, not a default. What it gives beyond the instructions is the discipline: an edit only on a predicted gain, each with a proof from rules of strength `proof` or `by-construction`, and half the edits of the greedy passes.
3. **If the e-graph is to earn more, widen what it sees.** Per-tree regions are too small in this IR. The next experiment is one e-graph per block with versioned locals, where equal subterms of different statements share a class. That is where saturation has something greedy passes lack (`lvn`, `subst` and `simplify` in one fixpoint), and it is the experiment that would answer whether the pass-ordering findings (`O2+`) go away.
4. **Make `div` and `rem` impure e-nodes** and re-run the replace variants; if they still hold, `fold` and `simplify` can leave the `+egraph` pipelines.
5. **Ask the backend for costs** instead of restating its selector (with R-A's result).

## 10. Acceptance

On the last commit's source (diary step 14):

- **Evidence:** the instruction tables (5.1), compile time (5.7), the evidence-kind table (5.4). The meaning checks pass on every corpus project under `O2+egraph` and `speed+egraph`: 15 applications of `eqsat` changed a program, all agreed on every case, none was rejected.
- **Baselines:** `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` prints `no differences from …/various/baselines/main.json`.
- **Suites:** typed 221 tests (219 pass, 2 skipped), framework 168 (168 pass), workbench 25 (24 pass, 1 skipped), stdlib 67 (67 pass), tensor without the `*-gpu` files 64 (64 pass). No failure. The 3 skipped tests are gated by `IRWB_CANDELA=1` and `IRWB_FULL=1`.
- **`npm run check`:** clean. **`node tools/build-site.mjs`:** builds (run although the lane changed none of `src/framework/`, `src/stdlib/`, `src/workbench/`).
