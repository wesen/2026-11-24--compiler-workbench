---
Title: 'Q1 intern guide: a relational query language'
Ticket: IRWB-123
Status: active
Topics:
    - compiler
    - ir
    - framework
    - query
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/differential.ts
      Note: differential and differentialCheck; tally strength (finding 7)
    - Path: repo://src/framework/index.ts
      Note: |-
        The public barrel a third domain imports through (finding 5)
        the public barrel a third domain imports from
    - Path: repo://src/framework/passes/transformation.ts
      Note: transformation(); relation acceptance and default observation (findings 1, 4, 12)
    - Path: repo://src/framework/relation.ts
      Note: |-
        Relations exact/within; composeRelation (findings 1-3)
        relations; bag equality as exact on an observation
    - Path: repo://src/framework/strategy/chain.ts
      Note: The chain, step(), certificate, composeCertificate; no choose/bind (findings 2, 10, 11)
    - Path: repo://src/stdlib/term/rewrite.ts
      Note: rewriteBottomUp; no innermost driver (finding 8)
    - Path: repo://src/stdlib/term/verify.ts
      Note: Rule verification campaigns used for relational identities (probe 04, finding 9)
    - Path: repo://tests/framework/public-api.test.mjs
      Note: Barrel-exactness test with hard-coded domain directories (finding 6)
    - Path: repo://ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/03-toy-logical-ir.mjs
      Note: 'Probe: toy logical/physical plan IRs on the framework'
ExternalSources: []
Summary: 'Design and implementation guide for Q1, a small SQL-like query language on the IR framework: logical and physical plan IRs, bag-valued reference semantics, the result relation as exact equality of a bag (or list) observation, verified rewrite rules, cost-based join ordering and operator choice, differential and normal-form checks, lanes and waves, findings against the framework, the interface needed from IRWB-122, acceptance.'
LastUpdated: 2026-12-01T05:26:24.13185644-05:00
WhatFor: ""
WhenToUse: ""
---

# Q1 intern guide: a relational query language on the framework

