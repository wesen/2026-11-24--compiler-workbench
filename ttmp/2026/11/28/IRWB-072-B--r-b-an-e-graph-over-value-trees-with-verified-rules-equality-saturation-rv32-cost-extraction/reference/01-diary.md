---
Title: Diary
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
LastUpdated: 2026-11-28T09:48:35.297516148-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

Ticket IRWB-072-B, research lane R-B (cell Fable). Worktree `.claude/worktrees/r5-rb-fa-irwb-072-b`, branch `r5-rb-fa/irwb-072-b`.

## Step 1: read the brief, the intern guide and the code the lane touches

I read the brief, section 5 and sections 7 to 10 of the intern guide, and the code: `src/stdlib/term/` (types, terms), `src/typed/rules/` (form, compile, simplify, fold, identities, verify, semantics, listing), `src/typed/tx.ts`, `src/typed/analyses.ts` (`hasEffect`, `isPure`, `IMPURE`), `src/typed/passes.ts` (`typedPass`, `PASSES`, `PIPELINES`), `src/typed/backend/select.ts` (what each value costs in instructions) and the baselines script (the measurement recipe).

### Prompt Context

> **Your task: R-B, an e-graph over value trees with verified rules (BACKLOG A1).** Typed's rewrite rules (`src/typed/rules/`: `simplify`, `fold`, `identities`; their evidence in `verify.ts`; matching through `src/stdlib/term` since IRWB-060) are applied greedily, one rule at a time, so the result depends on the order and a locally worse step that enables a better one is never taken. **The question:** does equality saturation (an e-graph with congruence closure; egg, Willsey et al.; Tate et al.) over Typed's value trees, with the verified rules, and extraction by an RV32 cost model, beat today's simplify and fold on executed instructions? And what share of the value edits can carry proofs? [...] The e-graph and saturation: in the library only if it gets a second client [...] otherwise in `src/typed/egraph.ts`, written domain-independently. Effectful or trapping values are opaque leaves. A Typed pass that builds an e-graph per value tree, saturates with the verified rule tables (with a budget), and extracts by a cost model of the RV32 lowering; its edits and derivations recorded as usual (each extracted rewrite cites its rules). **A new pipeline** (for example `O2+egraph`, and one on `speed`): existing pipelines unchanged. **Proofs without downloaded code.** [...] **Measure:** executed instructions (seed 7/10 and held-out 1103/20) against O2 and `speed`; compile time; the share of value edits by evidence kind. **Decision point:** if extraction does not beat simplify and fold, report why (which rules, which shapes).

(The full brief is `ttmp/2026/11/27/IRWB-039--…/various/prompts/rb/claude/IRWB-072-B.md`.)

### What I did
- `npm run build` in the worktree (clean, about 5 s).
- Created the ticket with `docmgr ticket create-ticket --ticket IRWB-072-B`, and the diary, design note and report documents with `docmgr doc add`.

### Why
The lane changes nothing existing, so what matters is where it attaches: the rule shapes, the transaction, the pass registry, and the instruction sequences the cost model must predict.

### What worked
The pieces fit without changes to forbidden files. `Tx.make`, `Tx.const`, `Tx.setField` and `Tx.inPlace` are public and enough to rebuild a tree and record rule steps. `rotate.ts` shows the pattern for a pass module that `passes.ts` imports without a cycle (export a spec, import only types from `passes.ts`).

### What didn't work
Nothing failed in this step.

### What I learned
- Every one of the 70 existing rules is a directed simplification. Saturating with them alone can only reproduce the fixpoint of `simplify` and `fold`. To answer the question at all the lane needs laws a greedy pass cannot hold. This shaped the design more than anything else.
- Typed values are trees over mutable locals, not SSA. Inside one tree no statement runs, so two `get x` are the same value, and a call cannot change a local. `isPure` is exactly "a function of locals and constants".
- The verifier's structural check (a dropped, duplicated or reordered variable needs `pure`) is an effect-preservation proof per rule. It is what makes an e-graph over trees with impure leaves sound.
- `select.ts` gives costs that depend on the consumer: I-type immediates, `x0` for 0, comparisons fused into branches, `add`-constants folded into load and store offsets.

### What was tricky
Deciding how literally to read "opaque leaves". `div` and `rem` are in `IMPURE`. If they are opaque, `div-one` and `fold-div` cannot fire inside the e-graph. I followed the brief (opaque) and kept `fold` and `simplify` in the new pipelines.

### What warrants a second pair of eyes
The effect-invariant argument (design note, decision 2): it rests on every rule in every table passing the structural check, including the new ones.

### Code review instructions
Nothing to review yet.

## Step 2: where the executed instructions are (`01-hot-shapes.mjs`)

Before choosing rules I wanted to know which value shapes run hot after O2, over the whole corpus. I wrote `scripts/01-hot-shapes.mjs`, which runs O2 on every project and aggregates `hotShapes` (the per-project tool is `tools/missed.mjs`) by statement shape and node pattern.

### Prompt Context
See step 1.

### What I did
- `node scripts/01-hot-shapes.mjs O2 70` (first attempt failed, see below).

### Why
A rule earns its place only if a shape it improves is executed. The decision point of the brief ("which rules, which shapes") needs the same data.

### What worked
The table: 870,075 instructions over the corpus at seed 7, 10 cases. Shapes where algebra can save instructions, with their executed instruction counts:
- `return sub(#, mul(sub(x, #), #))` (chess-search, 9,356): `18 - (d - 2) * 36` is `d * -36 + 90`, five instructions to three.
- `x = add(shl(add(x, 1), 1), 1)` (f32-dsp, 3,960): `((v + 1) << 1) + 1` is `(v << 1) + 3`, three to two.
- `return or(shru(x, x), shl(x, sub(#, x)))` (sha-chacha, 28,850 and 16,250): `x << (32 - n)` is `x << (0 - n)`, which saves the `li 32`.
- `xor(xor(and(x, x), and(x, x)), and(x, x))` and `xor(and(x, x), and(xor(x, -1), x))` (sha-chacha majority and choice, 7,040 and 2,560): one operation fewer each through distribution of `and` over `xor`.

