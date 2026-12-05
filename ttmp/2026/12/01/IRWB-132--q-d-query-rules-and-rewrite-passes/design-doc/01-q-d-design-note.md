---
Title: Q-D design note
Ticket: IRWB-132
Status: active
Topics:
    - compiler
    - ir
    - query
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/query/rules.ts
      Note: PlanTerm, planSig, planRebuild, guards, rules R1-R9, module <-> term conversion
    - Path: repo://src/query/passes.ts
      Note: the four rewrite passes as transformations on query.logical
    - Path: repo://src/query/rules-verify.ts
      Note: a CaseSemantics per rule; campaigns as differentials, evidence with premises
ExternalSources: []
Summary: 'Lane Q-D (IRWB-132): the design of the query rule table, its verification and the rewrite passes, before code.'
LastUpdated: 2026-12-01T07:30:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Q-D design note

Lane Q-D of Q1 (IRWB-123's guide 3.5, 3.7, 4.1 "Q-D"; decision D8: the fixpoint driver is the library's
`rewriteInnermost`). New files: `src/query/rules.ts`, `passes.ts`, `rules-verify.ts`, `rules-evidence.json`,
`tests/query/rules.test.mjs`, `passes.test.mjs`, and the evidence generator in this ticket's `scripts/`. No other
file changes; `src/framework/index.ts` only if a name I import is missing (as far as I can see none is).

## Supported input domain

- Logical modules accepted by Q0's `LogicalIR` validator, with unique column ids (Q-B's normal-form domain).
- The binder's conventions: sort keys end with every output column ascending (checked, below), a `limit` sits on a
  `sort`. The passes do not rely on these for soundness; only the normal form's ability to prove does.
- Values as Q-B's evaluator defines them: strict errors (every operator evaluates its expressions on every row it is
  defined on; `AND`/`OR` evaluate all arguments), `QueryError('overflow')` from arithmetic and from `SUM`/`AVG`.

## The term view (rules.ts)

