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

## Step 4: the first corpus measurement (m1): O2-eq equals O2, speed-eq loses on two projects

### What I did
Wrote `scripts/02-measure.mjs` (every corpus project, pipelines interleaved per project; instructions at seed
7/10 and 1103/20 as `02-baselines.mjs` measures them; pipeline wall time; rejected passes; value edits by the
weakest evidence kind they cite; eqsat's per-tree telemetry) and ran it on O2, O2-eq, speed, speed-eq:
`node $T/scripts/02-measure.mjs --out $T/various/results/m1.json` (`$T` the ticket directory).

### Why
The first question is whether saturation with the same two tables changes anything at all.

### What worked
```
pipeline     instr(7/10)  heldout(1103/20)  value-edits  rejected
O2               1090271           2366832          183         0
O2-eq            1090271           2366832          118         0
speed             789710           1764291          383         0
speed-eq          792985           1770614          208         0
```
O2-eq equals O2 on every one of the 50 projects, at both seeds. No pass was rejected. The largest tree had 31
nodes; saturation needed at most 3 iterations and 27 e-nodes (5,198 trees under O2-eq, 8,724 under speed-eq).

### What didn't work
speed-eq lost on two projects: chess-search 278,850 → 281,933 (+1.1%) and f32-dsp 45,209 → 45,401. The rule
census per pipeline (`m1.json`, `rules`) shows why: `simplify/mul-pow2` fired 286 times and `pow2-mul` 56 times
under speed, 0 under speed-eq; and `identities/shl-shl-one` (8) and `shl-shr3-mask` (6) fired under speed, 0 under
speed-eq.

### What I learned
**The decision point's first answer.** `x * 2^k → x << k` costs the same under the RV32 cost model (`select` tiles
`mul` by a power of two as `slli`), so a cost-only extraction keeps the input's `mul`. But later passes match the
greedy normal form: `identities` (in speed, after `guards`) matches `(x << 1) << 1` and `(x >> 3) << 3`, not
`mul`. Extraction by instruction cost alone loses the canonicalization the pipeline downstream depends on.

### What was tricky
Seeing that the loss is not in eqsat's own trees (its extracted trees are never more expensive) but in what the
later passes can no longer match.

### What warrants a second pair of eyes
Whether "ties to the normal form" (step 5) is the right fix or whether `identities` should match `mul` too.

### Code review instructions
`various/results/m1.json`; the census lines are in the step's text.

## Step 5: ties go to the oriented tables' normal form

### What I did
- `EGraph` records, per term, the table of the rule whose right-hand side made it (`madeBy`), and `extract` takes a
  `tie` function: ties on (cost, nodes) go to the lower sum of `tie` over the tree.
- `eqsat`: `tie` is 0 for a term an oriented table made (simplify, fold, identities: every rule shrinks the tree or
  keeps its size), 1 for an input term, 2 for any other table's (the algebra table's, step 6). The pass writes an
  edit when (instructions, nodes, rank) is lexicographically below the input's (rank = size for the input).
  The option `ties: 'input'` keeps the cost-only behaviour as the ablation.

### Why
The simplest change that gives greedy's neutral rewrites back without giving up cost-driven choice: among equally
cheap trees, prefer the normal form the oriented rules point to.

### What worked
Builds; the hand-made tests still pass. The corpus numbers are step 8's.

### What didn't work
N/A.

### What I learned
Extraction needs a tie-breaker that knows about the rest of the pipeline; instruction cost alone is not enough
even when it is exact.

### What was tricky
For bidirectional rules (the algebra table) "the most rewritten term" is arbitrary; ranking them after the input
avoids churn (a commuted `add` is never chosen at a tie).

### What warrants a second pair of eyes
`EGraph.extract`'s comparison order (cost, size, rank, term id).

### Code review instructions
`git show 1836c82 -- src/typed/egraph.ts src/typed/eqsat.ts`.

## Step 6: the algebra table, and a decision procedure for ring identities

### What I did
- `src/typed/rules/algebra.ts`: 16 laws — `comm-{add,mul,and,or,xor}` (guarded `pure` on both operands: they
  reorder), `assoc-…` and `assoc-…-left` for the same five operators (no guard: every variable once, in order),
  and `sub-neg: x - y → x + y * -1`.
