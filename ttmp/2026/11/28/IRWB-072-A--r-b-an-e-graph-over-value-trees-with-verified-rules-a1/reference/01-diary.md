---
Title: Diary
Ticket: IRWB-072-A
Status: active
Topics:
    - framework
    - research
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Step-by-step record of the R-B Opus cell: e-graph, eqsat pass, measurements."
LastUpdated: 2026-11-28T10:40:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

The working record of IRWB-072-A (research lane R-B, Opus cell): an e-graph over Typed's value trees with the
verified rules, extracted by an RV32 cost model, measured against O2 and `speed`.

## Step 1: read the brief and the guide; the starting state

I read the brief, the round-5 intern guide (IRWB-068 design doc 01, sections 0, 1, 5, 7, 8, 9) and the code the
lane touches: `src/stdlib/term/` (types, terms), `src/typed/rules/` (form, compile, simplify, fold, identities,
verify, listing, passes), `src/typed/tx.ts`, `src/typed/passes.ts` (typedPass, PASSES, PIPELINES),
`src/typed/analyses.ts` (`hasEffect`, `isPure`, `IMPURE`), `src/framework/ir/derivation.ts` and the tiles of
`src/typed/backend/select.ts`. Then I created the ticket and checked the baselines before any change.

### Prompt Context

The task, quoted once (from `prompts/rb/claude/IRWB-072-A.md`, "Your task"):

> **R-B, an e-graph over value trees with verified rules (BACKLOG A1).** Typed's rewrite rules
> (`src/typed/rules/`: `simplify`, `fold`, `identities`; their evidence in `verify.ts`; matching through
> `src/stdlib/term` since IRWB-060) are applied greedily, one rule at a time, so the result depends on the order
> and a locally worse step that enables a better one is never taken.
>
> **The question:** does equality saturation (an e-graph with congruence closure; egg, Willsey et al.; Tate et
> al.) over Typed's value trees, with the verified rules, and extraction by an RV32 cost model, beat today's
> simplify and fold on executed instructions? And what share of the value edits can carry proofs?
> - The e-graph and saturation: in the library only if it gets a second client …; otherwise in
>   `src/typed/egraph.ts`, written domain-independently so it can move later. Effectful or trapping values
>   (`hasEffect`, `isPure`) are opaque leaves.
> - A Typed pass that builds an e-graph per value tree, saturates with the verified rule tables (with a budget),
>   and extracts by a cost model of the RV32 lowering; its edits and derivations recorded as usual (each
>   extracted rewrite cites its rules).
> - A new pipeline (for example `O2+egraph`, and one on `speed`): existing pipelines unchanged.
> - Proofs without downloaded code … report the share of value edits backed by each kind of evidence.
>
> **Measure:** executed instructions (seed 7/10 and held-out 1103/20) against O2 and `speed`; compile time; the
> share of value edits by evidence kind. **Decision point:** if extraction does not beat simplify and fold,
> report why (which rules, which shapes).

### What I did
- `docmgr ticket create --ticket IRWB-072-A …` (ticket under `ttmp/2026/11/28/`), `docmgr doc add` for this
  diary and the design note.
- `npm run build`, then `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check`: `no differences`
  (1 min 53 s), so the starting point is clean.

### Why
The baselines are the oracle; knowing they pass before the change means any later difference is mine.

### What worked
Everything; the build takes about 9 s.

### What didn't work
Nothing at this step.

### What I learned
- The rules are linear except where guarded: `verify.ts`'s `structuralProblem` rejects a rule that drops,
  duplicates or reorders a variable without `pure`. That is exactly the property an e-graph needs for effects.
