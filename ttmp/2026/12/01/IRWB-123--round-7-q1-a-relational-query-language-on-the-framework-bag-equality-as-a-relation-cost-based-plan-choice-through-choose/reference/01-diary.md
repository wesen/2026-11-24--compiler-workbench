---
Title: Diary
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
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:24:58.767676469-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: the ticket; the guide writer launched

Round 7's second client (the decision and the user's prompt are in IRWB-122's diary, step 1). This ticket designs and builds a small relational query language on the framework. It is the test of whether the consolidated core is domain-independent: what the language has to reinvent locally is a finding against the framework.

### Prompt Context
> "ok, buid both. Create docmgr ticket and design documents if necessary, then impement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)" (context: IRWB-122 diary step 1)

### What I did
- Created IRWB-123 and this diary.
- Launched an Opus guide writer in parallel with T7's. T7's guide owns `choose`/`bind` and measured evidence; this guide states its requirements of them and designs the query domain: its syntax and IR, the reference semantics, the bag relation, the rewrites, lowering, and checking.

## Step 2: the guide (Opus, about 20,960 words, six probes, 18 findings); decisions D1–D10; wave 0 briefed

The guide writer finished in 28 minutes (its diary: `reference/02-guide-writer-diary.md`). Its central result: **bag equality is not a new relation kind.** It is the framework's existing `exact` on a canonical observation of the result (`query.result`: a bag, or a list under `ORDER BY`). Arrival-order float sums use `within`, with the binary64 running bound from `stdlib/num` `sumBound`.

### What the probes found (scripts `00`–`05` with outputs)
- **00:** the oracle printed `no differences` at the start.
- **01:** nine names a third domain needs are missing from the barrel (`within`, `composeRelation`, `either`, `Application`, `Term`, `StepTerm`, `StepOptions`, `NativeResult`, `DerivationCoverage`). The barrel's `Relation` is the string spelling, not the record.
- **02:**
  - `transformation()` refuses unknown relation kinds.
  - `composeRelation` treats an unknown kind as `exact`, and `step()` does not validate relations, so a chain can certify a relation nobody checked.
  - Two different observations compose to `undefined`.
- **03:** a logical and a physical plan IR in about 100 lines, through the barrel only. A pushdown and a lowering under a bag-comparing `differentialCheck` give a certificate `exact('query.bag')`, `holds/sampled`. A wrong pushdown is rejected (56/200 cases), but reported `fails/sampled`, although the design says a counterexample proves failure.
- **04:** relational identities run through the stdlib verifier: 193,600 cases in 1.7 s. `σ_q(L) ⊎ σ_¬q(L) = L` holds without NULL and fails at the first NULL.
- **05:** CPU timing at test sizes is noise (q90/q10 2–3×), so Q1's `choose` should use counted work, not wall time.

### Blocking findings
- **F6:** `public-api.test.mjs` hard-codes the domain directories, so Q0 adds `src/query` and `tests/query`.
- **F8:** there is no fixpoint rewrite driver, so Q-FW adds `rewriteInnermost` to `stdlib/term`.
- **F10:** the chain has no `choose`, so Q-F's `choose` part waits for IRWB-122.
- **F5:** the missing barrel names; Q-FW and each lane add what it imports.

### Decisions (all the guide's recommendations, one with a choice)
| # | Decision |
|---|---|
| D1 | a SQL subset; the algebra as the printed form |
| D2 | NULL with three-valued logic; no outer joins, no subqueries |
| D3 | `hashagg` sums in arrival order under `within`; `sortagg` sums exactly under `exact` |
| D4 | `ORDER BY` made total by tie-break keys; `LIMIT` requires `ORDER BY`; refinement deferred |
| D5 | interpreted backend; JavaScript is the second version |
| D6 | **Q-W included** (a generic plan view in the workbench), wave 3, plus the CLI in Q-F. The user asked to build the language, and one view of plans makes it usable, not only testable. |
| D7 | plan by estimated cost; `choose` by counted work; wall clock only optionally, through IRWB-122 |
| D8 | `rewriteInnermost` in the standard library; `repeat` stays for pipelines |
| D9 | the two relation-validation lines in `strategy/chain.ts` go to IRWB-122's chain lane |
| D10 | opt-in strength options on the differential spec, in Q-FW |

