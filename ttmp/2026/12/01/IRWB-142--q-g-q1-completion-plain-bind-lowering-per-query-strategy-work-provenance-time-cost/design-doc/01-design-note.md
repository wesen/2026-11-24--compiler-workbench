---
Title: 'Q-G design note: the lowering as a plain bind, a strategy per query, work provenance, a time cost'
Ticket: IRWB-142
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/passes/transformation.ts
      Note: claims(ctx), a transformation's relation per application (item 1)
    - Path: repo://src/framework/relation.ts
      Note: refines and productRelation (items 1 and 2)
    - Path: repo://src/framework/strategy/chain.ts
      Note: the step's relation resolved per application; eachPart (item 2)
    - Path: repo://src/query/lower.ts
      Note: query.lower takes the PhysicalChoice; deciders for the three planners
    - Path: repo://src/query/index.ts
      Note: per-query strategy, work provenance, time cost, optimizeQueryAsync
ExternalSources: []
Summary: 'Design of lane Q-G (IRWB-142): four items completing Q1, written before any code change.'
LastUpdated: 2026-12-01T12:00:00-05:00
WhatFor: ''
WhenToUse: ''
---

# Q-G design note

Base `r7w6-base` (c4ec56e). Baselines `no differences` at the start (`scripts/00-baselines-at-start.out.txt`);
framework declarations 397, barrel 204, `src/query/*.ts` 6,169 lines (`scripts/00-numbers-at-start.out.txt`).

**Supported input domain.** Q1 modules as the binder produces them (`compileQuery`), the four corpus schemas and
the hand-written modules of `tests/query/`. The chain runs that these items change are Q1's `optimizeQuery` (and the
new `optimizeQueryAsync`) and the framework tests that exercise the two additions. Nothing in Typed or Tix declares
the new field or uses the new term, so their behaviour is unchanged by construction; the baselines check it.

## Item 1: the lowering as a plain `bind`

**Today.** `lower(mode)` builds a transformation whose relation is fixed (`exact`, or `within` with the
running-sum bound); its parameter names a planner (`{ planner }`), which it re-runs in `eligible` and `prepare`, and
`eligible` refuses a choice that needs the other mode. `lowerStep(m, planner)` runs the planner once more at term
construction only to pick the mode. In the optimizer, C1 made the step `bind(costPlanner, (choice, input) =>
lowerStep(...))`: the body builds a different transformation for each decided value.

**The gap.** `bind(decider, t)` decides a parameter of a fixed `t`, whose relation was fixed when `t` was built.
The lowering's relation is a function of its application: `within` exactly when some hash aggregate of the decided
choice sums FLOATs in arrival order, which depends on the choice and on the input's column types.

