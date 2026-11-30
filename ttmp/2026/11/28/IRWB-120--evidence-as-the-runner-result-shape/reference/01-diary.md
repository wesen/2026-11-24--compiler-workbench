---
Title: Diary
Ticket: IRWB-120
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T18:44:51.835636586-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Locate the result boundary

Wave 2 already moved the five paired contracts onto checks. The remaining duplicate lives in the runner's temporary discharge result, accepted transformation record and obligation records.

**Prompt Context**  “Implement guide 8.3: `CheckResult` stays only as the shape a hand-written check function may answer (`{ ok, reason?, evidence? }`, `verdict` removed), converted at one place, `evidenceOf` (today's `fromCheckResult` and `verdictOf` merged and renamed) in `check/application.ts`; nothing the runner, the chain or a record returns holds a `CheckResult`.”

**What I did**  Read the phase guide and round design. Traced the callback types, differential invariant, staged contract publication, domain consumers and nine existing test fixtures. Created this ticket with docmgr.

**Why**  The guide predates both wave 2 merges. Ownership and actual importers determine which aliases can go.

**What worked**  The worktree starts at e4e49eb on Node v24.18.0. Several domain files and the bridge still import PassResult.

**What didn't work**  `npm ci --offline` failed at esbuild installation with `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. Escalating the same command installed the six locked packages.

**What I learned**  The Candela tool has no project option. Its source and inputs arrive from one gallery import.

**What was tricky**  Manager assurance and differential tally data have independent readers. Keeping them at their owners avoids changing fact identities and case reports.

**What warrants a second pair of eyes**  Check that ineligible, owed and refused outcomes retain their distinct meanings.

**Code review instructions**  Start with the design note and guide section 8.3.

## Step 2. Measure the original compiler

The unmodified compiler built. A module-resolution hook supplied blend to the original Candela tool and captured its JSON result.

**Prompt Context**  See step 1, including the before/after comparison requirement.

**What I did**  Probed Node registerHooks with a delegated node:path import, then ran scripts/01-blend-input.mjs with the O2 tool on the same compiled code as the test suite.

**Why**  This exercises the tool's real result reader without changing the tool to add a test-only fixture option.

**What worked**  The hook resolved. Six of sixteen steps changed blend. The starting census was 378 declarations, 187 barrel names and 42,473 TypeScript lines including 286 barrel lines.

**What didn't work**  Plain sandboxed node --test reported one passing file without individual tests or diagnostics. --test-isolation=none exposed the twelve c0 tests and both counts.

**What I learned**  The normalized JSON comparison must exclude only the top-level ms field.

**What was tricky**  The line measure counts TypeScript sources only. With documentation included wc counts 46,479 lines.

**What warrants a second pair of eyes**  Inspect the six nonempty check fields in blend-before.json.

**Code review instructions**  Reproduce with node --import ./<ticket>/scripts/01-blend-input.mjs tools/candela-o2.mjs --pipeline O2 --json.

## Step 3. Commit the design and move conversion to the callback boundary

The first commit 64ec65c holds the design and before measurements. I then changed requires and eligibility to test the normalized verdict, and function ensures to run as application checks.

**Prompt Context**  Step 1, guide decisions 5D-1(b) and 5D-4(a) for C2.

**What I did**  Removed the derived boolean verdict, public assurance mapping, repeated obligation fields and accepted-result contract. The manager still holds its prepared execution for atomic publication. Moved the value type's name and the Typed Pass import.

**Why**  The runner used to compute a boolean from evidence solely to decide whether to reject and to fill a duplicate result field. One verdict comparison serves all non-contract ensures.

**What worked**  The compiler accepted the new callback signatures, including the baseline timing gate. Existing nine-case unit-law fixtures now walk each driver's returned values recursively.

**What didn't work**  The design commit initially failed at git add with “index.lock': Read-only file system”. Escalated Git access completed the commit.

**What I learned**  Staging the v6 execution and exposing it in a transformation result were independent operations.

**What was tricky**  A v6 contract can record both a rejection and a manager error. Its discharge path still carries that cause. Differential checks report the ordinary PassError.

**What warrants a second pair of eyes**  Compare the contract and function rejection branches in dischargeChecks.

**Code review instructions**  Trace a boolean ensures from functionCheck through evidenceOf to obligations[i].check, then inspect the nine-case shape traversal.

## Step 4. Migrate the domains and preserve their diagnostics

Typed validators now expose their evidence directly. Tix coverage returns native evidence, and its differential carries the original tally as detail. The workbench reports strength even when a checked lowering is owed or errors before checking.

**Prompt Context**  Step 1, decisions 5D-2(a) and 5D-3(a).

**What I did**  Updated the domain readers and their assertions, and ran the original blend tool with its before fixture.

**Why**  A failing Tix counterexample supplies the human-readable step diagnostic. Its tally also feeds optimizeTix's skipped-step report.

**What worked**  Build passed. All blend JSON fields except milliseconds were identical, including every O2 step, six agreement markers and the final tally.

**What didn't work**  `npm run check` initially reported “TS2353: Object literal may only specify known properties, and 'outputId' does not exist in type 'RunContext'.” Used run(step(lowering, { params, outputId }), blocks, { manager }) to preserve the caller's output ID.

**What I learned**  Supplying an output ID is a step option. Step wrapping is necessary even for this one transformation.

**What was tricky**  The synthetic error verdict has no tally or check. Its weakest strength is declared. An owed result obtains its actual strength from the outcome.

**What warrants a second pair of eyes**  Review the failed-tally reason against its counterexample as well as the structured tally.

**Code review instructions**  Compare reference/blend-before.json and blend-after.json excluding ms. Trace the coverage guard and the running-rule all-inconclusive case in tensor/contract.ts.

## Step 5. Exercise all callback sites and audit all nine outcomes

The fixture matrix now compares the complete outcomes of equivalent evidence and shorthand for requires, eligible, ensures, decision eligibility and decision conformance. Both successful and refusing callbacks run at each site. The existing unit-law fixtures also inspect each returned outcome and certificate for a nested boolean ok.

**Prompt Context**  Step 1, new regression tests and all CPU suites.

**What I did**  Ran the suites using scripts/02-verify.sh, then reran the affected framework tests in one process. Used the typed manager's invariant entry point in the assurance test so the check observes the actual recorded result.

**Why**  Removing an exported mapping still requires testing what the manager records for exact, exhaustive, sampled, missing and unknown methods. Comparing whole outcomes catches differences in refusal details as well as status.

**What worked**  The focused rerun passed 27/27. The promise case produced an async outcome and the expected synchronous refusal. The original workbench, tensor and standard-library CPU runs had zero failures.

**What didn't work**  The first `node --test --test-concurrency=2 tests/framework/*.test.mjs` found three failures. cross-transformation reported “Expected values to be strictly deep-equal” with the obsolete expected 'contract' key. one-runner reported “Cannot read properties of undefined (reading 'method')” on ensures.evidence. r3-defects reported “IR data cannot contain undefined” because the new absence fixture passed an explicit undefined property. Updated the result key list, read ensures.check, and omitted the optional property for the absence case.

**What I learned**  Some tests outside the guide's named examples directly enforced the old shape. Their assertions need migration even though their test subject is a driver or a manager.

**What was tricky**  run takes a checked step, and pending checks must keep their ID without executing a callback. Normalizing the callback into a Check when assembling the ensures list preserves both properties.

**What warrants a second pair of eyes**  The nine cases come directly from the existing bare-step unit-law table. Its synchronous promise row yields an exception, so the structural walk applies to its asynchronous result.

**Code review instructions**  Inspect the callback matrices in c1-evidence and decision, then the traversal in c2-chain. The original status, artifact and error comparisons still run.
