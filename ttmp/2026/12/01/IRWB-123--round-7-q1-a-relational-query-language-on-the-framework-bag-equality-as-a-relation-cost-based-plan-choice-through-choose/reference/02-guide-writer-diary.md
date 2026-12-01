---
Title: Guide writer diary
Ticket: IRWB-123
Status: active
Topics:
    - compiler
    - ir
    - framework
    - query
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/01-barrel-needs.mjs
      Note: Probe 01
    - Path: repo://ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/02-relations.mjs
      Note: Probe 02
    - Path: repo://ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/04-rule-verification.mjs
      Note: Probe 04
    - Path: repo://ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/05-cpu-join-timing.mjs
      Note: Probe 05
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:26:24.739503259-05:00
WhatFor: ""
WhenToUse: ""
---

# Guide writer diary

This diary records how the IRWB-123 guide (`design-doc/01-q1-intern-guide-a-relational-query-language.md`) was researched and written: what was read, what the probes measured, and what was concluded. The coordinator's own diary is `reference/01-diary.md`.

## Step 1: reading the core, and five probes against `p5-done`

I read the brief, the round's design (IRWB-079 sections 4, 7.4, 14), phase 5's guide (sections 1–2, 9, 10) and diary (steps 7–8), and then the code the guide depends on: the public barrel, `relation.ts`, `check/evidence.ts`, `check/application.ts`, `passes/transformation.ts`, `passes/decision.ts`, `strategy/chain.ts`, `contracts/differential.ts`, `ir/types.ts` and `ir/adapters.ts` (the parts a domain calls), Tix's `ir.ts`, `passes.ts`, `contract.ts` and `index.ts`, the standard library's `term/` (`terms.ts`, `rewrite.ts`, `verify.ts`, `types.ts`) and `num/error-bound.ts`, Typed's `rules/verify.ts` header and `backend/variants.ts`, the strategy IR's `fork`/`chooseBest` nodes, `tests/framework/public-api.test.mjs`, and the workbench's entry points (`workbench.ts` imports, `projects.ts` `kindOf`, `site-src/views.js` view list, `engine-worker.js`).

Then five probes, all against the existing `dist/` (no build), outputs beside them in `scripts/`. The baselines oracle printed `no differences` at the start (`00-baselines-at-start.out.txt`), so `dist/` matches the recorded baselines.

### Prompt Context
**User prompt (verbatim):** the brief at `various/01-guide-writer-brief.md` (the coordinator's; the user's words it quotes for the deliverable: "Create a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet points and pseudocode and diagrams and api references and file references. It should be very clear and technical.")
**Assistant interpretation:** design a relational query language (Q1) on the framework, with an implementation plan in lanes, findings against the framework, the interface Q1 needs from IRWB-122's `choose`/`bind`, and acceptance; measure what the design depends on.
**Inferred user intent:** test the framework's claim to be domain-independent with a domain of a different shape, and get a plan a coordinator can brief lanes from.

### What I did
- `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` → `no differences` (51 s).
- `scripts/01-barrel-needs.mjs`: parses `src/framework/index.ts` and lists, for about 80 names a query domain needs, whether the barrel exports them; also which declaration the barrel's `Relation` is, and the directory lists of the barrel-exactness test.
- `scripts/02-relations.mjs`: what `transformation()` accepts as a relation; `composeRelation` on list/bag observations; a chain step with a relation kind the framework does not know.
- `scripts/03-toy-logical-ir.mjs`: a logical and a physical plan IR (about 100 lines, barrel only), a selection-pushdown rewrite whose obligation is a bag-comparing `differentialCheck`, a cross-IR lowering, a chain and its certificate; and a pushdown to the wrong join side.
- `scripts/04-rule-verification.mjs`: five relational identities through `stdlib/term` `verifyRule`, with exhaustive enumeration of small bags, with and without NULL; and a differential whose case list is a whole bounded domain.
- `scripts/05-cpu-join-timing.mjs`: nested-loop against hash join in plain JavaScript, interleaved timings at eight sizes, and five repetitions of one comparison.

