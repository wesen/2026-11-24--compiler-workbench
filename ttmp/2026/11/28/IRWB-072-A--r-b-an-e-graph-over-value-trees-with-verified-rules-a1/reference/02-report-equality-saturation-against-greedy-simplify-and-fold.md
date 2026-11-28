---
Title: 'Report: equality saturation against greedy simplify and fold'
Ticket: IRWB-072-A
Status: active
Topics:
    - framework
    - research
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/typed/egraph.ts
      Note: the domain-independent e-graph
    - Path: src/typed/eqsat.ts
      Note: the eqsat pass, analysis, cost model
    - Path: src/typed/rules/algebra.ts
      Note: the algebra table (16 laws)
    - Path: src/typed/rules/ring.ts
      Note: polynomial normal forms over Z/2^32
ExternalSources: []
Summary: "R-B (Opus cell): an e-graph with the verified tables equals greedy simplify and fold exactly on the corpus; with 16 proved algebraic laws it beats O2 and speed on chess-search only (-0.43%, -0.61%). Evidence shares, cost, cost-model accuracy, and why."
LastUpdated: 2026-11-28T11:00:00-05:00
WhatFor: "The lane's answer, its measurements and the commands that produced them."
WhenToUse: "When deciding whether to adopt eqsat, the algebra table, or neither."
---

# Report: equality saturation against greedy simplify and fold

## The question

Does equality saturation over Typed's value trees, with the verified rule tables and extraction by an RV32 cost
model, beat today's greedy `simplify` and `fold` on executed instructions, and what share of its value edits can
carry proofs?

## The answer, at the strength the numbers support

1. **With the same rules, no, and it cannot on this corpus.** `O2-eq` (O2 with each `fold, simplify` pair replaced
   by one `eqsat` over the same two tables) executes exactly as many instructions as O2 on all 50 projects at both
   seeds, and `speed-eq` exactly as many as `speed`. The tables are oriented (every rule shrinks the tree or keeps
   its size) and on these trees confluent in effect: no ordering of them reaches a cheaper tree than greedy
   first-match does. Saturation needs at most 3 iterations and 27 e-nodes per tree.
2. **Cost-only extraction is worse than greedy**, through the rest of the pipeline: `speed-eq` with ties kept on
   the input (the first version) lost 3,083 instructions on chess-search and 192 on f32-dsp, because
   `x * 2^k → x << k` is free under the cost model, so extraction kept `mul`, and the later `identities` pass
   matches `shl`. Ties now go to the oriented tables' normal form; that recovers parity.
3. **With laws greedy rewriting cannot use, yes, slightly, on one project.** A third table of 16 algebraic laws
   (commutativity, associativity, `x - y = x + y * -1`; all `proof`) beats O2 by 1,823 instructions (−0.17% of
   the corpus; −0.43% on chess-search) and speed by 1,689 (−0.21%; −0.61% on chess-search), held-out seed likewise.
   Every gain is in chess-search, from 10 rewrites of two shapes, `c - x * k` → `c + x * -k` and
   `((p + 512) + q) - 1` → `q + (p + 511)`. The first is the textbook case: `sub-neg` makes the tree larger, and only
   after `assoc-mul` and `fold-mul` does it pay.
4. **Proof share: about the same as greedy, and it can rise only through better evidence for the comparison
   rules**, not through saturation. Of the value edits, those whose weakest cited rule is `proof` or `exhaustive`:
   O2 38.8%, O2-eq 38.5%; speed 51.2%, speed-eq 50.3%. The rest cite `fold` (by construction: the evaluator's own
   value) or the comparison inversions (`reduced-width+argument`).

## Design (what was built)

- **`src/typed/egraph.ts`**, domain-independent (imports only `stdlib/term` types): e-nodes over class ids,
  union-find, hashcons, an e-class analysis kept to a fixpoint, batch rebuilding, backtracking e-matching of
  `stdlib/term` patterns that records the equalities each match relied on, saturation with a budget (iterations,
  e-nodes), bottom-up extraction by a domain cost with a domain tie-break, and explanations from a proof forest
  (rule edges and congruence edges). Placement: `src/typed/`, because it has one client; Tix's `exprSig` would be
  the second, and `src/tensor/` was outside this lane.
- **`src/typed/eqsat.ts`**, the pass spec: per statement field, add the tree, saturate, extract, decide by the
  whole-tree cost of input and extracted tree, check effects, build through the `Tx`, `tx.setField`. One
  derivation step per rule application of the explanation, each `{rule, table}`; a `{decision: rebuild}` step for a
  node rebuilt because a child changed. Registered in `PASSES` as `eqsat` (simplify and fold tables); pipelines
  `O2-eq` and `speed-eq` in `PIPELINES` (additions only).
