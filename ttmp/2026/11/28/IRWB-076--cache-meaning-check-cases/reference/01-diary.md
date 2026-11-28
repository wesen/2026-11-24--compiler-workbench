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