### Waves (guide §4)
| Wave | Lanes |
|---|---|
| 0 | Q0, the shared types, the logical IR, the test lists: IRWB-124, Codex Terra low |
| 1 | Q-FW (Sol), Q-A front end (Sol), Q-B semantics and checks (Opus) |
| 2 | Q-D rules and passes (Opus), Q-E1 physical IR, executor and lowering (Astra) |
| 3 | Q-E2 cost and planners (Opus), Q-F pipeline and `choose` (Sol; after IRWB-122's chain lanes), Q-W plan view (Astra) |
| 4 | acceptance and census |

Wave 0 starts now: none of D1–D10 blocks it, and IRWB-122's guide is still being written.

## Step 3: the `choose` interface reconciled with IRWB-122

IRWB-122's guide arrived (its diary, step 2, has the full reconciliation). Of Q1's requirements I1–I10, T7's §6.9 meets I2, I4, I6, I7, I8 and I10 as written. I3 (each refused alternative's evidence in the record), I1 (`runSync` with an exact cost), I9 (`bind` records its value) and D9 (relation validation in `step()`) go to lane 7B. On I5 T7's design stands: a choice's certificate carries the chosen alternative's relation, with each alternative's relation in the record. Q1's alternatives are bag-equal plans under one observation, so nothing in Q1 changes. Q-F builds against `choose`, `exactCost`, `bind` and `ChoiceRecord` as named in IRWB-122 §6.11. Q1's wave 1 runs in the same round wave as T7's wave 1 (table in IRWB-122 step 2).

## Step 4: Q0 merged; the query suite added to scoring and validation; round 7 wave 1 briefed and launched

Q0 (IRWB-124, Codex Terra low) finished in one run. It wrote `src/query/model.ts` (the types of guide §3.2, verbatim), `src/query/ir.ts` (the logical IR's validator and adapter, 224 lines), `tests/query/ir.test.mjs` and the corpus README, and added the query directories to `public-api.test.mjs`. Score against `q1w0-base` (`IRWB-039/various/kit/q1w0-score.log`): build, `tsc`, every suite, baselines no differences, nothing removed. Cherry-picked onto `research/r5`; the 7 query and public-API tests pass on the merged build. It touches no Typed or Tix code, so I did not run the GPU suites for this merge.

### What Q0 left open (its report)
- **No `PhysicalModule` yet:** it belongs to Q-E1, with `PhysicalNode`.
- **The validator does not check every typing and nullability rule** of §3.2. Q-A's binder produces typed plans, and Q-B's evaluator is the semantics; the gap is noted for the census.
- **An integral FLOAT literal (`3.0`) is the number `3`**, so `lit` cannot carry its type. I added a note to Q-A's item brief (`IRWB-039/various/prompts/r7-qa/IRWB-129.md`): type literals from their spelling in the binder, and report the case if the IR must carry a literal's type; do not change `model.ts`.
- Q0 ran the broad suites before its last small commit (a literal-typing refinement), so its own acceptance was not complete on the final commit. The score was run on that commit, so the merge is covered.

### What I did
- `tests/query` added to the suite lists of the scorer (`IRWB-039/scripts/04-score-cell.sh`) and of the merge validation (`IRWB-093/scripts/02-validate-merged.sh`); neither ran it before.
- Wave 1's briefs: generator `IRWB-039/scripts/48-write-briefs-r7w1.py` (T7 lanes get the T7 guide in their diary paragraph, Q1 lanes the Q1 guide), launcher `49-launch-r7w1.sh`, base `r7w1-base`. Six cells: 7A IRWB-125 (Sol), 7M IRWB-126 (Terra low), 7C-1 IRWB-127 (DeepSeek xhigh), Q-FW IRWB-128 (Sol), Q-A IRWB-129 (Sol), Q-B IRWB-130 (Opus, an Agent in a worktree I create at the tag).

## Step 5: wave 1 merged and validated; the literal type; wave 2

Recorded in IRWB-122's diary, step 3: the two tickets' wave 1 merged together. For Q1: Q-A's parser, binder, printer and 30-query corpus; Q-B's semantics and checks; Q-FW's framework and library additions; `exactSum` moved to the stdlib; integral FLOAT literals typed in the IR. Query tests: 52, all passing. Wave 2 for Q1: Q-D (IRWB-132, Opus) and Q-E1 (IRWB-133, Astra).

## Step 6: wave 2 merged (Q-D, Q-E1, with T7's `choose`); wave 3a Q-E2; Q-F and Q-W move to wave 4

Details in IRWB-122's diary, step 4. For Q1: the rules and passes (Q-D, with R4's soundness fix and side conditions under strict errors) and the physical IR, executor and lowering (Q-E1) merged; 87 query tests pass. Q-E2 (IRWB-135, Opus) runs in wave 3a. Q-F and Q-W move to wave 4, because Q-F needs Q-E2's `cost` planner.