### What worked
- Probe 03: the toy IRs, the rewrite, the lowering and the chain work through the barrel alone. `seq(pushdown, lower)` is accepted; the certificate's relation is `{"kind":"exact","observe":"query.bag","anchor":"input"}`, evidence `holds/sampled` with 200 cases per step, and the composed correspondence maps the four logical nodes to the four physical ones. The wrong-side pushdown is rejected: 56/200 cases disagree, witness a two-row R and four-row S database. 17 ms in all.
- Probe 04: with values {0,1} and bags of at most 2 rows, each rule is checked exhaustively in 6–44 ms (225 to 3,600 cases). With NULL and at most 3 rows per bag: 220 bags per relation variable, up to 193,600 cases in 1.7 s. The pushdown without its side condition is refuted (`p: c=0`, `L: [[0,0]]`, `R: [[0,0]]`). `σ_q(L) ⊎ σ_¬q(L) = L` is sound in two-valued logic and refuted as soon as NULL is in the domain (`L: [[0,0],[null,0]]`).

### What didn't work
- My first probe 03 failed with `Error: IR data cannot contain undefined` from `dist/framework/core/data.js:163`, through `validateGraph` and `createIRArtifact` inside `prepareCross`'s `materialize`. Cause: my adapter's `inputsOf` only knew the logical operator names, so the physical `seqscan` node produced relations with `to: undefined`. Fixed in the probe (read the input fields, not the operator name). The message names neither the entity nor the relation; recorded as a minor finding.
- `correspondencePairs` returns a `Set`, not an array; the first print said `undefined`. Fixed.

### What I learned
- Bag equality needs no new relation kind: it is `exact` on an observation that is a canonical bag. `transformation()` refuses any kind but `exact` and `within` (`transformation.ts:207-209`, probe 02), so this is also the only way today.
- `composeRelation` treats an unknown kind after `exact` as `exact`, and `step()` passes an unknown kind through unchecked: a chain with a step relation `{kind: 'bag'}` certifies `{kind: 'bag'}` or `exact` depending on order (probe 02 section 2–3).
- `exact('query.list') ; exact('query.bag')` is undefined: the framework has no way to say that list equality implies bag equality.
- A cross-IR transformation declared `'exact'` observes its output IR's id; a rewrite on `query.logical` followed by a lowering to `query.physical` therefore composes to `undefined` unless both declare the observation.
- The barrel lacks `within`, `composeRelation`, `either`, `Application`, `Term`, `StepTerm`, `StepOptions`, `NativeResult` and `DerivationCoverage`; its `Relation` is the string spelling, not the record (probe 01). The barrel-exactness test lists the domain directories by name (`public-api.test.mjs:10`, `:81-94`).
- A differential's tally is `sampled` even when its case list is a complete bounded domain, and its refutations are `fails/sampled` even under an exact comparison (probes 03, 04).
- Probe 05: at the sizes a differential uses (tens of rows), one join takes microseconds and the q90/q10 spread is 2–3×; the nlj/hash median ratio at 16×16 was 1.86 in one run and 0.59–0.97 in five others. From 64×64 the operators separate (ratio 6–28), and the textbook cost formula ranks them the same way while overstating the ratio 2–10×.

### What was tricky to build
- Probe 04's case sets are multisets: enumerating non-decreasing row indices gives each bag once (15 bags of ≤2 rows over 4 rows; 55 over 9; 220 of ≤3 over 9).
- The verifier's rule-level entry needs template right-hand sides, so predicates are variables (`select(p, L)`) and their side condition is a guard that reads the bound values' columns.

### What warrants a second pair of eyes
- The claim in the guide that the exhaustive small-bag check lifts to every bag for rules built from operators linear in each relation argument (selection, bag projection, product, union all) rests on the standard argument about bags as free commutative monoids, not on a proof written here; the guide marks it as a premise.

### What should be done in the future
- N/A for this step; the guide's findings carry the follow-ups.

### Code review instructions
- Rerun each probe from the repository root: `node ttmp/2026/12/01/IRWB-123--*/scripts/0N-*.mjs`. Probes 01–04 are deterministic; 05's numbers vary by machine load (it printed load average 1.3 on 8 cores here).

### Technical details
- Probe 05 table (ms, medians of 31 interleaved runs): 4×4 0.0020 vs 0.0023; 16×16 0.0125 vs 0.0067; 64×64 0.0377 vs 0.0063; 1000×1000 1.34 vs 0.079; 3000×3000 11.3 vs 0.41.

## Step 2: the guide written, reread, revised

I wrote the guide in four parts (orientation; language, IRs, semantics and relation; rewrites, cost, checking, backend, workbench; plan, findings, acceptance, decisions), then reread it as its only reader would and wrote review notes before revising. The guide is about 20957 words with four Mermaid diagrams (three flowcharts, one sequence diagram). Before writing the plan I extended probe 03 to verify the path the plan relies on when `bind` is absent: two chain runs and `composeCertificate` compose (relation `exact`, both steps, origin r0, four correspondence pairs).

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** write the guide's body and make it consistent.
**Inferred user intent:** a guide a coordinator can brief lanes from and an intern can learn the system from.