- `src/typed/rules/ring.ts`: `polynomial` (normal forms over Z/2^32 for add, sub, mul and shl by a literal) and
  `verifyRingRule` = `verifyRule` plus the method `symbolic-ring` when `verifyRule` leaves a rule only sampled and
  the normal forms agree. `verify.ts` gains only the method name in `MethodName`.
- `scripts/03-algebra-evidence.mjs` writes `src/typed/rules/evidence-algebra.ts` (options `{random: 1e6, seed: 7}`).

### Why
With only the oriented tables there is no "locally worse step that enables a better one" for saturation to find.
Commutativity and associativity are the standard such laws: useless and non-terminating for greedy rewriting,
harmless in an e-graph. `verifyRule` proves add/sub laws (`symbolic-linear`) and bitwise laws (`bitwise-w1`), but
leaves `x * y = y * x` sampled (`lin` handles only a product with a constant); polynomial identity over the ring
is a complete-enough, sound decision procedure for that, and small (60 lines).

### What worked
All 16 rules: `sound`, strength `proof` (`comm-mul`, `assoc-mul`, `assoc-mul-left` by `symbolic-ring`).

### What didn't work
The evidence run took 278 s: `exhaustive-w8` enumerates 2^24 assignments for each three-variable rule. The test
therefore re-runs only the two-variable rules' fast methods and checks the fingerprints of all.

### What I learned
`verifyRule`'s structural check already encodes the e-graph's effect condition: commutativity without both `pure`
guards would be rejected as "reordered without pure".

### What was tricky
A different polynomial normal form proves nothing (x² + x and 0 agree at width 1), so the procedure only ever
upgrades; it never rejects.

### What warrants a second pair of eyes
`ring.ts` `polynomial` for `shl` (only a literal amount is a multiplication) and the coefficient arithmetic
(`Math.imul`, `| 0`).

### Code review instructions
`src/typed/rules/{algebra,ring,evidence-algebra}.ts`; re-run `scripts/03-algebra-evidence.mjs` (about 5 min).

## Step 7: tests, and what the effect test taught

### What I did
`tests/typed/egraph.test.mjs` (toy domain: congruence and its explanation; saturation reaching `y + 7` through
associativity and folding, with the explanation citing both rules; both budget limits) and
`tests/typed/eqsat.test.mjs` (pipeline relation; folding with rule citations and a valid derivation; effects; the
planted unguarded commutativity caught by the extraction check; the algebra table reaching `x + 7` and `x + 2`;
the algebra evidence; the corpus under O2-eq and speed-eq: no rejected pass, derivations valid and giving the same
correspondence as `revisionCorrespondence`, every edit citing a rule, no budget stop, no refusal). Updated
`tests/workbench/strategies.test.mjs`: 23 passes instead of 22, and `O2-eq`, `speed-eq` after `broken` in the
pipeline keys (the brief asks for both additions; the test asserted the old lists).

### What didn't work
My first effect test expected `k(x) * 0` to keep the call inside the tree. The listing showed the front end hoists
every call into its own statement (`t2 = k(x)`), so the tree reads a local and `t2 * 0` folds to 0, correctly.
Rewrote the test around divisions, which do stay in trees: `x / y - x / y` keeps both divisions, `y / 1` becomes `y`.

### What I learned
In-tree impure nodes are loads, divisions, remainders, checked addresses and result leaves; calls are statements.

### What was tricky
Triggering the extraction's effect check needs an unsound rule; the test plants one in a table named `simplify` so
the tie-break prefers its output.

### What warrants a second pair of eyes
Whether `revisionCorrespondence` equality is the right reference for eqsat's derivation (it is for every other
Typed pass, `tests/typed/derivations.test.mjs`).

### Code review instructions
`node --test tests/typed/egraph.test.mjs tests/typed/eqsat.test.mjs`. Commit `1836c82`.

## Step 8: the cost model against the image

### What I did
`scripts/04-cost-model.mjs`: for each eqsat application under O2-eq, each statement eqsat rewrote, the model's
predicted saving against the static instructions the image spends on the statement (instructions whose `covers`
name it), before and after the application.

### What worked
`{"stmts":182,"exact":105,"better":17,"worse":60,"predicted":136,"actual":85,"wrongSign":57}`: the model predicts
136 static instructions saved over 182 statements; the images save 85.

### What didn't work
57 statements were predicted to save but saved nothing. Most are branch conditions: `eqz(lt(a, b))` against
`ge(a, b)` in a `br_if`, where `select`'s `branch` strips the `eqz` and fuses either form, so both cost 0. The
per-class model charged the `eqz` root its kid's value-context cost.

