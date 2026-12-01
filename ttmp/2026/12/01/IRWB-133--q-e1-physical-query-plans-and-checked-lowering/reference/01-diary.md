---
Title: Diary
Ticket: IRWB-133
Status: active
Topics:
    - query
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:18:53.707769995-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — establish the lane

The guide's experiment uses one observation for lists and bags. I chose the origin differential and an interpreted physical tree. The guide probes exercised an accepted cross-IR chain and a rejected rewrite before implementation.

**Prompt Context.** “Your task: lane Q-E1, the physical IR, the executor and the lowering (Q1 guide sections 3.2 (physical), 3.3, 3.4, 3.8 and section 4.1 "Q-E1"; decisions D3, D5)”. The assignment specifies the five new source/test files, the two Q-B integration points, exact and arrival-order aggregation, typed correspondence, 100 generated databases per corpus query, operator mutants, a detailed diary, initial design commit and CPU-only acceptance.

**What I did.** Read the guide and wave-one handoffs, created the docmgr workspace, built the original tree and ran all five guide scripts. Captured the census using the c0 test and wc. Node reported v24.18.0. The toy cross-IR chain returned four pairs. The small-model probe reported 15/15 sampled. The five 16×16 timing ratios ranged from 0.88 to 1.06.

**Why.** These probes establish the actual framework APIs before designing the production step.

**What worked.** Offline install after escalation and npm run build. Starting totals were 383 declarations, 192 names, 304 barrel lines and 2,424 query lines.

**What didn't work.** `npm ci --offline` reported `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`; the same command under escalation succeeded. `ls -d node_modules dist` initially reported both missing. The default sandboxed test reporter summarized the c0 file as one passing file. Direct execution printed its twelve tests and both census diagnostics.

**What I learned.** The reference checks absolute magnitude for floating totals and the final exact sum for integer totals. The framework takes either explicit correspondence or a derivation.

**What was tricky.** Hash probes skip strict arithmetic on nonmatches. A physical validator must also distinguish the left and right key scopes.

**What warrants a second pair of eyes.** The static step relation and the enforcer's effect on empty join inputs.

**Code review instructions.** Read the sibling design note before reviewing the executor. Compare with evaluate.ts total and value and the guide's operator-mutant table.