**Decision: (a), a framework addition.** A transformation may declare, beside its `relation`, a function
`claims({ before, params })` that returns the relation one application claims. Its `relation` stays and is the
claim with no application known: the weakest member of the family. The framework requires every application's claim
to refine it (`refines(claim, relation)` in `relation.ts`: same observation; `exact` refines anything on it;
`within(b)` refines only `within(b)`); a claim that does not is a fault (`PassError badResult`). The obligations are
unchanged: they are checked against the application's relation (`app.relation`), as they already are for an explicit
step relation. In the chain, a step built without an explicit `relation` from a transformation that declares
`claims` resolves its relation from its actual input and parameters (its fixed `params`, the decided value of a
`bind`, or the run's `params`) before it is prepared; composition, `firstRelation` and the spelling of the result
(`'exact' | 'tolerance'`) follow the resolved claim. `prepareApplication` resolves it the same way for a direct
`applyTransformation`.

*Theory.* This is a claim indexed by the application: the step `t_p` claims `R(a, p)` about `(a, t_p(a))`, and
the per-application obligation is exactly translation validation's (Pnueli et al. 1998; Necula 2000): what is
checked is the claim of this application. The static `relation` is the join of the family in the refinement order
(the weakest claim every application satisfies), so a reader that knows no parameter still reads a sound claim.

*Simplest alternatives.*
- (b) keep the dependent form. It works, but the relation is computed outside the transformation, twice (in the
  caller to pick `lower(mode)`, and in `eligible` to refuse the other mode), and the step is a different
  transformation per mode; the brief asks for the plain `bind`.
- `relation` itself as a function of the parameters. Falls short: `t.claimed` and the spelling are read without
  parameters (`step()`'s default, the result's spelling), so a static claim is needed anyway.
- Encoding the mode in the `PhysicalChoice` (a hash aggregate marked `running`). Falls short: the planner would
  have to restate a property of the input's column types, and a wrong mark would make the claim wrong; the
  transformation can compute it from what it is given.

*Q1's use.* `query.lower` becomes one transformation (version 2) whose parameter is the `PhysicalChoice`;
`relation: within('query.result', 'query.sum-running/binary64')`; `claims` gives `exact('query.result', 'origin')`
unless the choice has a FLOAT `hashagg`. `eligible` validates the choice (as `invalid` does today). The three planners
become deciders (`query.physical.naive`, `.rule`, `.cost`, the last with `needs: { cardinality }`), and every
lowering is `bind(planner, lower)`. The step report's `decided` names the planner; the lowering's report keeps
`{ choice }`. *Second use:* Tix's CUDA lowering, whose relation (`exact` or `tolerance`, `CudaRun.lowering`)
depends on its schedule parameter (split reductions change the summation order); not verified here.

## Item 2: a strategy per query (census D6)

**Today.** `choose('query.strategy', …)` ranks the three strategies by the module's total cost: one choice for the
whole module.

**Decision: a framework term, `eachPart(parts, term)`.** It runs `term` on each independent part of the current
artifact and assembles the results. `Parts<S, T>` is the domain's: `id`, `version`, `adapter` (the input IR's),
`split(artifact) → { name, artifact }[]`, `assemble(input, results) → Artifact<T>`. The chain:
1. splits the current artifact and the origin; each part runs `term` with the origin's part of the same name as its
   origin, the run's manager, params and inputs, in its own branch (as an alternative of `choose` runs), with no store;
2. refuses with the first refusing part's status when a part refuses (evidence: every part's);
3. otherwise assembles the results and reports **one step**, `id = parts.id`, whose
   - relation is the product of the parts' relations (`productRelation`, below);
   - evidence is the conjunction of the parts' certificate evidence, one part per name, with counts in unit `part`
     (the shape of `byParts`);
   - correspondence maps the current artifact's entities to the assembled artifact's: the union of the parts'
     composed correspondences (identity for an unchanged part, its entities from `adapter`);
   - `parts` field lists each part's name and certificate (its steps, relation, evidence, choices);
4. adds every part's `ChoiceRecord`s to the certificate's `choices`, each with `part: <name>`.

*Theory.* This is the congruence (one-level traversal) `all(s)` of strategic rewriting (Visser, Benaissa,
Tolmach, ICFP 1998), stated on artifacts whose parts are independent: the whole's observation is the product of the
parts' observations, so a relation that holds on every component holds on the product. `productRelation`: on one
observation, `within(b)` if some part is `within(b)` (all such parts sharing the bound `b`), else `exact`; undefined
across observations or bounds. Evidence is a conjunction, as `byParts` is for checks. The product premise (the
observation decomposes over `split`) is the domain's, named by `parts.id@version` in the evidence's premises; the
framework does not check it.

*Simplest alternatives.*
- In the domain: split, run the existing term once per query, assemble, and build the module's certificate by hand.
  Falls short: hand-building a `Certificate` (evidence, relation, correspondence, choices) duplicates the chain's own
  construction, and the optimizer stops being one term.
- A product of certificates only (`productCertificate`), with the runs outside the chain. Needs the same relation,
  evidence and correspondence product, and still splits the optimizer into several runs. The term costs one branch in
  `runChain` more.

