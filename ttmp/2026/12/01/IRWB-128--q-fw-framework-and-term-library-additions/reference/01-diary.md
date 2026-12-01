---
Title: Diary
Ticket: IRWB-128
Status: active
Topics:
    - framework
    - compiler
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:53.124479236-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide and measure the starting worktree

I reviewed the Q1 guide sections 1–2, 3.4, 3.5, 3.7, 4, 5 and 7, plus the coordinator's decision in diary step 2. I built the unchanged source and ran all five Q1 probes before editing production code.

### Prompt Context

> **Your task: lane Q-FW, framework and library additions for a third domain (Q1 guide section 4.1 "Q-FW" with 3.4, 3.5, 3.7; findings 2, 7, 8; decisions D8, D9, D10)**
> **Round 7, wave 1** runs six lanes at once (T7: 7A, 7M, 7C-1; Q1: Q-FW, Q-A, Q-B); they share only `src/framework/index.ts`, where each lane adds exactly the names it exports or imports, one per line (the public-API test requires every barrel name to be imported somewhere outside the framework, or used by a domain test, so add a name only together with its first importer or its test, and say which). Three domain-independent, opt-in additions; Typed and Tix must be unchanged:
> 1. **Relations** (`src/framework/relation.ts` only): `composeRelation` returns `undefined` for a kind it does not know instead of treating it as `exact` (finding 2). The other half, `step()` refusing a relation `transformation()` would refuse, belongs to IRWB-122's lane 7B, which owns `strategy/chain.ts` this round (D9): do not edit `chain.ts`.
> 2. **Differential strength** (`src/framework/contracts/differential.ts`, the tally): `DifferentialSpec.exhaustive?: { domain: string }` (a differential whose cases cover a declared bounded domain reports `proved` with the domain as premise) and `soundCompare?: true` (a disagreement found by a sound comparison is a proved failure, `fails/proved`, with the witness), both defaulting to today's tally byte for byte (finding 7, D10).
> 3. **`rewriteInnermost`** (`src/stdlib/term/rewrite.ts`, exported from `src/stdlib/index.ts`): a fixpoint innermost rewrite driver over `stdlib/term`'s rules, with a step bound and an `exhausted` result (section 3.5, finding 8, D8).
> Do **not** add barrel names that no domain imports yet (the public-API test refuses them); Q1's lanes add the names they import. Tests: `tests/framework/c7-relations.test.mjs` (unknown kinds not composed; existing kinds unchanged), additions to the differential's tests (both options; absent options give byte-identical tallies), `tests/stdlib/rewrite-innermost.test.mjs` (fixpoint, the bound, `exhausted`).

### What I did

Created the ticket using `docmgr ticket create-ticket` with a literal date template. Checked Node (`v24.18.0`), built with `npm run build` and executed the existing Q1 scripts 01–05 in order. Ran the census test and counted the two query source files and four planned production files.

### Why

The starting probes and counts let the final report distinguish this lane's changes from the wave 0 surface.

### What worked

The census reported 369 declarations and 192 barrel names, and passed 12 tests with `--test-isolation=none`. Query has 322 source lines. Probe 01 found nine prospective barrel additions. Probe 02 reproduced both unknown-kind compositions and the chain override issue. Probe 03 accepted pushdown and lowering with sampled evidence and rejected the mutant on 56 of 200 cases. Probe 04 still reported sampled strength for all 15 bounded cases and found the NULL counterexample. Probe 05's median nested-loop/hash ratios at 16×16 varied from 0.70 to 1.02 across the repeat runs.

### What didn't work

`node --test tests/framework/c0-laws.test.mjs` and the TAP variant reported one file-level pass without showing the census diagnostics. `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` exposed all 12 results and the diagnostics. `npm ci --cache /tmp/irwb-128-npm-cache --fetch-retries=0` returned `getaddrinfo ENOTFOUND registry.npmjs.org`. I requested the same locked install with escalation for the formatter and site build.

### What I learned

The current declaration count is 369. The query shell and public-API test's query directory entries already landed in wave 0.

### What was tricky

The coordinator's probe comments describe the starting tally and chain behavior. The scripts can be executed in place and write their measurements to standard output.

### What warrants a second pair of eyes

Review where proof strength is promoted and check that the witness cap and partial agreement retain their intended roles.

### Code review instructions

Read guide findings 2, 7 and 8 and the adjacent Q-FW design. Reproduce the census with the explicit isolation flag.

## Step 2 — Choose the implementation boundaries

I wrote the design before editing source and committed it as the first ticket checkpoint. It identifies the input assumptions for each addition and defines exhaustion at a pending firing.

### Prompt Context

See step 1 for the lane brief and ownership.

### What I did

Inspected composition, the shared tally, and the term match/build hooks. Planned to reuse the existing rule application in both drivers and keep the new traversal in the term library.

### Why

The tally owns the verdicts for all execution paths. Innermost normalization needs its own scheduling because a bottom-up sweep may fire a parent before a replacement child is normal.

### What worked

The read-through confirmed that all differential paths already use the same tally and the application adapter forwards its evidence fields.

### What didn't work

No design blocker observed.

### What I learned

A rule that grows a tree by one level per firing makes a recursive driver vulnerable to call-stack exhaustion before the guide's default firing limit.

### What was tricky

An exact-budget normal form should report success. Checking the next potential match after the last firing distinguishes it from a stopped rewrite.

### What warrants a second pair of eyes

Review the supported term domain and the independent proof premises.

### Code review instructions

Read `design-doc/01-q-fw-design.md` before the source commits.