This guide was written against branch `research/r5` at commit `6a1c83f`, which is tag `p5-done` plus ticket documents only (`git describe` prints `p5-done-2-g6a1c83f`; the two commits after the tag add IRWB-122's and IRWB-123's tickets). Every line reference was read there. Three labels are used, as in phase 5's guide. **Exists** marks what the code does today. **Proposal** marks a design for a lane to build, test or reject. **Not verified** marks a claim that rests on a reading or on standard theory and was not run (section 9). "The design" is IRWB-079's design document (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-design-consolidating-around-a-core-composable-framework.md`); "design §4.4" is its section 4.4. "Phase 5's guide" is IRWB-113's design document. "IRWB-122" is the parallel ticket that designs `choose` and `bind` on the chain and the evidence for a measured comparison (T7, autotuning Tix schedules on the GPU).

Five probes in this ticket's `scripts/` were run against the existing `dist/` build of `p5-done` (no rebuild). Each writes its output beside it as `NN-….out.txt`.

| Probe | What it shows |
|---|---|
| `00-baselines-at-start.out.txt` | the baselines oracle (`ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`) at the start: `no differences`, 51 s |
| `01-barrel-needs.mjs` | for about 80 framework names a query domain needs, whether the public barrel `src/framework/index.ts` exports them; which declaration the barrel's `Relation` is; the directory lists of the barrel-exactness test |
| `02-relations.mjs` | what `transformation()` accepts as a relation; how `composeRelation` treats list and bag observations and a relation kind it does not know; what a chain certifies when a step carries such a kind |
| `03-toy-logical-ir.mjs` | a logical and a physical plan IR in about 100 lines through the barrel only; a selection-pushdown rewrite and a lowering, each obliged by a `differentialCheck` that compares result bags; the chain's certificate; a wrong rewrite refused |
| `04-rule-verification.mjs` | five relational identities through the standard library's `verifyRule`, enumerating every small bag with and without NULL; a differential whose case list is a whole bounded domain |
| `05-cpu-join-timing.mjs` | nested-loop and hash join in plain JavaScript, timed interleaved at eight sizes: spread, crossover, and how a textbook cost formula ranks them |

## 1. What Q1 is for

The IR Workbench is a compiler framework in TypeScript (`src/framework/`, with a standard library of compiler algorithms in `src/stdlib/`) and two compilers built on it. **Typed** (`src/typed/`) is a small statically typed language compiled to 32-bit RISC-V; **Tix** (`src/tensor/`) is an index-notation tensor language compiled to CUDA. In both, every compilation step is a *transformation*: versioned code that turns an input *artifact* (an immutable revision of a value of one IR) into a candidate, which the framework's runner checks against the step's *obligations* before it publishes the candidate. Steps compose into a *chain*, whose *certificate* says what relation holds between the program the chain started from and the one it produced, and with what evidence.

The round that ended with phase 5 consolidated that core around six concepts (design §4.1): artifact, query, check, relation, transformation, strategy. Its claim is that the core is domain-independent: a new language should be able to reuse these concepts and not grow its own machinery beside them. Typed and Tix are weak evidence for that claim, because the core was extracted from them. Both have the same shape: compile a program, then check that the output computes the same function as the input, on generated inputs.

**Q1 is a third language with a different shape**, chosen to test the claim. It is a small SQL-like query language over tables, compiled into a physical execution plan and run by an interpreter. Four properties distinguish it from the first two:

- **Its meaning is a bag of rows, not a function value.** A query's result is a *multiset* of rows (a *bag*: a collection in which a row may occur several times, and in which order does not matter). Two plans of one query agree when their result bags are equal, in any order; with an `ORDER BY` they must also agree on the order. That is neither Typed's equality of results, traps and memory, nor Tix's numeric tolerance.
- **Its optimizer is cost-based.** The order in which tables are joined, and the algorithm that performs each join, change the running time by orders of magnitude and the result not at all. A query optimizer chooses among correct plans by an estimated cost. That is the design's `choose` (design §4.6), which IRWB-122 is designing for T7.
- **Its rewrites are identities of relational algebra with side conditions**: a selection moves below a join only if it reads columns of one side; an identity that holds in two-valued logic may fail once a column can be NULL. Checking them is the business of the framework's checks and of the standard library's rule verifier.
- **Checking is differential and cheap.** A query and its optimized plan can both be run on generated databases in microseconds, and small schemas can be enumerated exhaustively.

Every place where Q1 must build locally something the framework should provide is a finding against the framework, reported in section 5, not built quietly in the domain (the standing rule: framework first; additions domain-independent and taken from standard theory).

**The headline of this guide** is that the framework serves a relational language better than its two-relation vocabulary suggests, with a short list of real gaps:

1. **Bag equality is not a new kind of relation.** It is the existing `exact` relation on an *observation* that is a canonical bag: the result rows encoded and sorted. Probe 03 builds exactly this and obtains a certificate `{ kind: 'exact', observe: 'query.bag' }` through the public barrel alone. Q1 defines one observation, `query.result`, which is a bag for an unordered query and a list for a query with `ORDER BY`, and every Q1 step declares `exact` (or, for floating-point sums, `within`) on it. The real gap is elsewhere: the framework cannot state that one observation is coarser than another (list equality implies bag equality), it silently composes an unknown relation kind as `exact`, and a cross-IR step's default observation is its output IR's name, which makes a rewrite followed by a lowering compose to "undefined" (probe 02; findings 1–4).
2. **The rewrites fit the standard library's term machinery**, with two additions: a fixpoint ("innermost") rewrite driver, which `stdlib/term/rewrite.ts` deliberately does not have, and a way for a rule's evidence to carry a small-model argument as a premise, which Typed has in its own verifier and the library does not. Exhaustive verification of relational identities over small bags is fast: up to 193,600 cases in 1.7 s, and it finds the NULL counterexample to an identity that holds in two-valued logic (probe 04; findings 8–9).
3. **Most of the cost-based optimizer is not `choose`.** Join ordering searches a space of n! orders; physical planning chooses an operator per node. Both are standard dynamic programs, and the framework's right shape for them already exists: a *decision* (`passes/decision.ts`), where an untrusted planner computes a plan, `eligible` validates it, and a check confirms the candidate realizes it. What `choose` is for in Q1 is the small, top-level choice among a few complete strategies, by estimated cost or by measured work. Section 3.6 states that interface for IRWB-122 (requirements I1–I10), and Q1's first version does not block on it.
4. **Join reorderings and selection pushdowns can be proved per application**, cheaply, by a normal-form validator: an inner-join block is the product of its tables filtered by the conjunction of its predicates, so two blocks with the same tables and the same conjunct set are equal as bags. With the framework's `firstDecided`, the validator decides first and the differential runs only where it cannot. This is translation validation in the design's sense, and the strongest evidence Q1 can produce.
5. **Measured CPU time is the wrong cost at the sizes checking uses.** At tens of rows a join takes microseconds, the 90th/10th-percentile spread of repeated timings is 2–3×, and the ratio between two operators measured five times varied from 0.59 to 0.97 (and was 1.86 in a sixth run). The operators separate from about 64×64 rows on (probe 05). Q1's first version ranks plans by estimated cost, and offers counted work (the interpreter's deterministic count of rows touched) as its "measured" cost.
6. **The workbench is a Typed workbench.** Neither Tix nor a third language appears in it (`src/workbench/workbench.ts:11-38` imports Typed modules throughout). Showing Q1 there is a lane of its own, and the guide proposes a generic plan view driven by the IR adapter (finding 13, decision D6).

```mermaid
flowchart LR
  subgraph W0["Wave 0: shared types"]
    Z0["Q0: model.ts, logical ir.ts,<br/>corpus skeleton, test lists"]
  end
  subgraph W1["Wave 1"]
    FW["Q-FW: framework and stdlib additions<br/>(barrel names, relation validation,<br/>exhaustive differentials, rewriteInnermost)"]
    A["Q-A: parser, binder, printer"]
    B["Q-B: values, evaluator, observation,<br/>generators, result check, normal form"]
  end
  subgraph W2["Wave 2"]
    D["Q-D: rule table, rule verification,<br/>rewrite passes"]
    E1["Q-E1: physical IR, executor,<br/>lowering with a fixed planner"]
  end
  subgraph W3["Wave 3"]
    E2["Q-E2: statistics, cost model,<br/>join-order and operator planners"]
    F["Q-F: pipeline, certificate, CLI,<br/>choose (needs IRWB-122)"]
    W["Q-W: plan view in the workbench<br/>(decision D6)"]
  end
  subgraph W4["Wave 4"]
    ACC["acceptance run, census<br/>(coordinator)"]
  end
  Z0 --> A
  Z0 --> B
  A --> D
  B --> D
  FW --> D
  A --> E1
  B --> E1
  D --> E2
  E1 --> E2
  E2 --> F
  D --> F
  F --> W
  F --> ACC
  W --> ACC
  T7["IRWB-122: choose, bind,<br/>measured-comparison evidence"] -.-> F
```

## 2. Orientation

This section teaches what a reader needs before the design: what a query compiler does, relational algebra over bags (with NULL), one query traced through every stage Q1 will have, and the framework concepts Q1 is built from, with the files where they live.

### 2.1 What a query compiler does

A *relational database* holds *tables*. A table has a *schema*, an ordered list of named, typed *columns*, and a body of *rows*, each row one value per column. A *query* asks for a new table computed from existing ones. SQL, the standard query language, states the query declaratively: which rows and columns are wanted, not how to find them. The *query compiler* (in database literature, the *query optimizer* together with the parser) turns that statement into a program that computes the answer, and it has a large freedom in doing so, because many programs compute the same answer at very different costs.

The stages, in the order Q1 will have them:

1. **Parse.** The source text becomes a syntax tree: a `SELECT` with its list of output expressions, its `FROM` tables, its `WHERE` predicate, and so on.
2. **Bind.** Names are resolved against the *catalog* (the schemas of the tables, and statistics about their contents): `c.city` becomes "column `city` of the scan of `customers` aliased `c`", every expression gets a type, and errors such as an unknown column are reported here. The result is a *logical plan*: a tree of relational-algebra operators that says *what* is computed, with no commitment to algorithms.
3. **Rewrite.** Identities of relational algebra transform the logical plan into an equivalent one that is cheaper to run in almost any physical form: predicates are split into conjuncts and pushed below joins, so fewer rows are joined; columns nobody reads are pruned. Rewrites are justified by algebraic laws and need no statistics.
4. **Plan by cost.** The order of joins and the algorithm for each operator are chosen by estimating, from table statistics, how many rows each intermediate result will have (*cardinality estimation*) and what each algorithm costs on that many rows (*the cost model*). The result is a *physical plan*: a tree of executable operators (scan this table, filter, hash join with this build side, hash aggregate, sort).
5. **Execute.** An executor runs the physical plan on the actual tables. In Q1 it is an interpreter in TypeScript.

```mermaid
flowchart LR
  S["SQL text"] -->|parse| AST["syntax tree"]
  AST -->|"bind (catalog)"| L0["logical plan r0<br/>(origin)"]
  L0 -->|"rewrites<br/>(algebraic identities)"| L1["logical plan r1…rk"]
  L1 -->|"join order<br/>(decision, by cost)"| L2["logical plan,<br/>joins reordered"]
  L2 -->|"lowering<br/>(operator choice, by cost)"| P["physical plan"]
  P -->|"execute (database)"| R["result rows"]
  L0 -.->|"evaluate (database):<br/>the reference meaning"| R0["reference result"]
  R -.->|"compared as bags<br/>(or lists under ORDER BY)"| R0
```

The dotted edges are what makes this a workbench compiler rather than only a compiler: the logical plan the binder produced (the *origin*, `r0`) has a definitional interpreter, and every later revision, logical or physical, is checked against it on generated databases.

### 2.2 Relational algebra over bags

The logical plan is a term of *relational algebra*: operators that take tables and return a table. Database theory usually states the algebra over *sets* of rows. SQL is not set-based: `SELECT city FROM customers` returns one row per customer, so a city appears as often as it has customers, and only `DISTINCT` removes the repetitions. The algebra Q1 implements is therefore the algebra over *bags*. A bag over a set of rows can be written as a function from rows to *multiplicities* (natural numbers): the bag {Bergen, Bergen, Oslo} maps Bergen to 2 and Oslo to 1.

Q1's operators, with their bag semantics (write `m_E(t)` for the multiplicity of row `t` in the result of `E`):

| Operator | Written | Meaning on bags |
|---|---|---|
| scan | `R` | the table's rows, each with its multiplicity in the table |
| selection | `σ_p(E)` | `m(t) = m_E(t)` if `p(t)` is *true*, else 0 (a predicate that is *false* or *unknown* drops the row) |
| projection | `π_X(E)` | each row restricted to the columns (or expressions) `X`; multiplicities of rows that become equal *add up* (no duplicate removal) |
| product | `E × F` | every pair: `m(t·u) = m_E(t) · m_F(u)` |
| inner join | `E ⋈_c F` | `σ_c(E × F)` |
| grouping and aggregation | `γ_{G; a1=f1(e1), …}(E)` | one row per distinct value of the grouping columns `G`, with each aggregate computed over the group's rows (with their multiplicities) |
| duplicate elimination | `δ(E)` | every row with multiplicity 1 if it occurs at all |
| sort | `τ_K(E)` | the same bag, as a list ordered by the keys `K` |
| limit | `λ_n(E)` | the first `n` rows of a list |

Two facts about this table carry most of the design:

- **Selection, projection, product and union are linear in each argument.** The result's multiplicity of a row is a sum of products of the inputs' multiplicities. This is why many identities are cheap to verify (section 3.5): a linear identity that holds on every input of at most one row per table holds on every input. Grouping and duplicate elimination are not linear, and identities involving them need wider checks.
- **Rows are identified by named columns, not by position.** In Q1 a row is a record from *column ids* to values (`{ 'c.city': 'Bergen', 'o.amount': 7 }`), so `E × F` and `F × E` are the same bag: the join is commutative without a reordering projection. The output column order of a query is a property of the query's final projection, not of every intermediate table.

**NULL and three-valued logic.** SQL has a value `NULL` that stands for "no value". A comparison with `NULL` is neither true nor false but *unknown*, and the logical connectives follow Kleene's strong three-valued logic (the same logic the framework's `Verdict` uses, design §4.3):

| `p` | `q` | `p AND q` | `p OR q` | `NOT p` |
|---|---|---|---|---|
| true | unknown | unknown | true | false |
| false | unknown | false | unknown | true |
| unknown | unknown | unknown | unknown | unknown |

(The rows with both values known are ordinary logic.) `WHERE` keeps a row only if its predicate is *true*. A consequence that matters for rewrites: `σ_p(E) ⊎ σ_{NOT p}(E) = E` (where `⊎` is bag union, adding multiplicities) holds in two-valued logic and fails in three-valued logic, because a row on which `p` is unknown is in neither part. Probe 04 finds exactly this counterexample the moment NULL is in the value domain: the bag `[(0,0), (NULL,0)]` with `p` = `a = 0` loses its second row.

### 2.3 One query through every stage

The running example of this guide. The catalog has two tables:

```sql
-- corpus/query/shop/schema.sql (proposal)
CREATE TABLE customers (id INT NOT NULL, name STRING NOT NULL, city STRING, PRIMARY KEY (id));
CREATE TABLE orders (id INT NOT NULL, customer INT NOT NULL, amount INT NOT NULL, day INT NOT NULL, PRIMARY KEY (id));
```

and the query asks, for each city other than Oslo, how many orders its customers placed from day 3 on and what they amounted to, the biggest city first:

```sql
-- corpus/query/shop/revenue.sql (proposal)
SELECT c.city, COUNT(*) AS n, SUM(o.amount) AS revenue
FROM customers c JOIN orders o ON o.customer = c.id
WHERE o.day >= 3 AND c.city <> 'Oslo'
GROUP BY c.city
ORDER BY revenue DESC;
```

A small database for the trace (one of the generated cases would look like this, with smaller numbers):

| customers: id | name | city |
|---|---|---|
| 1 | Ana | Bergen |
| 2 | Bo | Oslo |
| 3 | Cy | Bergen |
| 4 | Di | NULL |
| 5 | Eve | Tromsø |

| orders: id | customer | amount | day |
|---|---|---|---|
| 10 | 1 | 5 | 2 |
| 11 | 1 | 7 | 4 |
| 12 | 2 | 3 | 5 |
| 13 | 3 | 4 | 3 |
| 14 | 3 | 6 | 6 |
| 15 | 4 | 9 | 5 |
| 16 | 9 | 2 | 4 |
| 17 | 5 | 8 | 3 |

**Bind.** The binder produces the logical plan `r0`, the origin. Each operator is a node with an id that stays stable through later steps where the node survives (section 3.2):

```text
query revenue (ordered)        output: city ← c.city, n ← n5.n, revenue ← n5.revenue
n6   τ revenue DESC            (ties broken by every output column, ascending: §3.1)
n5   └ γ group c.city; n = count(*), revenue = sum(o.amount)
n4     └ σ o.day >= 3 AND c.city <> 'Oslo'
n3       └ ⋈ o.customer = c.id
n1         ├ scan customers AS c
n2         └ scan orders AS o
```

**Evaluate the origin** (the reference meaning). The join pairs every order with its customer: (1,10), (1,11), (2,12), (3,13), (3,14), (4,15), (5,17); order 16 has no customer 9 and disappears. The selection keeps a pair only if `o.day >= 3` is true and `c.city <> 'Oslo'` is true: (1,10) fails on the day; (2,12) fails on the city; (4,15) has `NULL <> 'Oslo'`, which is unknown, so it is dropped too. Left: (1,11) amount 7, (3,13) amount 4, (3,14) amount 6, all Bergen, and (5,17) amount 8, Tromsø. Grouping by city gives (Bergen, 3, 17) and (Tromsø, 1, 8); the sort puts Bergen first. The query's *observation*, the form of its result that the checks compare (section 3.4: a sorted bag of rows, or a list when the query orders its result), is the list `[(Bergen, 3, 17), (Tromsø, 1, 8)]`.

**Rewrite.** Three rewrite passes change the plan, each a separate step of the chain, each checked (section 3.5 lists the passes and the rules they apply):

1. `query.normalize` applies rule R1, `σ_{p AND q}(E) → σ_p(σ_q(E))`. The node `n4` keeps the first conjunct; a new node `n4.1` (its id minted from `n4`'s, section 3.2) holds the second.
2. `query.push-selections` applies rule R2, `σ_p(E ⋈_c F) → σ_p(E) ⋈_c F` when `p` reads only columns of `E`, until it no longer matches. `o.day >= 3` reads only `o`'s columns, so it moves onto the scan of `orders`; `c.city <> 'Oslo'` moves onto the scan of `customers`.
3. `query.prune-columns` (rule R8): `name` of customers and `id` of orders are read by nothing above their scans; the scans stop producing them.

```text
query revenue (ordered)
n6   τ revenue DESC
n5   └ γ group c.city; n = count(*), revenue = sum(o.amount)
n3     └ ⋈ o.customer = c.id
n4.1     ├ σ c.city <> 'Oslo'
n1       │ └ scan customers AS c      columns id, city
n4       └ σ o.day >= 3
n2         └ scan orders AS o         columns customer, amount, day
```

**Plan by cost.** The catalog's statistics (section 3.6) say customers has 5 rows with 3 distinct non-null cities and a null fraction of 0.2, orders 8 rows with `day` between 2 and 6. The cost model estimates `c.city <> 'Oslo'` keeps 0.8 × (1 − 1/3) of the customers, 2.67 rows (the truth on this database: 3), and `o.day >= 3` keeps (6 − 3)/(6 − 2) of the orders, 6 rows (truth: 7). With two tables there is one join order up to commutation, so the join-order step (`query.join-order`, section 3.6) runs and changes nothing: its outcome is `unchanged`. The operator choice is between a nested-loop join (2.67 × 6 ≈ 16 rows touched, by section 3.6's cost table) and a hash join that builds its table on the smaller estimated input, customers (2 × 2.67 + 6 + the estimated output ≈ 14). The hash join is cheaper, if only just; at the planned sizes of section 3.1's `STATS` lines the difference is three orders of magnitude. The grouping becomes a hash aggregate. The lowering produces the physical plan:

```text
query revenue
n6   sort revenue DESC, city ASC, n ASC
n5   └ hashagg group c.city; n = count(*), revenue = sum(o.amount)
n3     └ hashjoin build left; keys c.id = o.customer
n4.1     ├ filter c.city <> 'Oslo'
n1       │ └ seqscan customers AS c (id, city)
n4       └ filter o.day >= 3
n2         └ seqscan orders AS o (customer, amount, day)
```

The estimates were wrong (2.67 against 3, 6 against 7), and nothing depends on their being right except speed: the choice is checked like every other step, and a bad estimate can only make the plan slower.

**Execute.** The filtered customers are Ana, Cy and Eve; the hash table maps id 1, 3 and 5 to them. Probing with the seven filtered orders matches 11, 13, 14 and 17; the hash aggregate builds groups Bergen (3 rows, 17) and Tromsø (1 row, 8); the sort emits Bergen, then Tromsø. The observation is the same list as the origin's.

**Check and certify.** Every logical step is first offered to the normal-form validator (section 3.5), which proves splits, pushdowns, pruning and join reorderings by comparing normalized plans, without running anything; a step it cannot decide, and the lowering, are checked by comparing the candidate's observation with the origin's on 100 generated databases (section 3.7). The chain's certificate then reads, in the format of `strategy/chain.ts:152-164`:

```text
origin    revenue@r0 (query.logical)       result   revenue@… (query.physical)
relation  { kind: 'exact', observe: 'query.result', anchor: 'origin' }
evidence  holds / sampled  (all over the kept steps; the weakest decides)
  query.normalize        holds / proved   normal-form
  query.push-selections  holds / proved   normal-form
  query.prune-columns    holds / proved   normal-form
  query.lower            holds / sampled  100/100 cases
  (query.join-order: unchanged, not a kept step)
correspondence  r0 → physical: n4 → n4, n4.1 (split); n1, n2, n3, n5, n6 → themselves
```

That record is the end-to-end claim: the physical plan computes the query the user wrote, on every database the generator produced; and the logical rewrites, which a wrong rule would most likely break, are proved for this query.

### 2.4 The framework concepts Q1 uses (exists)

Each concept below is introduced with what it is for, then where it lives. Every name Q1 imports must come through the public barrel `src/framework/index.ts`, which exports what the domains use (192 names at `p5-done`); a test enforces that no file outside the framework imports a framework module by another path (`tests/framework/public-api.test.mjs:64-77`).

**IR types and adapters.** An *IR type* (`defineIR`, `contracts/definitions.ts:76`) names a representation, gives its version and a runtime `validate`, and lists its entity ids. An *adapter* (`defineAdapter`, `ir/adapters.ts:26`; the interface is `IRAdapter`, `ir/types.ts:66-83`) presents a value of the IR as a graph: *entities* (`IREntity`: id, kind, attributes) and *relations* between them (`IRRelation`: id, kind, a category such as `containment` or `dependency`, ends, an optional order). The framework never reads a domain's value directly; it reads it through the adapter. That is what lets one runner, one store and one correspondence mechanism serve every IR. Tix's adapter (`src/tensor/ir.ts:169-181`) is the model: functions and tensor statements as entities, `contains` and `reads` as relations.

**Artifacts.** `createIRArtifact(adapter, id, value)` (`ir/adapters.ts:128`) validates a value, freezes it and gives it a *revision*, a content hash of kind, schema version and value. An artifact is immutable; a transformation produces a new one. The artifact's `id` names a *lineage* (all revisions of one program); its `revision` names one value.

**Correspondence and derivation.** When a step turns revision `a` into `b`, the *correspondence* (`EntityCorrespondence`, `ir/types.ts:158`) says which entities of `b` came from which of `a` (`{ from: ['n4'], to: ['n4', 'n4.1'], relation: 'split' }`). A *derivation* (`makeDerivation`, `ir/derivation.ts`) is the producer's record of why, as steps with premises; the correspondence can be computed from it. Correspondences compose along a chain (`composeCorrespondence`, `ir/correspondence.ts`), which is how the certificate above maps the origin's nodes to the physical plan's.

**Transformations.** `transformation(spec)` (`passes/transformation.ts:194-248`) declares a step: `id`, `version`, `description`; either one IR (`ir`, `adapter`, and the entity and relation kinds it `writes`) or two (`from`, `to`, for a *cross-IR* transformation such as a lowering); a `relation` (section 3.4); optional `needs` (analyses computed on the input through the analysis manager); `eligible` (whether it applies); `prepare` (the candidate: a new value with correspondence entries or a derivation); and `obligations` (`requires` on the input, `ensures` on the candidate). Tix's `pass` helper (`src/tensor/passes.ts:219-231`) is a ten-line use.

**Outcomes.** Running a transformation gives an `Outcome` (`passes/outcome.ts`): `accepted` or `unchanged` with a result; `ineligible` when `eligible` or a `requires` said no; `rejected` when an obligation failed; `undecided` when one could not decide. A thrown error is a fault (a bug), not a refusal.

**Checks and evidence.** A *check* (`Check<Ctx>`, `check/evidence.ts:106-110`) is `{ id, version, run(ctx) }` returning `Evidence` (`:86-105`): a claim, a three-valued `verdict` (`holds`, `fails`, `unknown`), a `strength` (`proved > sampled > declared`), a method, premises, optional counts and a witness. Three combinators combine evidence (`:146-275`): `all` (Kleene conjunction, weakest strength), `firstDecided` (run checks of one claim strongest first, keep the first that decides) and `byParts` (one claim per part, conjoined, with counts). An obligation is a check on the *application* (`Application`, `check/application.ts:50-75`: the step, `before`, `candidate`, `origin`, the claimed relation, the correspondence, parameters, facts).

**The differential.** `differential(spec)` (`contracts/differential.ts:126-157`) packages the comparison of two artifacts on generated cases: the spec says how to generate cases from a seed (`cases`), how to run each side on a case (`run`), and how to compare two outcomes (`compare`); optional keys let cases and the baseline's outcomes be computed once and reused. `differentialCheck(invariant, bind)` (`:481-499`) makes it a `Check` on an application. The comparison is the domain's: this is where Q1's bag equality goes (section 3.4).

**Relations.** A relation (`relation.ts:17-19`) is what a step claims about its output: `exact` (the observations are equal) or `within` (the candidate's observation is within a named bound of the origin's), each on a named observation, `observe`, with an `anchor` (`input` or `origin`). `composeRelation` (`:37-43`) composes the relation established so far with the next step's.

**The chain and the certificate.** `seq`, `step` and `attemptStep` build a *term*; `run` and `runSync` run it under the asynchronous or synchronous driver and return the outcome plus a `Certificate` (`strategy/chain.ts:152-164`): origin, input, result, the composed relation, the evidence (`all` over the kept steps), each step's report and the composed correspondence. `composeCertificate` (`:205-225`) composes the certificates of two runs.

**Decisions.** `decision({ eligible, prepare, conforms })` (`passes/decision.ts:8-39`) is a transformation whose parameter is a *plan* computed by someone else: `eligible` validates the plan, `prepare` applies it, `conforms` checks the candidate realizes it. Tix's scheduler uses it three times (`src/tensor/schedule.ts:423`, `:621`, `:701`). It is the framework's form of translation validation for choices: the chooser is untrusted, the result is checked.

**Plans.** A *plan* (`strategy/ir.ts`, `builders.ts`, `interpreter.ts`) is serializable JSON that composes algorithms with `sequence`, `fork` and `chooseBest` (run branches, keep the best by a metric), `repeatUntilStable`, `require` (bind an analysis's value). It is the older composition language; phase 5 kept it because the chain has no choice, repetition or binding (phase 5's guide §6.5). IRWB-122 designs `choose` and `bind` for the chain.

### 2.5 How a domain is laid out: Tix as the model (exists)

Tix is the smaller domain, and Q1 follows its layout file for file:

| Tix file | Lines | What it holds | Q1's counterpart |
|---|---:|---|---|
| `model.ts` | 68 | the value types (module, function, statement, expression) and helpers | `model.ts`: catalog, plans, expressions |
| `parser.ts` | 324 | source text to a module | `parser.ts` (SQL subset), `bind.ts` (names, types) |
| `ir.ts` | 181 | `defineIR` with a validator, the adapter | `ir.ts` (logical), `physical.ts` (physical) |
| `evaluate.ts` | 197 | the reference interpreter (f32 and f64, with an error bound) | `evaluate.ts` (logical), `execute.ts` (physical), `values.ts` |
| `passes.ts` | 335 | the rewrites as transformations, with term rules over `exprSig` | `rules.ts`, `passes.ts` |
| `contract.ts` | 274 | case generation and the meaning gate (a differential) | `generate.ts`, `observe.ts`, `contract.ts` |
| `schedule.ts`, `strategy.ts` | 733, 301 | scheduling decisions and the plan that composes them | `cost.ts`, `planner.ts`, `lower.ts` |
| `index.ts` | 201 | the domain API: `compileTix`, `optimizeTix`, `runTix`, … | `index.ts`: `compileQuery`, `optimizeQuery`, `runQuery`, `explain` |

Tix's tests live in `tests/tensor/` and import the compiled `dist/tensor/index.js`; its corpus is `corpus/tensor/<program>/main.tix`. Q1's tests go in `tests/query/`, its corpus in `corpus/query/<schema>/`.

## 3. Design (proposal)

The design takes the brief's nine points in dependency order. Each subsection states the options, recommends one, and says what the recommendation costs. Decisions that need the coordinator are collected in section 7 with the same labels (D1–D10).

### 3.1 The language subset

**What a source file is.** A Q1 source file holds table declarations and named queries. The table declarations form the catalog; each query is compiled separately but shares it. A file is the unit of compilation, as a Tix module is.

```sql
-- corpus/query/shop/main.sql (proposal)
CREATE TABLE customers (id INT NOT NULL, name STRING NOT NULL, city STRING, PRIMARY KEY (id));
CREATE TABLE orders (id INT NOT NULL, customer INT NOT NULL, amount INT NOT NULL, day INT NOT NULL,
                     PRIMARY KEY (id));
STATS customers ROWS 5000 NDV (city 40) NULLS (city 0.05);
STATS orders ROWS 200000 NDV (customer 4800, day 365) RANGE (day 1 365);

QUERY revenue AS
SELECT c.city, COUNT(*) AS n, SUM(o.amount) AS revenue
FROM customers c JOIN orders o ON o.customer = c.id
WHERE o.day >= 3 AND c.city <> 'Oslo'
GROUP BY c.city
ORDER BY revenue DESC;
```

`STATS` lines are the catalog's statistics for cost estimation (section 3.6). They describe the database the query is *planned* for, not the generated databases it is *checked* on; a file without them gets defaults.

**D1, the syntax: SQL subset or algebra syntax.**

| Option | For | Against |
|---|---|---|
| (a) a SQL subset | the notation every reader of a query optimizer knows; the binder's work (scopes, aliases, `GROUP BY` validity) is part of what a query compiler is; corpus queries can be compared with a real database by hand | a larger parser (about 400 lines, Tix's is 324) and a binder |
| (b) a relational-algebra syntax (`select(p, join(c, R, S))`) | trivial parser; the source is already the logical plan | nobody writes queries this way; skips binding, which is where SQL's semantics (grouping rules, NULL) are decided |

**Recommendation: (a)**, with the algebra as the *printed* form of the logical IR (the trees of section 2.3), so both notations exist and only one is parsed.

**The first version's subset.** Small enough for one round, large enough that each optimizer component has something to do:

- **Types:** `INT` (a safe integer), `FLOAT` (a binary64 number), `STRING`, `BOOL`; each column `NOT NULL` or nullable. A literal `NULL`.
- **`SELECT`** with expressions and `AS` aliases, `*`, and `DISTINCT`.
- **`FROM`** with comma-separated tables and `JOIN … ON` (inner joins only), each table with an optional alias.
- **`WHERE`** with comparisons (`= <> < <= > >=`), `AND`, `OR`, `NOT`, `IS [NOT] NULL`, and arithmetic `+ - *` on numbers.
- **`GROUP BY`** columns, with the aggregates `COUNT(*)`, `COUNT(e)`, `SUM`, `MIN`, `MAX`, `AVG`; **`HAVING`**.
- **`ORDER BY`** expressions or output names with `ASC`/`DESC`; **`LIMIT n`**.

**Deferred**, each with the reason:

- *Subqueries* (`IN (SELECT …)`, `EXISTS`, scalar subqueries) and therefore *decorrelation*. Decorrelation (rewriting a correlated subquery into a join or a semi-join) is the most interesting rewrite in the brief's list and the most error-prone, and it needs operators the first version does not have (semi-join, anti-join, a dependent join). It is the natural second step once the rule machinery, the normal-form validator and the checks are proved on the flat subset. Section 3.5 sketches where it would go.
- *Outer joins.* They introduce NULLs that are not in the data, and with them the hardest side conditions of join reordering (outer joins do not associate freely with inner ones). Inner joins exercise the join-order search fully.
- *Set operations* (`UNION`, `INTERSECT`, `EXCEPT`), *window functions*, *`/`* (division needs a decision about division by zero), *string functions*, *dates*.
- *Data modification* (`INSERT`, `UPDATE`): Q1 compiles queries, not transactions.

**D2, NULL: in the first version or not.** Three options:

| Option | Meaning | Cost |
|---|---|---|
| (a) no NULL | two-valued logic; every column `NOT NULL` | the smallest evaluator; but rewrites verified without NULL are verified for a language without NULL, and adding NULL later reopens every rule |
| (b) NULL with three-valued logic | Kleene logic in `WHERE` and `HAVING` (section 2.2); aggregates skip NULL inputs (`SUM` of no non-null value is NULL, `COUNT(*)` counts rows); `GROUP BY` and `DISTINCT` treat NULLs as equal; `ORDER BY` puts NULLs first ascending | about 60 lines of value semantics (`values.ts`); every rule needs a nullability side condition where it matters; generators must produce NULLs |
| (c) NULL in data, two-valued predicates | `NULL = NULL` is true | not SQL, and unsound for the rewrites a reader would expect to hold |

**Recommendation: (b).** The reason is the purpose of the round. Q1 is there to test whether the framework's checks catch what a query compiler gets wrong, and NULL is where query rewrites go wrong: probe 04's identity `σ_q(L) ⊎ σ_{NOT q}(L) = L` passes every two-valued campaign and fails at the first bag with a NULL. Without outer joins and subqueries, NULL enters only from data, so the cost is bounded: the value semantics and a nullability bit per column, which the binder computes.

**Ordering, and why `ORDER BY` is made total.** SQL's `ORDER BY` orders rows by its keys, and leaves the order of *ties* (rows equal on every key) unspecified; with `LIMIT`, it leaves unspecified even *which* tied rows are returned. A specification that allows several answers cannot be checked by equality: the check would have to ask whether the candidate's answer is *one of* the allowed answers, which is a *refinement* relation, not `exact` or `within`. **Proposal:** Q1's `ORDER BY` is total by definition: ties are broken by every output column in ascending order, then by nothing (rows equal on every output column are indistinguishable, so their order does not matter). The binder appends the tie-breaking keys to the sort node, the physical sort implements the same keys, and list equality is then the right check. For the same reason `LIMIT` requires an `ORDER BY` in Q1 (a binder error otherwise): `LIMIT` over an unordered bag leaves unspecified which rows are returned. The cost is that Q1 cannot model an engine that exploits the freedom (a top-n heap that returns any of the tied rows); the refinement relation that would allow it is finding 18, deferred.

### 3.2 The IRs

Q1 has two framework IRs, the *logical plan* and the *physical plan*, and a syntax tree that is internal to the parser. The syntax tree is not a framework IR because nothing checks or transforms it: the binder's output is the first artifact, the origin, exactly as Tix's `compileTix` makes its origin from `parse(source)` (`src/tensor/index.ts:35-38`).

**The value types** (proposal, `src/query/model.ts`; written in wave 0 so that every lane imports the same types):

```ts
// src/query/model.ts (proposal)
export type ColumnType = 'int' | 'float' | 'string' | 'bool';
/** A value of a column: null is SQL's NULL. An int is a safe integer; a float any binary64 number. */
export type Value = number | string | boolean | null;

export interface Column { readonly name: string; readonly type: ColumnType; readonly nullable: boolean }
export interface TableStats {
  readonly rows: number;
  readonly ndv: Readonly<Record<string, number>>;          // distinct non-null values per column
  readonly nulls: Readonly<Record<string, number>>;        // fraction of NULLs per column
  readonly range: Readonly<Record<string, readonly [number, number]>>;
}
export interface Table {
  readonly name: string;
  readonly columns: readonly Column[];
  readonly key?: readonly string[];                        // a declared primary key (unique, not null)
  readonly stats: TableStats;
}
export interface Catalog { readonly tables: Readonly<Record<string, Table>> }

/** A bound column: `alias.column` for a scan's column, `node.name` for a computed one (an aggregate, an expression). */
export type ColumnId = string;

/** Scalar expressions, typed by the binder. */
export type Expr =
  | { readonly kind: 'col'; readonly id: ColumnId }
  | { readonly kind: 'lit'; readonly value: Value }
  | { readonly kind: 'cmp'; readonly op: '=' | '<>' | '<' | '<=' | '>' | '>='; readonly args: readonly [Expr, Expr] }
  | { readonly kind: 'and' | 'or'; readonly args: readonly Expr[] }
  | { readonly kind: 'not'; readonly arg: Expr }
  | { readonly kind: 'isnull'; readonly arg: Expr; readonly negated: boolean }
  | { readonly kind: 'arith'; readonly op: '+' | '-' | '*'; readonly args: readonly [Expr, Expr] };

export type AggFn = 'count*' | 'count' | 'sum' | 'min' | 'max' | 'avg';
export interface Agg { readonly id: ColumnId; readonly fn: AggFn; readonly arg?: Expr; readonly distinct?: boolean }
export interface SortKey { readonly expr: Expr; readonly desc: boolean }

/** Logical operators. A node names its inputs by node id; a query is a tree of nodes. */
export type LogicalNode =
  | { readonly op: 'scan'; readonly table: string; readonly alias: string; readonly columns: readonly string[] }
  | { readonly op: 'select'; readonly input: string; readonly pred: Expr }
  | { readonly op: 'project'; readonly input: string; readonly exprs: readonly { readonly id: ColumnId; readonly expr: Expr }[] }
  | { readonly op: 'join'; readonly left: string; readonly right: string; readonly cond: Expr }   // inner; TRUE is a product
  | { readonly op: 'aggregate'; readonly input: string; readonly group: readonly ColumnId[]; readonly aggs: readonly Agg[] }
  | { readonly op: 'distinct'; readonly input: string }
  | { readonly op: 'sort'; readonly input: string; readonly keys: readonly SortKey[] }
  | { readonly op: 'limit'; readonly input: string; readonly count: number };

export interface OutputColumn { readonly name: string; readonly id: ColumnId; readonly type: ColumnType; readonly nullable: boolean }
export interface Query<N> {
  readonly name: string;
  readonly root: string;
  readonly nodes: Readonly<Record<string, N>>;
  readonly output: readonly OutputColumn[];
  /** The result is a list (ORDER BY at the root, possibly under LIMIT), else a bag. */
  readonly ordered: boolean;
}
export interface Module<N> { readonly catalog: Catalog; readonly queries: readonly Query<N>[] }
export type LogicalModule = Module<LogicalNode>;
export type PhysicalModule = Module<PhysicalNode>;      // PhysicalNode: below
```

Four choices in these types deserve their reasons.

- **The catalog is part of the artifact.** A cardinality estimate depends on the plan *and* on the statistics. The framework's analyses are computed from an artifact alone: a transformation's `needs` are computed by `manager.analyseSteps(def, before)` with no parameter (`passes/transformation.ts:382-386`). If statistics lived outside the artifact, an estimate cached for a revision would be stale after the statistics changed, and nothing would know. Putting the catalog in the value makes the revision change when the statistics change, which is the design's "key honesty by construction" (design §4.2). It also means the differential's case generator reads the schema from the artifact it checks. Finding 12 records the constraint.
- **A plan is a map of nodes by id, not a nested tree.** The framework's correspondence, derivation and store work on entities with ids. A nested tree would need its ids invented on every read; a map keeps them stable. A rewrite that moves a node keeps its id (probe 03's pushdown keeps `sel`); a rewrite that creates a node mints an id from its origin (`n4` split into `n4` and `n4.1`; a planner's join `n3` reordered into `n3`, `n3.1`). Ids are unique within a query; entity ids are `query/node`.
- **Rows are records keyed by column id.** Section 2.2: this makes product and join commutative without a projection, and makes "a predicate reads only columns of the left input" a set inclusion between column ids.
- **`ordered` is a property of the query.** The observation (section 3.4) needs to know whether the query's result is a bag or a list; the binder knows it (an `ORDER BY` at the root, possibly under a `LIMIT`).

**The physical operators** (proposal, `src/query/physical.ts`):

```ts
// src/query/physical.ts (proposal)
export interface Estimate { readonly rows: number; readonly cost: number }   // the planner's, shown by the workbench
export type PhysicalNode = (
  | { readonly op: 'seqscan'; readonly table: string; readonly alias: string; readonly columns: readonly string[] }
  | { readonly op: 'filter'; readonly input: string; readonly pred: Expr }
  | { readonly op: 'project'; readonly input: string; readonly exprs: readonly { readonly id: ColumnId; readonly expr: Expr }[] }
  | { readonly op: 'nljoin'; readonly left: string; readonly right: string; readonly cond: Expr }
  | { readonly op: 'hashjoin'; readonly left: string; readonly right: string; readonly build: 'left' | 'right';
      readonly keys: readonly (readonly [Expr, Expr])[]; readonly residual?: Expr }
  | { readonly op: 'mergejoin'; readonly left: string; readonly right: string;
      readonly keys: readonly (readonly [Expr, Expr])[]; readonly residual?: Expr }       // inputs sorted on the keys
  | { readonly op: 'hashagg' | 'sortagg'; readonly input: string; readonly group: readonly ColumnId[]; readonly aggs: readonly Agg[] }
  | { readonly op: 'hashdistinct'; readonly input: string }
  | { readonly op: 'sort'; readonly input: string; readonly keys: readonly SortKey[] }
  | { readonly op: 'limit'; readonly input: string; readonly count: number }
) & { readonly est?: Estimate };
```

A hash join's `keys` are the equality conjuncts of the join condition, one expression per side; `residual` is the rest of the condition. A merge join and a sort aggregate need sorted inputs; the planner inserts `sort` nodes beneath them where the input is not already sorted (an *enforcer*), and those nodes are created by the lowering (their correspondence entries have an empty `from`).

**Entities and relations.** Both adapters present the same graph shape, so the composed correspondence and the workbench's plan view (section 3.9) treat them alike:

| Entity | Kind | Attributes |
|---|---|---|
| `table/<name>` | `table` | columns, key, statistics |
| `<query>` | `query` | output columns, `ordered` |
| `<query>/<node>` | the operator (`scan`, `select`, …, `hashjoin`, …) | the node's fields, without input ids |

| Relation | Category | From → to |
|---|---|---|
| `contains` | `containment` | query → each of its nodes (ordered by id) |
| `root` | `binding` | query → its root node |
| `input` | `dependency` | node → each input, ordered (`left` 0, `right` 1) |
| `reads` | `dependency` | scan → its table |

The adapter is about 80 lines (probe 03's toy adapter is 15, without tables and queries). Two details from the probe: an adapter must never emit a relation with an undefined end (`createIRArtifact` then fails with "IR data cannot contain undefined", which names neither the relation nor the entity; finding 14), and `resolve` must agree with `entities` for every id or projection fails (`ir/adapters.ts`, `projectUncached`).

**The validator** (`validate` in `defineIR`) checks what every later stage assumes: every input id exists; the nodes of a query form a tree from its root (no sharing, no cycle, no unreachable node); every column id an expression reads is produced by the node's inputs; types agree; aggregates appear only in `aggregate` nodes; a `limit`'s input is a `sort`. The binder produces only valid plans, and a rewrite that produces an invalid one throws at `createIRArtifact`, which the runner reports as a fault rather than a refusal.

**The lowering is a cross-IR transformation.** `query.lower` has `from: { ir: LogicalIR, adapter }` and `to: { ir: PhysicalIR, adapter }` (`passes/transformation.ts:163-178`). Its parameter names a *physical planner* (section 3.6), a deterministic function from the logical module to the *physical choice*: for every join, the algorithm and build side; for every aggregate, hash or sort. `eligible` runs the planner and validates its choice; `prepare` builds the physical module node by node, keeping ids, inserting enforcers, and returns correspondence entries (`implements` for a node lowered one to one, `enforces` for an inserted sort). Probe 03's `query.lower` is this transformation with a fixed choice (every join a hash join).

```mermaid
flowchart TB
  subgraph LOG["query.logical (one module = catalog + queries)"]
    q["revenue (query)"] -->|root| n6["n6 sort"]
    n6 -->|input| n5["n5 aggregate"]
    n5 -->|input| n3["n3 join"]
    n3 -->|input 0| n41["n4.1 select"]
    n3 -->|input 1| n4["n4 select"]
    n41 -->|input| n1["n1 scan c"]
    n4 -->|input| n2["n2 scan o"]
  end
  subgraph PHY["query.physical"]
    pq["revenue"] -->|root| p6["n6 sort"]
    p6 --> p5["n5 hashagg"]
    p5 --> p3["n3 hashjoin (build left)"]
    p3 --> p41["n4.1 filter"]
    p3 --> p4["n4 filter"]
    p41 --> p1["n1 seqscan"]
    p4 --> p2["n2 seqscan"]
  end
  n3 -.->|implements| p3
  n5 -.->|implements| p5
```

### 3.3 Reference semantics

The meaning of a query is defined by an interpreter of the logical plan, and the physical plan has its own interpreter (the executor). The two are written separately on purpose: the logical interpreter is *definitional* (each operator computed the most direct way: a join as a nested loop over both inputs, a grouping by sorting rows into a map), so that it can be read against section 2.2's table and trusted; the executor implements the algorithms the planner chooses (hash join, merge join, hash aggregate), and the differential checks it against the definition.

```ts
// src/query/values.ts (proposal): three-valued logic and SQL comparison
export type Truth = 'true' | 'false' | 'unknown';
export function compare(op: CmpOp, a: Value, b: Value): Truth;     // NULL on either side: 'unknown'
export const and: (a: Truth, b: Truth) => Truth;                    // Kleene, section 2.2
export const or: (a: Truth, b: Truth) => Truth;
export const not: (a: Truth) => Truth;
/** Grouping and DISTINCT equality: NULL equals NULL; -0 equals 0. */
export function sameValue(a: Value, b: Value): boolean;
/** ORDER BY: NULL first ascending; numbers numerically; strings by code unit; false < true. */
export function order(a: Value, b: Value): -1 | 0 | 1;
/** The exactly rounded sum of binary64 values, independent of their order (Shewchuk's algorithm). */
export function exactSum(xs: readonly number[]): number;

// src/query/evaluate.ts (proposal): the definitional interpreter
export type Row = Readonly<Record<ColumnId, Value>>;
export type Database = Readonly<Record<string, readonly (readonly Value[])[]>>;   // table → rows, in column order
export class QueryError extends Error { constructor(readonly code: 'overflow' | 'type', message: string) }
export function evaluate(q: Query<LogicalNode>, catalog: Catalog, db: Database): readonly Row[];

// src/query/execute.ts (proposal): the executor, with a count of the work it did
export function execute(q: Query<PhysicalNode>, catalog: Catalog, db: Database): { rows: readonly Row[]; work: number };
```

The evaluator's operators in pseudocode, each line one row of section 2.2's table:

```text
eval(scan T AS a, cols)  = [ {a.c: row[i] for c in cols} for row in db[T] ]
eval(select p, E)        = [ r for r in eval(E) if truth(p, r) == 'true' ]
eval(project X, E)       = [ {x.id: value(x.expr, r) for x in X} for r in eval(E) ]
eval(join c, E, F)       = [ r ∪ s for r in eval(E) for s in eval(F) if truth(c, r ∪ s) == 'true' ]
eval(aggregate G, A, E)  = groups = partition eval(E) by (r[g] for g in G) under sameValue
                           if G is empty and E is empty: one group with no rows   (SELECT COUNT(*) over nothing is 0)
                           [ {g: key, a.id: agg(a, rows) for a in A} for (key, rows) in groups ]
eval(distinct E)         = one copy of each row of eval(E), under sameValue on every column
eval(sort K, E)          = eval(E) stably sorted by K (K already ends with the tie-breaking keys, §3.1)
eval(limit n, E)         = the first n rows of eval(E)
```

Three decisions are made here rather than left to the implementer:

- **Arithmetic errors are outcomes, not crashes.** An `INT` result outside the safe-integer range raises `QueryError('overflow')`. The differential's `run` catches it and the outcome is "error: overflow"; two sides agree only if both raise the same error. This is the shape of Typed's traps (both sides trap: agree). Without it, a rewrite that evaluates an expression on rows the original filtered out (an expression moved below a filter) could crash the check instead of being refused by it.
- **`SUM` and `AVG` over `FLOAT` are defined exactly.** The order in which a sum adds its terms changes a binary64 result, and the order of rows in a group depends on the join algorithm, which the planner changes. If the definition were "add in arrival order", the meaning of a query would depend on its plan. The definition is therefore the exactly rounded sum (`exactSum`, Shewchuk's adaptive-precision summation, as Python's `math.fsum`; about 40 lines), which is independent of order. The executor's aggregates may add in arrival order, as a real engine does; their results are then *within* a bound of the definition, and that is what the relation for float aggregates says (section 3.4, decision D3). `INT` sums are exact in both (below 2^53, else overflow).
- **`AVG` is `SUM / COUNT` computed once**, from the exact sum, so it inherits the same treatment.

**The observation.** What the checks compare is not the row list the interpreters return but an *observation* of it (`src/query/observe.ts`, proposal), defined per query:

```ts
// src/query/observe.ts (proposal)
export type Outcome =
  | { readonly kind: 'rows'; readonly ordered: boolean; readonly rows: readonly string[];          // canonical row texts
      /** Only for arrival-order float aggregates (§3.4): per row, each aggregate's value and bound, and whether
       *  the exactly compared columns identify the rows (else the case is inconclusive). */
      readonly floats?: { readonly values: readonly (readonly number[])[]; readonly pairable: boolean } }
  | { readonly kind: 'error'; readonly code: string };
/** The output columns of each row, in the query's output order, canonically encoded; sorted unless `ordered`. */
export function observe(q: Query<unknown>, rows: readonly Row[]): Outcome;
/** Every query of a logical or physical artifact on one database: `evaluate` or `execute` by the artifact's kind. */
export function observeAll(artifact: Artifact<LogicalModule | PhysicalModule>, db: Database): readonly Outcome[];
```

A row's canonical text is its output values in output order, each encoded so that equal values under `sameValue` encode equally (`-0` as `0`, `NULL` distinct from the string `"NULL"`). For an unordered query the texts are sorted, so two bags are equal exactly when their observations are equal arrays; for an ordered query the order is kept. Sorting costs O(n log n) per case, nothing at the sizes checks use.

### 3.4 The relation: equality of an observation

**The framework's notion (exists).** A relation is "a comparison of observations, anchored at the step's input or at the chain's origin" (design §4.4; `relation.ts:1-19`). The observation is named by a string, `observe`; the comparison is either `exact` (equal) or `within` (the candidate within a named bound of the origin, computed in higher precision). The code attached to the name lives in the domain's checks: Tix's `meaningGate` compares f32 words exactly or within a bound (`src/tensor/contract.ts:197-274`).

**Bag equality is `exact` on a bag observation.** The observation of section 3.3 is already a quotient: sorting the canonical row texts forgets exactly the order of rows, which is what a bag is. Equality of these observations *is* bag equality. Nothing in the framework's notion of a relation has to change; only the domain's comparison has to be the right one, and the comparison is the domain's anyway. Probe 03 does it through the public barrel: its relation is `F.exact('query.bag')`, its differential's `run` returns the sorted row texts and its `compare` tests equality, and the chain certifies `{ kind: 'exact', observe: 'query.bag', anchor: 'input' }` with `holds/sampled` over 200 cases per step. Probe 02 confirms the alternative is closed anyway: `transformation()` refuses `{ kind: 'bag' }` and any other kind with "must declare its relation" (`passes/transformation.ts:207-209`).

**One observation for every query: `query.result`.** If unordered queries were observed as `query.bag` and ordered ones as `query.list`, a module with both would need two observations per step, and `composeRelation` returns `undefined` across observations (`relation.ts:38`; probe 02: `exact('query.list') ; exact('query.bag')` → `undefined`). Q1 avoids that by defining one observation, `query.result`, whose meaning is per query: the list of a query with `ordered: true`, the bag of any other (section 3.3's `observe`). Every Q1 step then declares a relation on `query.result`, and the chain's relation composes.

**The relations Q1's steps declare** (proposal):

| Step | Relation | Why |
|---|---|---|
| every logical rewrite | `exact('query.result', 'origin')` | the result is unchanged; checked against the origin so that cases and the origin's outcomes are computed once (as Typed does, `src/typed/evaluate.ts:647`) |
| the join-order decision | `exact('query.result', 'origin')` | the same |
| the lowering, when every float aggregate sums exactly | `exact('query.result', 'origin')` | the executor's `exactSum` makes the result identical |
| the lowering, when some float aggregate sums in arrival order | `within('query.result', 'query.sum-running/binary64')` | section 3.3: the result is within the running error bound of the exact sum |

**Float aggregates: `within` on the same observation** (decision D3). The bound for a sum of `n` binary64 values `x_i` added in any order is the classical running bound `|fl(Σx_i) − Σx_i| ≤ γ_{n−1} Σ|x_i|` with `γ_k = k·u/(1 − k·u)` and `u = 2^−53` (Higham, *Accuracy and Stability of Numerical Algorithms*, 2nd ed., §4.2). The standard library already states it for any format: `sumBound(format, n, magnitudes, errors)` (`src/stdlib/num/error-bound.ts:93-98`), with a `FloatFormat` the domain can declare for binary64 (`u: 2**-53`, `eta: 2**-1075`, `max: Number.MAX_VALUE`, `round: x => x`). This is the same structure as Tix's `split-sum`: the origin's value computed exactly, the candidate's within a bound derived from it, anchored at the origin (`relation.ts:9-11`).

Comparing bags *within a tolerance* is harder than comparing them exactly, because rows must be paired before their float columns are compared. Q1's rule: pair rows by their *exactly compared* columns (every column that is not a float aggregate). If those columns identify each row uniquely on both sides (always true for a `GROUP BY` output, whose grouping columns are unique, and for a query without grouping that returns one aggregate row), pair them and compare each float aggregate against `sumBound` of its group; otherwise the case is *inconclusive* (`unknown`), never `holds`. The differential already has this channel: `inconclusive(outcome)` (`contracts/differential.ts:64`), counted as `unknown` in the tally (`:346`). The reference side computes, per group and aggregate, the exact sum, the count and `Σ|x_i|`, so the bound is available where it is needed; this is again Tix's arrangement (`src/tensor/evaluate.ts:190`, the f64 value with a bound per element).

**D3's alternative**, for the coordinator: make every executor aggregate use `exactSum` too, so that every Q1 step is `exact`. It is simpler (no pairing, no bound) and costs a slower aggregate. It is also less of a test of the framework: `within` on a bag observation is precisely the case design §4.4's table does not show. **Recommendation:** implement the executor's hash aggregate with arrival-order summation and the relation `within`, and its sort aggregate with `exactSum` and `exact`, so the corpus has both.

**Where bag equality belongs in the framework.** The brief asks whether it belongs in `relation.ts`. The answer this design gives: the *relation* is already right, and what is missing is a declared notion of *observation*. Today `observe` is a bare string. Two things a domain cannot say with it:

1. **That one observation is coarser than another.** List equality implies bag equality: the bag is the list with its order forgotten. In standard terms, `query.bag` is a *quotient* of `query.list` by the map that sorts, and equality of the finer observation implies equality of the coarser. A chain whose first step is checked on lists and whose second on bags is then `exact` on bags. `composeRelation` cannot know this (probe 02) and returns `undefined`.
2. **What the name means.** The comparison attached to an observation is written in each check. Two steps that both say `exact('query.result')` might compare differently, and nothing would notice.

**Proposal (framework, deferred unless a lane needs it):** an observation declared once, with its comparison and its coarsenings:

```ts
// src/framework/relation.ts (proposal; not needed by Q1's first version)
export interface Observation<O = unknown> {
  readonly id: string;                                   // 'query.result', 'tix.f32-words'
  readonly equal: (a: O, b: O) => boolean;               // what `exact` means on it
  readonly coarsens?: readonly { readonly to: string; readonly project: (o: O) => unknown }[];
}
export function defineObservation<O>(o: Observation<O>): Observation<O>;
/** As today, and additionally: exact(o1) ; exact(o2) = exact(o2) when o1 declares a coarsening to o2. */
export function composeRelation(soFar: Relation, step: Relation, observations?: ObservationTable): Relation | undefined;
```

With `query.result` per query, Q1 does not need this; it records the gap as finding 3 and the proposal as a candidate for the next client that mixes observations (Typed's selection step on the machine interpreter's observation and its end-to-end check on the emulator's are already such a pair, design §4.4).

**Two smaller problems with relations, both found by probe 02.**

- **An unknown relation kind composes as `exact`.** `composeRelation(exact(o), { kind: 'bag', observe: o })` returns `exact(o)`, and the reverse order returns `{ kind: 'bag' }`: the code treats any kind other than `within` as exact (`relation.ts:40-42`). `transformation()` refuses unknown kinds, but `step(t, { relation })` accepts any record (`strategy/chain.ts:95-103`), so a chain can certify a relation nobody checked. A domain that tries the obvious first design (a `bag` kind, passed to `step`) gets a certificate that is wrong without an error. **Proposal:** `step()` validates the relation as `transformation()` does, and `composeRelation` returns `undefined` for a kind it does not know (finding 2; Q-FW, a few lines).
- **A cross-IR step's default observation is its output IR's id.** `transformation({ relation: 'exact' })` normalizes the string to `exact(<IR id>)` (`passes/transformation.ts:211-212`, `:224`), so a logical rewrite observes `query.logical` and the lowering observes `query.physical`, and their composition is `undefined` (probe 02, last line of section 2). Q1 declares `exact('query.result')` on every step, which works; the default is still a trap for the next domain (finding 4).

**What `differentialCheck` needs to compare bags.** Nothing new. The spec's `compare(baseline, subject, case)` is the domain's (`contracts/differential.ts:63`), and Q1's is "the two outcome arrays are equal, query by query", plus the pairing and bound of float aggregates under `within`. What the differential lacks is on the *strength* side, not the comparison side (section 3.7 and finding 7): a refutation by an exact comparison is reported `fails/sampled` where design §4.3 says a counterexample is a proof of failure, and a case list that is a whole bounded domain is reported `sampled`.

### 3.5 Rewrites

A *rewrite* replaces a sub-plan by an equivalent one. Each rewrite is an identity of relational algebra, `lhs = rhs`, valid under a *side condition* (a property of the matched plan that the identity needs). The rule set is the textbook one (Garcia-Molina, Ullman, Widom, *Database Systems: The Complete Book*, ch. 16; the NULL conditions are SQL's), restricted to the first version's operators:

| # | Name | Identity | Side condition | NULL | Proof (section below) |
|---|---|---|---|---|---|
| R1 | `split-conjunction` | `σ_{p AND q}(E) = σ_p(σ_q(E))` | none | holds: `AND` is true exactly when both are | normal form |
| R2 | `push-selection-join` | `σ_p(E ⋈_c F) = σ_p(E) ⋈_c F` (and the mirror for `F`) | `cols(p) ⊆ cols(E)` | holds | normal form |
| R3 | `selection-into-join` | `σ_p(E ⋈_c F) = E ⋈_{c AND p} F` | none (inner join) | holds | normal form |
| R4 | `push-selection-aggregate` | `σ_p(γ_{G;A}(E)) = γ_{G;A}(σ_p(E))` (a `HAVING` on grouping columns becomes a `WHERE`) | `cols(p) ⊆ G` | holds: a group's key decides `p` for every row of the group, NULL keys included | rule campaign, differential |
| R5 | `push-selection-project` | `σ_p(π_X(E)) = π_X(σ_{p[X]}(E))`, `p[X]` substituting `X`'s expressions | `p[X]` cannot raise an error `p` would not (no arithmetic on rows `p` would have kept out) | holds | rule campaign, differential |
| R6 | `push-selection-sort` | `σ_p(τ_K(E)) = τ_K(σ_p(E))` | none (a `limit` above the sort is not part of the pattern) | holds | rule campaign |
| R7 | `fold-predicates` | `σ_TRUE(E) = E`; `x = x → TRUE`; `p AND TRUE → p`; constant comparisons evaluated | `x = x → TRUE` only when `x` is `NOT NULL` | `NULL = NULL` is unknown: without the condition the fold is unsound | rule campaign |
| R8 | `prune-columns` | a scan produces only the columns read above it | (computed, not matched) | n/a | normal form (with the validator), differential |
| R9 | `remove-distinct` | `δ(γ_{G;A}(E)) = γ_{G;A}(E)` | the aggregate's output includes every grouping column | holds: grouping treats NULLs as one group | rule campaign |
| R10 | `join-commute`, `join-associate` | `E ⋈_c F = F ⋈_c E`; `(E ⋈_{c1} F) ⋈_{c2} G = E ⋈_{c1} (F ⋈_{c2} G)` | associate: `cols(c2) ⊆ cols(F) ∪ cols(G)` | holds | normal form |

R10 is not applied as a rewrite: commutativity loops under any fixpoint driver, and the search over join orders is the planner's (section 3.6). It is listed because the join-order step's correctness argument is these two identities, and the normal-form validator proves every reordering they generate at once.

**Deferred to the second version:** *eager aggregation* (pushing a `γ` below a join; Yan and Larson, *Eager aggregation and lazy aggregation*, VLDB 1995), whose conditions involve keys and functional dependencies; *decorrelation* of subqueries into joins, semi-joins and anti-joins (Neumann and Kemper, *Unnesting arbitrary queries*, BTW 2015), which needs the subquery operators; *outer-join simplification* (an outer join under a null-rejecting predicate becomes inner). Each is a rule or a small rule family in the same machinery, with stronger side conditions.

**How rules are represented: term rules over the plan's signature.** The standard library's term machinery (`src/stdlib/term/`) is the framework's answer for rules (design §6; Tix uses it for `split-sum`, `inline` and `contract`, `src/tensor/passes.ts:42-129`). A domain gives a `Signature<T>` that says how to read its terms (`op`, `args`, `attr`; `stdlib/term/terms.ts:24-39`) and a `Rebuild<T>` that says how to rebuild one with new children (`rewrite.ts:65-67`); rules are `TermRule<G, C, T>` with a pattern on the left, guards `G` that are the domain's data, and a right-hand side that is a template or a domain function (`types.ts:34-43`). Q1's term is a node with its inputs resolved:

```ts
// src/query/rules.ts (proposal)
export interface PlanTerm { readonly id: string; readonly node: LogicalNode; readonly inputs: readonly PlanTerm[] }
export const planSig: Signature<PlanTerm> = {
  op: t => t.node.op,                          // 'select', 'join', 'aggregate', …
  args: t => t.inputs,
  attr: t => canonicalAttrs(t.node),           // predicate, condition, group, … as canonical text
};
export const planRebuild: Rebuild<PlanTerm> = { withArgs: (t, inputs) => ({ ...t, inputs }) };

type Guard =
  | { readonly colsOf: 'left' | 'right' }      // the matched selection's predicate reads only that side's columns
  | { readonly onGroup: true }                 // R4: the predicate reads only grouping columns
  | { readonly notNull: true };                // R7: the compared column is NOT NULL

export const PUSH_SELECTION_JOIN: TermRule<Guard, never, PlanTerm> = {
  name: 'push-selection-join', version: '1',
  lhs: { op: 'select', args: [{ op: 'join', args: [{ var: 'E' }, { var: 'F' }] }] },
  where: [{ colsOf: 'left' }],
  // a domain function: it moves the selection node (keeping its id) below the join (keeping its id)
  rhs: (b, matched) => moveBelow(matched, 'left'),
};
```

The right-hand sides are functions, as Tix's are, because they carry node ids and expressions the template language does not express. Guards are evaluated by the domain's `holds(g, bindings, term)`, which reads the matched nodes' column sets from the catalog in the module.

**The driver: a fixpoint is needed, and the library does not have one (finding 8).** `rewriteBottomUp` (`stdlib/term/rewrite.ts:84-115`) visits each node once, children first, and does not revisit a rewritten node; its comment says it is "deliberately not `innermost`". A selection pushed below one join must be pushed again below the next, so the pushdown pass needs the rules applied until none matches: Stratego's `innermost` strategy (Visser, Benaissa, Tolmach, ICFP 1998). **Proposal (Q-FW):** add it to the library beside `rewriteBottomUp`, with a step bound, since termination is a property of the rule set and not of the driver:

```ts
// src/stdlib/term/rewrite.ts (proposal, beside rewriteBottomUp)
export interface InnermostResult<T> { readonly term: T; readonly rewrites: number; readonly exhausted: boolean }
/**
 * Rewrite until no rule matches anywhere (Stratego's innermost): children first; a rewritten node is rewritten again.
 * Stops after `maxRewrites` (default 10_000) with `exhausted: true` and the term reached.
 */
export function rewriteInnermost<T, G, C = number>(sig: Signature<T>, rebuild: Rebuild<T>, index: RuleIndex<G, C, T>,
  t: T, options?: RewriteOptions<T, G, C> & { readonly maxRewrites?: number }): InnermostResult<T>;
```

The alternative is `repeat` on the chain (design §4.6), applying a one-pass rewrite step until it is `unchanged`. It is the wrong grain here: each iteration would be a checked application with its own differential, where one check of the fixpoint's result suffices. `repeat` remains right for a fixpoint of *transformations* (a pipeline run until stable, today the plan language's `repeatUntilStable`). Q1's pushdown pass terminates: every rewrite moves one selection strictly closer to the leaves, so the sum over selections of their depths decreases.

**The passes** (proposal, `src/query/passes.ts`). Each is a same-IR transformation on `query.logical` with relation `exact('query.result', 'origin')` and the obligation of the next subsection:

| Pass | Rules | Driver |
|---|---|---|
| `query.normalize` | R1, R7 | `rewriteInnermost` |
| `query.push-selections` | R2, R3, R4, R5, R6 | `rewriteInnermost` |
| `query.prune-columns` | R8 | a top-down walk computing the columns read above each scan |
| `query.remove-distinct` | R9 | `rewriteBottomUp` |

Each returns its native result with a derivation (`makeDerivation`): one step per rule firing, `by: { rule: 'push-selection-join@1' }`, consuming and producing node ids, so the certificate can say which rule moved which node. The `onRewrite` hook of the library's drivers (`rewrite.ts:75`) is where the firings are recorded.

**Proofs: two levels.** A rewrite is trusted at two levels, as Typed's rules are (`src/typed/rules/verify.ts:1-26`): the *rule* is verified once, for all inputs of a stated domain; each *application* is checked when it happens.

*Rule level: an exhaustive campaign over small bags.* The library's verifier (`stdlib/term/verify.ts`) owns the campaigns; the domain supplies the semantics (`CaseSemantics`: variables with value domains, `holds` for side conditions, the value of each side, and `agree`). Probe 04 runs five relational identities through `verifyRule` with relation-valued variables (every bag of at most 2 or 3 rows over {0, 1} or {0, 1, NULL}) and predicate-valued ones:

```text
with NULL: values {0, 1, NULL}, bags of at most 3 rows: 220 bags per relation variable, 8 predicates p
  sound    select-push-product: exhaustive pass 193600, sampled pass 1310 (1701 ms)
  unsound  select-push-product (no side condition): exhaustive fail 193822 (1511 ms); counterexample {"p":"c=0","L":[[0,0]],"R":[[0,0]]}
  sound    product-commute: exhaustive pass 48400, sampled pass 2064 (1234 ms)
  sound    select-commute: exhaustive pass 7040, sampled pass 2256 (9 ms)
  unsound  select-split (p or not p keeps every row): exhaustive fail 10 (109 ms); counterexample {"q":"a=0","L":[[0,0],[0,0],[null,0]]}
```

The rule-level entry `verifyRule` accepts only template right-hand sides (`verify.ts`, "the rule-level entry verifies template right-hand sides only; a rule over binders is the domain's to check"), so Q1's rules, whose right-hand sides are functions, are verified at the level below: the domain builds a `CaseSemantics` per rule whose `lhs(env)` evaluates the rule's pattern instantiated with the variables' values and whose `rhs(env)` evaluates the rule's own right-hand side applied to it, and calls `enumerateCases` and `sampleCases` (`verify.ts`, exported from `src/stdlib/index.ts:110`). The rule's implementation is then what is verified, not a second transcription of it.

*How strong is an exhaustive campaign over small bags?* For most of the rules, stronger than it looks, by a standard argument (not verified here; section 9). Each side of R1, R2, R3 and R10 is built from selection, join and product, with each relation variable occurring once on each side. The multiplicity of an output row is then a sum, over choices of one input row per relation, of the product of those rows' multiplicities (the bag semantics of section 2.2; in the language of *provenance semirings*, these are ℕ-relations, Green, Karvounarakis and Tannen, PODS 2007). Such a polynomial is determined by its values on databases with exactly one row per relation: setting one row of each relation to multiplicity 1 and everything else to 0 isolates one coefficient. So if both sides agree on every database of at most one row per relation, over a value domain rich enough to realize every pattern of equalities the predicates can test (the constants they mention, as many fresh values as columns they compare, and NULL), they agree on every database. Q1 records this as a *premise* of the rule's evidence, exactly as Typed records the width argument of an 8-bit enumeration (`premises` in `Evidence`, `check/evidence.ts:94-95`):

```text
rule push-selection-join@1   holds / proved   method exhaustive-1row
  premises: [ "linear: each relation once per side (selection, join, product)",
              "generic: predicates compare with constants {…} and between columns; domain = constants ∪ 4 fresh ∪ NULL" ]
rule push-selection-aggregate@1   holds / sampled   method exhaustive-3rows   (γ is not linear: no premise lifts it)
```

Rules with aggregation, `DISTINCT` or sorting (R4, R9, R6) are not linear, and their exhaustive campaign over small bags is reported `sampled`. The standard library has no notion of an argument attached to a campaign; Typed has its own (`argumentFor` in `src/typed/rules/verify.ts`). That is finding 9: a premise-carrying campaign result belongs in `stdlib/term/verify.ts`, where both domains can state their arguments.

The recorded evidence of the rule table follows Typed's pattern (`src/typed/rules/evidence-identities.ts`): a generated file `src/query/rules-evidence.json` keyed by rule name, with each rule's fingerprint, so that a test fails when a rule changes without its evidence being regenerated.

*Application level: a normal-form validator, then the differential.* Every application of a rewrite is checked on its own result, because a verified rule can still be applied wrongly (a guard evaluated on the wrong node, a node id reused). The cheapest check that decides most applications is a validator that proves equality by normalization:

> **SPJ normal form.** A maximal sub-plan built only from scans, selections and inner joins (an *SPJ block*) is equal, as a bag, to `σ_{C}(S_1 × … × S_n)`, where `S_i` are its scans and `C` the conjunction of every selection predicate and join condition in it. This follows from R1, R3 and R10 together with the associativity and commutativity of product over named columns. So two SPJ blocks with the same multiset of scans and the same set of conjuncts are equal, whatever their shape.

```ts
// src/query/normal-form.ts (proposal)
interface BlockForm {
  readonly scans: readonly string[];        // sorted 'table AS alias'
  readonly conjuncts: readonly string[];    // sorted, deduplicated canonical texts (AND flattened; symmetric operators ordered)
}
/** The plan with each maximal SPJ block replaced by its BlockForm, as canonical text. */
export function skeleton(q: Query<LogicalNode>): string;
/** holds/proved when every query's skeleton is equal before and after; unknown otherwise (never fails). */
export const spjNormalForm: Check<Application<LogicalModule, LogicalModule>>;
```

Three properties make it safe. It never answers `fails` (two different skeletons may still be equal, and the differential decides those). It answers `holds/proved` with the premise named (`"SPJ normal form under bag semantics"`), which is a proof for this pair of plans: translation validation in the design's sense (design §4.3, Pnueli et al., Necula). And it is linear in the plan's size. Scan column lists are left out of the block form; this is sound because the IR's validator rejects a plan that reads a column no input produces (section 3.2), so R8's pruning is proved by it too.

The obligation of every logical rewrite and of the join-order step is therefore:

```ts
// src/query/contract.ts (proposal)
export const resultKept = firstDecided('query.result', spjNormalForm, resultAgrees);   // resultAgrees: section 3.7
```

`firstDecided` (`check/evidence.ts:217-244`) runs the validator, and the differential only when the validator answers `unknown`. Its soundness condition, that both checks are checks of the same claim, holds: both decide "every query's observation is unchanged".

### 3.6 Cost-based choice

A *cost-based* optimizer chooses among correct plans by an estimate of how long each will take. Three kinds of choice are made, at three scales, and they map onto three framework mechanisms. Getting this mapping right is the main design decision of this section.

| Choice | Size of the space | Who searches it | Framework mechanism |
|---|---|---|---|
| the order of joins in a block | up to n! orders (Catalan(n−1)·n! bushy trees) | a dynamic program over subsets of tables | a **decision**: the planner computes a join tree; `eligible` validates it; the normal form proves the result (exists: `passes/decision.ts`) |
| the algorithm of each operator | product over nodes (2–3 per join, 2 per aggregate) | a bottom-up pass over the reordered plan | the **lowering**: its parameter names the planner; it validates and applies the planner's choice; the differential checks the result |
| among a few complete strategies | 2–5 | the chain | **`choose`** with a cost (IRWB-122) |

**Why not `choose` for everything.** `choose` runs each alternative and compares the results (design §4.6). Over join orders that is n! runs, each with its checks; the standard algorithm instead shares sub-plans between alternatives (the best plan for tables {A, B} is computed once and reused by every plan containing it). That sharing is the domain's dynamic program, and it is not a framework concept. What the framework contributes is the split of trust: the dynamic program is *untrusted* (it may have bugs, its estimates are wrong), and its output is validated. That split is `decision` (design §4.6, "Decisions and staged choice"), which Tix already uses for its schedules.

**Cardinality estimation** (proposal, `src/query/cost.ts`). The textbook System R estimates (Selinger et al., *Access path selection in a relational database management system*, SIGMOD 1979), with the independence assumption:

| Expression | Estimated selectivity |
|---|---|
| `col = constant` | `(1 − nulls(col)) / ndv(col)` |
| `col <> constant` | `(1 − nulls(col)) · (1 − 1/ndv(col))` |
| `col < constant` (and `<=`, `>`, `>=`) | `(1 − nulls(col)) · ` the fraction of `range(col)` on the right side |
| `col1 = col2` (a join condition) | `1 / max(ndv(col1), ndv(col2))` |
| `col IS NULL` | `nulls(col)` |
| `p AND q`, `p OR q`, `NOT p` | `s_p · s_q`, `s_p + s_q − s_p · s_q`, `1 − s_p` |
| anything else | `1/3` |

Row counts follow: a scan has the table's `rows`; a selection multiplies by its selectivity; a join is `|E| · |F| · s_c`; an aggregate gives `min(|E|, Π ndv(g))` (1 with no grouping columns); `distinct` the same over all columns; `limit n` gives `min(n, |E|)`. Distinct counts propagate as `min(ndv, rows)`. These are wrong in the ways every textbook lists (correlated columns, skew), and section 2.3 shows them wrong on the example; correctness does not depend on them.

The estimate is an *analysis* in the framework's sense: a function of the plan artifact, cached by revision through the analysis manager (`defineAnalysis`, `contracts/definitions.ts:83-98`). Because the statistics are in the artifact (section 3.2), the cache key is honest. A transformation that needs it declares `needs: { card: cardinality }`, as Typed's passes declare their analyses.

**The cost model.** Q1's executor runs in memory, so the cost is CPU work, counted in *rows touched*:

| Physical operator | Cost |
|---|---|
| `seqscan` | `rows(T)` |
| `filter`, `project` | `|in|` |
| `nljoin` | `|L| · |R|` |
| `hashjoin` | `2 · |build| + |probe| + |out|` |
| `mergejoin` | `|L| + |R| + |out|` (plus the enforcer sorts beneath it) |
| `hashagg`, `hashdistinct` | `|in|` |
| `sortagg` | `|in|` plus a sort of its input |
| `sort` | `|in| · ⌈log₂ |in|⌉` |
| `limit` | `n` |

The executor counts the same quantities as it runs (`execute(...).work`, section 3.3), operator by operator. The estimate therefore *predicts a number the executor reports*, and the gap between them is a direct measure of estimation error. This counted work is also Q1's first "measured" cost (below).

**Join ordering as a decision** (proposal, `src/query/planner.ts`, `src/query/reorder.ts`). For each SPJ block with at most 10 tables, the planner runs the dynamic program over connected subsets of tables (DPccp: Moerkotte and Neumann, *Analysis of two existing and one new dynamic programming algorithm for the generation of optimal bushy join trees without cross products*, VLDB 2006), bushy trees allowed, cross products only when the block's join graph is disconnected; for more than 10 tables, a greedy order (smallest estimated intermediate first). Its output is a plan:

```ts
// src/query/reorder.ts (proposal)
export type JoinTree = { readonly scan: string } | { readonly join: readonly [JoinTree, JoinTree] };
export type JoinOrders = Readonly<Record<string /* query */, Readonly<Record<string /* block root node */, JoinTree>>>>;

export const joinOrder = decision<LogicalModule, JoinOrders>({
  id: 'query.join-order', description: 'reorder the joins of each SPJ block',
  ir: LogicalIR, adapter: logicalAdapter, writes: { entities: ['join', 'select', 'scan'], relations: ['input'] },
  eligible: (m, plan) => everyTreeCoversItsBlock(m, plan),      // the same scans, each once; else ineligible
  prepare: (m, plan) => rebuildBlocks(m, plan),                // conjuncts placed at the lowest join covering their columns
  conforms: (candidate, plan) => blocksRealize(candidate, plan),
});
```

`decision` gives the transformation relation `exact` on the IR's id (`passes/decision.ts:27`); Q1 wraps it in a chain step with `step(joinOrder, { relation: exact('query.result', 'origin'), also: [resultKept], params: plan })`, and the normal form proves every application (the reordered block has the same scans and conjuncts).

**Where the plan comes from, today and with `bind`.** The planner must run on the plan *after* the rewrites, because pushdowns change the blocks. Today a chain step's parameters are fixed when the term is built (`StepTerm.params`, `strategy/chain.ts:62-63`; used at `:363`), so Q1 runs two chains and composes their certificates, which the framework supports (`composeCertificate`, `:205-225`):

```ts
// src/query/index.ts (proposal): without bind
const logical = runSync(rewrites, origin, { origin });                    // seq(attempt(normalize), attempt(push), …)
const plan = planJoins(orThrow(logical).artifact.value);                  // the untrusted dynamic program
const ordered = runSync(seq(joinStep(plan), lowerStep('cost')), orThrow(logical).artifact, { origin });
const certificate = composeCertificate(logical.certificate, ordered.certificate);
```

With IRWB-122's `bind`, the same is one term, and the plan is recorded in the certificate as the value bound:

```ts
// with bind (proposal; IRWB-122's spelling to be reconciled)
const optimize = seq(rewrites, bind('joinOrder', planJoins, plan => joinStep(plan)), lowerStep('cost'));
```

**Physical operator choice: inside the lowering.** A bottom-up pass over the reordered plan chooses for every join `nljoin` or `hashjoin` (and the build side: the smaller estimated input) and for every aggregate `hashagg` or `sortagg`, by the cost table. (Merge joins and *interesting orders*, Selinger's device of keeping a costlier sub-plan because its sorted output saves a sort above, are in the IR but not chosen by the first version's planner.) Its output is `PhysicalChoice = Record<query, Record<node, { op, build? }>>`. The lowering's parameter is the planner's name (`'cost'`, `'rule'` or `'naive'`), not the choice itself, because the choice depends on the plan the lowering receives, which a parameter fixed when the term is built cannot know (finding 11). The planner is deterministic, so `eligible` can run it and validate its choice (every join and aggregate has one; a hash join only on a condition with an equality conjunct), and `prepare` runs it again and applies the choice; the chosen operators are visible in the candidate and recorded in its derivation (`by: { decision: 'query.lower.cost' }`), and the obligation is the differential. `decision()` cannot express this: it is same-IR only (`passes/decision.ts:8-19`: one `ir`, one `adapter`, `NativeResult<S>`), so the lowering is written as an ordinary cross-IR transformation with the same three parts (finding 17).

**Where `choose` enters.** At the top, among a few complete strategies, by a cost of the resulting physical plan:

```ts
// src/query/index.ts (proposal; needs IRWB-122's choose)
const strategies = [
  seq(rewrites, bind('joinOrder', planJoins, joinStep), lowerStep('cost')),   // the optimizer
  seq(rewrites, lowerStep('cost')),                                          // rewrites, the binder's join order
  lowerStep('naive'),                                                        // the binder's plan, nested loops
];
const optimizeQuery = (cost: Cost) => choose(strategies, cost);
```

Under the estimated cost the first alternative usually wins: the dynamic program is optimal among join orders under the model it shares with the cost, and the rewrites rarely raise an estimate (a selection pushed below a very selective join can). So `choose` by estimate is a safety net and a test bed. Under *counted work on a sample database* it can lose, when the estimates are wrong: that is the interesting case, and the certificate then records that the syntactic order beat the optimizer on that database, with both numbers.

**Measured cost: three options, and what probe 05 says about them** (decision D7).

| Cost | Deterministic | Strength of "A is cheaper than B" | Cost of one measurement |
|---|---|---|---|
| estimated (`cost.ts`) | yes | a decided comparison of two numbers; a claim about the model, not about time | microseconds |
| counted work (`execute(…).work` on a sample database) | yes, for a given database | decided for that database (`proved` for it, `sampled` as a claim about databases) | one execution |
| wall-clock time | no | `sampled`, with `unknown` when the timings do not separate (IRWB-122's statistics) | many executions, interleaved |

Probe 05 timed a nested-loop and a hash join in plain JavaScript, 31 interleaved runs per size:

```text
|L| x |R| (keys) | out rows | nested loop median [q10, q90] | hash median [q10, q90] | nlj/hash | spread q90/q10 (nlj, hash) | model nlj/hash
4 x 4 (4)        |        6 | 0.0020 [0.0010, 0.0030] | 0.0023 [0.0013, 0.0033] | 0.84 | 2.85, 2.44 | 1.14
16 x 16 (8)      |       33 | 0.0125 [0.0069, 0.0210] | 0.0067 [0.0066, 0.0090] | 1.86 | 3.04, 1.36 | 3.94
64 x 64 (16)     |      267 | 0.0377 [0.0361, 0.0809] | 0.0063 [0.0061, 0.0083] | 6.01 | 2.24, 1.35 | 10.37
1000 x 1000 (100)|     9902 | 1.3423 [1.2269, 1.4614] | 0.0789 [0.0689, 0.2165] | 17.02 | 1.19, 3.14 | 84.02
3000 x 3000 (300)|    30108 | 11.3252 [11.1712, 11.8864] | 0.4113 [0.3882, 0.7904] | 27.54 | 1.06, 2.04 | 249.25
Run-to-run at 16 x 16 (8 keys): the nlj/hash median ratio of five independent 31-run measurements
  0.69, 0.64, 0.59, 0.97, 0.92
```

Three readings. At the sizes of generated test databases (a few to a few dozen rows), wall-clock comparisons are noise: the same comparison came out 1.86 once and 0.59–0.97 five times. From about 64×64 rows the operators separate clearly, and the model ranks them in the same order. The model overstates the ratio by 2 to 10 times, because a JavaScript hash-map probe costs much more than a comparison in a nested loop; a calibrated constant per operator would fix the ratio but not the ranking. **Recommendation:** the first version plans by estimated cost, and offers counted work as the cost of `choose`; wall-clock comparison comes through IRWB-122's evidence, on databases generated at a planned size (thousands of rows), as an optional acceptance item.

**The interface Q1 needs from IRWB-122** (for the coordinator to reconcile with IRWB-122's guide). Names are provisional; the requirements, numbered I1–I10 to keep them apart from the rewrite rules R1–R10, are what Q1 depends on.

```ts
// what Q1 calls (a sketch of IRWB-122's API as Q1 needs it)
function choose(alternatives: readonly (Term | Transformation | CrossTransformation)[], cost: Cost,
                options?: { readonly check?: 'all' | 'ranked' }): Term;
interface Cost {
  readonly id: string;
  readonly version: string;
  /** The cost of one alternative's accepted result. */
  measure(result: Artifact, ctx: { readonly origin: Artifact; readonly params?: unknown }): CostValue | Promise<CostValue>;
  /** Absent: compare `value` numerically (a deterministic cost). Present: a statistical comparison (measured cost). */
  compare?(a: CostValue, b: CostValue): Evidence;                   // claim '<a> cheaper than <b>'; may be unknown
}
interface CostValue { readonly value: number; readonly unit: string; readonly samples?: readonly number[]; readonly key?: string }
function bind<V>(name: string, compute: AnalysisDefinition<any, V> | ((input: Artifact) => V), body: (value: V) => Term): Term;
interface ChoiceReport {                                            // in the certificate, per choose
  readonly id: string;
  readonly chosen: number;
  readonly alternatives: readonly { readonly status: Outcome<unknown>['status']; readonly cost?: CostValue; readonly evidence: Evidence }[];
  readonly comparison: Evidence;
}
```

| # | Requirement | Why Q1 needs it | Blocking for |
|---|---|---|---|
| I1 | `choose` is a `Term`: it nests in `seq` and `attemptStep`, and runs under `runSync` when every alternative and the cost answer synchronously | Q1 is synchronous end to end, as `optimizeTix` is | Q-F |
| I2 | A cost without `compare` is compared numerically; ties are broken by position (the first listed wins) | the estimated and counted costs are numbers; the plan interpreter's `chooseBest` breaks ties by name (`strategy/interpreter.ts:290-296`), which would make Q1's choice depend on how strategies are named | Q-F |
| I3 | An alternative that is `ineligible`, `rejected` or `undecided` is not chosen; its outcome is in the report; if none succeeds, `choose` refuses with every alternative's evidence as parts | a strategy whose rewrite is refused must not win by being cheap | Q-F |
| I4 | The chosen alternative's obligations have held before it is chosen; either every alternative is checked (`'all'`) or alternatives are checked cheapest first until one is accepted (`'ranked'`) | correctness never depends on cost; Q1's checks are cheap (probe 03: 17 ms for two checked steps), so `'all'` suffices, `'ranked'` is welcome | Q-F |
| I5 | The certificate of `choose` is the chosen alternative's (its steps, its composed relation, its correspondence), plus a `ChoiceReport`; if the alternatives' relations are on different observations the composed relation is `undefined` | Q1's alternatives all claim `exact('query.result')`; its certificate must keep saying so | Q-F |
| I6 | The cost comparison's evidence is reported beside the correctness evidence, not conjoined into it with `all` | "the optimizer's plan is cheaper" is not a claim about the result's meaning; a `sampled` timing must not lower the strength of a proved result | Q-F |
| I7 | A measured `compare` answers IRWB-122's comparison evidence (claim, verdict, strength `sampled`, counts), with `unknown` when the measurements do not separate; on `unknown` the earlier alternative is kept | probe 05: at small sizes timings do not separate | optional wall-clock acceptance |
| I8 | Measurements are cached by the result's revision, the cost's id and version, and `CostValue.key` (Q1 supplies a database fingerprint; IRWB-122 adds the host) | counted work is deterministic per (plan, database) and should be computed once | none (Q1 can live without the cache) |
| I9 | `bind` computes a value from the current artifact (by an analysis or a function) and builds the body with it; the value is recorded in the certificate | the join order is computed after the rewrites (above) | none: two runs and `composeCertificate` work today |
| I10 | `choose`, `bind`, `Cost`, `CostValue`, `ChoiceReport` and `Term` are exported through the barrel | finding 5; the barrel-exactness test (finding 6) | Q-F |

Q1 does *not* need: `choose` in fused mode, alternatives run concurrently, or staged (launch-time) choice. Q1's waves 0–2 do not depend on IRWB-122 at all; the dependency is Q-F's `choose` (wave 3).

### 3.7 Checking

Every check of a Q1 step is, in the end, a comparison of observations on databases. This section designs the databases, the differential that runs them, and the strength each check reaches.

The sequence below follows two applications through the runner: a logical rewrite, whose obligation `resultKept` is decided by the normal form, and the lowering, whose obligation is the differential alone (the normal form compares two logical plans and has nothing to say across IRs). The participants are the chain (`runChain`, `strategy/chain.ts:227`), the runner's phases (`prepareApplication` and `discharge`, `passes/transformation.ts:323-688`), the obligation `resultKept`, and the differential with its reuse of cases and of the origin's outcomes.

```mermaid
sequenceDiagram
  participant C as chain (runSync)
  participant P as prepareApplication
  participant K as resultKept (firstDecided)
  participant N as spjNormalForm
  participant D as resultAgrees (differential)
  participant G as cases and origin outcomes (cached by origin revision)
  C->>P: step query.push-selections on r1 (origin r0)
  P->>P: prepare: rewriteInnermost, derivation of firings
  P-->>C: PreparedApplication { app: before r1, candidate r2, origin r0 }
  C->>K: discharge: run(app)
  K->>N: skeleton(r1) = skeleton(r2)?
  N-->>K: holds / proved (premise: SPJ normal form)
  K-->>C: holds / proved (the differential is not run)
  C->>C: publish r2, then relation exact(query.result) composed
  C->>P: step query.lower on r3 (logical) with planner 'cost'
  P->>P: eligible: run the planner, validate its choice, then prepare: build the physical plan p1
  C->>D: discharge: run(app) (the lowering's obligation is the differential alone)
  D->>G: cases for (query.result, seed, count, r0)
  G-->>D: 100 databases and r0's outcomes (computed once, reused)
  D->>D: execute p1 on each database, then observe, then compare with r0's outcome
  D-->>C: holds / sampled, counts 100/0/0
  C->>C: publish p1, then certificate: all over the kept steps
```


**Random databases** (proposal, `src/query/generate.ts`). The generator reads the catalog from the artifact being checked and produces `count` databases from a seed (the framework's `seededRandom`, mulberry32, `contracts/differential.ts:30`, so a counterexample reruns from its seed). Each table gets 0 to `k` rows (default 6, with the sizes 0 and 1 always among the first cases, because empty and single-row inputs are where aggregates and joins differ most). Values come from small *pools* so that joins match and predicates split rows both ways:

- every column draws from a pool made of the constants the module's queries compare it with, those constants ±1, and a few shared values per type (for `INT`, {0, 1, 2}); columns compared with each other in any join condition share one pool;
- a nullable column is `NULL` with probability 0.2;
- `FLOAT` pools add values that make summation order matter (1e16, 1, −1e16, 0.1) and `-0`;
- a declared key is respected (unique, not null; a duplicate draw is redrawn): a case that violates a declared constraint is not a database the claim is about, and the second version's key-based rules (eager aggregation) will rely on keys.

**Exhaustive small databases.** Every database with at most one row per table over a pool of the constants, a few fresh values and `NULL`. The count is the product over tables of `1 + |pool|^columns`: two tables of three columns over a pool of 4 give 65² = 4,225 databases; three such tables give 274,625. So exhaustive enumeration is the rule-level campaign's tool (section 3.5, a few variables per rule) and a per-application option only for queries over at most two tables.

**The differential's shape** (proposal, `src/query/contract.ts`):

```ts
// src/query/contract.ts (proposal)
const ports = { baseline: LogicalIR, subject: AnyQueryIR } as const;     // the subject is logical or physical
export const resultInvariant = differential<typeof ports, Database, readonly Outcome[]>({
  id: 'query.result', version: '1', description: 'every query observes the same result on generated databases',
  inputs: ports, baseline: 'baseline', subject: 'subject', count: 100, seed: 1,
  cases: ({ baseline }, random, count) => databases(baseline.value.catalog, constantsOf(baseline.value), random, count),
  run: (_side, artifact, db) => observeAll(artifact, db),                  // catches QueryError as an 'error' outcome
  compare: (a, b) => sameOutcomes(a, b),                                    // query by query; within-pairing for float aggregates
  inconclusive: o => o.some(x => x.kind === 'rows' && x.floats?.pairable === false),   // §3.4: rows cannot be paired
  baselineKey: ({ baseline }) => `${baseline.kind}:${baseline.revision}`,   // the origin: cases and its outcomes computed once
  caseInputsKey: ({ baseline }) => fingerprint(baseline.value.catalog),
  describeCase: db => db,
});
export const resultAgrees = differentialCheck(resultInvariant, app => ({ baseline: app.origin, subject: app.candidate }));
```

Checking against the origin, not the step's input, is Typed's arrangement (`src/typed/evaluate.ts:647`): the origin's outcome on each case is computed once and reused by every step, and with a relation anchored at the origin the chain's composition is immediate. Probe 03 is this check with a fixed two-table catalog; it decides 200 cases per step in a few milliseconds.

**Per query, with counts.** A module holds several queries, and a step usually changes one. Wrapping the check with `byParts('query.result', queriesOf, perQuery, 'query')` (`check/evidence.ts:250-275`) gives one verdict per query with counts in unit `query`, and a `subjectKey` per query (`fingerprint` of the query's nodes) lets the differential's verdict memo (`contracts/differential.ts:76-85`) replay the verdicts of the queries a step did not touch. This is the framework's existing reuse, keyed as J2 keyed Typed's (design §7.5).

**What strength each check reaches.**

| Check | Verdict `holds` | Verdict `fails` | Premises |
|---|---|---|---|
| rule campaign, linear rule, exhaustive over one-row databases | `proved` | `proved` (a counterexample) | linearity, genericity (section 3.5) |
| rule campaign, non-linear rule | `sampled` | `proved` (a counterexample) | the bounded domain enumerated |
| `spjNormalForm` on an application | `proved` | never (answers `unknown`) | SPJ normal form under bag semantics |
| `resultAgrees`, random databases | `sampled` | `sampled` today; `proved` under finding 7's proposal | — |
| `resultAgrees`, an exhaustive database list | `sampled` today; `proved` *for the domain* under finding 7 | as above | the domain |
| a float aggregate under `within` | `sampled` | `sampled` (the bound holds for every summation order, so a breach is a real one; `proved` under finding 7) | — |

The last two rows of the "today" column are finding 7. The differential's tally fixes `method: 'sampled'` and `strength: 'sampled'` (`contracts/differential.ts:331-347`) whatever the case list and the comparison are. Design §4.3 says a counterexample under a sound comparison is a proof of failure, and Q1's comparison (equality of canonical bags) is sound; probe 03's refuted pushdown reports `fails/sampled` with the witness. **Proposal (Q-FW):** two optional fields on `DifferentialSpec`, defaulting to today's behaviour so that Typed's and Tix's evidence does not change: `exhaustive?: { readonly domain: string }` (the case list is the whole stated domain: `holds` is `proved` with the domain as a premise) and `soundCompare?: true` (a disagreement is `fails/proved`).

**Mutants: the checks must catch deliberate errors.** Acceptance (section 6) includes a list of wrong rewrites and wrong operators, each of which must be refused, with the check that refuses it:

| Mutant | Caught by |
|---|---|
| R2 without its side condition (probe 03's "wrong side") | the rule campaign (counterexample); per application, the differential (probe 03: 56/200 cases disagree) |
| R7's `x = x → TRUE` on a nullable column | the rule campaign with NULL; the differential with nullable pools |
| `σ_q(E) ⊎ σ_{NOT q}(E) → E` | the rule campaign with NULL (probe 04) |
| a hash join that probes with the build side's key | the differential |
| a hash aggregate that puts each NULL in its own group | the differential (nullable grouping column) |
| a sort that ignores `DESC`, or drops the tie-breaking keys | the differential on an ordered query (list observation) |
| a `limit` pushed below the `sort` | the differential on an ordered query |
| a float aggregate summed in arrival order but declared `exact` | the differential with the float pools (summation order changes the result) |

### 3.8 Backend

Three options for what a physical plan becomes:

| Option | What | For | Against |
|---|---|---|---|
| (a) interpreted | `execute(plan, db)` in TypeScript | the executor is the backend; no code generation to check | a constant factor slower than generated code |
| (b) compiled to JavaScript | a cross-IR lowering `query.physical → query.js` producing a function's source text per query, run with `new Function` | a third IR and a second lowering, checked by the same differential (`exact` on `query.result`); the classical "compile the plan" design (Neumann, *Efficiently compiling efficient query plans for modern hardware*, VLDB 2011) | code generation, a security note for `new Function` in the browser build, more lines |
| (c) Tix/CUDA for scans and aggregates | lower a scan–filter–aggregate pipeline over numeric columns to a Tix program (a segmented reduction) | composes two domains through the framework | tables are not tensors (variable row counts, NULL, strings); a tolerance relation across domains; the GPU |

**Recommendation: (a) for the first version.** The round tests the framework's checks and choices; a second lowering adds code without adding a new kind of claim. (b) is the natural second version (about 400 lines, one new IR, the same check). (c) is a research question and stays a note.

### 3.9 Workbench

**What exists.** The workbench (`src/workbench/`, `site-src/`) is built around Typed. Its root imports Typed's analyses, builder, evaluator, backend, IR, listing, passes, rules, strategies and program (`src/workbench/workbench.ts:13-33`); a project's files are classified by `kindOf` (`src/workbench/projects.ts:51-63`), which knows `.typed` sources, scripts, UI scripts, notes and strategies; its views (`site-src/views.js`: `V.ir` at `:537`, `V.cfg`, `V.pipeline` at `:778`, `V.checks` at `:904`, and others) read Typed's program handles (`p.fn(…).blocks()`, `p.check(…)`). Tix has no presence in it either. None of the views reads an IR through its adapter, although every IR has one.

**What a query language needs from a viewer** is small: a plan as a tree with each node's operator, attributes and estimates; the chain's steps with their verdicts, strengths, methods and counts; the correspondence between a logical node and the physical node that implements it; and the result of running the query on a sample database. Everything except the last is available generically: the tree from the adapter's `dependency` relations, labels from `describe`, the steps from the certificate.

**Options** (decision D6):

| Option | What | Size |
|---|---|---|
| (a) no workbench; a CLI | `tools/query.mjs`: compile a `.sql` file, print each revision as an algebra tree (section 2.3's format), the certificate, the estimated and counted costs, and the result on a sample database | S, part of Q-F |
| (b) a generic plan view | a new view `V.plan` that renders any artifact through its adapter (entities, ordered `dependency` relations, `describe`), plus a certificate panel; a minimal `query` project kind (`.sql` files) compiled on the main thread (Q1 is synchronous and small) | M, lane Q-W; Tix could use the same view |
| (c) a full Q1 chapter | pipeline stepping, a checks view, editing | L; repeats the Typed-specific structure for a third language |

**Recommendation: (a) in wave 3 as part of Q-F, and (b) as lane Q-W if the coordinator wants Q1 visible in the workbench this round.** (b) is also a framework-side finding (13): the workbench has no language abstraction, and the generic view is the first piece of one.

## 4. Implementation plan: lanes, files, waves (proposal)

The plan follows phase 5's model (phase 5's guide §9): each lane owns files, creates and edits nothing outside them, states its tests and its exposure to the baselines, and lists the decisions it needs. A new domain must not change Typed's or Tix's behaviour: the oracle `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` must keep printing `no differences` after every lane, and every existing suite must pass. Q1's own lanes create files under `src/query/`, `tests/query/` and `corpus/query/`, which the oracle does not read; only Q0, Q-FW and Q-W touch shared files.

### 4.1 The lanes

**Q0, shared types (wave 0; S).**
- *Creates:* `src/query/model.ts` (section 3.2's types, as written there); `src/query/ir.ts` (`LogicalIR` with its validator, `logicalAdapter`; section 3.2's entity and relation tables); `tests/query/ir.test.mjs` (hand-built plans the validator accepts and rejects: a dangling input, a shared node, an unproduced column, an aggregate outside `aggregate`); `corpus/query/README.md`.
- *Edits:* `tests/framework/public-api.test.mjs`: add `'tests/query'` to `checked` (`:10`) and `'src/query'`, `'tests/query'` to the barrel-exactness list (`:81-94`). Without this, the first Q1 import of a barrel name no other domain imports fails "the barrel exports exactly what domains import" (finding 6).
- *Exposure:* none for the baselines; `public-api.test.mjs` itself.
- *Why a wave of its own:* Q-A and Q-B both import the model and the logical IR; written once, first, they cannot diverge.

**Q-FW, framework and library additions (wave 1; M).** Domain-independent, each from standard theory, each opt-in so that Typed and Tix are unchanged:
1. *Barrel* (`src/framework/index.ts`): export `within`, `composeRelation`, the relation record type under a name that does not collide with the string spelling (`RelationClaim`), `Application`, `Term`, `StepTerm` (finding 5). Only names Q1 imports, since the barrel test requires every exported name to be imported somewhere.
2. *Relations* (`src/framework/relation.ts`; two lines in `strategy/chain.ts` `step`): `composeRelation` returns `undefined` for a kind it does not know; `step()` refuses a relation `transformation()` would refuse (finding 2). Typed and Tix declare only `exact` and `within` (`relationOf` in Tix, `src/tensor/passes.ts:198`; strings in Typed), so no domain is affected.
3. *Differential strength* (`src/framework/contracts/differential.ts`, the tally at `:301-357`): `DifferentialSpec.exhaustive?: { domain: string }` and `soundCompare?: true` (finding 7), defaulting to today's tally.
4. *Innermost driver* (`src/stdlib/term/rewrite.ts`, `src/stdlib/index.ts`): `rewriteInnermost` (section 3.5; finding 8).
- *Tests:* `tests/framework/c7-relations.test.mjs` (unknown kinds refused and not composed; existing kinds unchanged), additions to the differential's tests (both options; absent options give byte-identical tallies), `tests/stdlib/rewrite-innermost.test.mjs` (fixpoint, the step bound, `exhausted`).
- *Exposure:* `public-api.test.mjs`; `c0-laws.test.mjs` reports the declaration count (it prints, it does not assert); the baselines record no evidence (phase 5's guide §2.10), so they cannot move.
- *Decision point (D9):* `strategy/chain.ts` is IRWB-122's file this round (`choose`, `bind`). Q-FW's two lines either merge first and IRWB-122 rebases on them, or are handed to IRWB-122's chain lane. **Recommendation:** hand them to IRWB-122's lane, which owns the file; Q-FW then edits only `relation.ts` (`composeRelation`'s half of the fix needs no chain change).

**Q-A, front end (wave 1; M).**
- *Creates:* `src/query/parser.ts` (the subset of section 3.1: `CREATE TABLE`, `STATS`, `QUERY … AS SELECT …`; positions on every error), `src/query/bind.ts` (scopes and aliases; column ids `alias.column`; types and nullability; `GROUP BY` validity: every non-aggregated output column grouped; `HAVING` as a selection above the aggregate; `ORDER BY` by output name or expression, with section 3.1's tie-breaking keys appended; node ids `n1, n2, …` in post-order; statistics defaults), `src/query/print.ts` (the algebra tree of section 2.3, for both IRs), `corpus/query/{shop,uni,graph}/main.sql` (about ten queries each, covering every construct of section 3.1, the worked example among them).
- *Tests:* `tests/query/parser.test.mjs`, `bind.test.mjs` (the plans of the corpus queries printed and compared with expected trees; errors: unknown table, unknown column, ambiguous column, ungrouped column, aggregate in `WHERE`).
- *Exposure:* none.

**Q-B, semantics and checks (wave 1; M–L).**
- *Creates:* `src/query/values.ts` (section 3.3: three-valued logic, comparison, ordering, `exactSum`), `evaluate.ts` (the definitional interpreter, `QueryError`), `observe.ts` (outcomes, canonical rows, `sameOutcomes` with the float-aggregate pairing of section 3.4), `generate.ts` (random and exhaustive-small databases, section 3.7), `contract.ts` (`resultInvariant`, `resultAgrees`, the per-query `byParts` wrapper, `resultKept`), `normal-form.ts` (`skeleton`, `spjNormalForm`).
- *Tests:* `tests/query/values.test.mjs` (the truth tables; `exactSum` against an exact rational sum of random binary64 values, as BigInt fractions), `evaluate.test.mjs` (hand-computed results, section 2.3's database and query among them: `[(Bergen, 3, 17), (Tromsø, 1, 8)]`), `observe.test.mjs`, `generate.test.mjs` (keys respected; NULLs only in nullable columns; reproducible by seed), `contract.test.mjs` (probe 03's wrong pushdown refused with a witness; a correct one accepted), `normal-form.test.mjs` (equal and unequal skeletons; `unknown`, never `fails`).
- *Exposure:* none. Q-B builds its test plans by hand from `model.ts`; it does not need the parser.
- *Note for the brief:* Q-B must not wait for Q-FW. `differentialCheck`'s context type defaults to `Application`, which the barrel does not export yet; Q-B's `bind` callback takes `{ origin, candidate }` structurally.

**Q-D, rules and rewrite passes (wave 2; L).**
- *Creates:* `src/query/rules.ts` (`PlanTerm`, `planSig`, `planRebuild`, the guards, rules R1–R9 of section 3.5, the module ↔ term conversion that keeps node ids and mints new ones), `src/query/passes.ts` (the four passes; derivations from `onRewrite`), `src/query/rules-verify.ts` (a `CaseSemantics` per rule; campaign results as `Evidence` with the linearity and genericity premises where they apply), `src/query/rules-evidence.json` (generated; fingerprints), and the generator script for it in the ticket's `scripts/` or `tools/query-rules-evidence.mjs`.
- *Tests:* `tests/query/rules.test.mjs` (every rule's recorded evidence matches its fingerprint; every rule sound; the mutants of section 3.7 that are rules refuted, each with its counterexample), `passes.test.mjs` (every corpus query through each pass: accepted or unchanged; the certificate `exact` on `query.result`; R1–R3 and R8 decided `proved` by the normal form; every normal-form decision in the corpus also run through the differential in the test, which must agree).
- *Needs:* Q0, Q-A (corpus), Q-B (obligations), Q-FW (`rewriteInnermost`).

**Q-E1, physical IR, executor and lowering (wave 2; M–L).**
- *Creates:* `src/query/physical.ts` (section 3.2's physical types, `PhysicalIR`, `physicalAdapter`, validator), `src/query/execute.ts` (the executor with its work count; `hashagg` summing floats in arrival order, `sortagg` with `exactSum`), `src/query/lower.ts` (`query.lower`, a cross-IR transformation whose parameter names a planner, `eligible` validating the planner's `PhysicalChoice`, enforcer sorts, correspondence entries `implements`/`enforces`; two fixed planners: `'naive'`, every join a nested loop, and `'rule'`, an equality join a hash join building on the right; Q-E2 adds `'cost'`).
- *Tests:* `tests/query/execute.test.mjs` (executor against evaluator on every corpus query and 100 generated databases: `exact`, or `within` for arrival-order float sums), `lower.test.mjs` (accepted; relation as section 3.4's table says; the operator mutants of section 3.7 refused).
- *Needs:* Q0, Q-A, Q-B.

**Q-E2, statistics, cost model and planners (wave 3; M–L).**
- *Creates:* `src/query/cost.ts` (the cardinality analysis via `defineAnalysis`; the cost table), `src/query/planner.ts` (DPccp over connected subsets up to 10 tables, the greedy fallback; per-node operator choice), `src/query/reorder.ts` (`joinOrder` as a `decision`, `joinStep`).
- *Tests:* `tests/query/planner.test.mjs` (on blocks of up to 5 tables, the dynamic program's estimated cost equals the minimum over every join tree enumerated by brute force; no cross product on connected blocks), `reorder.test.mjs` (every corpus query's reordering accepted and proved by the normal form; an ineligible plan refused), and a report, not an assertion: estimated cost against counted work per corpus query.
- *Needs:* Q-D (blocks after pushdown), Q-E1 (the lowering, to which it adds the `'cost'` planner).

**Q-F, pipeline, certificate, CLI, `choose` (wave 3; M).**
- *Creates:* `src/query/index.ts` (`compileQuery(source)`, `optimizeQuery(program, options)`, `runQuery(program, query, db)`, `explain(program)`; the optimizer as section 3.6's two runs and `composeCertificate`, or one term with `bind` if IRWB-122 has merged), `tools/query.mjs` (the CLI of decision D6 (a)), `tests/query/corpus.test.mjs` (the acceptance tests of section 6).
- *Depends on IRWB-122* for `choose` (requirements I1–I6, I10) and optionally `bind` (I9) and measured comparison (I7, I8). If IRWB-122's chain lanes have not merged when Q-F starts, Q-F ships without `choose` and a follow-up adds it; nothing else in Q1 changes.

**Q-W, a generic plan view (wave 3; M; only if D6 chooses it).**
- *Edits:* `site-src/views.js` (a `V.plan` view: a tree from the adapter's ordered `dependency` relations, `describe` labels, attributes and estimates; a certificate panel), `src/workbench/projects.ts` (`kindOf`: `.sql` as kind `query`), `src/workbench/workbench.ts` (compile a query project on the main thread).
- *Exposure:* the workbench suite (35 tests at `p5-done`), the site build and bundle size; Typed's views unchanged.

### 4.2 Waves and file ownership

| Lane | Wave | Owns (edits) | Creates | Depends on |
|---|---|---|---|---|
| Q0 | 0 | `tests/framework/public-api.test.mjs` (two lists) | `src/query/model.ts`, `src/query/ir.ts`, `tests/query/ir.test.mjs`, `corpus/query/README.md` | — |
| Q-FW | 1 | `src/framework/index.ts`, `relation.ts`, `contracts/differential.ts` (tally), `src/stdlib/term/rewrite.ts`, `src/stdlib/index.ts` | `tests/framework/c7-relations.test.mjs`, `tests/stdlib/rewrite-innermost.test.mjs` | — (D9 for `chain.ts`) |
| Q-A | 1 | — | `parser.ts`, `bind.ts`, `print.ts`, corpus, two test files | Q0 |
| Q-B | 1 | — | `values.ts`, `evaluate.ts`, `observe.ts`, `generate.ts`, `contract.ts`, `normal-form.ts`, six test files | Q0 |
| Q-D | 2 | `src/framework/index.ts` (names it imports) | `rules.ts`, `passes.ts`, `rules-verify.ts`, `rules-evidence.json`, two test files | Q0, Q-A, Q-B, Q-FW |
| Q-E1 | 2 | `src/framework/index.ts` (names it imports) | `physical.ts`, `execute.ts`, `lower.ts`, two test files | Q0, Q-A, Q-B |
| Q-E2 | 3 | — | `cost.ts`, `planner.ts`, `reorder.ts`, two test files | Q-D, Q-E1 |
| Q-F | 3 | `src/framework/index.ts` (names it imports) | `src/query/index.ts`, `tools/query.mjs`, `tests/query/corpus.test.mjs` | Q-D, Q-E2; **IRWB-122** for `choose` |
| Q-W | 3 | `site-src/views.js`, `src/workbench/projects.ts`, `src/workbench/workbench.ts` | — | Q-F |
| acceptance and census | 4 | by the census | — | all |

**Where lanes would collide.** `src/framework/index.ts` is touched by Q-FW, Q-D, Q-E1, Q-F, and by IRWB-122's lanes; every line names one export, so a conflict is a one-line resolution for the coordinator, as in phase 5. `strategy/chain.ts` belongs to IRWB-122 (D9). Nothing else is shared: every other Q1 file has one owner.

**The order, and why.** Wave 0 fixes the types every lane imports. Wave 1's three lanes are independent (Q-FW touches only framework and library files; Q-A and Q-B only new files). Wave 2 needs the front end, the semantics and the checks (and Q-D the innermost driver). Wave 3 needs the passes and the physical IR, and Q-F needs IRWB-122's `choose`. Wave 4 runs the acceptance of section 6.

### 4.3 Cells

From the cell matrix in use since 2026-11-28 (Opus and Codex Sol or Astra medium for design-bearing lanes; Codex Terra low for small specified work; Pi DeepSeek Flash xhigh for specified moves; fewer Fable cells):

| Lane | Size | Cell | Why |
|---|---|---|---|
| Q0 | S | Codex Terra low | types written out in section 3.2; a validator; two test-list lines |
| Q-FW | M | Codex Sol medium | four small, specified framework changes, each with its test |
| Q-A | M | Codex Sol medium, or Opus | a parser and binder: well-understood, many details |
| Q-B | M–L | Opus | the semantics every other lane trusts; NULL, exact summation, the float pairing, the normal form |
| Q-D | L | Opus | rule design, side conditions, verification campaigns, premises |
| Q-E1 | M–L | Codex Astra medium | specified operators and a specified lowering |
| Q-E2 | M–L | Opus | the dynamic program and the cost model; brute-force cross-checks |
| Q-F | M | Codex Sol medium | assembly and the `choose` integration against IRWB-122's API |
| Q-W | M | Codex Astra medium | a view over existing data |

## 5. Findings

Numbered; each with its evidence. **Blocking** marks a finding a lane's brief must settle before the lane launches.

1. **`transformation()` accepts only `exact` and `within`** (`passes/transformation.ts:207-209`; probe 02: `{ kind: 'bag' }` and `{ kind: 'equivalence' }` throw "must declare its relation"). Bag equality is `exact` on a bag observation (section 3.4; probe 03), so this does not block Q1, and no new relation kind is proposed.
2. **An unknown relation kind is composed as `exact`, and `step()` does not validate relations** (`relation.ts:40-42`; `strategy/chain.ts:95-103`; probe 02: `exact ; {kind:'bag'}` gives `exact`, `{kind:'bag'} ; exact` gives `bag`, and a chain certifies `{kind:'bag'}` with no check). A domain's first, natural design produces a wrong certificate without an error. *Q-FW; not blocking.*
3. **The framework cannot state that one observation is coarser than another** (`relation.ts:38`; probe 02: `exact('query.list') ; exact('query.bag')` → `undefined`). Q1 avoids it with one per-query observation, `query.result`. *Not blocking; proposal in section 3.4 for the next client that mixes observations.*
4. **A cross-IR step's default observation is its output IR's id** (`passes/transformation.ts:211-212`, `:224`), so a rewrite on one IR followed by a lowering composes to `undefined` unless both declare the observation (probe 02). Q1 declares it on every step. *Not blocking; a trap for the next domain.*
5. **The barrel lacks names a third domain needs** (probe 01): `within`, `composeRelation`, `either`, `Application`, `Term`, `StepTerm`, `StepOptions`, `NativeResult`, `DerivationCoverage`; and the barrel's `Relation` is the string spelling `'exact' | 'tolerance'` (`passes/transformation.ts:79`), not the record of `relation.ts:17`. *Q-FW adds what Q1 imports. Blocking only for Q-F's typed use of `choose`'s terms (I10).*
6. **The barrel-exactness test lists the domains by directory** (`tests/framework/public-api.test.mjs:10`, `:81-94`). A new domain that imports a name no other domain imports fails the test until its directories are added. **Blocking for the first Q1 lane that imports such a name**: Q0 adds `src/query` and `tests/query`.
7. **A differential's evidence is always `sampled`** (`contracts/differential.ts:331-347`): a refutation under an exact comparison is `fails/sampled` (probe 03), and a case list that is a whole bounded domain gives `holds/sampled` (probe 04's last section). Design §4.3 says a counterexample under a sound comparison is a proof of failure. *Q-FW's opt-in fields; not blocking.*
8. **The term library has no fixpoint driver**: `rewriteBottomUp` is "deliberately not `innermost`" (`stdlib/term/rewrite.ts:44-56`), and the chain has no `repeat` (`strategy/chain.ts:81`: a term is a step, a sequence or an attempt). Pushing a selection through several joins needs a fixpoint. **Blocking for Q-D** (a local loop in the domain would be the machinery the standing rule forbids): Q-FW adds `rewriteInnermost`.
9. **A campaign with a stated argument is Typed's alone.** Typed lifts an 8-bit enumeration to a proof under a width argument in its own verifier (`src/typed/rules/verify.ts:1-26`, `argumentFor`); the library's campaigns return `pass`/`fail` and a count (`stdlib/term/verify.ts`, `CaseResult`), and the library cannot build `Evidence` (it imports nothing outside itself; `tests/framework/layering.test.mjs:2-3`). Q1 needs the same lift for linear rules (section 3.5). *Not blocking: Q-D maps campaigns to evidence as Typed does; with two domains doing it, a `fromCampaign` in the framework's `check/` is the candidate.*
10. **The chain has no `choose`** (`strategy/chain.ts:81`); choice exists only in the plan language (`fork`/`chooseBest`, `strategy/ir.ts:46-66`) and by hand in Typed's backend (`src/typed/backend/variants.ts:1-8`, a choice by a static cost estimate). **Blocking for Q-F's `choose` only**; IRWB-122 designs it (section 3.6, I1–I10).
11. **The chain has no `bind`**: a step's parameters are fixed when the term is built (`StepTerm.params`, `strategy/chain.ts:62-63`, read at `:363`). Q1's join order and operator choice are computed from the plan after the rewrites. For the join order that is two runs and `composeCertificate` today, which probe 03 confirms composes (relation `exact`, both steps, origin r0, four correspondence pairs); for the operator choice, the lowering's parameter names a deterministic planner that the lowering runs on its own input (section 3.6). *Not blocking.*
12. **Analyses take no parameters through `needs`** (`passes/transformation.ts:382-386`: `manager.analyseSteps(def, before)`). A cardinality estimate depends on statistics, so Q1 puts the catalog in the artifact (section 3.2). *Not blocking; a design constraint other domains will meet (an analysis that depends on a target description).*
13. **The workbench is a Typed workbench** (`src/workbench/workbench.ts:13-33`; `projects.ts:51-63`; `site-src/views.js` reads Typed program handles); Tix is not in it either, and no view reads an IR through its adapter. *Not blocking; decision D6.*
14. **"IR data cannot contain undefined" names nothing** (`dist/framework/core/data.js:163`, reached from `createIRArtifact` through `validateGraph`; probe 03's first run). The adapter emitted a relation with an undefined end; the message gives neither. *Not blocking; small.*
15. **Wall-clock CPU cost is noise at the sizes checks use** (probe 05: q90/q10 spreads of 2–3× at tens of rows; one comparison measured 1.86, then 0.59–0.97; separation from about 64×64 rows; the textbook formula ranks correctly and overstates ratios 2–10×). *Not blocking; it sets D7.*
16. **The plan language breaks `chooseBest` ties by candidate name** (`strategy/interpreter.ts:292-296`), while the design states position (design §4.6, "a tie-break by position"). *For IRWB-122's `choose` (I2); not blocking for Q1.*
17. **`decision()` is same-IR only** (`passes/decision.ts:8-19`): Q1's lowering is a decision in structure (an untrusted planner's choice, validated, checked) but crosses IRs, so it is written by hand. *Not blocking; a generalization over `CrossSpec` is small if a second user appears.*
18. **`ORDER BY` with ties, and `LIMIT` over them, are nondeterministic specifications**, which need a *refinement* relation (the candidate's answer is one of the allowed ones), neither `exact` nor `within`. Q1 makes ordering total (section 3.1). *Not blocking; deferred.*

## 6. Acceptance

Q1 works when the following hold, each demonstrated by a test in `tests/query/` (or, for the measured items, a script whose output is recorded in the ticket):

1. **A corpus.** At least three schemas (`shop`, `uni`, `graph` or similar) and 30 queries covering every construct of section 3.1: joins of two to six tables, selections with `AND`/`OR`/`NOT`/`IS NULL`, nullable columns, grouping with every aggregate, `HAVING`, `DISTINCT`, `ORDER BY` with ties, `LIMIT`, float sums.
2. **The reference semantics is right.** Hand-computed results for at least ten queries on fixed databases, section 2.3's among them.
3. **Every rewrite rule is verified**, with recorded evidence matched by fingerprint: linear rules `proved` with their premises, the others `sampled`, every campaign including NULL.
4. **The mutants are caught.** Every mutant of section 3.7 is refused, by the check named there, with a counterexample.
5. **Every corpus query optimizes, end to end, under a certificate**: origin the bound plan, result the physical plan, relation `exact('query.result', 'origin')` or `within('query.result', 'query.sum-running/binary64')`, evidence `holds`, each step's strength as section 3.7's table says (the normal form proving the reorderings and pushdowns), and a composed correspondence from every logical node to the physical node that implements it.
6. **The optimized plan is bag-equal (or list-equal) to the unoptimized one** on 1,000 generated databases per query, outside the chain, as an independent check of the chain's checks; and on every exhaustive small database for the corpus queries over at most two tables.
7. **The cost-based choice is recorded with evidence.** For every query, the join order and operator choices are in the certificate's derivations (or `bind`'s value), with estimated costs; the optimized plan's estimated cost is at most the binder's plan's (guaranteed when `choose` over section 3.6's strategies is present; without it, the test lists any exception with its reason); at least five queries are reordered away from their syntactic order; and the counted work of the optimized plan on a database generated at the catalog's planned size is reported beside the estimate (a table, not an assertion).
8. **`choose`, when IRWB-122 has delivered it**: the three strategies of section 3.6 under counted work on a sample database, deterministic across runs, the `ChoiceReport` in the certificate, the certificate's evidence unchanged in strength by the choice.
9. **No other behaviour changed.** The baselines oracle prints `no differences`; every existing suite passes; the public-api test passes with `src/query` and `tests/query` in its lists.
10. **Visible** (by D6): `tools/query.mjs` prints every revision, the certificate and a sample result for any corpus file; and, if Q-W runs, the plan view shows a corpus query's logical and physical plans and certificate.

## 7. Decisions for the coordinator

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | syntax | SQL subset; algebra syntax | SQL subset, algebra as the printed form (3.1) |
| D2 | NULL in the first version | none; three-valued; two-valued | three-valued, no outer joins (3.1) |
| D3 | float aggregates | `within` for arrival-order sums; exact summation everywhere | both: `hashagg` arrival order under `within`, `sortagg` exact under `exact` (3.4) |
| D4 | `ORDER BY` ties and `LIMIT` | total order by tie-breaking keys; a refinement relation | total order; refinement deferred (3.1, finding 18) |
| D5 | backend | interpreted; JavaScript; Tix/CUDA | interpreted; JavaScript as the second version (3.8) |
| D6 | workbench | CLI only; generic plan view (Q-W); full chapter | CLI in Q-F; Q-W if Q1 must be visible in the workbench this round (3.9) |
| D7 | measured cost | estimated only; counted work; wall clock | plan by estimate; `choose` by counted work; wall clock optional, through IRWB-122, on planned-size databases (3.6) |
| D8 | fixpoint rewriting | `rewriteInnermost` in the library; `repeat` on the chain | the library (3.5); `repeat` stays for pipelines |
| D9 | the relation-validation lines in `strategy/chain.ts` | Q-FW merges first; IRWB-122's chain lane does them | IRWB-122's lane (4.1) |
| D10 | differential strength options | now (Q-FW); later | now, opt-in (3.7, finding 7) |

None of D1–D10 blocks wave 0. D2 and D4 must be settled before Q-A and Q-B start (they decide the binder's and the evaluator's semantics); D3 before Q-B; D6 before wave 3; D9 before Q-FW.

## 8. Risks

- **A wrong validator proves wrong rewrites.** The normal form decides most applications `proved`, and a bug in `skeleton` (say, two different conjuncts printing alike) would accept a wrong plan with the strongest evidence there is. Mitigation: the tests run the differential on every application the normal form decides and require agreement (Q-D), and the mutants include a rewrite only the differential can catch.
- **The binder is larger than it looks.** SQL's scoping and grouping rules have many corners. The subset of section 3.1 is chosen to keep them few (no subqueries, so no correlation; no outer joins); Q-A's tests enumerate the errors.
- **Float pairing is subtle.** A `within` comparison on bags needs rows paired by their exact columns (section 3.4); a pairing bug can make a correct plan look wrong (an `unknown` or a `fails`), never a wrong plan look right if `unknown` is used for every ambiguous case. The tests should include groups whose keys are NULL.
- **Size.** By analogy with Tix (5,336 lines at `p3-done`, phase 5's guide §11.1) and from the sketches here, `src/query/` will be about 3,000–4,000 lines, plus 150–250 in the framework and library. Not measured.
- **IRWB-122's timing.** If `choose` arrives late, Q-F ships without it (section 4.1); the rest of Q1 does not wait.

## 9. What was not verified

- **The small-model argument for linear rules** (section 3.5): that agreement on every database of at most one row per relation, over constants, enough fresh values and NULL, implies agreement on every database, for rules whose two sides use each relation once and only selection, join and product. It rests on the standard description of bag semantics as polynomials over ℕ (Green, Karvounarakis, Tannen, PODS 2007); no proof was written or checked here. The evidence records it as a premise, so a reader can discount it.
- **The SPJ normal form's soundness under three-valued logic** is argued from R1, R3 and R10 (each of which probe 04 or the table's NULL column checks), not proved formally.
- **Line counts and sizes** of the proposed files (sections 4.1, 8) are estimates.
- **The DPccp algorithm's fit** to Q1's block shapes, and the claim that 10 tables is a practical limit in TypeScript, were not measured.
- **IRWB-122's API**: section 3.6 states what Q1 needs, written before IRWB-122's guide (its design document was a template when this guide was written). The coordinator reconciles the two.
- **Probe 05** measured one machine (8 cores, load average about 1.3) and plain JavaScript operators, not Q1's executor.

## 10. References

**Code** (at `6a1c83f`):
- `src/framework/index.ts` (the public barrel); `relation.ts`; `check/evidence.ts`, `check/application.ts`; `passes/transformation.ts`, `passes/decision.ts`, `passes/outcome.ts`; `strategy/chain.ts`, `strategy/ir.ts`, `strategy/interpreter.ts`; `contracts/differential.ts`, `contracts/definitions.ts`; `ir/types.ts`, `ir/adapters.ts`, `ir/correspondence.ts`, `ir/derivation.ts`.
- `src/stdlib/term/terms.ts`, `rewrite.ts`, `types.ts`, `verify.ts`; `src/stdlib/num/error-bound.ts`; `src/stdlib/index.ts`.
- `src/tensor/ir.ts`, `passes.ts`, `contract.ts`, `index.ts`, `schedule.ts`, `strategy.ts`, `evaluate.ts`.
- `src/typed/evaluate.ts:647` (the origin as baseline key), `src/typed/rules/verify.ts`, `src/typed/rules/evidence-identities.ts`, `src/typed/backend/variants.ts`.
- `src/workbench/workbench.ts`, `projects.ts`; `site-src/views.js`, `engine-worker.js`.
- `tests/framework/public-api.test.mjs`, `layering.test.mjs`, `c0-laws.test.mjs`; `ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs`.

**Documents:** the design (IRWB-079), sections 4, 6, 7.4, 7.5, 14; phase 5's guide (IRWB-113), sections 1–2, 9–11, and diary steps 7–8; IRWB-122's brief (`ttmp/2026/12/01/IRWB-122--*/various/01-guide-writer-brief.md`).

**Theory:**
- Relational algebra over bags, SQL semantics and the rewrite rules: Garcia-Molina, Ullman, Widom, *Database Systems: The Complete Book*, 2nd ed., chapters 5 and 16.
- Provenance semirings (bag semantics as ℕ-relations): Green, Karvounarakis, Tannen, *Provenance semirings*, PODS 2007.
- Cost-based optimization and cardinality estimation: Selinger, Astrahan, Chamberlin, Lorie, Price, *Access path selection in a relational database management system*, SIGMOD 1979.
- Join enumeration: Moerkotte, Neumann, *Analysis of two existing and one new dynamic programming algorithm for the generation of optimal bushy join trees without cross products*, VLDB 2006.
- Eager aggregation: Yan, Larson, *Eager aggregation and lazy aggregation*, VLDB 1995. Decorrelation: Neumann, Kemper, *Unnesting arbitrary queries*, BTW 2015. Plan compilation: Neumann, *Efficiently compiling efficient query plans for modern hardware*, VLDB 2011.
- Strategic rewriting (`innermost`, `repeat`): Visser, Benaissa, Tolmach, *Building program optimizers with rewriting strategies*, ICFP 1998.
- Translation validation: Pnueli, Siegel, Singerman, *Translation validation*, TACAS 1998; Necula, *Translation validation for an optimizing compiler*, PLDI 2000.
- Three-valued logic: Kleene, *Introduction to Metamathematics*, 1952, §64.
- Floating-point summation: Higham, *Accuracy and Stability of Numerical Algorithms*, 2nd ed., §4.2; exact summation: Shewchuk, *Adaptive precision floating-point arithmetic and fast robust geometric predicates*, Discrete & Computational Geometry 18, 1997.