- **Effects.** An impure node (`IMPURE`: load, load16u, div, rem, caddr, result; calls are hoisted into their own
  statements by the front end) is an opaque occurrence: its attr carries its value id, so it is never hashconsed
  or congruent with another, its class is impure (pure = every e-node pure), and the rules may still match it by
  operator (`div-one`, `fold-div`). Soundness rests on the verifier's structural check (a dropped, duplicated or
  reordered variable needs `pure`), and the pass checks each extracted tree: each occurrence at most once, in input
  order, else the input is kept. A test plants an unguarded commutativity and sees it refused. On the corpus no
  tree was refused.
- **Cost model**: `select.ts`'s instruction counts per node with its immediate forms; a branch condition's
  comparison fused, its `eqz` chain read whole (`treeCost`). Ties: (instructions, nodes, rank), rank preferring the
  oriented tables' terms, then the input's, then the algebra table's.
- **The algebra table** (`src/typed/rules/algebra.ts`, evidence in `evidence-algebra.ts`) and **a decision
  procedure** (`src/typed/rules/ring.ts`): polynomial normal forms over Z/2^32 prove `comm-mul`, `assoc-mul` and
  `assoc-mul-left`, which `verifyRule` leaves sampled (`symbolic-linear` handles a product with a constant only).
  `verifyRingRule` runs `verifyRule` and only upgrades; `verify.ts` gains the method name `symbolic-ring`.
  No downloaded code.

**Simplest alternatives considered.** An ordering search over the greedy passes per tree (exponential, and it
cannot take a locally worse step); cutting trees at impure nodes (loses `div-one`, `fold-div`, `load(add(p, 0))`, so
O2-eq would lose to O2 for a reason unrelated to saturation); egg's constant-folding analysis (folds without a rule,
so no step would cite `fold`). See the design note.

## Measurements

All from the repository root after `npm run build`; `$T` is this ticket's directory. The machine was shared
(load average about 31 throughout).

### Executed instructions (seed 7, 10 cases / held-out seed 1103, 20 cases)

`node $T/scripts/02-measure.mjs --out $T/various/results/m3.json O2 O2-eq speed speed-eq --variant
O2-eqa=O2-eq:simplify,fold,algebra --variant speed-eqa=speed-eq:simplify,fold,algebra`

| Pipeline | Seed 7/10 | Held-out 1103/20 | Against its base | Rejected passes |
|---|---:|---:|---|---:|
| O2 | 1,090,271 | 2,366,832 | — | 0 |
| O2-eq | 1,090,271 | 2,366,832 | equal on all 50 projects | 0 |
| O2-eq + algebra | 1,088,448 | 2,363,192 | −1,823 (−0.17%) / −3,640 (−0.15%) | 0 |
| speed | 789,710 | 1,764,291 | — | 0 |
| speed-eq | 789,710 | 1,764,291 | equal on all 50 projects | 0 |
| speed-eq + algebra | 788,021 | 1,760,961 | −1,689 (−0.21%) / −3,330 (−0.19%) | 0 |
| speed-eq, ties to the input (m1, commit `2eb7223`) | 792,985 | 1,770,614 | +3,275 (+0.41%) | 0 |

The algebra gains are all in chess-search: O2 423,077 → 421,254 (held-out 843,129 → 839,489), speed 278,850 →
277,161 (555,142 → 551,812). Every other project is equal. Every pass application of every pipeline passed its
meaning check (40 cases per root, as `Program.apply` runs it).

### Compile time

`node $T/scripts/02-measure.mjs --repeat 3 --only <the 49 projects but chess-search> --out
$T/various/results/m4-timing.json O2 O2-eq speed speed-eq --variant O2-eqa=O2-eq:simplify,fold,algebra`, then
`node $T/scripts/08-timing-summary.mjs $T/various/results/m4-timing.json`. Pipelines interleaved per project (the
order rotates by project), three runs each, median per project; times include every pass's meaning check.
chess-search is left out of this run for time (its single m3 run: O2 31.9 s, O2-eq 22.5 s, speed 140 s, speed-eq
165 s, O2-eqa 37.2 s).

| Pipeline | Pipeline time, sum of medians | Rule passes (fold + simplify, or eqsat), sum of medians | Per-project ratio to base, median [p10, p90] |
|---|---:|---:|---|
| O2 | 34.5 s | 6.6 s | — |
| O2-eq | 30.8 s | 6.2 s | 0.96 [0.49, 1.44] |
| O2-eq + algebra | 38.5 s | 8.3 s | 1.05 [0.68, 1.94] |
| speed | 63.8 s | 9.7 s | — |
| speed-eq | 74.6 s | 8.7 s | 1.01 [0.65, 1.47] |

