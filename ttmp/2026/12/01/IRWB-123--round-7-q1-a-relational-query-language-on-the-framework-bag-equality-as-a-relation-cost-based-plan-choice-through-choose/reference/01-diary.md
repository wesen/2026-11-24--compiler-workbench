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
