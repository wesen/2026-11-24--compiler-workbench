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