The machine was loaded: the median spread between a project's three runs is about 70% of its median, so the
pipeline totals do not separate O2 from O2-eq or speed from speed-eq. What does separate: one `eqsat` application
replaces a `fold` and a `simplify` application, each with its own 40-case meaning check, so the rule passes take
about as long as before (6.2 s against 6.6 s, 8.7 s against 9.7 s); saturation and extraction themselves are 1.1 s
(O2-eq) and 2.1 s (speed-eq) of it over the whole corpus (the per-tree telemetry). The algebra table costs about
3× the saturation time (3.3 s) and makes the rule passes about 27% slower (8.3 s).

### Value edits by evidence kind (the weakest strength among the rules an edit cites)

| Pipeline | Value edits | proof | exhaustive | reduced-width+argument | by-construction | proof or exhaustive |
|---|---:|---:|---:|---:|---:|---:|
| O2 | 183 | 71 | 0 | 69 | 43 | 38.8% |
| O2-eq | 182 | 70 | 0 | 69 | 43 | 38.5% |
| O2-eq + algebra | 193 | 70 | 0 | 69 | 54 | 36.3% |
| speed | 383 | 178 | 18 | 83 | 104 | 51.2% |
| speed-eq | 372 | 169 | 18 | 83 | 102 | 50.3% |
| speed-eq + algebra | 409 | 169 | 18 | 83 | 139 | 45.7% |

"Value edits" are the edit records of the rule passes (fold, simplify, identities, eqsat) that cite at least one
rule. `reduced-width+argument` is the eight comparison inversions (`not-lt` …: exhaustive at 8 bits plus the
argument that inversion is a law of total orders); `by-construction` is `fold` (the evaluator's own value; a proof
relative to the evaluator). No edit cites a merely sampled rule. eqsat's edits cite more rules each (an explanation
chain, e.g. `sub-neg, assoc-mul, fold-mul`), so an edit is as weak as its weakest link: the algebra rewrites all
end in a `fold` step and count as by-construction.

### Saturation, budget, refusals

| Pipeline | Trees | Changed | Most iterations | Largest graph (e-nodes) | Budget stops | Refused | Saturation + extraction |
|---|---:|---:|---:|---:|---:|---:|---:|
| O2-eq | 5,198 | 182 | 3 | 27 | 0 | 0 | 1.1 s |
| speed-eq | 8,724 | 351 | 3 | 27 | 0 | 0 | 2.1 s |
| O2-eq + algebra | 5,198 | 193 | 8 | 778 | 9 | 0 | 3.3 s |
| speed-eq + algebra | 8,724 | 388 | 8 | 778 | 11 | 0 | 5.0 s |

Budget `{iterations: 12, nodes: 400}`. `scripts/07-budget.mjs` at 100, 400 and 1,600 e-nodes on the six projects
whose trees stop: no instruction count changes; saturation is up to 8 times slower at 1,600 (the `algebra` project:
140, 617, 4,821 ms). The stopped trees are long sums under commutativity and associativity.

### The cost model against the image

`node $T/scripts/04-cost-model.mjs O2-eq` (and `speed-eq`): per rewritten statement, the predicted saving against the
static instructions the image spends on it (instructions whose `covers` name it).

| Pipeline | Statements | Exact | Image saves more | Image saves less | Predicted | Image | Wrong sign |
|---|---:|---:|---:|---:|---:|---:|---:|
| O2-eq | 182 | 161 | 17 | 4 | 75 | 85 | 1 |
| speed-eq | 351 | 309 | 35 | 7 | 185 | 207 | 3 |

Before reading a condition's `eqz` chain whole, O2-eq's row was 105 exact and 57 wrong sign (an `eqz(lt)` and a `ge`
in a `br_if` are both fused). The remaining misses: register moves the model does not count (the image saves more),
and one blind spot: `x / (0 - 3)` folded to `x / -3` lets `select` use magic-number division, 4 static instructions
more than a range-checked `div` (greedy fold makes the same edit).

## What held and what did not

- **Held:** the e-graph reproduces greedy exactly with the same rules; its edits carry the same evidence; the effect
  argument holds on the corpus (0 refusals, 0 rejected passes); explanations give one derivation step per rule
  application, and the correspondence from the steps equals the one from origins on every eqsat revision (the test
  that checks this for every other Typed pass, applied to eqsat).
- **Held, small:** saturation with non-oriented laws finds rewrites greedy cannot: 0.4–0.6% on chess-search, 0 on
  the other 49 projects. A probe for constant pairs `(x ± #a) ± #b` found none in the corpus (constants are folded
  across statements by the front end and `constprop`); the e-graph found the two shapes the probe did not look for.
- **Did not hold:** "extraction by instruction cost" alone. Equal-cost choices matter to later passes, and the
  extraction needs the pipeline's normal form as a tie-break. The cost model is good enough for decisions (88% of
  statements exact) but not for a per-site guarantee.

## Cost of the change

