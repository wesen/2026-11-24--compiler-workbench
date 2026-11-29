---
Title: Diary
Ticket: IRWB-104
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T16:25:09.881310363-05:00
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

## Step 1: Starting state, the reviewer's probe on X, and the design note

I checked the base, read the brief, the guide's sections 4 and 9, the 2A common brief, X's chain and tests and
Y's chain, outcome and tests, then ran the reviewer's `y-tests-on-x` probe against this worktree before any
change. Seven of Y's nine tests already pass on X; item 4 fails on the "pending with a store throws" statement and
item 8 on `composeCertificate` returning `undefined`. Then I wrote the design note.

### Prompt Context
**User prompt (verbatim):** the coordinator's brief for IRWB-103/IRWB-104 (an agent message, not a user
message). Its task section, verbatim: "1. **The certificate rule from Y:** add `Certificate.input`.
`composeCertificate(a, b)` is defined when `b.input` equals `a.result ?? a.input`, and when b's relation is
`within`, b must be anchored at `a.origin`. Flatten the composed evidence parts so they equal `seq`'s. [...] 2.
**Y's nine tests** replace X's in `tests/framework/c2-chain.test.mjs`, adapted to X's API. [...] 3. **Optional, do
it if it is small:** the `'eligible'` phase on `Outcome.refused` [...] and a module header comment for `chain.ts`".
**Assistant interpretation:** port Y's certificate rule, Y's tests and two small items onto X, nothing else.
**Inferred user intent:** 2C-2 and 2B/2D need `composeCertificate` to work on anchored runs; the merged cell's
tests should pin what the review found untested.

### What I did
- `git merge-base --is-ancestor p2-2a-sol HEAD` → OK (HEAD edb66cc).
- Created the ticket with the brief's `docmgr ticket create-ticket` command, and three docs with `docmgr doc add`.
- Copied the reviewer's probe to `scripts/01-y-tests-on-x.test.mjs`, rewriting its hard-coded worktree path
  (`.../worktrees/p2-a-sm-irwb-100-b`, the probe does not take an argument) to this worktree with `sed`.
- `node --test scripts/01-y-tests-on-x.test.mjs > scripts/01-y-tests-on-x.before.out.txt` → exit 1, 7 pass, 2 fail.
- `node --test tests/framework/c0-laws.test.mjs` → `exported names in src/framework: 384`.
- `node --test tests/framework/c2-chain.test.mjs` (X's tests) → 9 pass.

### Why
- The before run is the baseline the brief asks for; the name count is measured, not assumed.

### What worked
- Items 1, 2, 3, 5, 6, 7, 9 of Y pass on X unchanged: X's API already fits Y's tests.

### What didn't work
- `y-tests-on-x` item 4: `AssertionError [ERR_ASSERTION]: Missing expected exception.` with
  `expected: /publishes nothing/` (X ignores the store under `pending`, `chain.ts:188`).
- `y-tests-on-x` item 8: `AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:
  assert.ok(composed)` (X's rule `a.result === b.origin`, `chain.ts:163-165`).
- The brief says the name count is 385 at the base; the test prints 384. I report the measured value.

### What I learned
- The probe's paths are hard-coded to the original cell's worktree, so it must be copied and rewritten.

### What was tricky to build
- Nothing yet.

### What warrants a second pair of eyes
- The design note's one deviation from Y's code: the composed `result` is `b.result` only when both
  certificates have a result (Y: `b.result ?? a.result`, which reports a result `seq` would not).

### What should be done in the future
- N/A.

### Code review instructions
- `design-doc/01-certificate-rule-port.md`; `scripts/01-y-tests-on-x.before.out.txt`.

### Technical details
- X's rule: `if (!a.result || a.result.artifact !== b.origin.artifact || a.result.revision !== b.origin.revision) return undefined;`