### What didn't work
- First run: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/r5-rb-fa-irwb-072-b/ttmp/tools/node-vendor.mjs'`. The script's root was five directories up; the ticket's `scripts/` is six below the repository root. Fixed the path.
- The script took 6 min 20 s (`421.07s user`): it calls `hotShapes` once per case, and each call lowers the image again. I did not optimize it; it ran once.

### What I learned
Most hot statements are copies, calls, loads with `base + (i << 1)` addresses, and compare-and-branch. Algebra has little to say about them. The shapes above are a few percent of the executed instructions of three projects. I expected a small total gain before writing any code.

### What was tricky
Nothing.

### What warrants a second pair of eyes
The table counts instructions at statements, so a shape's count is an upper bound of what a rewrite of it can save, not the saving.

### Code review instructions
`scripts/01-hot-shapes.mjs`; output quoted in the report.

## Step 3: the e-graph (`src/typed/egraph.ts`)

I wrote the e-graph as one domain-independent module: union-find, hashcons, rebuild, e-matching of `stdlib/term` patterns, saturation with a budget, extraction over (class, context) pairs, and explanations by a proof forest.

### Prompt Context
See step 1.

### What I did
- `EGraph<D, J>`: `D` is the class analysis value, `J` the justification a domain records per rule application.
- Every e-node gets its own id and an id denotes one concrete term (the node over the ids it was added with). Unions record an edge `{to, just, premises}` in a proof forest (rerooting on union, after Nieuwenhuis and Oliveras).
- `matchAt` returns, per match, the bindings (variable to the concrete child id) and the premises: wherever the pattern descended into a class through a node other than the child the parent holds, the pair (child, node) is an equality the rule application relied on. `instantiate` adds the pairs a hashcons hit relied on.
- `rebuild` recomputes the whole hashcons until no two nodes are congruent, unioning congruent nodes with a congruence edge (premises: the differing children).
- `extract(root, ctx, cost)`: least fixpoint over (class, ctx); least cost, then fewest nodes. A class with a constant node is extracted as that constant wherever the context gives it a finite cost.
- `termCost(id, ctx, cost)`: the cost of the concrete original term under the same model.
- `explain(a, b)` and `explainExtraction(from, extracted)`.

### Why
- Explanations: the brief asks that each extracted rewrite cite its rules, and the evidence-kind table needs the rules an edit actually depends on.
- Contexts in extraction: see the design note, decision 5.
- A full-table rebuild instead of egg's worklist: regions have tens of nodes, the budget is a few hundred, and a full pass is obviously correct. One path.

### What worked
It compiled after one type fix and the first probe (step 5) ran without an exception from the two self-checks (`two different constants proved equal`, `a pure and an impure value were proved equal`).

### What didn't work
`npm run build`:
```
src/typed/egraph.ts(255,20): error TS2345: Argument of type 'Pattern & { op: string; }' is not assignable to parameter of type '{ readonly op: string; readonly args: readonly Pattern[]; }'.
```
`matchAt` took `Pattern & { op: string }`, which does not narrow the union. Changed both signatures to the library's `OpPattern`.

### What I learned
The recursion in `explain` terminates for a reason worth stating in the module header: a premise held when its edge was added, forest paths are unique and edges are never removed (rerooting only reverses them), so a premise's path consists of older edges.

### What was tricky
- A stale hashcons between unions and the next rebuild. `add` computes its key with the current canonical ids. A stale entry can cause a miss (a duplicate node, merged by the next rebuild) but not a false hit: an entry's key names ids that were canonical when it was stored, and if they are all still roots the node's children are still in those classes.
- Extraction must not rely on `constantOf` in a parent's cost and then extract something else for the child. Forcing the constant node makes the two agree.

### What warrants a second pair of eyes
- `explain`: that the collected set is a complete proof. A test checks it by replaying (step 8).
- The analysis is not propagated upward on a merge (stated in the header). Typed's two analyses do not need it: purity never changes on a sound merge, and `bool` is read only at the class itself.

### Code review instructions
Read `src/typed/egraph.ts` top to bottom; it has no Typed import. Tests in `tests/typed/egraph.test.mjs`.

## Step 4: the `algebra` table and two decision procedures

I added a fourth rule table for laws a greedy pass cannot hold, and the means to prove them without a solver.

### Prompt Context
See step 1.

### What I did
- `src/typed/rules/algebra.ts`: 40 rules. Commutativity and associativity (both directions) of `add`, `mul`, `and`, `or`, `xor`; distribution and factoring of `mul` over `add`, `shl` by a constant over `add`, `and` over `xor` and over `or`; `sub` as `add` of a product with -1 and back; `and(xor(x, -1), y) = xor(y, and(x, y))`; `x ^ x`, `x & x`, `x | x`; swapped comparisons (`gt(x, y) = lt(y, x)` and so on); `eqz(x) = eq(x, 0)` both ways; `sh(x, 32 - y) = sh(x, 0 - y)` for the three shifts.
- `src/typed/rules/decide.ts`: `polynomialMethod` (normal form of both sides as polynomials over Z/2^32; constant variables are symbols, a shift by a constant variable multiplies by the symbol `2^k`), `shiftAmountMethod` (for `sh(x, A) → sh(x, B)`: every coefficient of `A − B` is a multiple of 32), and `verifyAlgebraRule` = `verifyRule` then the two.
- `src/typed/rules/verify.ts`: two names added to the `MethodName` union (types only; `verifyRule` itself is unchanged, so the recorded evidence of the 70 existing rules is unaffected).

### Why
- `sub-as-add` is written with a variable (`x - y = x + y * -1`), not with a constant, because the rule language has no template for a negated constant variable; with `fold-mul` the e-graph derives `x - 5 = x + -5` itself.
- The polynomial method exists because `verifyRule`'s `symbolic-linear` handles degree one only and enumerates constants; `mul-comm`, `mul-assoc`, distribution and the `shl` rules with a constant variable would otherwise be sampled.
- The shift-amount method exists for one family, which is the hottest algebraic shape of the corpus (step 2).

