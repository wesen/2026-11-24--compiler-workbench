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

## Step 3 — Fix composition and pin the old tally bytes

I added the relation guard to both operands and captured serialized evidence from the starting build for the differential regression tests.

### Prompt Context

See step 1, items 1 and 2.

### What I did

Added the composition test for unknown operands, known operand combinations, anchors, bounds and different observations. Wrote and ran `scripts/01-legacy-tallies.mjs` against the pre-change `dist/`. Added the captured JSON bytes to the existing E5 differential tests.

### Why

A guard only on the later operand would leave the same bug on the earlier one. Literal serialized fixtures detect changes in key order, omitted fields, reasons and the witness.

### What worked

The script captured all three legacy verdicts, including partial agreement with one inconclusive case. The locked dependency install succeeded after escalation. Prettier 3.6.2 and esbuild 0.25.12 each reported their versions from the worktree.

### What didn't work

The first `node "$ticket/scripts/01-legacy-tallies.mjs"` gave `Error [ERR_MODULE_NOT_FOUND]: Cannot find module` for `ttmp/dist/framework/contracts/index.js`. Adding one parent segment fixed it. The first `git add -- "$ticket"` failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/r7-qfw-sm-irwb-128/index.lock': Read-only file system`. Escalated staging and commit succeeded at `2776d49`.

### What I learned

The unknown-kind guard is independent of the validity of an observation. The serialized sampled evidence already includes the first saved counterexample as the witness.

### What was tricky

The golden bytes came from the original compiled output. The new source was still unbuilt when the fixture script ran.

### What warrants a second pair of eyes

Check the unknown-then-within case. A later origin-anchored bound cannot be used when composition receives an unsupported kind.

### Code review instructions

Read `composeRelation` with `tests/framework/c7-relations.test.mjs`. Compare the three serialized outputs of the numbered script with the E5 test.

## Step 4 — Add opt-in proof strength

I promoted strength in the shared tally and kept the existing verdict and sample diagnostics in place.

### Prompt Context

See step 1, item 2.

### What I did

Added the optional exhaustive domain and sound comparison fields. Exhaustive proof requires that every generated case agrees and the verdict is holds. Sound disagreement records its first witness independently of the cap on the counterexample list.

### Why

Enumeration says what cases were covered. The separate soundness declaration says what a disagreement establishes. Neither premise implies the other.

### What worked

The implementation shares the existing tally across direct, invariant and application checks. The check adapter already forwards strength, premises and witness.

### What didn't work

No implementation blocker observed in this step.

### What I learned

A differential already allows a sampled holds verdict when only some cases agree and the rest are inconclusive. Keeping that verdict avoids conflating incomplete evidence with complete proof.

### What was tricky

With a zero counterexample cap a proved failure still needs a witness, while the serialized result with both options absent must keep its prior property set and order.

### What warrants a second pair of eyes

Review that opt-in delegated comparisons bear the same soundness requirement and that counts still include inconclusive cases.

### Code review instructions

Start at `tally` and read the three new E5 tests for proof strength and legacy bytes.

## Step 5 — Normalize replacement children and stop at a blocked firing

I added the term-library traversal with explicit parent frames. Both rewrite drivers now call one rule application routine for the template/function choice and callback.

### Prompt Context

See step 1, item 3.

### What I did

Added `rewriteInnermost` and `InnermostResult` to the stdlib exports. Wrote tests for replacement children, precedence, guards, callbacks, an exact-budget fixpoint, zero budget and partial reconstruction, and a growing rule at the default limit.

### Why

Replacing the current frame repeats innermost scheduling at the replacement. On exhaustion, the pending frames can rebuild the path back to the root without firing on later siblings.

### What worked

Prettier formatted the new test and confirmed the four source files matched the repository format.

### What didn't work

The shell selector `zsh -fc 'print -l tests/tensor/*.test.mjs~*-gpu.test.mjs'` returned `no matches found: tests/tensor/*.test.mjs~*-gpu.test.mjs`. Verification uses a simple filename filter instead.

### What I learned

A firing that consumes the last unit of budget can still leave a normal form. Exhaustion is recorded when the driver reaches a further match.

### What was tricky

A blocked match can be inside a replacement nested in the original term. Rebuilding only the processed prefix and keeping the remaining children preserves the term actually reached.

### What warrants a second pair of eyes

Review the transition from normalizing to unwinding, and check that `onRewrite` is reserved for completed firings.

### Code review instructions

Read `rewriteInnermost` beside `rewriteBottomUp`, then run both stdlib rewrite test files.

## Step 6 — Run the focused tests and commit the implementation

The targeted composition, differential and innermost tests passed against the rebuilt source. I committed the code and tests for the acceptance run.

### Prompt Context

See step 1 for the implementation and test list.

### What I did

Ran `npm run build` and `node --test --test-isolation=none tests/framework/c7-relations.test.mjs tests/framework/ext-e5.test.mjs tests/stdlib/rewrite-innermost.test.mjs`. Checked the staged scope and prepared the suite and corpus comparisons.

### Why

This checks all three changes through their regular API before running the wider suites.

### What worked

All 15 tests passed, including all eight new tests. The increasing-depth fixture reached 10,000 firings and completed in about 69 ms on this worktree. The site built a 3,537 KiB app bundle. The final census still reports 369 declarations and 192 public barrel names.

### What didn't work

No focused test failures.

### What I learned

The explicit stack permits the guide's depth-growth case to reach the rewrite bound. The number is a firing budget, with no time guarantee for arbitrary rules.

### What was tricky

The default Node isolation output showed only file-level results here. Disabling isolation exposes individual test counts.

### What warrants a second pair of eyes

Check that the absence of framework barrel changes agrees with the domain importer rule.

### Code review instructions

The source commit includes two relations tests, three additions to E5 and three innermost tests. Run the focused command above before the remaining acceptance checks.