### What I learned
A context-dependent cost (the branch condition reads its whole `eqz` chain) does not fit a per-class extraction.
Fix: the pass decides with `treeCost`, which reads the input tree and the extracted tree whole (the chain as
`branch` reads it); extraction itself still uses the per-class model.

### What was tricky
The decision is unchanged by the fix in the oriented-only case (the rewrite still shrinks the tree, so it is made
at equal cost), only the prediction is; the re-run after m2 finishes says how much.

### What warrants a second pair of eyes
`treeCost` in `eqsat.ts`.

### Code review instructions
`node $T/scripts/04-cost-model.mjs O2-eq`.

## Step 9: a measurement run killed, and the cost model re-measured

### What I did
- Stopped the exploratory run m2 (7 pipelines; it had reached 12 projects in about 25 minutes on a machine at
  load average 31), because steps 8's `treeCost` and the per-position explanation changed the code it measured.
  Rebuilt, re-ran the hand-made tests (9 pass), committed `be6782c`, and started the final run m3 (O2, O2-eq,
  speed, speed-eq, and the algebra variants O2-eqa and speed-eqa) on the final code.
- Re-ran `scripts/04-cost-model.mjs O2-eq` (`various/results/cost-model.txt`).

### What didn't work
`pkill -f 02-measure.mjs` killed my own shell too (its command line contains the pattern): exit code 144, and the
build in the same command never ran. Re-ran the build separately.

### What worked
The cost model after `treeCost`:
`{"stmts":182,"exact":161,"better":17,"worse":4,"predicted":75,"actual":85,"wrongSign":1}` — 161 of 182 rewritten
statements predicted exactly; 17 save more than predicted (chess-search's `chessMake` and friends: 2 predicted,
3 in the image, a register move the model does not count), 4 save less.

### What I learned
The one wrong sign is instructive: div-magic's `sevenths`, `x / (0 - 3)`. Folding the divisor to `-3` lets
`select` use division by a magic number (`mulh`, shifts, a negation), 4 static instructions more than a `div`
behind a range-proved zero test. The model costs every division alike. Greedy `fold` makes the same edit, so
O2-eq and O2 agree on it; it is a blind spot of both, not a difference.

### What was tricky
Reading "predicted 0, image -4": a rewrite chosen at equal model cost (fewer nodes) that the backend then lowers
worse.

### What warrants a second pair of eyes
Whether division by a constant should cost more than division by a register in the model (it trades executed
instructions for cycles, which this project does not measure).

### Code review instructions
`node $T/scripts/04-cost-model.mjs O2-eq` and `… speed-eq`.

## Step 10: where would the algebra table have work? (shapes probe)

### What I did
`scripts/05-shapes.mjs`: count nodes `op(op(x, #a), #b)` (op associative) and `(x ± #a) ± #b` in every tree eqsat
sees under O2-eq and in the final O2 revisions. Then a scratch look at the most frequent node shapes of the final
O2 revisions of chess-search, sha-chacha, strength and lz-roundtrip.

### What worked
Both counts are **zero** on the whole corpus. The frequent shapes are `x << #`, `x + #`, `x + (y << #)`, `geu`,
`caddr`; the nested sums that exist have a variable inside: `((key + t15) + 6000)`, `((inv + at) - 1)`,
`(((h + sum1) + choice) + k)`.

### What I learned
There is nothing for reassociation to fold: two constants never meet in one tree. The front end and `constprop`
fold constants across statements, and the trees are small (largest 31 nodes). So the algebra table can only
rearrange trees, never shrink them, and the "locally worse step that enables a better one" does not occur in
this corpus at the tree level.

### What warrants a second pair of eyes
The probe's patterns (constant on the right only; `select` handles a constant on the left as an immediate too).

### Code review instructions
`node $T/scripts/05-shapes.mjs`.

## Step 11: the final instruction run (m3), the algebra sites, and a test threshold that was a guess

### What I did
- `node $T/scripts/02-measure.mjs --out $T/various/results/m3.json O2 O2-eq speed speed-eq --variant
  O2-eqa=O2-eq:simplify,fold,algebra --variant speed-eqa=speed-eq:simplify,fold,algebra` (about 45 minutes at
  load average 31).
- `scripts/06-algebra-sites.mjs O2-eq chess-search`: every rewrite whose explanation cites an algebra rule.
- Ran the typed suite (`node --test tests/typed/*.test.mjs`).