## Step 7: Q-E2 merged (statistics, cost table, DPccp join order as a decision, the `cost` planner); only one corpus query reorders

Q-E2 (IRWB-135, Opus) built the cost side of Q1: a cardinality analysis, a cost table that matches the executor's counted work, a join planner (DPccp up to 10 tables, greedy above), join order as a framework `decision`, and a `cost` lowering planner. The score at c9b99dc was clean: build, `tsc`, formatting, no removed assertions, no oracle files touched, baselines no differences, suites typed 274, framework 331, workbench 35, tensor 117, stdlib 98, labs 73, query 98. I cherry-picked its five commits onto 10be2eb (the 7B-P port) with no conflict (1c96508..f4c6227). After the build, the query suite, `c7-choose`, `public-api` and `c0-laws` passed 143/143; declarations 393, barrel 195 (`bind` and `Decider` added).

The main result for Q-F is a gap: of the 30 corpus queries, only `department_load` is reordered. The corpus's schemas have few joined tables, and four of uni's five tables have no statistics, so the estimator treats them as one row each; with so little to separate the trees, the planner keeps the current one (its margin keeps the current tree unless another is cheaper).

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** merge each Q1 lane once scored, and carry its findings into the census and the next briefs.
**Inferred user intent:** the cost-based plan choice is real, measured and checked, not a planner that never changes a plan.

