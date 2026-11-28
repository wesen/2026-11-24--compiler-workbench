---
Title: 'Design note: equality saturation over Typed value trees'
Ticket: IRWB-072-B
Status: active
Topics:
    - research
    - framework
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T09:48:35.853528373-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: equality saturation over Typed value trees

The decisions below were made before the code was written, but this note was written down only after the first version ran (diary step 5 says so; the brief asked for the note first). Where a measurement later changed a decision, the amendment is marked.

## The question

Does equality saturation over Typed's value trees, with the verified rules and extraction by an RV32 cost model, execute fewer instructions than today's `simplify` and `fold`? What share of its value edits rest on proofs?

## Supported input

Any `typed.blocks` revision the existing passes accept. The pass reads statements' `value`, `cond` and `addr` trees. It rewrites only the **pure region** of a tree (below). Rules are `stdlib/term` rules whose right-hand side is a template; a rule whose right-hand side is a function is rejected by `saturate` with an ordinary error.

## What the existing tables can and cannot do in an e-graph

The 70 existing rules are all directed simplifications: each makes a tree smaller or equal (`x + 0 → x`, constant folding, `x * 2^k → x << k`). A set of rules like that is close to confluent, so saturating with them and extracting the cheapest term gives what the greedy passes give at their fixpoint. Equality saturation can only win with rules a greedy pass cannot hold: commutativity and associativity (they loop), distribution (it grows the tree). So the lane adds a fourth table, `algebra` (`src/typed/rules/algebra.ts`), of such laws, each verified. Without it the answer to the question is "no difference", by construction.

- Simplest alternative: the three existing tables only. Rejected: it cannot differ from the fixpoint of `simplify` and `fold` except through rule order, and those tables have no order conflicts that cost instructions.

## Decisions

1. **Placement: `src/typed/egraph.ts`, domain-independent.** The e-graph imports only `stdlib/term`'s rule shapes and `Signature`. Typed is its only client, so by the library's admission rule (a named algorithm, two clients, a test) it does not go into `src/stdlib/`. Simplest alternative: put it in `src/stdlib/egraph/` now and name Tix's `exprSig` as the second client. Rejected: the brief forbids changing `src/tensor/`, so the second client would be a test, not a compiler.
2. **Effects: opaque leaves plus the `pure` guards.** A value that is impure (`IMPURE` in `analyses.ts`: call, load, load16u, div, rem, caddr, result) or a `tuple` is one e-node named by its value id. It is never matched by an operator pattern and never equal to another leaf. Its operands are regions of their own. Rules reach it only through variables, and every rule passes the verifier's structural check (a variable dropped, duplicated or reordered needs `pure`). Induction over rule applications: every term of an e-class contains the same opaque leaves, once each, in the same order. So extraction cannot change effects. The class analysis `pure` (no opaque leaf below) is what a `pure` guard reads; a merge of a pure and an impure class throws. Simplest alternative: saturate only trees with no impure node at all. Rejected: it loses `call() + 0 → call()` and every tree with a load in it, which is most address arithmetic.
   - `div` and `rem` could be ordinary e-nodes with `pure = false` (the invariant covers them). The brief says opaque, so they are; the cost is that `div-one`, `fold-div` and `fold-rem` do not fire in `eqsat`, which is why the new pipelines keep `fold` and `simplify`.
3. **One e-graph per region, not per function.** A region is small (a statement's tree), saturation is bounded by a budget, and no equality crosses a statement (a local may change between statements). Simplest alternative considered: one graph per block with locals versioned. Later.
4. **Explanations by a proof forest.** Every e-node id denotes one concrete term. Every union records an edge (rule application or congruence) with the equalities it relied on as premises. `explain(a, b)` collects the rule applications on the forest path and of the premises, recursively. Simplest alternative: cite every rule that fired in the region's graph. Rejected: it over-states the rules an edit depends on, and the evidence-kind table would then under-state the share of edits that rest on proofs.
5. **Extraction over (class, context).** The instructions a value costs depend on its consumer: a 12-bit constant is free as an I-type immediate and one `addi` in a register; a comparison is free when it fuses into a branch. The cost model returns, for a node in a context, its own cost and the context of each child; extraction is a least fixpoint over (class, context) pairs. Simplest alternative: one cost per operator. Rejected: it cannot see the immediates, and the immediates are where constant reassociation pays (`(v << 1) + 3` is two instructions because 3 is an immediate).
6. **Rewrite only on a predicted gain.** A region is rewritten when the extracted term has fewer predicted instructions. (Amended in step 7: first version also rewrote on equal instructions and fewer nodes.)
7. **New pipelines, additive.** `O2+egraph` and `speed+egraph`: the base pipeline with `eqsat` after each `simplify` and after the last substitution pass. `fold` and `simplify` stay (decision 2). The script also measures a replacing variant (`eqsat` instead of `fold` and `simplify`) to answer whether saturation subsumes them.
8. **Proofs without a solver.** New rules go through `verifyRule` and two decision procedures written here (`src/typed/rules/decide.ts`): a polynomial normal form over Z/2^32 (a generalization of the verifier's `symbolic-linear`), and congruence of shift amounts modulo 32. Both are sound and incomplete. Simplest alternative: sample. Rejected: the brief's standard is that no rule is only sampled.

## Budget

`maxNodes` and `maxIterations` per region. The values are set from a measurement (script `04-budget.sh`): the smallest budget at which the corpus instruction counts stop changing. Measured (diary step 12): 300 nodes and 8 iterations. The counts are the same at 1000 and 3000 nodes and at 16 iterations; 100 nodes loses 40 instructions under `speed`, and 4 iterations loses on both pipelines.

## What the measurements changed

- Decision 6 (step 7): the first version also rewrote a region on equal instructions and fewer nodes. That made 31 more edits under O2 and changed no instruction count, so the pass rewrites only on a predicted gain.
- Decision 7 (step 11): the replacing variants are equal or better than the additive ones on every project. I kept the additive pipelines as the ones in `PIPELINES`, because `div` and `rem` are opaque to `eqsat` and one of the replacing variants' gains (div-magic) is an artefact of the instruction-count metric.
- Decision 4 (step 14): explanations are checked by replay. The pass has a `replay` parameter; all 129 corpus edits replay.

## Later

- A context for the operands of opaque values: a divisor wants to be a constant (the backend has a sequence for it), and the model does not say so.

- An e-graph per block or function with versioned locals (equalities across statements; subsumes `lvn`).
- `div`/`rem` as impure e-nodes, so `eqsat` can replace `fold` and `simplify` outright.
- Propagating analysis data upward on merges (egg's `modify`), needed for an analysis such as value ranges.
- A cost model that sees registers (spills) and block frequency.
- Moving `egraph.ts` to `src/stdlib/egraph/` with Tix's `exprSig` as second client.
- The `algebra` table in the workbench's rules listing (`rules/listing.ts`'s `RULE_SETS`).
- Rule families with computed constants on the left (`sh(x, #k - y)` for any `k ≡ 0 mod 32`): needs a guard form the rule language lacks.