### What worked
```
pipeline     instr(7/10)  heldout(1103/20)  value-edits  rejected
O2               1090271           2366832          183         0
O2-eq            1090271           2366832          182         0
speed             789710           1764291          383         0
speed-eq          789710           1764291          372         0
O2-eqa           1088448           2363192          193         0
speed-eqa        788021           1760961          409         0
```
With the tie-break, speed-eq equals speed on every project (step 4's loss is gone), and O2-eq equals O2. The algebra
variant beats both, on one project: chess-search, O2 423,077 → 421,254 (−0.43%; held-out −0.43%) and speed
278,850 → 277,161 (−0.61%; held-out −0.60%); every other project is unchanged. The sites:

```
(15 - ((direction - 4) * 30))  =>  (15 + ((direction - 4) * -30))   (5 -> 4; assoc-mul fold-mul sub-neg)
(14 - (direction * 28))        =>  (14 + (direction * -28))         (4 -> 3; assoc-mul fold-mul sub-neg)
(((list + 512) + at) - 1)      =>  (at + (list + 511))              (3 -> 2; assoc-add comm-add fold-add one-mul sub-neg)
```
The first is exactly the case greedy rewriting cannot take: `sub-neg` makes the tree larger (`x - y` becomes
`x + y * -1`), and only after `assoc-mul` and `fold-mul` does it pay (`li 15; sub` from a register becomes `addi 15`).
The second is a constant pair the shapes probe (step 10) missed: it is `(x + #a) + y - #b`, two constants that meet
only after commutation.

Budget: under the oriented tables no tree comes near it (3 iterations, 27 e-nodes at most, 5,198 and 8,724
trees); under the algebra table 9 (O2-eqa) and 11 (speed-eqa) trees stop at the node limit (largest 778 e-nodes
after the iteration that passed 400; at most 8 iterations), in across-calls, algebra, orders, pressure,
regalloc-lab and chess-search. Saturation and extraction took 1.1 s (O2-eq) and 3.3 s (O2-eqa) over the corpus.

### What didn't work
The typed suite: 209 pass, 2 fail — my own corpus tests, at `assert.ok(revisions > 50)`: there are 46 (O2-eq)
and 47 (speed-eq) eqsat revisions. The threshold was a guess, not a measurement; replaced by the measured counts.
Every assertion before it (no rejected pass, derivations valid) had passed.

### What I learned
- The answer to the question is "only with laws greedy rewriting cannot use", and then only where a constant is
  split across a sum or hidden behind a subtraction: 10 rewrites on the corpus's O2-eq run, all in chess-search.
- The shapes probe looked for one shape; the e-graph found two others. A probe for "where could rules help" is
  weaker than running the rules.

### What warrants a second pair of eyes
The budget: 400 e-nodes is 15 times the oriented tables' largest graph; whether the trees it stops lose anything is
step 12's probe.

### Code review instructions
`various/results/m3.json`, `m3.txt`, `algebra-sites.txt`.

## Step 12: the node budget, measured

### What I did
`scripts/07-budget.mjs`: O2-eq with the algebra table at node limits 100, 400 and 1,600 on the five projects whose
trees stopped in m3 (across-calls, algebra, orders, pressure, regalloc-lab), and at 100 on chess-search
(`NODES=100`). Rewrote `BUDGET`'s comment in `eqsat.ts` from the numbers (the first version cited a script that
does not exist and numbers I had not measured; I wrote it before the measurement and should not have).

### What worked
```
project        limit  instructions  stops  largest graph  saturation ms
across-calls     100           640      2            288            137
across-calls     400           640      2            600            207
across-calls    1600           640      0            614            659
algebra          100            20      2            154            140
algebra          400            20      2            778            617
algebra         1600            20      2           2361           4821
orders          1600          1194      1           2154           3242
pressure        1600           240      0            659            375
regalloc-lab    1600          2614      0            667            480
chess-search     100        421254      0             63           1207
```
No limit changes any instruction count; time grows by up to 8× from 400 to 1,600. The trees that stop are long
sums (`algebra`'s `tidy`, 9 nodes, still stops at 2,361 e-nodes: commutativity and associativity over five terms).

### What I learned
The budget is a time limit, not a quality limit, on this corpus. Kept 400: it is what the corpus run measured.

### What was tricky
Not lowering the limit to 100 on the strength of six projects: trees elsewhere that saturated between 100 and 400
e-nodes were not re-measured at 100.

### What warrants a second pair of eyes
Nothing beyond the numbers.

### Code review instructions
`various/results/budget.txt`, `budget-chess.txt`.

## Step 13: the derivation's correspondence and the origins' differed by a note

### What I did
Re-ran `tests/typed/eqsat.test.mjs` with the measured revision counts. The corpus tests now reached the next
assertion and failed it: `revisionCorrespondence` (from origins) differed from the runner's correspondence (from the
derivation) on 17 eqsat revisions (call-chain, chess-search, constants, …). A scratch probe printed the first
difference in `constants`:

```
origins: {"from":["v:poly.4"],"relation":"eqsat","to":["v:poly.21","v:poly.4"]}
steps:   {"from":["v:poly.4"],"note":"rebuilt around a changed argument","relation":"eqsat","to":["v:poly.21","v:poly.4"]}
```

### Why
The rebuild step carried the note (on the `ActiveRule`), but the made value's origin did not: `Tx.rewrite` puts the
note on both (`origin(vid, { note })` and the step), my `make` passed no note in its `MakeOptions`.

### What worked
`make(REBUILT)` passes the note in the options for a rebuilt node; the probe then prints no difference on
constants, chess-search or orders.

### What I learned
The derivations test's equality (origins = steps) is a real check on a new pass: it caught a bookkeeping
difference no other test would have.

### What warrants a second pair of eyes
Whether rule-made nodes should carry the rule's `note` on their origin as `compileRules` does
(`provenance(...)`); the algebra and simplify notes are absent from eqsat's records today on both sides, so the two
correspondences agree, but the workbench shows no note for an eqsat rewrite.

### Code review instructions
`src/typed/eqsat.ts`, `build`'s `make`.

## Step 14: compile time (m4), and the report

### What I did
- Added per-pass timing to `02-measure.mjs` (`rulesMs`: fold + simplify, or eqsat, each with its meaning check) and
  ran it with `--repeat 3` on the 49 projects other than chess-search (left out for time; its m3 single run is
  quoted), pipelines interleaved per project: `m4-timing.json`. `scripts/08-timing-summary.mjs` summarizes it.
- Wrote the report (`reference/02-report-…md`).

### What worked
```
pipeline      pipeline ms  rule passes ms  ratio to base (median [p10, p90])  rule-pass ratio
O2                  34458            6593   1.000                              1.000
O2-eq               30774            6249   0.956 [0.487, 1.441]              1.000 [0.468, 3.382]
speed               63752            9706   1.000                              1.000
speed-eq            74646            8686   1.009 [0.649, 1.474]              1.046 [0.410, 2.339]
O2-eqa              38470            8345   1.051 [0.676, 1.935]              1.208 [0.503, 5.036]
```
The instruction counts of this run agree with m3 on the 49 projects (O2-eqa equals O2 without chess-search).

### What didn't work
The spread: a project's three runs differ by about 70% of their median (load average about 31), so the pipeline
totals cannot separate O2 from O2-eq. Only the structural statement holds: one eqsat application (one meaning
check) replaces two (fold's and simplify's), and saturation itself is 1.1 s over the corpus.

### What I learned
On this project's pipelines the meaning check, not the rewriting, dominates a rule pass's time; eqsat's graph costs
less than the check it saves.

### What warrants a second pair of eyes
The timing claims are weak by construction (loaded machine); the report says so.

### Code review instructions
`node $T/scripts/08-timing-summary.mjs $T/various/results/m4-timing.json`.

## Step 15: acceptance on the last commit

### What I did
`npm run build`; the baselines check; the suites (typed, framework, workbench, stdlib, tensor without the GPU files,
labs); `npm run check`; `npm run format:check`.

### What worked
Baselines: `no differences`. typed 211 pass / 0 fail / 2 skipped; framework 168/168; workbench 24 pass / 1 skipped;
stdlib 67/67; tensor 64/64; labs 108/108. tsc clean.

### What didn't work
`npm run format:check` flags six files I did not touch (`src/framework/core/data.ts`, `src/framework/ir/store.ts`,
`src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`); every file I
created or changed passes `prettier --check`. Left as found.

### What I learned
Nothing new.

### What warrants a second pair of eyes
The report's recommendation.

### Code review instructions
`various/results/suite-*.txt`, `baselines-check.txt`.