### What Q-E2 built (`IRWB-135/reference/02-report.md`)
| File | What |
|---|---|
| `src/query/cost.ts` (new, 350 lines) | System R selectivities with independence; `estimateQuery` for logical and physical plans; `cardinality` as a `defineAnalysis` on `query.logical`; the cost table `joinCost`, `sortCost`, `planCost` |
| `src/query/planner.ts` (new, 345) | `csgCmpPairs` (DPccp's enumeration), `joinGraph`, `planBlock`, `joinPlanner` (a chain `Decider`), `physicalChoice` |
| `src/query/reorder.ts` (new, 366) | `blocksOf`, `rebuild`, `joinOrder = decision(...)` with `conforms` returning `proved` evidence, `joinStep()` built with 7B's `bind` |
| `src/query/lower.ts` | the `cost` planner, now the default |

Three properties make it trustworthy:
- **The cost table is exact.** With every node's true row count, `planCost` equals `execute(...).work` on every corpus query, 25 generated databases and four planners. The estimates differ only through row counts: median estimate/work 1.00, range 0.75–3.08 (`IRWB-135/scripts/04-cost-vs-work.out.txt`).
- **The DP is optimal in its space.** On 44 generated blocks of 2–5 tables, the planner's tree costs the minimum over all 885 bushy trees.
- **Every reordering is proved.** `joinOrder` refuses a block whose conjuncts contain arithmetic (strict errors, Q-D's side condition) or whose row order reaches the observation. Every accepted reordering is then decided `holds/proved` by Q-B's normal form, and the differential agrees 100/100.

Total counted work of the 30 queries: `cost` 199,659, `rule` 425,279, `naive` 15,499,716. `cost` does more work than `rule` on one query (`revenue`, 6,397 against 6,362), because its estimates there are off by 2%.

### Findings for the census
1. A `Decider` cannot read the run's analysis manager, so `joinPlanner` computes `estimateModule` itself unless the caller passes a manager. Proposal: the chain gives a decider its input's analyses (`needs`) the way it gives a transformation. T7's autotuner has the same need.
2. `decision()` reports a `CheckResult` from `conforms` as `sampled`. Tix's schedule decisions are affected too, so changing it is visible in the baselines and is coordinator work.
3. `orderReaches` restates the normal form's "row order reaches the observation" condition; export it from `normal-form.ts` once.
4. `csgCmpPairs` is a stdlib candidate (graph enumeration, Moerkotte and Neumann).
5. Import cycles planner ↔ lower and planner ↔ reorder.

### What should be done next
- Q-F's brief (wave 4) must enrich the corpus: statistics for uni's tables, and a star or snowflake schema with five or more joined tables, so that at least five queries reorder. Otherwise the `choose` among planners in Q-F has nothing to choose.
- Q-W (the plan view) follows Q-F in the same wave.

### CPU validation of the merged head (`various/05-validate-r7w3a-qe2.txt`)
At f4c6227: build and `tsc` ok; suites typed 274, framework 339, workbench 35, tensor 117, stdlib 98, labs 73, query 98, with no failures; baselines no differences; site ok; declarations 393, barrel 195. The informational timing line printed 5.409 ms (against 0.693 at 10be2eb), while the load average was about 5. Two re-runs of the baselines check gave 0.653 and 0.724 ms, so this was noise; Q-E2 touches nothing in Tix. The GPU tests were not re-run: Q-E2 changed no GPU path, and 7T will run them in wave 3b.

## Step 8: Q-F merged (pipeline, `choose` among strategies, CLI, star schema); five corpus counts updated; Q-W briefed

I briefed Q-F (IRWB-138, Sol medium; generator `IRWB-039/scripts/56-write-briefs-r7w4a.py`, launcher `57-`, base `r7w4a-base`) to run beside wave 3b, since it touches only `src/query`. It first had to fix the corpus gap from step 7. It did:
- 11 selected plans now change the binder's join tree: all ten new star queries and `uni.department_load`;
- all 40 plans meet the binder's estimate bound;
- all 40,000 held-out comparisons agree.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** finish Q1's pipeline with `choose`, then the plan view.
**Inferred user intent:** cost-based plan choice that is visible and actually changes plans.

### What Q-F built (`IRWB-138/reference/02-report.md`)
- **The pipeline.** `src/query/index.ts`: `compileQuery`, `optimizeQuery`, `runQuery`, `explain`.
  - The optimizer is one term: the rewrites as attempted steps, then `choose('query.strategy', proposer, cost)` over `optimizer` (`joinStep` then the `cost` lowering), `syntactic` (the binder's join order) and `naive`.
  - The cost is the estimate by default, or counted work on a seeded database at the catalog's statistics.
- **The CLI.** `tools/query.mjs`.
- **The corpus.**
  - `corpus/query/star/main.sql`: a snowflake with a sales fact and six dimensions, and ten fact-first queries;
  - four `STATS` lines in `uni`.
- **Integration defects found and fixed:**
  - `print.ts` could not print physical plans;
  - `generate.ts` could not generate a database at catalog size;
  - an overflow error aborted work counting; `execute.ts` now reports the work charged so far;
  - `cost.ts` estimated `NOT` over an UNKNOWN operand as TRUE. `uni.threshold`'s estimate went from 111,600 to 24,000 and restored the bound against the binder's plan.
- **Under counted work the choice differs from the estimate.** On star (at 10% of the catalog's size), work chose `syntactic` for the module, 62,011 against 69,079. For several star queries the estimate was off by up to 50% (`coast_formats`: estimate 5,057, work 7,583). This is the case guide 3.6 expected `choose` to expose. The choice is made per module, not per query.
- **Run time.** The query suite went from 12.2 s to 27.3 s in the lane's measurement; it was 12.1 s in my run after the merge.

### Five exact counts, updated by me (f1881f4)
Q-F reported four existing query assertions failing and left them red. My brief had said to report such a failure, not to leave it failing. The assertions are exact counts over the corpus that grow when a schema is added. After the merge a fifth surfaced, hidden behind the first failing assertion of the same test. I set each count to its new exact value, with the old value in a comment:
- passes outcomes 9/3 → 12/4;
- R1–R3/R8 applications proved 40 → 63;
- ordered queries 18 → 28;
- normal-form decisions checked by the differential 89 → 119;
- `joinStep` accepted/proved 4/40 → 6/60.

The query suite then passed 113/113.

### Validation
The GPU validation of the combined head (with 7C-2 and 7T) passed; see IRWB-122 step 6.

### Q-W
Generator `58-write-briefs-r7w4b.py`, launcher `59-`, base `r7w4b-base`. Lane Q-W (IRWB-139, Astra medium):
- `V.plan`, a generic view of any IR artifact through its adapter, with a certificate panel and correspondence highlighting;
- the `query` project kind;
- the four schemas as built-in projects.

A test must show a Tix artifact rendered by the same data function. I check the view in a browser after the merge.

## Step 9: Q-W merged (the generic plan view and the `query` project kind); checked in a browser

Q-W (IRWB-139, Astra medium; base `r7w4b-base`) scored clean at 9f00efc:
- build, `tsc` and formatting ok; no removed assertions; baselines no differences;
- suites typed 274, framework 339, workbench 41 (six new), tensor 121, stdlib 98, labs 73, query 113.

I cherry-picked it with no conflict (465e44e..0851bcd). The one changed existing assertion is the site's project count, 50 → 54, for the four query schemas.

### Prompt context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** decision D6 (b): Q1 visible in the workbench, through a view that is not specific to Q1.
**Inferred user intent:** see a query's plans, its certificate and the choice that was made, in the tool, not only in a CLI.

### What Q-W built
- `src/workbench/plan.ts` (104 lines) holds the view's data functions and contains no reference to `src/query`. A test renders a Tix schedule artifact through the same function. It builds:
  - a tree from the adapter's ordered `dependency` relations, labelled by `describe`;
  - the certificate's steps, relation and `ChoiceRecord`s;
  - the correspondence lookup between revisions.
- `site-src/views.js` renders the Plan tab.
- `projects.ts` and `workbench.ts`: `.sql` files have the kind `query` and compile on the main thread through Q-F's `compileQuery` and `optimizeQuery`.
- `tools/build-site.mjs` ships `corpus/query/{graph,shop,star,uni}` as built-in projects, each with a new `project.json`.
- `app.js` grew from 3,677,946 to 3,867,823 bytes (+5.2%).

### Browser check (`various/q-w-browser/qw-star-{1,2,3}.png`)
I rebuilt the site at 0851bcd and opened `http://127.0.0.1:8765/#project-query-star`. The server on that port was a five-day-old `node tools/serve-site.mjs` from this checkout. It serves `dist/site`, which I had just rebuilt, so I used it and left it running. With the Plan pane expanded and `coast_formats` selected:
- **The logical revision** joins `sales` with `shops`, then `regions`.
- **The physical revision** (`query.lower`) joins `shops` with the filtered `regions` first (`nljoin`, 10 rows estimated), then `sales` (`hashjoin`): the reordering is visible.
- **The certificate** shows the relation `exact` on `query.result` at the origin, and six passes: four rewrites, `query.join-order` (`proved`) and `query.lower` (`sampled`); the header reads `holds · sampled`.
- **The `query.strategy` choice:** `optimizer` 664,846, `syntactic` 1,421,581, `naive` 216,742,696 (estimated work for the module); winner `optimizer`, `incumbent-not-beaten`.
- **The sample result:** one row, `a | 3`, as the lane's report said.
- **The highlight:** selecting the logical join `n5` highlights the physical `hashjoin` `n5`.

### Rough edges, for the census
1. Estimates print unrounded (`1041.6666666666665`, `1421581.4166666667`).
2. The comparison claims print as `faster:<hash>:<hash>` with `fails / proved / exact`. They should name the alternatives ("`syntactic` faster than `optimizer`: fails").
3. Q-F's singleton proposer `query.lower-ordered` (one alternative, no cost) is listed as a choice. It exists only because `lowerStep` takes the module when the term is built (Q-F's report, "Framework fit"); with census item F1 it would be a plain `bind`.
4. In the default layout the certificate columns are clipped; the expanded pane is fine.

### What should be done next
Wave 5: the census (`IRWB-122/various/07-census-draft.md`, plus the four items above), cleanup, and the vault report.

## Step 10: Q1 closed; wave 5 cleanup merged

Details are in IRWB-122's diary, step 9. For Q1, C2 (IRWB-141):
- left one `exprType` in `ir.ts` (the three copies agreed on all 493 corpus expressions, now a recorded test);
- left one "row order reaches the observation" function in `normal-form.ts`;
- removed every import cycle (zero across 22 modules), through a new `planning.ts`;
- moved DPccp's enumeration to `stdlib/graph/dpccp.ts` and the case campaign to `stdlib/term/verify.ts`, with `rules-evidence.json`'s fingerprints unchanged;
- fixed the plan view's rounding, its comparison names and its table layout.

C1 (IRWB-140):
- `joinPlanner` reads `cardinality` through `Decider.needs`;
- the singleton proposer is gone: the lowering is a decided step whose relation follows the planner's choice.

Q1 at the end of round 7: 6,169 lines in `src/query`, 118 query tests, four schemas and 40 queries, 11 of them reordered by the cost-based planner. `optimizeQuery` runs one chain term with `choose` among three strategies, under estimated cost or counted work. The plan view is in the workbench.

## Step 11: after round 7: branches pushed, PR #2, README; Q-G finishes the query work

The user merged PR #1 and then asked: "pushthe losing worktrees too, they are still useful reference code. commit and PR the research branc. also update the README, and finish the query work."

### Prompt context
**User prompt (verbatim):** the line above.
**Assistant interpretation:**
- push every lane branch, including the losing cells;
- open a PR from `research/r5` to `main`;
- update the README;
- close Q1's open items (C1's "Later" list and census D6).
**Inferred user intent:** everything is on GitHub and reviewable, and Q1 is complete as a client of the framework.

### Branches, PR, README
- **Branches.**
  - 88 local lane branches were not on the remote. Two cells had uncommitted work: `p3-c2-g-h/irwb-112-a` (8 code files) and `d2-tl/irwb-037-c` (a test log). I committed each on its own branch, labelled as the cell's state when it stopped.
  - A private-string scan over the 319 commits not reachable from any remote ref printed 0.
  - I pushed all lane branches without force: 88 new, 1 updated, none rejected.
  - My first scan command failed because zsh does not word-split an unquoted variable, so git got one argument containing every branch name. The second ran in bash with `mapfile`.
- **Main merged back.** `origin/main` (PR #1's merge and the README) merged into `research/r5` with no conflict (70dcb78).
- **README** (b40899b, amended after Q-G):
  - three languages;
  - `choose`, `eachPart` and measured costs;
  - the layout after round 7;
  - "Reading the code", pointing to the two API walkthroughs;
  - branches, including the lane branches as reference code.
- **PR #2** (`research/r5` → `main`): https://github.com/wesen/2026-11-24--compiler-workbench/pull/2.
- **Vault report 23** committed and pushed (go-go-parc 42a3830).

### Q-G (IRWB-142, Opus; generator `IRWB-039/scripts/62-write-briefs-r7w6.py`, base `r7w6-base` = c4ec56e)
Score at 0d65ab7:
- build and `tsc` ok; no removed assertion lines; baselines no differences;
- suites typed 274, framework 355, workbench 44, tensor 123, stdlib 100, labs 73, query 129, with no failures.

Cherry-picked with no conflict.

**Two framework additions, both opt-in:**
- **`claims({ before, params })`** on a transformation: the relation one application claims. It must `refine` the declared relation, otherwise the run faults.
- **`eachPart(parts, term)`:** runs a term on each independent part of an artifact. The result's relation is `productRelation` of the parts' relations, its evidence is their conjunction, and its correspondence is their union. It is the term-level counterpart of `byParts` for checks.

Declarations 397 → 405, barrel 204 → 206.

**The four items:**
1. **The lowering is a plain `bind`.** `query.lower` (version 2) takes the `PhysicalChoice` as its parameter and declares `within`; `claims` gives `exact` unless the choice has a FLOAT hash aggregate. The planners are deciders, so every lowering is `bind(planner, lower)`, and C1's dependent form is no longer needed in Q1. Under `choice: 'module'`, all 8 module certificates (4 schemas × estimate and work) are identical to the base.
2. **A strategy per query.** `eachPart(queryParts, choose('query.strategy', …))`. Per-query choice is never worse per query than the module-level choice (tested on all four schemas, under both exact costs).
   - star under work: 59,392 against the module's 62,011; five queries pick `optimizer` and five `syntactic`.
   - uni under work: 46,094 against 47,469; `department_load` picks `naive`.
3. **Provenance for the work cost:** generator, seed, row counts per table, and scale.
4. **A measured-time cost** (`optimizeQueryAsync`, `--cost time`).
   - On star, time picks `syntactic` for exactly the five queries that work picks, each decided `holds`; the estimate disagrees with both on those five.
   - The module-level time comparison stayed `unknown` at all three looks, because its queries go both ways.
   - Five repeated runs gave the same choice for every query.

**What I learned:** choosing per part is the point at which measurement starts to decide. A sum over queries that go in opposite directions does not separate, while each query does.

### Validation
Recorded in `various/06-validate-r7w6.txt` (below).
`IRWB-093/scripts/02-validate-merged.sh --gpu` at 391fd15:
- build and `tsc` ok;
- typed 274, framework 355, workbench 44, tensor 123, stdlib 100, labs 73, query 129, with no failures;
- baselines: no differences;
- site ok; declarations 405, barrel 206;
- GPU: autotune 2, cuda 11, fma 3, fusion 5, gate-choice 1, run-checked 1, schedule 3, split-k 4, terms 3 (33 of 33).

The inline-timing line (attention 0.562 → 0.851 ms per application) is a single wall-clock sample. It is not a gate, and earlier runs showed this measurement varies by that much.

### Documents updated for Q-G
- `IRWB-122/reference/02-compiler-api-showcase.md`, sections 4 and 5: the new `lower` with `claims`, `lowerStep = bind(planner, lower)`, `queryParts` and `eachPart`, `optimizer(cost, choice)` and `optimizeQueryAsync`; the diagram; the table rows.
- `IRWB-122/reference/03-tix-api-walkthrough.md`: the grammar's `claims?` and `eachPart`.
- README: the Q1 bullet and the layout row.

### Still open after Q-G
- `eachPart` in fused mode and with a store.
- The premise that the product of the parts' observations is the module's observation is declared, not checked.
- `claims` for Tix's CUDA lowering.
