---
Title: Diary
Ticket: IRWB-076
Status: active
Topics:
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:54.565359176-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Inspect the checking path and freeze the baseline

The round guide identifies case generation and digesting on reuse as the dominant work. The existing third-call key-honesty test makes a global verify-once switch inappropriate.

- Prompt Context — “Cases once per revision: generate and digest a program's cases once, keyed by what they depend on (the inputs' fingerprints), and reuse them across checks; compute the digest by parts or incrementally.”
- What I did — Read the guide, prepare, meaningKept, key-contract tests and E1. Created this ticket with docmgr and saved the unmodified build from 0a6f5d6 in out/base/dist.
- Why — Both benchmark arms must execute the same edit stream in this worktree.
- What worked — Node v24.18.0 and npm run build succeeded.
- What didn't work — npm ci --offline failed with “spawnSync .../node_modules/esbuild/bin/esbuild EPERM”. Escalated offline install succeeded.
- What I learned — verdict keys already incorporate the candidate call closure.
- What was tricky — the public version is pinned by tests and cannot substitute for a full configuration fingerprint.
- What warrants a second pair of eyes — case-generator dependencies and externally mutable parameters.
- Code review instructions — compare the design to prepare and tests/framework/ext-e5.test.mjs.

## Step 2 — Implement the declared dependency and bounded digest

The design landed at 186ef38. Typed now opts in to case reuse using the origin and a SHA-256 of the canonical configuration. The ordinary baseline-key path continues to audit generated content.

- Prompt Context — Step 1, F45 and F46.
- What I did — Added caseInputsKey to the differential spec, composed the LRU key as a JSON tuple, and hashed tagged cases independently. Snapshotted Typed inputs on definition creation and passed that configuration to workers.
- Why — Mutable caller-owned arrays could otherwise alter later generations. Sharing the prepare path covers workers and local checks.
- What worked — The Node structuredClone probe returned true for independent nested arrays. npm run build passed. Paired E1 started on separate builds, using seed 7 for the prototype comparison.
- What didn't work — Initial git add failed with “index.lock': Read-only file system”; escalated git add and commit succeeded. The sandboxed tmux socket probe returned “Operation not permitted”; a ticket-specific escalated socket worked.
- What I learned — The version of meaningKept is pinned. The internal cache can carry a stronger configuration fingerprint without changing it.
- What was tricky — The digest must preserve case order, constructor names, byte offsets, and signed zeros.
- What warrants a second pair of eyes — Each case is encoded in memory. Peak temporary string size depends on the largest individual case.
- Code review instructions — Inspect the generic fallback and the sync and async call sites of prepare.

## Step 3 — Exercise actual case contents and invalidation

A test changes sq in the three-function calls project and records the exact worklist at the executor hook.

- Prompt Context — Step 1, closure and regenerated-case acceptance.
- What I did — Compared every cached case with a fresh generation, mutated caller-owned range data, counted generator invocations, and checked the second worklist against sq and energy in original order.
- Why — A total count alone could pass with the wrong roots or reordered cases.
- What worked — The targeted node test command exited zero. The new test uses the normal local evaluator after observing the worklist.
- What didn't work — No test assertion failed.
- What I learned — clamp shares a caller with sq and still supplies an independent replay control.
- What was tricky — Avoid a previously warmed entry by assigning the instrumented spec its own ID.
- What warrants a second pair of eyes — Check the fixture still has all three roots.
- Code review instructions — Read the final test in tests/typed/meaning-memo.test.mjs against corpus/projects/calls/main.typed.