New code: `egraph.ts` 573 lines (domain-independent), `eqsat.ts` 471, `algebra.ts` 43, `ring.ts` 98, the generated
evidence file (584), two test files (320); additions only to `passes.ts` (one pass, two pipelines) and `verify.ts`
(one method name). One existing test updated: `tests/workbench/strategies.test.mjs` counted 22 passes and listed the
pipeline keys; it now counts 23 and lists `O2-eq`, `speed-eq` at the end, because the brief asks for both additions.

## Recommendation

Do not replace `fold` and `simplify` with `eqsat`: with the same rules it buys nothing and costs a graph per tree.
If the project wants the algebra gains, adopt the algebra table *as rules for eqsat in a late position*, measured
against what it costs: about 3× eqsat's own time for −0.17% (O2) and −0.21% (speed) of corpus instructions, all
on one program. A cheaper route to the same two shapes would be two oriented rules for greedy simplify
(`c - x * #k → c + x * #(-k)` and `((x + #a) + y) - #b → y + (x + #(a - b))`), but the template language cannot
write them today: a template constant is a literal, `log2 k` or an operator over constant variables, so `-k` has
no form (the same limit `identities.ts` records for `-1 << k`). The e-graph reaches them by composing three rules
(`sub-neg` writes `* -1`, `assoc-mul` regroups, `fold-mul` computes `-k`). Its value here was finding the shapes and
composing what one rule cannot express.

## What I would do next

1. Extend the template language with a negated constant (`{neg: k}`) and try the two oriented rules above in
   greedy simplify: if they reach chess-search's gain, saturation itself is not needed for it.
2. A decision procedure for the comparison inversions (trichotomy: case split on a < b, a = b, a > b, signed and
   unsigned), which would raise every pipeline's proof share by the 69–83 `reduced-width+argument` edits — the
   largest available gain in proof share, and independent of saturation.
3. Multi-statement e-graphs (a block's statements linked through single-use locals), where reassociation across
   `t = x + 1; y = t + 2` would have material, before `subst` merges them.

## Left out, and why

- Tix as a second client of the e-graph (placement in `src/stdlib/egraph/`): `src/tensor/` is outside the lane.
- A registered pass and pipelines for the algebra variant: it is measured through the scripts' variants; registering
  it is a decision for the coordinator after this comparison.
- egg's incremental rebuild (parent worklists): the full batch rebuild is linear in a tree-sized graph.
- Rule notes on eqsat's made values (the workbench shows none for an eqsat rewrite).

## Later

- `src/stdlib/egraph/` with Tix's `exprSig` as the second client.
- Multi-statement e-graphs (needs a model of `set` and single use).
- Cycles/latency rather than executed instructions in the cost model (division by a constant).

## Acceptance (on the last commit)

- `node ttmp/2026/11/27/IRWB-039--…/scripts/02-baselines.mjs check` after `npm run build`: `no differences`
  (`various/results/baselines-check.txt`).
- Suites: `tests/typed` 213 tests, 211 pass, 0 fail, 2 skipped (the existing `IRWB_CANDELA` ones);
  `tests/framework` 168/168; `tests/workbench` 25, 24 pass, 1 skipped; `tests/stdlib` 67/67; `tests/tensor` without
  the GPU files 64/64; `tests/labs` 108/108.
- `npm run check` (tsc): clean. Prettier: every file this lane created or changed is formatted;
  `npm run format:check` flags six files this lane did not touch (`src/framework/core/data.ts`,
  `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`,
  `src/typed/model.ts`), as before the lane.
- The site build is not required: nothing under `src/framework/`, `src/stdlib/` or `src/workbench/` changed.

## Reproduce

```
npm run build
node $T/scripts/01-smoke.mjs
node $T/scripts/02-measure.mjs --out $T/various/results/m3.json O2 O2-eq speed speed-eq \
  --variant O2-eqa=O2-eq:simplify,fold,algebra --variant speed-eqa=speed-eq:simplify,fold,algebra
node $T/scripts/02-measure.mjs --repeat 3 --only <all but chess-search> O2 O2-eq speed speed-eq \
  --variant O2-eqa=O2-eq:simplify,fold,algebra          # compile time
node $T/scripts/03-algebra-evidence.mjs                   # regenerates evidence-algebra.ts (~5 min)
node $T/scripts/04-cost-model.mjs O2-eq; node $T/scripts/04-cost-model.mjs speed-eq
node $T/scripts/05-shapes.mjs
node $T/scripts/06-algebra-sites.mjs O2-eq chess-search
node $T/scripts/07-budget.mjs across-calls algebra orders pressure regalloc-lab; NODES=100 node $T/scripts/07-budget.mjs chess-search
node --test tests/typed/egraph.test.mjs tests/typed/eqsat.test.mjs
```