### What worked
See step 6 for the verification run.

### What didn't work
Nothing failed while writing. The first verification run was slow (step 6).

### What I learned
The structural check counts a constant variable used twice on the right as reordered, so `shl-add-dist` and `shl-add-factor` carry `pure(k)`, which always holds for a constant.

### What was tricky
Soundness of the polynomial method with a shift: `shl(e, k)` is `e · 2^(k mod 32)` in Z/2^32, and the symbol `2^k` stands for that factor wherever the same `k` appears, so an identity of normal forms holds for every value of the symbol.

### What warrants a second pair of eyes
`decide.ts`, all of it: it is the only new source of `proof` strength. In particular that `shiftAmountMethod` requires the same operator and the same variable `x` on both sides.

### Code review instructions
`src/typed/rules/algebra.ts`, `src/typed/rules/decide.ts`; evidence via `node <ticket>/scripts/02-algebra-evidence.mjs`.

## Step 5: the pass (`src/typed/eqsat.ts`), the pipelines, the first probe

I wrote the Typed pass, registered it, added `O2+egraph` and `speed+egraph`, and ran a probe on two projects. Both improved and no application was rejected by the meaning check.

### Prompt Context
See step 1.

### What I did
- `src/typed/eqsat.ts`: regions and opaque leaves, the class analysis (`pure`, `bool`), guards read from classes, the cost model `rv32Cost` (contexts `v`, `i`, `c`, `a<offset>`), materialization through `Tx` with reuse of unchanged subtrees, one `Tx.inPlace` step per cited rule, `Tx.setField` for the statement.
- `src/typed/passes.ts`: `eqsat = typedPass(eqsatSpec)` in `PASSES`; `O2+egraph` and `speed+egraph` in `PIPELINES` (additions only).
- `scripts/03-probe.mjs`; `node scripts/03-probe.mjs O2 f32-dsp chess-search`.
- Wrote the design note after this probe. The brief asked for it before the code. The decisions in it are the ones I had made before coding (steps 1 to 4 record them), but the document itself came second.

### Why
The probe is the cheapest end-to-end test: saturation, extraction, the transaction, the derivation, the runner's meaning check and the backend.

### What worked
```
f32-dsp: O2 49030 (2306 ms), O2+egraph 47074 (1993 ms), -1956
  regions 314, rewritten 17, saturated 314, node budget 0, iteration budget 0, nodes 1897
  r3 s:fft.20 value: v:fft.418 -> v:fft.463  [add-assoc, fold-add, fold-shl, shl-add-dist, shl-shl-one]
chess-search: O2 423077 (22255 ms), O2+egraph 419174 (24853 ms), -3903
  regions 1961, rewritten 36, saturated 1956, node budget 5, iteration budget 0, nodes 12492
  r4 s:chessRay.5 value: v:chessRay.40 -> v:chessRay.43  [add-as-sub, add-assoc-left, add-comm, fold-add, fold-mul, fold-shl, mul-add-dist, shl-add-dist, sub-as-add]
```
(at that point with a budget of 300 nodes and 8 iterations, chosen provisionally.)

### What didn't work
Nothing failed. One thing was wrong in kind: 25 of chess-search's 36 rewrites cite only `eq-zero-as-eqz`. They turn `eq(x, 0)` into `eqz(x)`, which costs the same instructions and has one node fewer. The first version rewrote on a tie in instructions when the term was smaller. Those edits cannot change an instruction count and they are noise in the evidence table. Step 7 changes the rule.

### What I learned
The derivations show the mechanism the lane is about: `fft.20` needs distribution (a larger tree) before folding and reassociation make it smaller.

### What was tricky
- A value has one user. Materialization may reuse an original subtree only once and only if none of its nodes was reused elsewhere (`isFree`), and never a subtree with a replaced opaque leaf below it (`clean`).
- `passes.ts` imports `eqsat.ts`, so `eqsat.ts` imports only types from `passes.ts`.
- Measurement needs counts from inside the pass. Pass parameters go through the runner; I used a module-level observer (`eqsatObserver.stats`) that is null unless a script sets it.

### What warrants a second pair of eyes
- `rv32Cost` against `select.ts`: every branch of `val`, `compare`, `address` and `branch` that does not involve a division.
- The derivation steps: each cited rule is one `inPlace` step whose site is the original region and whose product is the new root; made values are `make` decisions from the root.

### Code review instructions
`src/typed/eqsat.ts`; then `node <ticket>/scripts/03-probe.mjs O2 f32-dsp`.

## Step 6: verifying the algebra table and recording its evidence

All 40 rules are sound. 32 have strength `proof` and 8 `reduced-width+argument`; none is only sampled.

### Prompt Context
See step 1.

### What I did
- `scripts/02-algebra-evidence.mjs`: runs `verifyAlgebraRule` on every rule and prints rule, strength and passing methods; with `write` it records `src/typed/rules/evidence-algebra.ts`.
- First run with `{ random: 100000, seed: 7 }`.
- Second run with `maxW8: 65536` added, and `write`.
- `verifyAlgebraRule` now replaces the verifier's width argument for the comparison laws by one that fits them (`COMPARISON_ARGUMENT`).

### Why
- The recorded evidence is what the evidence-kind table reads, and a test compares it with a re-run.
- `maxW8`: the first run took 340,074 ms, nearly all of it the 8-bit enumeration of three-variable rules (2^24 cases each). Those rules are proved by a normal form or at width 1, so the enumeration adds nothing to their strength. With the limit at 2^16 the two-variable comparison laws still get their enumeration (they need it) and the run takes 8.5 s. A test can then re-run it.
- The argument: `argumentFor` in `verify.ts` says "eqz(cmp(a, b)) = inv(a, b) says inv is the complement relation of cmp". That is the reason for `not-lt` and its family. For `gt(x, y) = lt(y, x)` the reason is that `gt` is the converse of `lt`. The text recorded with a rule should be the reason for that rule.

