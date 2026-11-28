---
Title: 'Design note: equality saturation over Typed value trees'
Ticket: IRWB-072-A
Status: active
Topics:
    - framework
    - research
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/typed/egraph.ts
      Note: the domain-independent e-graph (new)
    - Path: src/typed/eqsat.ts
      Note: Typed's eqsat pass spec, analysis and RV32 cost model (new)
ExternalSources: []
Summary: "Written before the code: the e-graph, the eqsat pass, the cost model, the soundness argument for effects, and what is measured."
LastUpdated: 2026-11-28T10:00:00-05:00
WhatFor: "The design the R-B cell set out to build, and its decisions with their simplest alternatives."
WhenToUse: "Read before the code of src/typed/egraph.ts and src/typed/eqsat.ts."
---

# Design note: equality saturation over Typed value trees

## The question

Does equality saturation over Typed's value trees, with the verified rule tables and extraction by an RV32
cost model, beat today's greedy `fold` and `simplify` on executed instructions, and what share of its value
edits can carry proofs?

## Supported input domain

One e-graph per **statement field** (`value`, `cond`, `addr`) of a `typed.blocks` revision: a tree (values have
one user). Every operator of `ValueOp` may occur. The rules are first-order `TermRule`s over `stdlib/term`
patterns (`var`, `const`, `constVar`, `same`, `op`) with Typed's four guards (`pure`, `pow2`, `boolean`,
`noTrap`) and templates whose constants are Typed's `Num` (a number, `log2 k`, `eval op args`). Nothing else.

## The e-graph (`src/typed/egraph.ts`, domain-independent)

egg's structure (Willsey et al., POPL 2021), small and plain:

- **e-nodes** `{op, attr, kids: ClassId[]}`; `attr` is the domain's own data as text (Typed: type and
  immediate). **Union-find** over class ids; a **hashcons** from the canonical e-node to its class.
- **e-class analysis** (egg §4): a domain value per class with `make(node)` and `merge(a, b)`, kept up to date
  through `rebuild`. Typed's: the class's constant (if any), whether it is pure, whether it is a comparison.
- **e-matching** of `stdlib/term` patterns by backtracking over each class's e-nodes; guards are the domain's
  callback over the bound classes' analysis data.
- **rebuild** restores congruence after each iteration's unions (egg's deferred rebuilding).
- **saturation** in egg's iteration order: collect every match of every rule on the current graph, apply them
  all, rebuild; stop when an iteration adds nothing, or at the node or iteration budget.
- **extraction** bottom-up by a domain cost function that sees the child classes' best costs and data.
- **explanations** (egg's proof forest, Flatt et al., FMCAD 2022, simplified): every term added gets a term
  id; every union is an edge of a forest between two term ids, labelled by the rule application (with the
  equalities its match relied on) or by congruence. `explain(a, b)` walks the forest path and expands
  congruence edges child by child, returning the rule applications that prove `a = b`.

It imports only `stdlib/term`'s types. Placement: `src/typed/` because it has one client; the library's
admission rule asks for two. Tix's `exprSig` would be the second, but `src/tensor/` is outside this lane's
scope (Later).

**Simplest alternative:** run the existing greedy passes to a fixpoint in every order (an ordering search per
tree). It answers "does order matter" but not "does a locally worse step pay", and it is exponential in the
number of passes; the e-graph represents all orders at once, which is the point of the question.

## Effects: what an e-graph may assume

An e-graph assumes equal terms can replace each other anywhere. Typed's trees are not all referentially
transparent: `call`, `load`, `load16u`, `div`, `rem`, `caddr` and `result` (analyses.ts `IMPURE`) may trap,
read memory, or read the latest call's results.

**Decision:** an impure node is an **opaque occurrence**: its e-node's `attr` carries the original value id,
so two occurrences are never hashconsed together and never congruent, and its class is impure (Typed's
analysis: a class is pure iff every e-node in it is pure, merged by AND). Its operands are ordinary classes
(rewritten normally), and the verified rules may still match it by operator (`div(x, 1) → x`, `fold-div`).

Why this is sound with the existing rules: the verifier's structural check (`verify.ts`, `structuralProblem`)
admits a rule only if every variable that is dropped, duplicated or reordered is guarded `pure`. So every rule
application preserves, for each impure occurrence bound under a variable, its multiplicity and its order; a
rule that drops a variable is applied only when the class's analysis says pure. By induction every term in a
class has the same sequence of impure occurrences, and extraction, which picks one term per class, keeps them.
The pass also **checks** this on every extracted tree (each occurrence at most once, in the original order) and
keeps the original tree if it fails, so a wrong argument shows up as a counted refusal, not a wrong program.

**Simplest alternative:** cut the tree at every impure node, making the whole impure subtree a leaf. It loses
rewrites `simplify` does today (`load(add(p, 0))`, `fold-div`), so the comparison with O2 would measure the
cut, not saturation.

## The pass `eqsat` (`src/typed/eqsat.ts`, registered in `PASSES`)

Per function, per statement field: add the tree to a fresh e-graph, saturate with the rule tables, extract by
the cost model, and if the extracted tree is strictly cheaper (instructions, then nodes) and differs from the
original, build it through the function's `Tx` and set the field (`tx.setField`, a `replace` edit).

Derivation steps: for each position of the extracted tree, the explanation between the original term at that
position and the extracted one gives the rule applications; the first is the step that makes the node
(`tx.withRule`), the rest are in-place steps on the same site (`tx.inPlace`), so the edit cites one step per
rule application, each `{rule, table}`. A node rebuilt only because a child changed is a `{decision: rebuild}`
step, as `Tx.rewrite` records it.

Tables: `eqsat` saturates with `simplify` and `fold`, the two tables of the passes it replaces, so `O2-eq`
against `O2` measures saturation, not new rules. The new approach this lane tries is a third table of
algebraic laws greedy rewriting cannot use because they do not terminate (commutativity, associativity,
constant reassociation), each verified through `verifyRule` (or a small decision procedure, if one is needed),
measured as a separate pass in the scripts, and added to a pipeline only if it pays.

## The cost model

Instructions per e-node, read from `select.ts`'s tiles: `get` 0; a constant 0 (zero register or an immediate
slot), 1 if it fits 12 bits, 2 otherwise; `add`/`and`/`or`/`xor`/`sub`/shifts/`mul` 1, with a constant operand
taken as an immediate where `select` takes one (`mul` by 2^k is `slli`); comparisons 1 (`lt`, `ltu`, `gt`, and
`le` with a constant) or 2 (`ge`, `geu`, `le`, `eq`, `ne`, plus the immediate forms `select` gives); `eqz` 1; and in
a `br_if` condition a comparison and any `eqz` above it cost 0 (fused into the branch). Impure nodes cost a
constant (they are never chosen against each other). Ties go to fewer nodes, then to the original tree. The
model is measured, not assumed: a probe compares the predicted change with the image's static instruction
count per function.

## What is measured (scripts in this ticket)

1. Executed instructions, seed 7/10 and held-out 1103/20 (as `02-baselines.mjs`), for every corpus project
   under O2, `O2-eq`, `speed`, `speed-eq`, and the algebra variant; meaning checks pass on every application.
2. Compile time per pipeline, interleaved runs.
3. The evidence kind of every value edit: the weakest strength among the rules it cites, under O2 and the new
   pipelines.
4. Budget hits; and where extraction did not beat greedy, which rules and shapes.

## Later

- Move `egraph.ts` to `src/stdlib/egraph/` with Tix's `exprSig` as its second client.
- Multi-tree e-graphs (a block's statements share subterms through locals), which needs a model of `set`.