`PlanTerm = { id, node, inputs }`: a logical node with its inputs resolved. The node's own input fields are kept in
step with `inputs` by construction (every builder writes them from the children's ids), so `fromTerm` is a flatten.
`planSig`: `op` the node's operator, `args` the inputs, `attr` the canonical text of the node without its inputs.
`planRebuild.withArgs` rewrites the input fields. `toTerm(query)` and `fromTerm(query, term)` convert; `fromTerm`
refuses a duplicated id.

**Ids.** A rule that moves a node keeps its id; a rule that creates one mints it from the node it came from
(`n4` split gives `n4.1`, then `n4.1.1`; the first free `base.k`). Minting needs the query's ids, which a
`TermRule`'s right-hand side `(bindings, matched) => term` does not see. So a Q1 rule is a `TermRule` whose `rhs` is
built per application from a context: `QueryRule = { name, version, lhs, where, relation, rewrite(b, matched, ctx) }`
and `termRules(rules, ctx)` gives the library's `TermRule[]` with `rhs = (b, m) => rule.rewrite(b, m, ctx)`. The
context has `fresh(base)` and the catalog (R7 reads a column's nullability). *Simplest alternative:* ids from the
matched id alone (`n4` gives `n4.1` always); it collides when a rule fires twice on one node's descendants, and only
an argument about every rule's firing pattern would rule that out. The context costs one closure per application.

**Guards** are domain data evaluated by `holdsIn(ctx)(g, bindings, term)`:
`{ colsOf: 'left' | 'right' }`, `{ crossing: true }` (reads both sides), `{ safe: [vars] }` (the expressions at
those places contain no arithmetic: they cannot raise), `{ onGroup: true }`, `{ nonEmptyGroup: true }`,
`{ aggregatesSafe: true }`, `{ foldable: true }`, `{ conjunction: true }`, `{ groupsKept: true }`.

## The rules (guide 3.5, with side conditions corrected)

The evaluator's strict errors make every rule that changes *which rows* an expression is evaluated on unsound when
that expression can raise (Q-B found the same for the normal form, its condition 1). The guide's table omits this
for R1–R3 and R6, and R4 is unsound without two more conditions. My side conditions:

| # | name | identity | side condition | relation | proof |
|---|---|---|---|---|---|
| R1 | `split-conjunction` | σ_{p AND q}(E) → σ_p(σ_q(E)) | p is the first safe conjunct of the flattened AND, q the rest | split | linear, proved |
| R2 | `push-selection-join-left`, `-right` | σ_p(E ⋈_c F) → σ_p(E) ⋈_c F (mirror) | cols(p) ⊆ cols(E); p and c safe | modified | linear, proved |
| R3 | `selection-into-join` | σ_p(E ⋈_c F) → E ⋈_{c AND p} F | p reads both sides; p safe | merged | linear, proved |
| R4 | `push-selection-aggregate` | σ_p(γ_{G;A}(E)) → γ_{G;A}(σ_p(E)) | cols(p) ⊆ G; **G ≠ ∅** (γ_∅ of an empty input is one row); p safe; **no `SUM`/`AVG`, aggregate arguments safe** (an aggregate of a group p drops could raise) | modified | sampled |
| R5 | `push-selection-project` | σ_p(π_X(E)) → π_X(σ_{p[X]}(E)) | p and every expression of X safe | modified | sampled |
| R6 | `push-selection-sort` | σ_p(τ_K(E)) → τ_K(σ_p(E)) | p and the keys safe | modified | sampled |
| R7 | `fold-predicates` | σ_p(E) → σ_{fold p}(E), and σ_TRUE(E) → E | fold: comparisons of two literals evaluated; a comparison with a NULL literal (other side safe) is NULL; `x = x` → TRUE for a NOT NULL scan column; TRUE dropped from AND, FALSE from OR; NOT of a literal | modified, removed | sampled |
| R8 | `prune-columns` | a scan keeps only the columns read above it | computed by a walk (not matched); every column below a `distinct` is read | modified | sampled |
| R9 | `remove-distinct`, `remove-distinct-project` | δ(γ_{G;A}(E)) → γ(E); δ(π_X(γ(E))) → π_X(γ(E)) | for the second: every grouping column is a plain column of X | removed | sampled |

R2 and R3 match the same pattern; the table order (R2 left, R2 right, R3) is the precedence, so R3 takes only
selections that read both sides (R3's guard says so anyway, to make the rule sound alone). R10 is not a rule here
(the guide: the planner's).

## The passes (passes.ts)

| pass | rules | driver |
|---|---|---|
| `query.normalize` | R7, R1 | `rewriteInnermost` |
| `query.push-selections` | R2, R3, R4, R5, R6 | `rewriteInnermost` |
| `query.prune-columns` | R8 | a walk from the root (columns read above each node) |
| `query.remove-distinct` | R9 | `rewriteBottomUp` (the guide) |

Each is `transformation()` on `LogicalIR` with `relation: exact('query.result', 'origin')`, `writes` every node
kind and the four relation kinds, and `obligations.ensures: [resultKept]` (Q-B). `prepare` converts each query to a
term, runs the driver with `onRewrite` recording one derivation step per firing (`by: { rule: 'name@version',
table: 'query' }`, consumes the matched nodes, produces the replacement's, relation from the rule), and returns the
module with `makeDerivation('query.rewrite', steps)` (the correspondence is computed from it by the framework). No
firing: the module unchanged, so the runner answers `unchanged`. A pass whose driver reports `exhausted` throws (a
non-terminating rule set is a bug, not a refusal). Termination: R2–R6 move a selection strictly towards the leaves
or remove it, R1 splits a conjunction into strictly smaller ones, R7 fires once per selection (fold is idempotent;
the guard requires a change).

R8 as a walk and not a rule: whether a column is read is a fact about the plan above a scan, not about the matched
term. It is a backward "needed columns" analysis on a tree, which a recursive walk computes in one pass; the
framework's `dataflow` is for control-flow graphs. Reported, not built into the framework.

## Rule verification (rules-verify.ts)

**One `CaseSemantics` per rule** (the library's interface, `stdlib/term/verify.ts`): variables (relations as table
contents, predicates, grouping lists, projections, sort keys) with finite domains; `holds(env)` = the rule matches
the instantiated left-hand side with its guards (through the library's `firstMatch` on a one-rule index, the same
code path the passes use); `lhs(env)` = the observation (Q-B's `observe` on `evaluate`, a `QueryError` as an error
outcome) of the instantiated left-hand side; `rhs(env)` = the observation of the plan the rule's own `rewrite`
produced from it; `agree` = Q-B's `sameOutcomes`. So the rule's implementation is what is verified (the guide).

**The campaign is a framework differential.** `campaign(sem, { domain, linear })` turns a `CaseSemantics` into a
`differential` whose cases are the whole product of the variables' domains (filtered by `holds`), whose two ports are
the rule's two sides, `run` evaluates one side, `compare` is `agree`, with `soundCompare: true` (a disagreement under
an exact comparison of canonical observations is a counterexample, `fails/proved`) and, for a rule whose
small-model argument applies, `exhaustive: { domain }` (complete agreement is `holds/proved` with the domain as
premise). The evidence is the framework's; I add the claim `rule:<name>@<version>` and the premises. *Simplest
alternative:* the library's `enumerateCases` and an `Evidence` built by hand from its `CaseResult`, as Typed's
`verify.ts` does. It works, and it duplicates the differential's tally (counts, witness, verdict and strength); the
differential already has the bounded-domain option for exactly this (Q-FW, finding 7). The bridge
`CaseSemantics → differential` is domain-independent; it is finding 9's `fromCampaign` and I report it as framework
machinery built in the domain (second user: Typed's rule verifier).

**Domains.** Two, each stated in the evidence:
- *one-row* (linear rules R1–R3): tables `e(a, b)` and `f(c)`, nullable INT; each table empty or one row over
  {−3, …, 3, NULL}; predicates from a fixed atom set over the columns and the constant 0 (`x = 0`, `x < 0`,
  `x IS NULL`, `x = y`, `x < y`, a few `NOT`/`OR`/`AND` compounds, `TRUE`). Seven non-null values realize every order
  type of three columns and one constant.
- *small-bag* (R4–R9): bags of at most two rows over {−1, 0, 1, NULL}.

**Premises of a proved rule** (guide 3.5; not verified, recorded so a reader can discount them):
linear ("each relation variable occurs once on each side, under selection and inner join only, so a result row's
multiplicity is a polynomial in the input multiplicities, determined by databases of at most one row per relation:
Green, Karvounarakis, Tannen, PODS 2007"), generic ("the value domain realizes every order type of the compared
columns and the constants"), parametric ("the rewrite treats a predicate as opaque except for the columns it reads and
whether it contains arithmetic"). R5 and R7 are linear but not parametric (they rewrite the predicate), so they are
`sampled`; R4, R6, R8, R9 are not linear.

**Mutants that are rules** (guide 3.7), each must be refuted with a counterexample: R2 without its `colsOf` guard;
R7's `x = x → TRUE` on a nullable column; `σ_q ⊎ σ_¬q → E`, which in Q0's IR (no union) is the fold
`q OR NOT q → TRUE`. One more, because the guide's R4 condition misses it: R4 without `G ≠ ∅`.

**Recorded evidence.** `src/query/rules-evidence.json`, keyed by rule name: version, fingerprint, the evidence
(verdict, strength, premises, counts, method), campaign time. The fingerprint is `fingerprint` of the rule's data
(name, version, lhs, guards, relation), the source text of its `rewrite`, of the shared helpers and of the guard
evaluator, and the campaign's description (domain and variables' sizes). A rule's code changing changes it. The
generator is `scripts/01-rules-evidence.mjs` (writes the JSON; `check` compares).

## Tests

- `rules.test.mjs`: every rule has a record whose fingerprint matches; every recorded verdict `holds` (R1–R3
  `proved` with the three premises, the others `sampled`); the campaigns re-run if they are fast enough (decided by
  measurement), else the recorded ones are trusted through the fingerprint; the mutants refuted `fails/proved` with
  a counterexample database; unit tests of `toTerm`/`fromTerm` (round trip keeps ids) and minting.
- `passes.test.mjs`: each corpus module (shop, uni, graph: 30 queries) through each pass and through the chain of
  the four: `accepted` or `unchanged`; certificate relation `exact('query.result', 'origin')`; per query, an
  application whose firings are only R1, R2, R3 or R8 is decided `holds/proved` by the normal form, and every
  normal-form decision is also run through the differential (`resultAgreesByQuery`) in the test, which must agree;
  hand-built applications of R4, R5, R6, R9 (which the corpus does not exercise) accepted by the differential;
  derivation steps name the rules and the correspondence maps `n4` to `n4` and `n4.1`.

## Questions the brief asks me to answer

- Does the binder make sort keys name every output column? From `bind.ts:419-425`: it appends every output column as
  a plain column key, ascending; I check it on the corpus in `passes.test.mjs` (every ordered query's sort names every
  output column id) and report it. No change to `bind.ts`.
- The differential's reuse cache (`REUSE_MAX = 4`): rule campaigns set no `baselineKey` (each runs once per
  process), so the cache does not touch them. The per-query checks of a ten-query module do: I measure the passes
  test's differential runs with reuse on and off in a script and report it.

## Left out

- Arithmetic in the campaign domains (the `safe` guards are not exercised by a campaign: no generated value
  overflows); join-condition folding (R7 on joins); rule mutants other than the four above; the operator mutants
  (Q-E1's); R10 and join ordering (Q-E2).

## Changes during implementation (diary steps 3–5)

- The one-row domain also has the value 2^52 and the atom `0 < e.a + e.a`, which raises on it, so the `safe` guards
  are exercised by campaigns: two more mutants (R1 with a raising conjunct outside, R2 without `safe: 'pred'`) are
  refuted with an overflow on one side. "Left out" no longer lists arithmetic in the campaign domains.
- A rule built by a factory (`splitConjunction`, `pushBelow`) carries `captured`, the source of the functions its
  `rewrite` closes over: `Function.prototype.toString` shows a closure's body, not what it captured. The fingerprint
  covers `captured`, the campaign's own code and the variables' domains (not just their sizes).
- The linear premise also states the error argument (an error is raised on a database exactly when it is raised on a
  sub-database of at most one row per relation).
- R7 is two rules, `fold-predicates` (modified) and `drop-true-selection` (removed); R2 is two, left and right.
