---
Title: Diary
Ticket: IRWB-124
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:56:41.096079193-05:00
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

## Step 1: Establish the lane

I read the Q1 guide and established the ticket before implementation.

### Prompt Context

The user requested IRWB-124 Q0: shared query model and logical IR exactly as Q1 section 3.2, validator, adapter, tests, corpus skeleton, public API lists, a design-first commit, detailed diary, and acceptance checks. The complete authored task is the preceding conversation message.

### What I did
Created the ticket with docmgr, read the guide and existing framework APIs, and wrote the design note. Initial `node --test tests/framework/c0-laws.test.mjs` failed with `test failed` before a build; a build is required for the dist imports.

### Why
Later lanes need one shared representation and a stable checked boundary.

### What worked
Docmgr created the dated ticket and documents.

### What didn't work
`node --test tests/framework/c0-laws.test.mjs`: `test failed` (the test runner did not expose a more specific diagnostic in its summary).

### What I learned
The physical alias in the guide depends on a type owned by a later lane.

### What was tricky
The written sketch refers forward to a file outside this lane.

### What warrants a second pair of eyes
Confirm the later physical lane adds its alias when it defines PhysicalNode.

### Code review instructions
Read the design note and section 3.2 together.

## Step 2: Build the logical foundation

I implemented the shared logical types, recursive validation and graph projection, then checked the focused tests.

### Prompt Context
See step 1 and the original request.

### What I did
Added the two query files, corpus README and the two public API lists. Added three tests for valid plans, invalid plans and adapter projection. Ran `npm run check`, `npm run build`, and `node --test tests/query/ir.test.mjs tests/framework/public-api.test.mjs`: all passed. Ran the five Q1 executable probes without modifying them.

### Why
A single shared model and adapter gives later lanes stable ids and framework interoperability.

### What worked
The existing barrel provides all required framework names; no barrel changes were necessary.

### What didn't work
No implementation command failed at this step.

### What I learned
The guide's `PhysicalModule` depends on `PhysicalNode`, owned by Q-E1; the alias is deferred rather than inventing an incompatible placeholder.

### What was tricky
Expression literals have no explicit type annotation; numeric literals are treated as numeric and NULL is compatible with contextual expressions.

### What warrants a second pair of eyes
Review typing around NULL and aggregate output types when the binder is integrated.

### Code review instructions
Read `src/query/model.ts`, then `src/query/ir.ts`, then the tests. The design-first commit is 8774e58.

## Step 3: Acceptance and literal typing

The baseline oracle matched and the CPU test run exposed four sandbox failures. Their escalated retry passed. Review also exposed a literal typing issue, which I corrected and rechecked narrowly.

### Prompt Context
See step 1.

### What I did
Ran the requested CPU test files: 123 file passes, four file failures. Retried `node --test --test-reporter=tap tests/typed/format.test.mjs tests/typed/reference-check.test.mjs tests/workbench/candela.test.mjs tests/workbench/site.test.mjs` with escalation: 15 passed, one skipped. Ran the baseline check once: `no differences`. Ran all five Q1 executable probes; probe 05 measured five nested-loop/hash median ratios at 16×16 of 0.83, 0.81, 0.84, 0.79 and 0.82. Changed literal inference to preserve NULL and safe integral literals, then rebuilt, checked TypeScript and reran the three query tests successfully. `node tests/framework/c0-laws.test.mjs` reported 369 declarations and 192 public names.

### Why
NULL has no intrinsic column type and should remain compatible with an output's context. A safe integral literal can serve an integer column.

### What worked
The baseline matched, and the escalated retry passed. Framework files and the public barrel are unchanged, so the before and after counts match.

### What didn't work
The sandboxed full command reported `test failed` for `tests/typed/format.test.mjs`, `tests/typed/reference-check.test.mjs`, `tests/workbench/candela.test.mjs`, and `tests/workbench/site.test.mjs` without a detailed child diagnostic. `npm run format:check` reported pre-existing formatting warnings for `src/framework/core/data.ts`, `src/framework/ir/store.ts`, and `src/typed/candela-render.ts`; these are outside the lane.

### What I learned
The default sandbox test reporter reports per-file results; the escalated retry exposes individual tests. The full suite and oracle ran before the final localized literal inference fix, which affects query validation only; the focused tests and build were rerun after it.

### What was tricky
The guide's exact physical alias requires a type in a future lane and cannot compile in isolation.

### What warrants a second pair of eyes
Type inference and NULL handling should be exercised against Q-A's binder, especially integral floating-point literals, whose source spelling is absent from `Value`.

### Code review instructions
Review the literal inference and compare the report's test coverage with the validator conditions.