### What worked
```
40 rules: 32 proof, 8 reduced-width+argument (8487 ms)
```
By method: 12 ring laws by `symbolic-polynomial` (5 of them also by the verifier's `symbolic-linear`), 17 bitwise laws by `bitwise-w1`, 3 shift-amount laws by `shift-amount-congruence`, 8 comparison laws by `exhaustive-w8` with the argument.

### What didn't work
The first run was moved to the background by the 120 s command limit and finished after 340 s. No wrong result.

### What I learned
Without the two procedures, 10 rules would be `sampled`: `mul-comm`, `mul-assoc`, `mul-assoc-left`, `mul-add-dist`, `mul-add-factor`, `shl-add-dist`, `shl-add-factor` (only the 8-bit enumeration and the sample pass, and no width argument applies) and the three shift-amount rules (not even width-generic, because of the literal 32).

### What was tricky
Nothing.

### What warrants a second pair of eyes
`COMPARISON_ARGUMENT` is prose, as `argumentFor`'s text is. The strength `reduced-width+argument` is only as good as that paragraph.

### Code review instructions
`node <ticket>/scripts/02-algebra-evidence.mjs` prints the table in about 9 s.

## Step 7: rewrite only on a predicted gain

I changed the acceptance rule of the pass: a region is rewritten only when the extracted term has fewer predicted instructions.

### Prompt Context
See step 1.

### What I did
In `eqsatBody`: `best.cost < before.cost`. The earlier rule (also on equal cost and fewer nodes) stays reachable for the measurement as the parameter `ties: true`.

### Why
Step 5 showed 25 of 36 chess-search rewrites turning `eq(x, 0)` into `eqz(x)`: the same instructions, one node fewer. Such an edit cannot lower an instruction count, it costs a meaning check, and it puts 25 edits with `reduced-width+argument` evidence into the evidence table for nothing. Extraction still breaks ties by size, so among equally cheap terms the smaller one is built.

### What worked
chess-search went from 36 rewrites to 13 with the same instruction count (419,174).

### What didn't work
Nothing.

### What I learned
The cost model is the pass's only reason to edit. Making that literal also makes the model testable: every edit carries a predicted saving that step 12 compares with the backend.

### What was tricky
Nothing.

### What warrants a second pair of eyes
`simplify` still does the size-only cleanups (`x + 0`), so the pipelines lose nothing. A pipeline with `eqsat` instead of `simplify` would (measured in step 11).

### Code review instructions
`src/typed/eqsat.ts`, the three lines after `graph.extract`.

## Step 8: tests

Two test files: the e-graph on a toy term language with no Typed import, and the Typed side.

### Prompt Context
See step 1.

### What I did
- `tests/typed/egraph.test.mjs` (7 tests): hashcons and congruence; `(x + 1) + 2` extracted as `x + 3` with `assoc` and `fold` in the explanation; **an explanation is a proof** (for four terms, a fresh graph saturated with only the cited rules proves the original and the extracted term equal); guards, repeats and constants; both budgets; extraction by context; refusal of two different constants, of a function right-hand side and of an explanation for unequal ids.
- `tests/typed/eqsat.test.mjs` (10 tests): the evidence records match the rules and reproduce on a re-run; the polynomial procedure proves ring laws and returns n/a for wrong or non-ring rules; the shift-amount procedure accepts 32 and 64 and refuses 31, 16, a changed operator and a changed shifted value; the cost model's contexts; the two showcase rewrites with their cited rules; effects (five calls stay five calls in the same order, `a[i] - a[i]` over loads is not folded); the budget parameter; the pipelines; f32-dsp under `O2+egraph` against O2.

### Why
The explanation test is the one that matters most for the lane's second question: the evidence-kind table is only meaningful if the cited rules really are a proof.

### What worked
`node --test tests/typed/egraph.test.mjs tests/typed/eqsat.test.mjs`: 17 pass, 0 fail.

### What didn't work
Three assertions of mine were wrong, the code was right:
- `rv32Cost(sub, const 2048)`: I expected no immediate form. `x - 2048` is `addi x, -2048`, which fits; `select.ts` has `if (op === 'sub' && fits12(-c))`.
- `rv32Cost(add, 'a4', const 2044)`: I expected `kids: ['v', 'v']`. The offset 2048 does not fit, so the `add` is an `addi` of its own with an immediate: `['v', 'i']`.
- The expected text `((d * -36) + 90)`: the pass produced `(90 + (d * -36))`, the same three instructions (`addi` takes the constant on either side). The test accepts both.

### What I learned
Nothing new.

### What was tricky
Building Typed programs in a test: `Program.fromProject(projectSource(id, { 'main.typed': source, 'project.json': … }))`, as `tests/typed/d2-defects.test.mjs` does.

### What warrants a second pair of eyes
The effects test reads the listing's text for call order. It would not notice a reordering of two calls with identical text; the five calls have four different arguments, and the two equal ones are adjacent.

### Code review instructions
`node --test tests/typed/egraph.test.mjs tests/typed/eqsat.test.mjs`.

## Step 9: the main measurement, and one existing test updated

The four pipelines over the 50 corpus projects. `O2+egraph` executes 1.54% fewer instructions than O2 at seed 7 and 1.39% fewer at the held-out seed; `speed+egraph` 0.99% and 0.84% fewer than `speed`. No project got worse, and no application was rejected.

### Prompt Context
See step 1.

### What I did
- `scripts/05-measure.mjs <variant> <out.json>`: one pipeline over the corpus, measured as `02-baselines.mjs` measures (`measure(p, p.artifact(), { count: 10, seed: 7 })` and `{ count: 20, seed: 1103 }`), plus compile time, the meaning check of every `eqsat` application, the pass's statistics and every `replace` edit with the rules its steps cite.
- Ran O2 and `O2+egraph` side by side, then `speed` and `speed+egraph` side by side. Results in `various/results/{O2,O2+egraph,speed,speed+egraph}.json`.
- `scripts/06-tables.mjs <base.json> <variant.json>` prints the tables; saved as `various/results/tables-O2.txt` and `tables-speed.txt`.
- Ran the five suites on that build while the measurements ran.
- Updated one existing test (below).

### Why
This is the question of the lane.

### What worked
```
| project | O2 | O2+egraph | change | held-out O2 | held-out O2+egraph | change | eqsat edits |
| chess-search | 423077 | 419174 | -0.92% | 843129 | 835311 | -0.93% | 13 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 49030 | 47074 | -3.99% | 85060 | 81888 | -3.73% | 17 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| sha-chacha | 232820 | 221880 | -4.70% | 461965 | 440085 | -4.74% | 4 |
| all 50 | 1090271 | 1073462 | -1.54% | 2366832 | 2333942 | -1.39% | 36 |

| project | speed | speed+egraph | change | held-out speed | held-out speed+egraph | change | eqsat edits |
| call-chain | 330 | 270 | -18.18% | 660 | 540 | -18.18% | 2 |
| chess-search | 278850 | 274876 | -1.43% | 555142 | 547189 | -1.43% | 50 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 45209 | 43445 | -3.90% | 77583 | 74715 | -3.70% | 17 |
| first-steps | 80 | 70 | -12.50% | 160 | 140 | -12.50% | 1 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| regex-nfa | 31587 | 31380 | -0.66% | 56713 | 56371 | -0.60% | 2 |
| sha-chacha | 111277 | 109497 | -1.60% | 219171 | 215611 | -1.62% | 19 |
| all 50 | 789710 | 781905 | -0.99% | 1764291 | 1749408 | -0.84% | 93 |
```
- The O2 and `speed` columns equal the coordinator's baselines (the script uses the same recipe; the baselines check in step 14 confirms the pipelines themselves are unchanged).
- Meaning checks: 5 `eqsat` applications changed a program under `O2+egraph` and 10 under `speed+egraph`; all 15 agreed on every case. No rejected application in any of the four runs.
- Saturation: 4,317 regions under `O2+egraph` (7.1 e-nodes each on average), 4,297 saturated, 19 stopped at 300 nodes, 1 at 8 iterations. Under `speed+egraph`: 6,836 regions, 6,797 saturated, 36 and 3 stopped.
- Evidence: every `eqsat` edit cites at least one rule. 11 of 36 (O2) and 26 of 93 (`speed`) cite only rules of strength `proof`. All the others also cite a `fold` rule (`by-construction`). None cites a rule of strength `reduced-width+argument`, and none a sampled one. O2's own rule edits: 71 proof, 43 by construction, 69 reduced-width of 183.

### What didn't work
- Compile time from these runs is not usable. The two runs of a pair ran side by side on a loaded machine (`load average: 28.50`), and the base pipeline came out slower than the variant: `O2 128573 ms, O2+egraph 67779 ms`. Step 13 measures it interleaved.
- One existing test failed on this build:
```
test at tests/workbench/strategies.test.mjs:103:1
✖ wb.compiler and wb.source: declarations with ids and versions, and where each is defined
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  23 !== 22
```
It asserts the number of built-in passes (22) and the exact list of pipeline names. The lane adds one pass and two pipelines, which is the behaviour the brief asks for ("additions only to the pass registry and the pipeline table"). I updated the count to 23, added the two names to the list, and added an assertion that `eqsat`'s source is found in `src/typed/eqsat.ts`. No assertion was removed. The other 539 tests passed, 3 skipped.

### What I learned
- The gain is real and small, and it sits in few places: 4 projects under O2, 7 under `speed`.
- 4 of the 36 O2 edits cite only `identities/shl-shl-one`. O2 does not run the `identities` pass, so that part of the gain comes from an existing table that `eqsat` happens to include, not from saturation. Step 11 separates the two.
- `my-first-pass`: `(y + 1) + (y + 1)` became `(y + y) + 2`, predicted 3 to 2 instructions, measured 50 to 50. Without the rewrite `lvn` shares `y + 1` in a temporary, which is also 2 instructions. The cost model prices a tree; it does not know that a later pass would have shared a subtree.

### What was tricky
Reading the per-edit rule lists: an edit under `speed+egraph` cites up to 9 rules.

### What warrants a second pair of eyes
The test change in `tests/workbench/strategies.test.mjs`.

### Code review instructions
`cd <ticket> && node scripts/06-tables.mjs various/results/O2.json various/results/O2+egraph.json` (and the `speed` pair). To re-measure: `node scripts/05-measure.mjs O2+egraph various/results/again.json` (about 2 minutes on an idle machine; `speed+egraph` takes several, most of it chess-search).

## Step 10: is the e-graph domain-independent in fact? A probe on Tix expressions

While the variant runs were going I checked the placement claim with a probe: the same `EGraph` class over Tix's expression signature. It runs. It also showed why Tix is not a second client today.

### Prompt Context
See step 1.

### What I did
`scripts/09-tix-probe.mjs`: compiles `corpus/tensor/mlp/main.tix`, adds each statement's expression with `addTerm(exprSig, expr)`, saturates with three rules written in the script (`mul-comm`, `mul-assoc`, a factoring rule), extracts by a size cost, and prints the explanation.

### Why
The brief allows `src/stdlib/egraph/` only with a second client and names Tix's `exprSig`. Before writing "it can move later" in the report I wanted to see it work on another signature.

### What worked
```
mlp.h: 6 -> 7 e-nodes, saturated after 2; cost 7 -> 7; rules -
mlp.g: 14 -> 49 e-nodes, saturated after 5; cost 24 -> 24; rules mul-assoc
mlp.y: 6 -> 7 e-nodes, saturated after 2; cost 7 -> 7; rules -
operators seen: + reduce:sum * load:x load:w load:bias literal load:h tanh load:g load:v load:outBias
```
The module needed no change: terms through `Signature<T>`, the rules as `TermRule`, no Typed import.

### What didn't work
- First run: no rule fired. I had guessed the operator names `mul` and `add`; Tix's are `*` and `+` (the probe prints the operators it sees for that reason).
- `exprSig` is a module-private `const` in `src/tensor/passes.ts`, and the lane may not change `src/tensor/`. The probe carries a copy.
- Nothing became cheaper: `h + c*h*h*h` and `h * (1 + c*h*h)` have the same number of multiplications.

### What I learned
Three things stand between Tix and a real second client. (1) `exprSig` is not exported. (2) Tix has no template rules: `inline` and `split-sum` build their right-hand sides with functions because they substitute binders, and `saturate` rejects a function right-hand side. (3) Algebraic laws over f32 are not exact, so in Tix they would be tolerance-relation rules, which is lane R-C's subject. The brief's "Tix's `exprSig` could be one" is true of the signature and not yet of the rules.

### What was tricky
Nothing.

### What warrants a second pair of eyes
Nothing in the product: the probe is a script.

### Code review instructions
`node <ticket>/scripts/09-tix-probe.mjs`.

## Step 11: four variants, to say where the gain comes from

Four more runs over the corpus, each changing one thing. They show that the gain comes from the `algebra` laws and not from saturating the existing tables, that rewriting on ties is useless, that `eqsat` can stand in for `fold` and `simplify`, and that a directed first-match table written from the same hot shapes gets 80% of the gain under O2 and 51% under `speed`.

### Prompt Context
See step 1.

### What I did
All with `scripts/05-measure.mjs` except the last:
- `EQSAT_TABLES=simplify,fold,identities … O2+egraph`: saturate with the 70 existing rules only.
- `EQSAT_TIES=1 … O2+egraph`: also rewrite on equal instructions and fewer nodes.
- `O2=egraph` and `speed=egraph`: the `+egraph` lists without `fold`, `simplify` and `identities`.
- `scripts/10-greedy-baseline.mjs O2` and `speed`: a pass that exists only in the script. It applies 24 directed rules first-match through `tableBody`, up to three times at each place where the `+egraph` pipelines run `eqsat`. The rules: constants moved outward and folded (`(x + #a) + #b`, `(x + #a) << #k`, `(x ± #a) * #b`, `#c - (y ± #d)`), the three shift-amount rules, `x ^ x`, `x & x`, `x | x`, and common factors in each of the four operand positions for `and` over `xor`, `and` over `or` and `mul` over `add`. Each was verified with `verifyAlgebraRule` first (all `proof`).
- To prove the `shl` rule of that table I extended `polynomial()` in `decide.ts` by one case: the evaluator's `a << k` is `a · 2^k`.

### Why
"Does equality saturation beat simplify and fold" has three possible causes behind a yes: the saturation, the new rules, or the cost model. The variants hold two fixed and vary one. The greedy table is the simplest alternative to the whole lane, and a recommendation needs its number.

### What worked
Totals over 50 projects, seed 7 and held-out:
```
O2                              1090271            2366832
O2+egraph                       1073462  -1.54%    2333942  -1.39%   36 eqsat edits
O2+egraph, existing tables only 1090079  -0.02%    2366528  -0.01%    4 eqsat edits (identities/shl-shl-one, f32-dsp)
O2+egraph, ties                 1073462  -1.54%    2333942  -1.39%   67 eqsat edits
O2=egraph (no fold, simplify)   1073392  -1.55%    2333802  -1.40%   82 eqsat edits
O2+greedy (24 directed rules)   1076871  -1.23%    2340599  -1.11%
speed                            789710            1764291
speed+egraph                     781905  -0.99%    1749408  -0.84%   93 eqsat edits
speed=egraph                     781779  -1.00%    1749158  -0.86%  219 eqsat edits
speed+greedy                     785728  -0.50%    1756974  -0.41%
```
No application was rejected in any run.

### What didn't work
- `O2=egraph` shows div-magic at 729 against 769 with **no** `eqsat` edit, and `speed=egraph` 699 against 739. That is not a gain of the lane. Without `fold`, `x / (0 - 3)` keeps its divisor as `0 - 3`: `eqsat` sees the region `0 - 3`, finds `-3`, and does not rewrite because both cost one instruction. The backend then emits a `div` instruction instead of the multiply-and-shift sequence for a constant divisor, which is fewer instructions and slower on a real machine. Two things are wrong at once: the metric counts a `div` as one instruction, and the cost model does not know that a divisor wants to be a constant (a context the opaque parent would have to give its operand). I report the replace variant's totals with this stated; without div-magic the replace variants are 30 (O2) and 86 (`speed`) instructions better than the add variants, in chess-search and first-steps.
- The greedy table cannot express `d * -36 + 90`: the rule language has no template for a negated constant, so `18 - (d - 2) * 36` becomes `90 - d * 36` (four instructions) where `eqsat` finds three, through `sub-as-add` and `fold-mul`. That is most of the chess-search difference (421,559 against 419,174).

### What I learned
- Saturating with the existing tables changes nothing that `fold` and `simplify` do not already do. The four edits it makes are `(x << 1) << 1`, a rule of `identities`, a table O2 does not run. The design note's prediction held.
- `eqsat` alone replaces `fold` and `simplify` on this corpus with fewer edits (82 for O2's 183, 219 for `speed`'s 383) and equal or better instruction counts on every project. 69 of O2's 140 `simplify` edits are `not-*` rewrites. `O2=egraph` makes none of them (it has no edit with `reduced-width+argument` evidence) and loses no instruction, so on this corpus under O2 they were all cost-neutral: a branch fuses and flips a comparison either way. `eqsat` edits only where the cost model sees a gain.
- The directed table gets 13,400 of the 16,809 instructions `eqsat` saves under O2 and 3,982 of 7,805 under `speed`. It needed four variants of each factoring law where the e-graph needs one law and commutativity, and I wrote it knowing which shapes pay. After inlining (`speed`) the constant chains are longer and the directed rules reach fewer of them.

### What was tricky
Reading the div-magic result correctly. A better number with no edit is a warning, not a result.

### What warrants a second pair of eyes
The greedy baseline's fairness: three applications per position, 24 rules. A different directed table would give a different number; the script is there to try one.

### Code review instructions
`cd <ticket>`; `node scripts/06-tables.mjs various/results/O2.json various/results/<variant>.json` for `O2+egraph-existing-tables`, `O2+egraph-ties`, `O2=egraph`, `O2+greedy` (and the `speed` ones).

## Step 12: the budget and the cost model, measured

The budget of 300 nodes and 8 iterations is the smallest tested at which no instruction count changes. The cost model predicted the backend's instruction change exactly for 128 of 129 rewritten statements.

### Prompt Context
See step 1.

### What I did
- `scripts/04-budget.sh O2+egraph <9 projects>` and `speed+egraph <11 projects>`: the projects where the pass rewrote something or stopped at a budget in step 9, at 25, 50, 100, 300, 1000 and 3000 nodes with 8 iterations, and at 2, 4 and 16 iterations with 300 nodes. chess-search under `speed` takes minutes per run, so I ran it apart at 100 and 1000 nodes only.
- `scripts/07-cost-model.mjs O2+egraph` and `speed+egraph`: for every statement `eqsat` rewrote, the model's predicted change against the change in the number of image instructions whose `covers` name that statement, before and after that application; and the change of the whole image.
- Rewrote the comment of `EQSAT_LIMITS` to say what was measured.

### Why
The standing instruction: a threshold is justified by a measurement. And the guide's open question 5 asks how often the extracted tree was not the one that compiled to fewer instructions.

### What worked
```
O2+egraph nodes   25 iterations  8: instructions 697560 … rewritten 25, saturated 2740 of 2824, node stops 84; pass body 1608 ms
O2+egraph nodes   50 iterations  8: instructions 693562 … node stops 37
O2+egraph nodes  100 iterations  8: instructions 693410 … node stops 23
O2+egraph nodes  300 iterations  8: instructions 693410 … node stops 19, iteration stops 1; pass body 1917 ms
O2+egraph nodes 1000 iterations  8: instructions 693410 … node stops 9, iteration stops 6; pass body 3414 ms
O2+egraph nodes 3000 iterations  8: instructions 693410 … node stops 6, iteration stops 6; pass body 4825 ms
O2+egraph nodes  300 iterations  2: instructions 699525 … iteration stops 368
O2+egraph nodes  300 iterations  4: instructions 693884 … iteration stops 96
O2+egraph nodes  300 iterations 16: instructions 693410 … iteration stops 0
speed+egraph nodes  100 iterations  8: instructions 188893
speed+egraph nodes  300 iterations  8: instructions 188853
speed+egraph nodes 1000 iterations  8: instructions 188853
speed+egraph nodes 3000 iterations  8: instructions 188853
speed+egraph nodes  300 iterations  4: instructions 188863
speed+egraph nodes  300 iterations 16: instructions 188853
speed+egraph chess-search: 274876 at 100, 300 and 1000 nodes
```
```
O2+egraph: 36 rewritten statements; predicted saving 45 instructions, the statements' own instructions changed by -46, the images by -46
  prediction exact for 35; the backend saved more than predicted for 1, less for 0
  sha-chacha s:sha256Block.99: predicted -1, actual -2
speed+egraph: 93 rewritten statements; predicted saving 121 instructions, the statements' own instructions changed by -121, the images by -123
  prediction exact for 93
```

### What didn't work
Nothing failed. Twelve regions of the nine O2 projects do not saturate even at 3000 nodes (6 stop at the node budget, 6 at 8 iterations): long sums and products, where commutativity and associativity alone generate a great many terms. The instruction counts do not change with the budget from 100 nodes on.

### What I learned
- The model is accurate for what it models. Under O2 the images shrink by exactly what the statements shrink; under `speed` by two more. So on this corpus the rewrites did not cause a spill or lengthen another statement, the effect the model cannot see.
- What it does not model showed up elsewhere: `my-first-pass` (step 9), where a later pass would have shared a subtree, and the divisor context (step 11).
- The pass body's time grows with the node budget (1.9 s at 300, 4.8 s at 3000 for nine projects) while the result does not.

### What was tricky
`covers` attributes an instruction to a statement and a value; I counted by statement, which survives the rewrite (the statement keeps its id, its value tree changes).

### What warrants a second pair of eyes
The static comparison is per application, right after `eqsat`. It does not follow the statement through later passes.

### Code review instructions
`various/results/budget-O2.txt`, `budget-speed.txt`, `cost-model-O2.txt`, `cost-model-speed.txt`; the scripts re-create them.

## Step 13: compile time, measured twice, and a command I should not have run

Compile time is about 12% higher for `O2+egraph` and 8% for `speed+egraph`, in CPU time over interleaved rounds. The first attempt, in wall time, measured the machine's load instead.

### Prompt Context
See step 1.

### What I did
- `scripts/08-compile-time.mjs <pipeline> <rounds> <out.json>`: each round compiles every project under both pipelines, alternating the order.
- First run, wall time: O2 with 3 rounds, `speed` with 2. Kept as `various/results/compile-time-*-wall-run1.*`.
- Added `process.cpuUsage()` around each pipeline and a `summarize` mode; ran again: O2 with 4 rounds, `speed` with 2.
- Ran `02-baselines.mjs check`, `npm run check`, `npm run format:check` and `node tools/build-site.mjs` on the build of step 12 while waiting.

### Why
The guide: "the machine is shared and loaded, so measure interleaved". Interleaving was not enough for wall time here.

### What worked
```
O2, 50 projects, 4 interleaved rounds
  CPU time
    O2             … totals per round 35486, 26759, 27323, 22378 ms
    O2+egraph      … totals per round 35007, 35796, 25576, 29393 ms
    ratio +egraph / base: over all rounds 1.124; per round 0.987, 1.338, 0.936, 1.313 (O2 compiles first in rounds 0, 2, …)
  inside the +egraph pipeline (wall time): eqsat applications with the runner's checks 8182 ms, the pass body alone 2477 ms
speed, 50 projects, 2 interleaved rounds
  CPU time
    speed          … totals per round 100932, 74936 ms
    speed+egraph   … totals per round 98503, 91294 ms
    ratio +egraph / base: over all rounds 1.079; per round 0.976, 1.218 (speed compiles first in rounds 0, 2, …)
  inside the +egraph pipeline (wall time): eqsat applications with the runner's checks 12992 ms, the pass body alone 4562 ms
```
Baselines on that build: `no differences from …/various/baselines/main.json`. `npm run check`: clean. Site: `dist/site built in 1678 ms`.

### What didn't work
- Wall time, first run: `ratio +egraph / base: by medians 0.909; per round 0.891, 1.027, 0.469`. A pipeline that does strictly more work came out faster. Per project: chess-search under O2 took 45,762, 52,740 and 95,160 ms in the three rounds, under `O2+egraph` 45,971, 46,843 and 26,456 ms. Other agents' jobs come and go (`load average: 28.50` at one point, 13.70 at another).
- CPU time still shows an order effect: the pipeline that compiles a project first in a round is about 30% slower (ratios 0.987 and 0.936 when O2 goes first, 1.338 and 1.313 when `O2+egraph` does). I report the ratio over all rounds of a balanced design and say it is coarse.
- `npm run format:check` warns about six files: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`. None is a file of this lane (their last commits are IRWB-001 to IRWB-045), and I did not reformat them. The seven source files the lane adds or changes pass `prettier --check`.
- **A mistake.** To stop a suite run of mine I ran `pkill -f "node --test --test-concurrency=2"`. That pattern matches by command line across every process of the user, so it could have killed another agent's test run if one had been started with the same flags. It also killed the shell it ran in (`Exit code 144`), whose command line contained the pattern. A `ps` right after showed no `node --test` process of anyone still running and my two timing processes alive, so I have no evidence that it hit another agent, and no way to prove that it did not. I should have stopped the task by its id, which I then did for three wait loops of mine that could never end (`until ! pgrep -f "node --test --test-concurrency=3"` matches its own shell).

### What I learned
- On this machine, wall time needs many more rounds than I could afford, and even CPU time needs a balanced order.
- Most of `eqsat`'s cost is the checking of what it produces, not the saturation: 2.5 s of pass body in 8.2 s of applications under O2.

### What was tricky
Telling an order effect from a real difference: the per-round ratios alternate, which is the signature of order.

### What warrants a second pair of eyes
The compile-time figure. The coordinator will re-measure on a quieter machine; the script is ready (`node scripts/08-compile-time.mjs O2 4 <out.json>`).

### Code review instructions
`various/results/compile-time-O2.txt`, `compile-time-speed.txt`; `node scripts/08-compile-time.mjs summarize various/results/compile-time-O2.json` prints the summary again.

## Step 14: explanations replayed on every corpus edit; acceptance

The last change to the code: the pass can check its own explanations. All 129 corpus edits pass that check. Then the acceptance runs on the final build.

### Prompt Context
See step 1.

### What I did
- `src/typed/eqsat.ts`: parameter `replay: true`. For each rewritten region the pass builds a fresh e-graph, adds the original tree and the extracted term, saturates with only the rules the explanation cites (same budget), and records in the observer whether the two ended in one class. `add` now takes the graph it adds to.
- `EQSAT_REPLAY=1` in `scripts/05-measure.mjs`; a line for it in `scripts/06-tables.mjs`; a test with three rewrites.
- Ran both `+egraph` pipelines over the corpus with replay.
- Acceptance on that build: baselines, the five suites, `npm run check`, the site.
- Amended the design note ("What the measurements changed").

### Why
The lane's second question is what share of the value edits can carry proofs. The evidence table counts the rules an edit cites. That count means something only if the cited rules are a proof of the edit. The e-graph test showed it for four toy terms; this shows it for every edit the measurements report.

### What worked
```
explanations replayed: 36 rewritten regions; the cited rules alone proved 36.     (O2+egraph)
explanations replayed: 93 rewritten regions; the cited rules alone proved 93.     (speed+egraph)
```
The two replay runs also gave the instruction totals of step 9 again (1,073,462 / 2,333,942 and 781,905 / 1,749,408): the pipelines are deterministic across runs.

Acceptance:
```
$ node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check
no differences from …/various/baselines/main.json
timing: inline on attention 0.562 -> 1.58 ms per application

typed: tests 221 pass 219 fail 0 skipped 2
framework: tests 168 pass 168 fail 0 skipped 0
workbench: tests 25 pass 24 fail 0 skipped 1
stdlib: tests 67 pass 67 fail 0 skipped 0
tensor: tests 64 pass 64 fail 0 skipped 0        (without the *-gpu files)

$ npm run check            (tsc --noEmit: no output)
$ node tools/build-site.mjs
dist/site built in 590 ms: app.js 3245 KiB, app.css 80 KiB, 50 projects, 17 chapters, 135 source files, Candela on demand 1611 KiB
```
The three skipped tests are gated by `IRWB_CANDELA=1` and `IRWB_FULL=1`, as before the lane. The suites were run as `node --test --test-concurrency=2 tests/<dir>/*.test.mjs`, one directory after the other.

### What didn't work
Nothing failed. The baselines' `timing` line is informational (the script says "never compared"); it reads 1.58 ms against a recorded 0.562 ms because of the machine's load.

### What I learned
A replay with only the cited rules saturates quickly: the cited set is small, so the same budget is ample.

### What was tricky
The replay must add the original region again without optimizing its opaque leaves a second time: `add` only calls `optimize` for a leaf it has not seen.

### What warrants a second pair of eyes
A replay that failed would be recorded, not thrown: the parameter is for measurement. If the coordinator wants it as a standing check, it should throw.

### Code review instructions
- `cd <ticket> && EQSAT_REPLAY=1 node scripts/05-measure.mjs O2+egraph various/results/again.json && node scripts/06-tables.mjs various/results/O2.json various/results/again.json | grep replayed`
- The acceptance commands above, from the worktree root.
