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
- `src/typed/rules/algebra.ts`: 39 rules. Commutativity and associativity (both directions) of `add`, `mul`, `and`, `or`, `xor`; distribution and factoring of `mul` over `add`, `shl` by a constant over `add`, `and` over `xor` and over `or`; `sub` as `add` of a product with -1 and back; `and(xor(x, -1), y) = xor(y, and(x, y))`; `x ^ x`, `x & x`, `x | x`; swapped comparisons (`gt(x, y) = lt(y, x)` and so on); `eqz(x) = eq(x, 0)` both ways; `sh(x, 32 - y) = sh(x, 0 - y)` for the three shifts.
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