*Restrictions* (ordinary errors, each a "Later" item): `eachPart` runs stepwise (fused mode is refused) and with no
store (a store is refused); an unchanged part keeps its revision, so a cross-IR `term` must change every part (the
domain's `assemble` refuses mixed IRs).

*Q1's use.* `queryParts` splits a module into single-query modules that keep the whole catalog (the cost model and
the sample database read it), with artifact ids `<id>/<query>`, and assembles the physical queries in module order.
The optimizer is `seq(...rewrites, eachPart(queryParts, strategy))`, `strategy` the same `choose` over
`optimizer`, `syntactic`, `naive` as today, now a plain list (each lowering is a `bind`, so no proposer is needed).
`optimizeQuery(origin, { choice: 'module' })` keeps today's module-level choice: the comparison the brief asks for,
and the reference of the test "never worse per query". Second use: Tix modules with several functions, whose
autotuner chooses per function (`autotuneTix(program, fn)`); Typed's per-function backend variants.

The work cost must count every part on the **whole module's** sample database: the database's value pools come
from the module's queries, so a part's own sample would differ. The cost closes over it.

## Item 3: provenance for the work cost

`exactCost('query.work', …, { provenance })` with `generator: 'query.sample@1 (sampleDatabase)'`, `seed: '1'`,
`rows: 'table=n, …'` (the generated database's row counts, which can differ from the catalog's when keys cap a
table) and `scale: 'catalog STATS rows'`. The database is generated when the cost is built (it is needed by every
choice with two accepted alternatives), so the provenance states the generated counts.

## Item 4: a measured-time cost

`cost: 'time'`: `sampledCost<PhysicalModule>` with id `query.time`, unit `ms`; `sample` executes every query of
a candidate on the same sample database as `query.work` and returns the elapsed `performance.now()` milliseconds of
one execution (a `QueryError` ends the execution; its time counts). The framework's session interleaves candidates in
a shuffled order per round and `choose` compares at its default looks (5, 10, 15 samples), margin 0.02, alpha 0.05:
the same statistics `gpuTime` uses. `key` is the candidate's content hash; `device` is an option (default
`'cpu (this process)'`), `workload` names the catalog's row counts and the seed, `protocol` states the above.
Provenance: device, workload, data (generator and seed), protocol.

A sampled `choose` needs the asynchronous driver: `optimizeQueryAsync(origin, options)` runs the same term under
`run`; `optimizeQuery` refuses `cost: 'time'` with an error naming the async entry. The CLI's `--cost time` uses
the async entry. No warm-up execution: the session's shuffled order puts any first-execution cost on a random
candidate, and the median over at least five samples absorbs one outlier.

## Visible

- `explain`: a "Per query" section (query, chosen strategy, reason, relation, verdict and strength, each
  alternative's cost), then the full records.
- `tools/query.mjs`: `--cost estimate|work|time`, `--choice query|module`.
- Plan view: `certificateData` adds `parts` (name, relation, verdict, strength, chosen); the view renders a per-query
  table and labels each choice with its part.

## Tests (planned)

- `tests/framework/c9-claims-parts.test.mjs`: `claims` resolves per application under `step` with fixed params,
  under `bind` and under the run's params; the spelling follows; a claim that does not refine the declared relation
  is a fault; a transformation without `claims` is unchanged; `refines` and `productRelation` tables; `eachPart` on a
  toy IR: relation product, evidence counts, correspondence union and composition with a previous step, choices
  labelled, a refusing part refuses, fused and store refused, unchanged parts.
- `tests/query/`: the plain-`bind` lowering keeps the base's relation and evidence strengths per corpus project
  (module-level choice, compared with the W3 record); per-query choice never worse per query than the module-level
  choice under estimate and work, deterministic, every record replayed by `replayChoice`; the work provenance; the
  time cost's records replay; the CLI's `--cost time` runs.
- `tests/workbench/query.test.mjs`: the per-query data of the plan view.

## Left out

- Choosing the join order and the physical operators of one query by measured time (the time cost ranks the three
  strategies only).
- A check that `split` and `assemble` are inverse on observations (the product premise stays declared).