### What I did
- Wrote `design-doc/01-q1-intern-guide-a-relational-query-language.md` (sections 1–10).
- Review notes, comprehension gaps first:
  - G1: section 2.3 used "observation" before section 3.4 defined it. Added a one-clause definition at first use.
  - G2: section 2.3 named rewrite steps (`split-conjunction`, `push-selection`) that section 3.5 does not have as passes (`query.normalize`, `query.push-selections`). Renamed in 2.3, with the rule numbers.
  - G3: section 2.3's certify paragraph mentioned a join-order step the trace never showed. Added it (two tables: `unchanged`).
  - G4: section 2.3 said "the reorderings are proved"; the example reorders nothing. Reworded.
  - G5: section 2.3's hash-join estimate did not use section 3.6's cost table. Recomputed: nested loop ≈ 16, hash ≈ 14.
  - G6: section 3.3's `observeAll` signature differed from section 3.7's call, and 3.7's `inconclusive` read a field the `Outcome` type did not have. Made both agree; `Outcome` carries the float-aggregate pairing data.
  - G7: the rewrite rules R1–R10 and the interface requirements R1–R10 shared names. Renamed the requirements I1–I10.
  - G8: section 3.6's lowering took a `PhysicalChoice` parameter, which cannot be computed when the term is built (the same problem as the join order, finding 11). The parameter now names a deterministic planner that the lowering runs on its own input.
  - G9: the sequence diagram sent the lowering through `resultKept` and the normal form, which compares logical plans only; the lowering's obligation is the differential alone.
- Technical corrections:
  - T1: "the first alternative always wins under the estimated cost" was too strong (a pushed selection can raise an estimate). Weakened, and acceptance item 7 says what is guaranteed with and without `choose`.
  - T2: R6's side condition "not under a limit" was vacuous (a `limit` above the sort is not in the pattern); removed.
  - T3: "rules such as R9 depend on keys" was wrong; no first-version rule does. Reworded.
  - T4: `LIMIT` without `ORDER BY` is as nondeterministic as ties; section 3.1 now makes it a binder error, and the validator requires a `limit`'s input to be a `sort`.
  - T5: one Mermaid edge used `-.-|text|`; changed to the common `-.->|text|`. The sequence diagram's messages had semicolons, which Mermaid can read as statement ends; replaced.
- `docmgr doc relate` on the guide (9 files) and this diary (4 probes); `docmgr changelog update`.

### Why
- The guide's headline (bag equality is `exact` on a bag observation) came from probes 02 and 03, not from the design document, which only shows `exact` and `within` on Typed's and Tix's observations.
- Join ordering and operator choice are designed as decisions and planners, not as `choose`, because `choose` over n! alternatives forgoes the sharing a dynamic program gets; `choose` is kept for the top-level choice among a few strategies.

### What worked
- Every load-bearing claim in sections 3.4–3.7 has a probe line or a file:line beside it.

### What didn't work
- `docmgr doctor --ticket IRWB-123` reports one error: `various/01-guide-writer-brief.md` has no frontmatter. That file is the coordinator's brief; I left it as it is.
- No Mermaid renderer is installed (`mmdc` not found), so the diagrams were checked by reading, not by rendering.

### What I learned
- IRWB-122's draft guide (read only, 4,471 words when I looked) already places the cost comparison's record beside the meaning evidence and keeps the first alternative unless a comparison says another is faster: compatible with I2, I6 and I7 here.

### What was tricky to build
- Choosing one observation (`query.result`, a bag or a list per query) instead of two avoids the framework's missing observation refinement without hiding it; the finding stays.

### What warrants a second pair of eyes
- The normal-form validator is the strongest evidence Q1 produces; section 8's first risk (a skeleton bug proves a wrong rewrite) and its mitigation should be in Q-B's and Q-D's briefs.
- The small-model argument for linear rules (section 9).

### What should be done in the future
- Reconcile section 3.6's I1–I10 with IRWB-122's guide once both are final.

### Code review instructions
- Read sections 1, 2.3, 3.4, 3.6 and 5 first; rerun the probes from the repository root.

### Technical details
- Word count by `wc -w`, including frontmatter and code blocks.