- All 70 rules only ever shrink or keep the tree; none is "locally worse". With these tables alone, saturation
  can differ from greedy rewriting only through order (fold before simplify, rules seeing each other's output).
- `sccp.ts` is a precedent for a pass outside `PASSES`; the brief asks for additions to `PASSES` and `PIPELINES`
  instead, which changes one workbench test (it lists the pipeline keys and counts the passes).

### What was tricky
Deciding what "opaque leaf" should mean (see step 2).

### What warrants a second pair of eyes
Nothing yet.

### Code review instructions
None (no code).

## Step 2: the design note

I wrote `design-doc/01-design-note-equality-saturation-over-typed-value-trees.md` before any code: the e-graph
(egg's structure, a full batch rebuild, an e-class analysis, explanations by a proof forest), the effect rule,
the pass, the cost model and what is measured.

### What I did
Wrote the note; decisions with their simplest alternatives are in it.

### Why
The brief asks for a design note before code changes.

### What worked
The structure of the rule tables made the effect argument short.

### What didn't work
N/A.

### What I learned
egg's constant-folding analysis would fold without a rule, so no derivation step would cite `fold`'s rules.
Constants here come only from `const` e-nodes; folding is done by `fold`'s rules inside the e-graph, so every
folded constant cites its rule.

### What was tricky
"Opaque leaves". Cutting the tree at every impure node would lose rewrites `simplify` does today
(`load(add(p, 0))`, `div(x, 1)`, `fold-div`), so O2-eq would lose to O2 for a reason unrelated to saturation.
I made an impure node an *opaque occurrence* instead: its attr carries its value id (never hashconsed, never
congruent), its class is impure, and rules may still match it by operator. The soundness argument is the
verifier's structural check; the pass also checks every extracted tree.

### What warrants a second pair of eyes
The effect argument (design note, "Effects").

### Code review instructions
Read the design note's "Effects" section against `verify.ts` `structuralProblem`.

## Step 3: the e-graph, the pass, the pipelines; first smoke run

### What I did
- `src/typed/egraph.ts`: e-nodes over class ids, union-find with path compression, hashcons, an e-class
  analysis kept to a fixpoint, a full batch `rebuild`, backtracking e-matching of `stdlib/term` patterns that
  records the equalities each match relied on, `saturate` (collect all matches, apply, rebuild; budget of
  iterations and e-nodes), bottom-up `extract` by a domain cost (ties: fewer nodes, then the earliest term), and
  `explain` over a proof forest (rule edges and congruence edges, expanded child by child).
- `src/typed/eqsat.ts`: Typed's analysis (`ValueData`: constant, pure, comparison), the cost model, the guards,
  and the pass body: per statement field, add the tree, saturate, extract, compare with the input's own cost,
  check the impure occurrences, build through the `Tx`, `tx.setField`. One derivation step per rule
  application in the explanation (`tx.withRule` for the first, `tx.inPlace` for the rest), a
  `{decision: rebuild}` step for a node rebuilt only because a child changed.
- `src/typed/passes.ts` (additions only): `eqsat = typedPass(eqsatSpec({ tables: [SIMPLIFY_RULES, FOLD_RULES] }))`
  in `PASSES`, and the pipelines `O2-eq` and `speed-eq`.
- `scripts/01-smoke.mjs` on six projects.

### Why
`eqsat` saturates with the tables of the two passes it replaces, so O2-eq against O2 measures saturation, not
new rules.

### What worked
After one type error the six-project smoke run gave identical instruction counts for O2 and O2-eq, and for
speed and speed-eq, with no rejected pass:

```
algebra      O2=20 O2-eq=20 eq5   speed=20 speed-eq=20 eq5
blend        O2=1925 O2-eq=1925 eq2   speed=1750 speed-eq=1750 eq2
bounds-lab   O2=5333 O2-eq=5333 eq4   speed=4817 speed-eq=4817 eq4
```

### What didn't work
`src/typed/egraph.ts(320,11): error TS2322: Type 'D' is not assignable to type 'NonNullable<D>'` — a `let d =
this.datas.get(c)!` inferred `NonNullable<D>`; fixed by annotating `let d: D`.

### What I learned
With simplify and fold alone, saturation reproduces greedy on these projects, as step 1 predicted.

### What was tricky
Two structurally equal pure subtrees of one tree share one term (hashconsing), but each has its own value id
(values have one user). The pass keeps a list of value ids per term and reuses each at most once.

### What warrants a second pair of eyes
`EGraph.rebuild` (merges congruent classes until none are left, then re-canonicalizes) and `EGraph.explain`.

### Code review instructions
`src/typed/egraph.ts`, `src/typed/eqsat.ts`; run `node ttmp/2026/11/28/IRWB-072-A--*/scripts/01-smoke.mjs`.
Commit `2eb7223`.
