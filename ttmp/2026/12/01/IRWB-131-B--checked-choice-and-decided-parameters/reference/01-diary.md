---
Title: Diary
Ticket: IRWB-131-B
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T07:18:15.202154505-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Establish the contract and the starting census

The first checkpoint fixes the design before changing the runner.

**Prompt Context.** “Build `ChooseTerm`, `choose`, `Alternative`, `Proposer`, `ChooseOptions`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation in `src/framework/strategy/chain.ts`, with the decision in a new `src/framework/strategy/choose.ts` that uses 7A's comparisons and 7M's costs (an exact cost: least value, ties to the earlier alternative, margin 0, `proved` with the cost model as premise; a sampled cost: the incumbent stays unless a comparison `holds`, looks 5/10/15, alpha 0.05, margin 2 %).”

**What I did.** Read the intern guide, the reconciled interface, wave-one reports and the runner, cost and comparison implementations. Created the ticket with docmgr. Probed Node, installed the lockfile offline, built the initial checkout and ran c0-laws.
**Why.** The guide's publication alternatives depend on what a storeless pass actually commits.
**What worked.** Node 24.18.0. Twelve census/law tests passed with --test-isolation=none. Framework declarations 383, public names 192, query lines 2424, chain.ts 566 lines, choose.ts absent.
**What didn't work.** `ls -d node_modules dist` reported “No such file or directory” for both. `npm ci --offline --no-audit --no-fund` encountered “spawnSync .../node_modules/esbuild/bin/esbuild EPERM”. Escalated offline installation succeeded. The isolated sandboxed Node test command summarized one file and omitted its diagnostics, so the in-process census was used.
**What I learned.** Publication.commit can run even without an IRStore. A checked branch must own its contract records as well as its candidate.
**What was tricky.** A replay may receive more samples than the first run requested. Slice observations at each look.
**What warrants a second pair of eyes.** Fused publication and nested spanning claims.
**Code review instructions.** Read the design against guide sections 6.2–6.6 and the coordinator's step 2.
